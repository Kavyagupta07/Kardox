import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../state/auth";
import { api, ApiClientError } from "../lib/api";
import { Alert, Button, Card, Field, Input, Spinner } from "../components/ui";
import { IconCheck } from "../components/icons";

type Status = "idle" | "verifying" | "verified" | "failed";

export default function VerifyEmail() {
  const { user, markVerified } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const devToken = (location.state as { token?: string } | null)?.token ?? "";
  const [token, setToken] = useState(devToken);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState<string | null>(null);
  const attempted = useRef(false);

  const verify = async (value: string) => {
    if (!value) return;
    setStatus("verifying");
    setError(null);
    try {
      await api.auth.verifyEmail(value);
      markVerified();
      setStatus("verified");
    } catch (err) {
      setStatus("failed");
      setError(err instanceof ApiClientError ? err.message : "Verification failed.");
    }
  };

  useEffect(() => {
    if (devToken && !attempted.current) {
      attempted.current = true;
      void verify(devToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devToken]);

  const resend = async () => {
    try {
      const res = await api.auth.resend();
      setResent(res.devVerificationToken ?? "sent");
    } catch {
      setError("Could not resend right now.");
    }
  };

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Card className="p-6 sm:p-8">
          {status === "verified" ? (
            <div className="text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-brand-500/15 text-brand-300">
                <IconCheck className="h-6 w-6" />
              </span>
              <h1 className="mt-4 text-xl font-semibold text-ink-100">Email verified</h1>
              <p className="mt-1 text-sm text-ink-400">You're all set. Let's build your financial twin.</p>
              <Button className="mt-6 w-full" onClick={() => navigate(user ? "/onboarding" : "/login")}>
                Continue
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-xl font-semibold text-ink-100">Verify your email</h1>
              <p className="mt-1 text-sm text-ink-400">
                We've created a verification token for this prototype. Paste it below (or use the one we generated at
                sign-up) to confirm your email.
              </p>

              {error && (
                <Alert tone="danger" className="mt-5">
                  {error}
                </Alert>
              )}
              {resent && (
                <Alert tone="info" className="mt-5" title="New token generated">
                  <span className="font-mono text-xs break-all">{resent}</span>
                </Alert>
              )}

              <div className="mt-6 space-y-4">
                <Field label="Verification token" hint="In production this arrives by email as a single-use, expiring link.">
                  <Input value={token} onChange={(e) => setToken(e.target.value)} placeholder="paste your token" className="font-mono text-xs" />
                </Field>
                <Button className="w-full" loading={status === "verifying"} onClick={() => verify(token)}>
                  {status === "verifying" ? "Verifying…" : "Verify email"}
                </Button>
                <div className="flex items-center justify-between text-sm">
                  <button className="text-ink-400 hover:text-ink-200" onClick={resend} type="button">
                    Resend token
                  </button>
                  <Link to="/app" className="text-ink-400 hover:text-ink-200">
                    Skip for now
                  </Link>
                </div>
              </div>

              {status === "verifying" && (
                <div className="mt-4 flex items-center gap-2 text-xs text-ink-500">
                  <Spinner className="h-4 w-4 text-brand-400" /> Checking token…
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
