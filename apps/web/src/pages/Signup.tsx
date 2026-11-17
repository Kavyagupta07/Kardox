import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../state/auth";
import { Alert, Button, Card, Field, Input, Select } from "../components/ui";
import { api, ApiClientError } from "../lib/api";

const PROFILE_TYPES = [
  { value: "student", label: "Student" },
  { value: "salaried", label: "Salaried employee" },
  { value: "freelancer", label: "Freelancer" },
  { value: "homemaker", label: "Homemaker / household manager" },
  { value: "business_owner", label: "Small-business owner" },
  { value: "other", label: "Something else" },
];

export default function Signup() {
  const { user, signup } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ displayName: "", email: "", password: "", profileType: "salaried" });
  const [error, setError] = useState<string | null>(null);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { documents } = await api.legal.documents();
      const version = (kind: string) => documents.find((d) => d.kind === kind)?.version ?? "";
      const devToken = await signup({
        ...form,
        acceptedTermsVersion: acceptTerms ? version("terms") : "",
        acceptedPrivacyNoticeVersion: acceptPrivacy ? version("privacy_notice") : "",
      });
      navigate("/verify", { state: { token: devToken } });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Something went wrong.");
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
          <h1 className="text-xl font-semibold text-ink-100">Create your account</h1>
          <p className="mt-1 text-sm text-ink-400">
            Start with the basics. You only add what is useful to you — and you can always correct or delete it.
          </p>

          {error && (
            <Alert tone="danger" className="mt-5">
              {error}
            </Alert>
          )}

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <Field label="What should we call you?">
              <Input required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} placeholder="Asha" />
            </Field>
            <Field label="Email">
              <Input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
            </Field>
            <Field label="Password" hint="At least 8 characters.">
              <Input type="password" autoComplete="new-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
            </Field>
            <Field label="Which best describes you?" hint="This only tailors your onboarding prompts.">
              <Select value={form.profileType} onChange={(e) => setForm({ ...form, profileType: e.target.value })}>
                {PROFILE_TYPES.map((t) => (
                  <option key={t.value} value={t.value} className="bg-surface text-ink-100">
                    {t.label}
                  </option>
                ))}
              </Select>
            </Field>
            <label className="flex items-start gap-2 text-sm text-ink-300">
              <input type="checkbox" required checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-1" />
              <span>I agree to the Terms of Service.</span>
            </label>
            <label className="flex items-start gap-2 text-sm text-ink-300">
              <input type="checkbox" required checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} className="mt-1" />
              <span>I have read the Privacy Notice: what we collect, why, and for how long.</span>
            </label>
            <Button type="submit" className="w-full" loading={loading}>
              Create account
            </Button>
          </form>

          <p className="mt-4 text-center text-xs leading-relaxed text-ink-500">
            By continuing you consent to Kardox storing the financial information you enter, for the purpose of
            generating your analyses. See Profile & Privacy for controls.
          </p>

          <p className="mt-5 text-center text-sm text-ink-400">
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-brand-300 hover:text-brand-200">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
