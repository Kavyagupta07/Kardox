import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../state/auth";
import { useToast } from "../state/toast";
import { Alert, Button, Card, Field, Input } from "../components/ui";
import { ApiClientError } from "../lib/api";

export default function Login() {
  const { user, login, demoLogin } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      navigate("/app");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  };

  const onDemo = async () => {
    setLoading(true);
    try {
      await demoLogin();
      push("success", "Signed in to the demo workspace.");
      navigate("/app");
    } catch {
      setError("Could not start the demo. Is the API running?");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link to="/" className="mb-6 flex items-center justify-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/25">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 18V7l5 4 5-8 6 6" />
              <path d="M4 18h16" />
            </svg>
          </span>
          <span className="text-base font-semibold">Kardox</span>
        </Link>

        <Card className="p-6 sm:p-8">
          <h1 className="text-xl font-semibold text-ink-100">Welcome back</h1>
          <p className="mt-1 text-sm text-ink-400">Sign in to your financial intelligence workspace.</p>

          {error && (
            <Alert tone="danger" className="mt-5">
              {error}
            </Alert>
          )}

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Field label="Email">
              <Input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </Field>
            <Field label="Password">
              <Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </Field>
            <Button type="submit" className="w-full" loading={loading}>
              Sign in
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3 text-xs text-ink-500">
            <span className="h-px flex-1 bg-line" />
            or
            <span className="h-px flex-1 bg-line" />
          </div>

          <Button variant="secondary" className="w-full" onClick={onDemo} disabled={loading}>
            Explore the demo workspace
          </Button>

          <p className="mt-6 text-center text-sm text-ink-400">
            New here?{" "}
            <Link to="/signup" className="font-medium text-brand-300 hover:text-brand-200">
              Create an account
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
