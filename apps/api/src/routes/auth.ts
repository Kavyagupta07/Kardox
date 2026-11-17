import { Router } from "express";
import type { SessionUser, UserPreferences } from "@afi/shared-types";
import { loginSchema, signupSchema, verifyEmailSchema } from "@afi/validation";
import { config } from "../config.js";
import { ApiError } from "../lib/errors.js";
import { asyncHandler } from "../lib/http.js";
import { hashPassword, verifyPassword } from "../lib/crypto.js";
import { newId } from "../lib/ids.js";
import { LEGAL_DOCUMENTS } from "../legal/documents.js";
import { audit } from "../services/audit.js";
import {
  consumeEmailToken,
  createEmailToken,
  createSession,
  revokeSession,
} from "../services/auth.js";
import type { Store } from "../store/store.js";
import { rateLimit } from "../middleware/rateLimit.js";

function toSessionUser(
  userId: string,
  email: string,
  verified: boolean,
  preferences: UserPreferences | null,
): SessionUser {
  return { id: userId, email, verified, preferences };
}

function bearer(req: { header(name: string): string | undefined }): string | null {
  const header = req.header("authorization");
  if (!header) return null;
  const [, token] = header.split(" ");
  return token ?? null;
}

export function authRouter(store: Store): Router {
  const router = Router();
  const authLimit = rateLimit({ windowMs: 60_000, max: 20, key: "auth" });

  router.post(
    "/signup",
    authLimit,
    asyncHandler(async (req, res) => {
      const input = signupSchema.parse(req.body);
      const db = store.read();
      if (db.users.some((u) => u.email === input.email)) {
        throw ApiError.conflict("An account with this email already exists.");
      }
      if (
        input.acceptedTermsVersion !== LEGAL_DOCUMENTS.terms.version ||
        input.acceptedPrivacyNoticeVersion !== LEGAL_DOCUMENTS.privacy_notice.version
      ) {
        throw new ApiError(409, "notice_outdated", "The Terms or Privacy Notice changed. Please review them again.");
      }

      const userId = newId("user");
      const passwordHash = await hashPassword(input.password);
      const now = new Date().toISOString();

      store.update((d) => {
        d.users.push({ id: userId, email: input.email, verifiedAt: null, createdAt: now, status: "active" });
        d.credentials.push({ userId, passwordHash });
        d.preferences.push({
          userId,
          displayName: input.displayName,
          profileType: input.profileType,
          language: "en",
          currency: "INR",
          tone: "neutral",
        });
        d.consents.push(
          {
            id: newId("consent"),
            userId,
            purpose: "core_financial_intelligence",
            noticeVersion: "2026-10-15",
            grantedAt: now,
            revokedAt: null,
          },
          {
            id: newId("consent"),
            userId,
            purpose: "ai_assisted_explanations",
            noticeVersion: "2026-10-15",
            grantedAt: now,
            revokedAt: null,
          },
        );
        // CONS-3 / PRIV-1: terms and privacy notice acceptance are separate records with versions.
        d.legalAcceptances.push(
          { id: newId("legal"), userId, document: "terms", version: input.acceptedTermsVersion, acceptedAt: now },
          { id: newId("legal"), userId, document: "privacy_notice", version: input.acceptedPrivacyNoticeVersion, acceptedAt: now },
        );
      });

      const verificationToken = createEmailToken(store, userId);
      const { token } = createSession(store, userId);
      audit(store, { actor: userId, action: "auth.signup", target: userId, requestId: req.requestId });
      audit(store, { actor: userId, action: "legal.accept_terms", target: userId, requestId: req.requestId });
      audit(store, { actor: userId, action: "legal.accept_privacy_notice", target: userId, requestId: req.requestId });

      res.status(201).json({
        token,
        user: toSessionUser(userId, input.email, false, store.read().preferences.find((p) => p.userId === userId) ?? null),
        // Dev-only convenience so the prototype can complete verification
        // without an email provider. Never present in production.
        ...(config.isProduction ? {} : { devVerificationToken: verificationToken }),
      });
    }),
  );

  router.post(
    "/login",
    authLimit,
    asyncHandler(async (req, res) => {
      const input = loginSchema.parse(req.body);
      const db = store.read();
      const user = db.users.find((u) => u.email === input.email);
      const credential = user ? db.credentials.find((c) => c.userId === user.id) : undefined;

      // Constant-ish response shape regardless of which check fails.
      if (!user || !credential || !(await verifyPassword(input.password, credential.passwordHash))) {
        if (user) audit(store, { actor: user.id, action: "auth.login", target: user.id, requestId: req.requestId, result: "denied" });
        throw new ApiError(401, "invalid_credentials", "Email or password is incorrect.");
      }
      if (user.status !== "active") {
        throw ApiError.forbidden("This account is disabled.");
      }

      const { token } = createSession(store, user.id);
      audit(store, { actor: user.id, action: "auth.login", target: user.id, requestId: req.requestId });

      res.json({
        token,
        user: toSessionUser(
          user.id,
          user.email,
          user.verifiedAt != null,
          store.read().preferences.find((p) => p.userId === user.id) ?? null,
        ),
      });
    }),
  );

  router.post(
    "/verify-email",
    asyncHandler(async (req, res) => {
      const input = verifyEmailSchema.parse(req.body);
      const userId = consumeEmailToken(store, input.token);
      if (!userId) {
        throw new ApiError(400, "invalid_token", "This verification link is invalid or has expired.");
      }
      store.update((db) => {
        const user = db.users.find((u) => u.id === userId);
        if (user) user.verifiedAt = new Date().toISOString();
      });
      res.json({ verified: true });
    }),
  );

  router.post(
    "/resend-verification",
    authLimit,
    asyncHandler(async (req, res) => {
      const token = bearer(req);
      if (!token) throw ApiError.unauthorized();
      const { resolveSession } = await import("../services/auth.js");
      const userId = resolveSession(store, token);
      if (!userId) throw ApiError.unauthorized();
      const verificationToken = createEmailToken(store, userId);
      res.json({
        sent: true,
        ...(config.isProduction ? {} : { devVerificationToken: verificationToken }),
      });
    }),
  );

  router.post(
    "/logout",
    asyncHandler(async (req, res) => {
      const token = bearer(req);
      if (token) {
        const { resolveSession } = await import("../services/auth.js");
        const userId = resolveSession(store, token);
        revokeSession(store, token);
        if (userId) audit(store, { actor: userId, action: "auth.logout", target: userId, requestId: req.requestId });
      }
      res.json({ ok: true });
    }),
  );

  return router;
}
