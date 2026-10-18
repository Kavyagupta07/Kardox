import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../lib/api";
import { useToast } from "../state/toast";
import { cn, toPaise } from "../lib/format";
import { Alert, Button, Card, Field, Input, MoneyInput, Progress, Select } from "../components/ui";
import { IconArrowRight, IconCheck, IconPlus, IconTrash } from "../components/icons";

/* --------------------------------------------------------------- local types */

interface IncomeRow { label: string; type: string; amount: string; frequency: string; variability: string }
interface ExpenseRow { label: string; category: string; amount: string; frequency: string; essential: boolean }
interface AccountRow { type: string; label: string; balance: string }
interface AssetRow { type: string; label: string; value: string; liquidity: string }
interface InvestmentRow { instrument: string; assetClass: string; invested: string; current: string }
interface InsuranceRow { type: string; premium: string; frequency: string; sumInsured: string }
interface LiabilityRow { type: string; label: string; balance: string; rate: string; emi: string; months: string }
interface GoalRow { title: string; target: string; targetDate: string; priority: string; saved: string }

const today = () => new Date().toISOString().slice(0, 10);
const uid = () => Math.random().toString(36).slice(2);

const FREQUENCIES = [
  ["monthly", "per month"],
  ["annual", "per year"],
  ["weekly", "per week"],
  ["daily", "per day"],
  ["one_time", "one-off"],
];

/* ------------------------------------------------------------- step registry */

interface Step {
  key: string;
  title: string;
  subtitle: string;
  optional?: boolean;
}

const STEPS: Step[] = [
  { key: "income", title: "Income", subtitle: "What comes in each month" },
  { key: "expenses", title: "Expenses", subtitle: "Where it goes" },
  { key: "accounts", title: "Cash & savings", subtitle: "What you can access today" },
  { key: "assets", title: "Assets & investments", subtitle: "Optional — adds to net worth", optional: true },
  { key: "liabilities", title: "Debts & EMIs", subtitle: "What you owe" },
  { key: "goals", title: "Goals", subtitle: "What you're saving towards" },
  { key: "review", title: "Review", subtitle: "Confirm and finish" },
];

/* ---------------------------------------------------------------- sub-parts */

function RowShell({ children, onRemove }: { children: ReactNode; onRemove: () => void }) {
  return (
    <div className="relative rounded-xl border border-line bg-canvas/40 p-4">
      <button
        type="button"
        onClick={onRemove}
        className="absolute right-3 top-3 rounded-lg p-1.5 text-ink-500 transition hover:bg-surface-2 hover:text-rose-300"
        aria-label="Remove"
      >
        <IconTrash className="h-4 w-4" />
      </button>
      {children}
    </div>
  );
}

function AddButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Button type="button" variant="secondary" size="sm" onClick={onClick}>
      <IconPlus className="h-4 w-4" /> {label}
    </Button>
  );
}

function SectionEditor({
  title,
  hint,
  onAdd,
  addLabel,
  children,
  empty,
}: {
  title: string;
  hint: ReactNode;
  onAdd: () => void;
  addLabel: string;
  children: ReactNode;
  empty: boolean;
}) {
  return (
    <div className="space-y-4">
      <Alert tone="info" title={title}>{hint}</Alert>
      {empty ? (
        <p className="rounded-xl border border-dashed border-line px-4 py-6 text-center text-sm text-ink-500">
          Nothing added yet.
        </p>
      ) : (
        <div className="space-y-3">{children}</div>
      )}
      <AddButton onClick={onAdd} label={addLabel} />
    </div>
  );
}

/* ------------------------------------------------------------------- wizard */

export default function Onboarding() {
  const navigate = useNavigate();
  const { push } = useToast();
  const [stepIndex, setStepIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [income, setIncome] = useState<IncomeRow[]>([
    { label: "Salary", type: "salary", amount: "", frequency: "monthly", variability: "fixed" },
  ]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([
    { label: "Rent", category: "Housing", amount: "", frequency: "monthly", essential: true },
  ]);
  const [accounts, setAccounts] = useState<AccountRow[]>([
    { type: "savings", label: "Primary account", balance: "" },
  ]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [investments, setInvestments] = useState<InvestmentRow[]>([]);
  const [insurance, setInsurance] = useState<InsuranceRow[]>([]);
  const [liabilities, setLiabilities] = useState<LiabilityRow[]>([]);
  const [goals, setGoals] = useState<GoalRow[]>([
    { title: "Emergency fund", target: "", targetDate: "", priority: "high", saved: "" },
  ]);

  const step = STEPS[stepIndex]!;
  const progress = (stepIndex + 1) / STEPS.length;

  // Prefill from any existing data so re-running setup edits rather than wipes.
  useEffect(() => {
    let active = true;
    void api.profile
      .get()
      .then((p) => {
        if (!active) return;
        const rs = (paise: number) => (paise ? String(Math.round(paise) / 100) : "");
        if (p.income.length)
          setIncome(p.income.map((r) => ({ label: r.label, type: r.type, amount: rs(r.amount), frequency: r.frequency, variability: r.variability })));
        if (p.expenses.length)
          setExpenses(p.expenses.map((r) => ({ label: r.label, category: r.category, amount: rs(r.amount), frequency: r.frequency, essential: r.essential })));
        if (p.accounts.length)
          setAccounts(p.accounts.map((r) => ({ type: r.type, label: r.label, balance: rs(r.balance) })));
        if (p.assets.length)
          setAssets(p.assets.map((r) => ({ type: r.type, label: r.label, value: rs(r.estimatedValue), liquidity: r.liquidity })));
        if (p.investments.length)
          setInvestments(p.investments.map((r) => ({ instrument: r.instrument, assetClass: r.assetClass, invested: rs(r.investedValue), current: rs(r.currentValue) })));
        if (p.insurance.length)
          setInsurance(p.insurance.map((r) => ({ type: r.type, premium: rs(r.premium), frequency: r.frequency, sumInsured: r.sumInsured ? rs(r.sumInsured) : "" })));
        if (p.liabilities.length)
          setLiabilities(
            p.liabilities.map((r) => ({
              type: r.type,
              label: r.label,
              balance: rs(r.balance),
              rate: r.annualRatePct ? String(r.annualRatePct) : "",
              emi: r.emi != null ? rs(r.emi) : "",
              months: r.remainingMonths != null ? String(r.remainingMonths) : "",
            })),
          );
        if (p.goals.length)
          setGoals(p.goals.map((r) => ({ title: r.title, target: rs(r.targetAmount), targetDate: r.targetDate.slice(0, 10), priority: r.priority, saved: rs(r.currentSaved) })));
      })
      .catch(() => {
        /* first-time users have no data; ignore */
      });
    return () => {
      active = false;
    };
  }, []);

  const completion = useMemo(() => {
    let score = 0;
    if (income.some((r) => r.amount)) score += 25;
    if (expenses.some((r) => r.amount)) score += 25;
    if (accounts.some((r) => r.balance)) score += 20;
    if (goals.some((r) => r.target)) score += 30;
    return score;
  }, [income, expenses, accounts, goals]);

  const isLast = stepIndex === STEPS.length - 1;

  const saveStep = async (): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      const body: Record<string, unknown> = {};

      if (step.key === "income") {
        const rows = income.filter((r) => r.amount);
        if (rows.length) body.income = rows.map((r) => ({
          label: r.label || "Income", type: r.type, amount: toPaise(r.amount), frequency: r.frequency, variability: r.variability, asOf: today(),
        }));
      }
      if (step.key === "expenses") {
        const rows = expenses.filter((r) => r.amount);
        if (rows.length) body.expenses = rows.map((r) => ({
          label: r.label || "Expense", category: r.category || "Other", amount: toPaise(r.amount), frequency: r.frequency, essential: r.essential, asOf: today(),
        }));
      }
      if (step.key === "accounts") {
        const rows = accounts.filter((r) => r.balance);
        if (rows.length) body.accounts = rows.map((r) => ({ type: r.type, label: r.label || "Account", balance: toPaise(r.balance), asOf: today() }));
      }
      if (step.key === "assets") {
        body.assets = assets.filter((r) => r.value).map((r) => ({
          type: r.type, label: r.label || "Asset", estimatedValue: toPaise(r.value), valuationDate: today(), liquidity: r.liquidity,
        }));
        body.investments = investments.filter((r) => r.current || r.invested).map((r) => ({
          instrument: r.instrument || "Investment", assetClass: r.assetClass, investedValue: toPaise(r.invested || r.current), currentValue: toPaise(r.current || r.invested), valuationDate: today(),
        }));
        body.insurance = insurance.filter((r) => r.premium).map((r) => ({
          type: r.type, premium: toPaise(r.premium), frequency: r.frequency, sumInsured: r.sumInsured ? toPaise(r.sumInsured) : null, renewalDate: null,
        }));
      }
      if (step.key === "liabilities") {
        body.liabilities = liabilities.filter((r) => r.balance).map((r) => ({
          type: r.type, label: r.label || "Loan", balance: toPaise(r.balance), annualRatePct: Number(r.rate) || 0,
          emi: r.emi ? toPaise(r.emi) : null, remainingMonths: r.months ? Number(r.months) : null,
        }));
      }
      if (step.key === "goals") {
        const rows = goals.filter((r) => r.target);
        if (rows.length) body.goals = rows.map((r) => ({
          title: r.title || "Goal", targetAmount: toPaise(r.target), targetDate: r.targetDate || today(),
          priority: r.priority, currentSaved: r.saved ? toPaise(r.saved) : 0,
        }));
      }
      if (isLast) body.completeOnboarding = true;

      await api.profile.update(body);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save. Please try again.");
      return false;
    } finally {
      setSaving(false);
    }
  };

  const next = async () => {
    const ok = await saveStep();
    if (!ok) return;
    if (isLast) {
      push("success", "Your financial twin is ready.");
      navigate("/app");
    } else {
      setStepIndex((i) => i + 1);
    }
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-8 lg:grid-cols-[240px_1fr]">
      {/* step rail */}
      <aside className="lg:pt-2">
        <div className="mb-4">
          <p className="text-xs font-medium uppercase tracking-wide text-ink-500">Step {stepIndex + 1} of {STEPS.length}</p>
          <Progress value={progress} className="mt-2" />
        </div>
        <ol className="space-y-1">
          {STEPS.map((s, i) => {
            const state = i < stepIndex ? "done" : i === stepIndex ? "current" : "todo";
            return (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => i < stepIndex && setStepIndex(i)}
                  disabled={i > stepIndex}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition",
                    state === "current" && "bg-surface-2 text-ink-100",
                    state === "done" && "text-ink-300 hover:bg-surface-2",
                    state === "todo" && "text-ink-500",
                  )}
                >
                  <span className={cn(
                    "grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold",
                    state === "done" && "bg-brand-500/15 text-brand-300",
                    state === "current" && "bg-brand-500 text-canvas",
                    state === "todo" && "bg-surface-2 text-ink-500",
                  )}>
                    {state === "done" ? <IconCheck className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className="truncate">{s.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="mt-4 hidden px-3 text-xs text-ink-500 lg:block">
          Everything is optional except what you need for the answers you want. You can correct or delete any of this
          later.
        </p>
      </aside>

      {/* editor */}
      <Card className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-ink-100">{step.title}</h1>
            <p className="mt-1 text-sm text-ink-400">{step.subtitle}</p>
          </div>
          {step.optional && <span className="chip">optional</span>}
        </div>

        {error && <Alert tone="danger" className="mt-5">{error}</Alert>}

        <div className="mt-6">
          {step.key === "income" && (
            <SectionEditor
              title="Why we ask"
              hint="Income is the base for affordability, savings rate and every goal plan."
              onAdd={() => setIncome([...income, { label: "", type: "other", amount: "", frequency: "monthly", variability: "variable" }])}
              addLabel="Add income source"
              empty={income.length === 0}
            >
              {income.map((row, i) => (
                <RowShell key={i} onRemove={() => setIncome(income.filter((_, j) => j !== i))}>
                  <div className="grid gap-3 pr-8 sm:grid-cols-2">
                    <Field label="Label"><Input value={row.label} onChange={(e) => setIncome(patch(income, setIncome, i, { label: e.target.value }))} placeholder="Salary" /></Field>
                    <Field label="Type">
                      <Select value={row.type} onChange={(e) => setIncome(patch(income, setIncome, i, { type: e.target.value }))}>
                        {["salary", "freelance", "business", "rental", "interest", "other"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                      </Select>
                    </Field>
                    <Field label="Amount"><MoneyInput value={row.amount} onChange={(v) => setIncome(patch(income, setIncome, i, { amount: v }))} /></Field>
                    <Field label="Frequency">
                      <Select value={row.frequency} onChange={(e) => setIncome(patch(income, setIncome, i, { frequency: e.target.value }))}>
                        {FREQUENCIES.map(([v, l]) => <option key={v} value={v} className="bg-surface">{l}</option>)}
                      </Select>
                    </Field>
                    <Field label="How steady is it?">
                      <Select value={row.variability} onChange={(e) => setIncome(patch(income, setIncome, i, { variability: e.target.value }))}>
                        {["fixed", "variable", "irregular"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                      </Select>
                    </Field>
                  </div>
                </RowShell>
              ))}
            </SectionEditor>
          )}

          {step.key === "expenses" && (
            <SectionEditor
              title="Why we ask"
              hint="Spending decides what is actually free each month. Mark essentials — they power your emergency-buffer estimate."
              onAdd={() => setExpenses([...expenses, { label: "", category: "", amount: "", frequency: "monthly", essential: false }])}
              addLabel="Add expense"
              empty={expenses.length === 0}
            >
              {expenses.map((row, i) => (
                <RowShell key={i} onRemove={() => setExpenses(expenses.filter((_, j) => j !== i))}>
                  <div className="grid gap-3 pr-8 sm:grid-cols-2">
                    <Field label="Label"><Input value={row.label} onChange={(e) => setExpenses(patch(expenses, setExpenses, i, { label: e.target.value }))} placeholder="Rent" /></Field>
                    <Field label="Category"><Input value={row.category} onChange={(e) => setExpenses(patch(expenses, setExpenses, i, { category: e.target.value }))} placeholder="Housing" /></Field>
                    <Field label="Amount"><MoneyInput value={row.amount} onChange={(v) => setExpenses(patch(expenses, setExpenses, i, { amount: v }))} /></Field>
                    <Field label="Frequency">
                      <Select value={row.frequency} onChange={(e) => setExpenses(patch(expenses, setExpenses, i, { frequency: e.target.value }))}>
                        {FREQUENCIES.map(([v, l]) => <option key={v} value={v} className="bg-surface">{l}</option>)}
                      </Select>
                    </Field>
                    <label className="flex items-center gap-2 text-sm text-ink-300">
                      <input type="checkbox" checked={row.essential} onChange={(e) => setExpenses(patch(expenses, setExpenses, i, { essential: e.target.checked }))} className="h-4 w-4 rounded border-line bg-canvas accent-brand-500" />
                      Essential expense
                    </label>
                  </div>
                </RowShell>
              ))}
            </SectionEditor>
          )}

          {step.key === "accounts" && (
            <SectionEditor
              title="Why we ask"
              hint="Liquid balances tell us what you could pay for today without borrowing."
              onAdd={() => setAccounts([...accounts, { type: "savings", label: "", balance: "" }])}
              addLabel="Add account"
              empty={accounts.length === 0}
            >
              {accounts.map((row, i) => (
                <RowShell key={i} onRemove={() => setAccounts(accounts.filter((_, j) => j !== i))}>
                  <div className="grid gap-3 pr-8 sm:grid-cols-2">
                    <Field label="Type">
                      <Select value={row.type} onChange={(e) => setAccounts(patch(accounts, setAccounts, i, { type: e.target.value }))}>
                        {["savings", "current", "cash", "wallet"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                      </Select>
                    </Field>
                    <Field label="Label"><Input value={row.label} onChange={(e) => setAccounts(patch(accounts, setAccounts, i, { label: e.target.value }))} placeholder="Primary account" /></Field>
                    <Field label="Balance"><MoneyInput value={row.balance} onChange={(v) => setAccounts(patch(accounts, setAccounts, i, { balance: v }))} /></Field>
                  </div>
                </RowShell>
              ))}
            </SectionEditor>
          )}

          {step.key === "assets" && (
            <div className="space-y-6">
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-500">Assets</p>
                <SectionEditor
                  title="Why we ask"
                  hint="Non-cash assets complete your net worth. Valuations are estimates and dated."
                  onAdd={() => setAssets([...assets, { type: "deposit", label: "", value: "", liquidity: "semi_liquid" }])}
                  addLabel="Add asset"
                  empty={assets.length === 0}
                >
                  {assets.map((row, i) => (
                    <RowShell key={i} onRemove={() => setAssets(assets.filter((_, j) => j !== i))}>
                      <div className="grid gap-3 pr-8 sm:grid-cols-2">
                        <Field label="Type">
                          <Select value={row.type} onChange={(e) => setAssets(patch(assets, setAssets, i, { type: e.target.value }))}>
                            {["cash", "deposit", "property", "vehicle", "gold", "other"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                          </Select>
                        </Field>
                        <Field label="Label"><Input value={row.label} onChange={(e) => setAssets(patch(assets, setAssets, i, { label: e.target.value }))} placeholder="Fixed deposit" /></Field>
                        <Field label="Estimated value"><MoneyInput value={row.value} onChange={(v) => setAssets(patch(assets, setAssets, i, { value: v }))} /></Field>
                        <Field label="Liquidity">
                          <Select value={row.liquidity} onChange={(e) => setAssets(patch(assets, setAssets, i, { liquidity: e.target.value }))}>
                            {["liquid", "semi_liquid", "illiquid"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                          </Select>
                        </Field>
                      </div>
                    </RowShell>
                  ))}
                </SectionEditor>
              </div>

              <div className="border-t border-line pt-6">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-500">Investments</p>
                <SectionEditor
                  title="Why we ask"
                  hint="Holdings add to net worth and long-term goal projections."
                  onAdd={() => setInvestments([...investments, { instrument: "", assetClass: "equity", invested: "", current: "" }])}
                  addLabel="Add investment"
                  empty={investments.length === 0}
                >
                  {investments.map((row, i) => (
                    <RowShell key={i} onRemove={() => setInvestments(investments.filter((_, j) => j !== i))}>
                      <div className="grid gap-3 pr-8 sm:grid-cols-2">
                        <Field label="Instrument"><Input value={row.instrument} onChange={(e) => setInvestments(patch(investments, setInvestments, i, { instrument: e.target.value }))} placeholder="Index mutual fund" /></Field>
                        <Field label="Asset class">
                          <Select value={row.assetClass} onChange={(e) => setInvestments(patch(investments, setInvestments, i, { assetClass: e.target.value }))}>
                            {["equity", "debt", "gold", "real_estate", "cash_equivalent", "other"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                          </Select>
                        </Field>
                        <Field label="Invested value"><MoneyInput value={row.invested} onChange={(v) => setInvestments(patch(investments, setInvestments, i, { invested: v }))} /></Field>
                        <Field label="Current value"><MoneyInput value={row.current} onChange={(v) => setInvestments(patch(investments, setInvestments, i, { current: v }))} /></Field>
                      </div>
                    </RowShell>
                  ))}
                </SectionEditor>
              </div>

              <div className="border-t border-line pt-6">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-500">Insurance</p>
                <SectionEditor
                  title="Why we ask"
                  hint="Premiums and cover add context only. We never judge whether cover is adequate without detail."
                  onAdd={() => setInsurance([...insurance, { type: "term_life", premium: "", frequency: "annual", sumInsured: "" }])}
                  addLabel="Add policy"
                  empty={insurance.length === 0}
                >
                  {insurance.map((row, i) => (
                    <RowShell key={i} onRemove={() => setInsurance(insurance.filter((_, j) => j !== i))}>
                      <div className="grid gap-3 pr-8 sm:grid-cols-2">
                        <Field label="Type">
                          <Select value={row.type} onChange={(e) => setInsurance(patch(insurance, setInsurance, i, { type: e.target.value }))}>
                            {["term_life", "health", "vehicle", "other"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                          </Select>
                        </Field>
                        <Field label="Premium"><MoneyInput value={row.premium} onChange={(v) => setInsurance(patch(insurance, setInsurance, i, { premium: v }))} /></Field>
                        <Field label="Frequency">
                          <Select value={row.frequency} onChange={(e) => setInsurance(patch(insurance, setInsurance, i, { frequency: e.target.value }))}>
                            {FREQUENCIES.map(([v, l]) => <option key={v} value={v} className="bg-surface">{l}</option>)}
                          </Select>
                        </Field>
                        <Field label="Sum insured"><MoneyInput value={row.sumInsured} onChange={(v) => setInsurance(patch(insurance, setInsurance, i, { sumInsured: v }))} /></Field>
                      </div>
                    </RowShell>
                  ))}
                </SectionEditor>
              </div>
            </div>
          )}

          {step.key === "liabilities" && (
            <SectionEditor
              title="Why we ask"
              hint="Loan balances, rates and EMIs drive your monthly obligations. If you don't know the EMI, we'll estimate it from the rate and tenure."
              onAdd={() => setLiabilities([...liabilities, { type: "personal_loan", label: "", balance: "", rate: "", emi: "", months: "" }])}
              addLabel="Add debt"
              empty={liabilities.length === 0}
            >
              {liabilities.map((row, i) => (
                <RowShell key={i} onRemove={() => setLiabilities(liabilities.filter((_, j) => j !== i))}>
                  <div className="grid gap-3 pr-8 sm:grid-cols-2">
                    <Field label="Type">
                      <Select value={row.type} onChange={(e) => setLiabilities(patch(liabilities, setLiabilities, i, { type: e.target.value }))}>
                        {["home_loan", "car_loan", "personal_loan", "education_loan", "credit_card", "other"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                      </Select>
                    </Field>
                    <Field label="Label"><Input value={row.label} onChange={(e) => setLiabilities(patch(liabilities, setLiabilities, i, { label: e.target.value }))} placeholder="Personal loan" /></Field>
                    <Field label="Outstanding balance"><MoneyInput value={row.balance} onChange={(v) => setLiabilities(patch(liabilities, setLiabilities, i, { balance: v }))} /></Field>
                    <Field label="Interest rate (% p.a.)"><Input inputMode="decimal" value={row.rate} onChange={(e) => setLiabilities(patch(liabilities, setLiabilities, i, { rate: e.target.value.replace(/[^0-9.]/g, "") }))} placeholder="11" /></Field>
                    <Field label="Monthly EMI" hint="Leave blank to estimate."><MoneyInput value={row.emi} onChange={(v) => setLiabilities(patch(liabilities, setLiabilities, i, { emi: v }))} /></Field>
                    <Field label="Months remaining"><Input inputMode="numeric" value={row.months} onChange={(e) => setLiabilities(patch(liabilities, setLiabilities, i, { months: e.target.value.replace(/[^0-9]/g, "") }))} placeholder="24" /></Field>
                  </div>
                </RowShell>
              ))}
            </SectionEditor>
          )}

          {step.key === "goals" && (
            <SectionEditor
              title="Why we ask"
              hint="Goals turn a balance into a plan — how much to save, by when. This powers your goal-contribution scenarios."
              onAdd={() => setGoals([...goals, { title: "", target: "", targetDate: "", priority: "medium", saved: "" }])}
              addLabel="Add goal"
              empty={goals.length === 0}
            >
              {goals.map((row, i) => (
                <RowShell key={i} onRemove={() => setGoals(goals.filter((_, j) => j !== i))}>
                  <div className="grid gap-3 pr-8 sm:grid-cols-2">
                    <Field label="Goal"><Input value={row.title} onChange={(e) => setGoals(patch(goals, setGoals, i, { title: e.target.value }))} placeholder="Emergency fund" /></Field>
                    <Field label="Target amount"><MoneyInput value={row.target} onChange={(v) => setGoals(patch(goals, setGoals, i, { target: v }))} /></Field>
                    <Field label="Target date"><Input type="date" value={row.targetDate} onChange={(e) => setGoals(patch(goals, setGoals, i, { targetDate: e.target.value }))} /></Field>
                    <Field label="Priority">
                      <Select value={row.priority} onChange={(e) => setGoals(patch(goals, setGoals, i, { priority: e.target.value }))}>
                        {["high", "medium", "low"].map((t) => <option key={t} value={t} className="bg-surface">{t}</option>)}
                      </Select>
                    </Field>
                    <Field label="Already saved"><MoneyInput value={row.saved} onChange={(v) => setGoals(patch(goals, setGoals, i, { saved: v }))} /></Field>
                  </div>
                </RowShell>
              ))}
            </SectionEditor>
          )}

          {step.key === "review" && (
            <div className="space-y-4">
              <Alert tone="success" title="You're ready">
                Here's what we've captured. You can edit any of it at any time from Financial Twin.
              </Alert>
              <div className="grid gap-3 sm:grid-cols-2">
                <ReviewStat label="Income sources" value={String(income.filter((r) => r.amount).length)} />
                <ReviewStat label="Expenses" value={String(expenses.filter((r) => r.amount).length)} />
                <ReviewStat label="Accounts" value={String(accounts.filter((r) => r.balance).length)} />
                <ReviewStat label="Assets & investments" value={String(assets.filter((r) => r.value).length + investments.filter((r) => r.current || r.invested).length)} />
                <ReviewStat label="Debts" value={String(liabilities.filter((r) => r.balance).length)} />
                <ReviewStat label="Goals" value={String(goals.filter((r) => r.target).length)} />
              </div>
              <div className="rounded-xl border border-line bg-canvas/40 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-ink-400">Profile completeness</span>
                  <span className="tnum font-semibold text-ink-100">{completion}%</span>
                </div>
                <Progress value={completion} max={100} className="mt-2" />
                <p className="mt-2 text-xs text-ink-500">
                  {completion >= 80
                    ? "Great — you'll get the most useful answers."
                    : "Add income, expenses, cash and a goal for the most accurate results."}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between gap-3 border-t border-line pt-5">
          <Button variant="ghost" onClick={() => setStepIndex((i) => Math.max(0, i - 1))} disabled={stepIndex === 0}>
            Back
          </Button>
          <div className="flex items-center gap-2">
            {step.optional && !isLast && (
              <Button variant="secondary" onClick={() => setStepIndex((i) => i + 1)}>
                Skip
              </Button>
            )}
            <Button loading={saving} onClick={next}>
              {isLast ? "Finish & open my dashboard" : "Save & continue"}
              {!isLast && <IconArrowRight className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

function ReviewStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-line bg-canvas/40 px-4 py-3">
      <span className="text-sm text-ink-400">{label}</span>
      <span className="tnum text-sm font-semibold text-ink-100">{value}</span>
    </div>
  );
}

/* helper: update one field of one row in a list */
function patch<T extends object, K extends keyof T>(
  list: T[],
  setter: (v: T[]) => void,
  index: number,
  changes: Pick<T, K> | Partial<T>,
): T[] {
  const next = list.map((row, i) => (i === index ? { ...row, ...changes } : row));
  setter(next);
  return next;
}
