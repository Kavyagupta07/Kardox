import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../state/auth";
import { useToast } from "../state/toast";
import { Button, Card } from "../components/ui";
import {
  IconArrowRight,
  IconCheck,
  IconScale,
  IconShield,
  IconSparkles,
  IconTwin,
} from "../components/icons";

const FEATURES = [
  {
    icon: IconTwin,
    title: "A Financial Twin",
    body: "One time-stamped picture of your income, spending, assets, debts and goals — with the source of every number.",
  },
  {
    icon: IconScale,
    title: "Explainable scenarios",
    body: "Compare paying cash vs a loan, buying now vs waiting, or a goal plan. Every figure is reproducible from the inputs shown.",
  },
  {
    icon: IconShield,
    title: "Your control, in writing",
    body: "AI explains the maths; it never invents it. Nothing is executed, and 'no action needed' is a valid answer.",
  },
];

const NOTS = [
  "Not a bank, broker, lender or insurer",
  "No guaranteed returns or market predictions",
  "No autonomous trading or money movement",
  "No black-box advice without the numbers",
];

export default function Landing() {
  const { user, demoLogin } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [demoLoading, setDemoLoading] = useState(false);

  if (user) return <Navigate to="/app" replace />;

  const onDemo = async () => {
    setDemoLoading(true);
    try {
      await demoLogin();
      push("success", "Signed in to the demo workspace.");
      navigate("/app");
    } catch {
      push("error", "Could not start the demo. Is the API running?");
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/25">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 18V7l5 4 5-8 6 6" />
              <path d="M4 18h16" />
            </svg>
          </span>
          <span className="text-base font-semibold tracking-tight">Kardox</span>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/login">
            <Button variant="ghost" size="sm">Sign in</Button>
          </Link>
          <Link to="/signup">
            <Button size="sm">Get started</Button>
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-8 pt-10 sm:px-6 sm:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="animate-fade-up">
            <span className="chip">
              <IconSparkles className="h-3.5 w-3.5 text-brand-300" />
              Personal Intelligence · Phase 1
            </span>
            <h1 className="mt-5 text-4xl font-semibold leading-[1.08] tracking-tight text-ink-100 sm:text-5xl">
              Understand your financial life.
              <span className="block bg-gradient-to-r from-brand-300 to-sky-300 bg-clip-text text-transparent">
                See the consequences before you decide.
              </span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ink-300">
              Kardox turns scattered financial data into a clear, explainable picture — then lets you compare real
              decisions like <em className="not-italic text-ink-200">“Can I afford this?”</em> with the maths shown,
              not hidden.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/signup">
                <Button size="lg">
                  Build my financial twin <IconArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Button size="lg" variant="secondary" loading={demoLoading} onClick={onDemo}>
                Explore the demo workspace
              </Button>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
              {["No account aggregation required", "Deterministic calculations", "Nothing is executed"].map((t) => (
                <li key={t} className="flex items-center gap-2 text-sm text-ink-400">
                  <IconCheck className="h-4 w-4 text-brand-400" />
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <Card className="animate-fade-up overflow-hidden p-0">
            <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
              <p className="text-xs font-medium uppercase tracking-wide text-ink-400">Can I afford a ₹8,00,000 car?</p>
              <span className="chip text-[10px]">example</span>
            </div>
            <div className="space-y-3 p-5">
              {[
                { label: "Cash after purchase", value: "₹1,20,000", tone: "text-ink-100" },
                { label: "Emergency buffer after", value: "2.4 months", tone: "text-amber-300" },
                { label: "Loan alternative (EMI)", value: "₹17,642", tone: "text-ink-100" },
                { label: "Total interest", value: "₹1,58,528", tone: "text-rose-300" },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between rounded-xl border border-line bg-canvas/40 px-4 py-3">
                  <span className="text-sm text-ink-400">{row.label}</span>
                  <span className={`tnum text-sm font-semibold ${row.tone}`}>{row.value}</span>
                </div>
              ))}
              <p className="pt-1 text-xs leading-relaxed text-ink-500">
                Every figure traces to your inputs and a versioned formula. Change one assumption and everything
                recalculates.
              </p>
            </div>
          </Card>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <Card key={f.title} className="p-6">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-500/12 text-brand-300">
                <f.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-semibold text-ink-100">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-400">{f.body}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <Card className="grid gap-8 p-8 sm:grid-cols-2 sm:p-10">
          <div>
            <h2 className="text-xl font-semibold text-ink-100">A deliberately narrow start</h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-400">
              Phase 1 is a financial-visibility and decision-simulation product. We add investment and business
              intelligence, then bounded agent workflows, only after each step is validated, reliable and legally
              reviewed.
            </p>
          </div>
          <ul className="space-y-3">
            {NOTS.map((n) => (
              <li key={n} className="flex items-center gap-3 text-sm text-ink-300">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface-2 text-ink-400">
                  <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </span>
                {n}
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Kardox · Phase 1 prototype · India-first</p>
          <p>Estimates are hypotheses until validated. This is not financial advice.</p>
        </div>
      </footer>
    </div>
  );
}
