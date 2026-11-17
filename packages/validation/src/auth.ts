import { z } from "zod";
import { profileType, tone } from "./primitives.js";

export const email = z.string().trim().toLowerCase().email("Enter a valid email address");

export const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(200, "Password is too long");

export const signupSchema = z.object({
  email,
  password,
  displayName: z.string().trim().min(1, "Tell us what to call you").max(80),
  profileType,
  /**
   * Terms and the privacy notice are accepted separately and by version
   * (brief CONS-3, PRIV-1). Data-connection consent is a different flow.
   */
  acceptedTermsVersion: z.string().min(1, "Please accept the Terms of Service").max(32),
  acceptedPrivacyNoticeVersion: z.string().min(1, "Please read and accept the Privacy Notice").max(32),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(10, "Verification token is required"),
});

export const updatePreferencesSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  profileType: profileType.optional(),
  language: z.enum(["en", "hi", "hinglish"]).optional(),
  tone: tone.optional(),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
