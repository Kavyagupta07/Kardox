import type { FinancialTwinResponse } from "@afi/shared-types";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Alert, BackBar, Button, Card, Chip, ChipRow, Field, Icon, IconTile, MoneyField, Progress, Screen, T, type IconName } from "@/components/ui";
import { api } from "@/lib/api";
import { toPaise } from "@/lib/format";
import { fonts, useTheme } from "@/theme";

type Row = Record<string, string>;
type Kind = "text" | "money" | "number" | "choice" | "date";
interface FieldDef {
  key: string;
  label: string;
  kind: Kind;
  options?: Array<[string, string]>;
  placeholder?: string;
}
interface SectionDef {
  key: string;
  title: string;
  subtitle: string;
  icon: IconName;
  addLabel: string;
  fields: FieldDef[];
  blank: Row;
  /** Only send this section when at least one row is filled (mirrors the web app, so an empty form never wipes data). */
  skipIfEmpty: boolean;
  isFilled: (r: Row) => boolean;
  toBody: (rows: Row[]) => unknown[];
}

const today = () => new Date().toISOString().slice(0, 10);
const opts = (...v: string[]): Array<[string, string]> => v.map((x) => [x, x.replace(/_/g, " ")]);
const FREQ: Array<[string, string]> = [["monthly", "Monthly"], ["annual", "Yearly"], ["weekly", "Weekly"], ["daily", "Daily"], ["one_time", "One-off"]];

const SECTIONS: SectionDef[] = [
  {
    key: "income", title: "Income", subtitle: "Salary, business, freelance, etc.", icon: "wallet-outline", addLabel: "Add income source", skipIfEmpty: true,
    fields: [
      { key: "label", label: "Label", kind: "text", placeholder: "Salary" },
      { key: "type", label: "Type", kind: "choice", options: opts("salary", "freelance", "business", "rental", "interest", "other") },
      { key: "amount", label: "Amount", kind: "money" },
      { key: "frequency", label: "How often", kind: "choice", options: FREQ },
      { key: "variability", label: "How steady is it?", kind: "choice", options: opts("fixed", "variable", "irregular") },
    ],
    blank: { label: "Salary", type: "salary", amount: "", frequency: "monthly", variability: "fixed" },
    isFilled: (r) => !!r.amount,
    toBody: (rows) => rows.filter((r) => r.amount).map((r) => ({ label: r.label || "Income", type: r.type, amount: toPaise(r.amount!), frequency: r.frequency, variability: r.variability, asOf: today() })),
  },
  {
    key: "expenses", title: "Expenses", subtitle: "Monthly spending, bills, subscriptions", icon: "receipt-outline", addLabel: "Add expense", skipIfEmpty: true,
    fields: [
      { key: "label", label: "Label", kind: "text", placeholder: "Rent" },
      { key: "category", label: "Category", kind: "text", placeholder: "Housing" },
      { key: "amount", label: "Amount", kind: "money" },
      { key: "frequency", label: "How often", kind: "choice", options: FREQ },
      { key: "essential", label: "Essential?", kind: "choice", options: [["yes", "Essential"], ["no", "Optional"]] },
    ],
    blank: { label: "Rent", category: "Housing", amount: "", frequency: "monthly", essential: "yes" },
    isFilled: (r) => !!r.amount,
    toBody: (rows) => rows.filter((r) => r.amount).map((r) => ({ label: r.label || "Expense", category: r.category || "Other", amount: toPaise(r.amount!), frequency: r.frequency, essential: r.essential === "yes", asOf: today() })),
  },
  {
    key: "accounts", title: "Cash & savings", subtitle: "Bank accounts, wallets, cash in hand", icon: "business-outline", addLabel: "Add account", skipIfEmpty: true,
    fields: [
      { key: "type", label: "Type", kind: "choice", options: opts("savings", "current", "cash", "wallet") },
      { key: "label", label: "Label", kind: "text", placeholder: "Primary account" },
      { key: "balance", label: "Balance", kind: "money" },
    ],
    blank: { type: "savings", label: "Primary account", balance: "" },
    isFilled: (r) => !!r.balance,
    toBody: (rows) => rows.filter((r) => r.balance).map((r) => ({ type: r.type, label: r.label || "Account", balance: toPaise(r.balance!), asOf: today() })),
  },
  {
    key: "assets", title: "Assets", subtitle: "Property, gold, vehicles, deposits", icon: "home-outline", addLabel: "Add asset", skipIfEmpty: false,
    fields: [
      { key: "type", label: "Type", kind: "choice", options: opts("cash", "deposit", "property", "vehicle", "gold", "other") },
      { key: "label", label: "Label", kind: "text", placeholder: "Fixed deposit" },
      { key: "value", label: "Estimated value", kind: "money" },
      { key: "liquidity", label: "Liquidity", kind: "choice", options: opts("liquid", "semi_liquid", "illiquid") },
    ],
    blank: { type: "deposit", label: "", value: "", liquidity: "semi_liquid" },
    isFilled: (r) => !!r.value,
    toBody: (rows) => rows.filter((r) => r.value).map((r) => ({ type: r.type, label: r.label || "Asset", estimatedValue: toPaise(r.value!), valuationDate: today(), liquidity: r.liquidity })),
  },
  {
    key: "investments", title: "Investments", subtitle: "Mutual funds, stocks, bonds", icon: "trending-up-outline", addLabel: "Add investment", skipIfEmpty: false,
    fields: [
      { key: "instrument", label: "Instrument", kind: "text", placeholder: "Index mutual fund" },
      { key: "assetClass", label: "Asset class", kind: "choice", options: opts("equity", "debt", "gold", "real_estate", "cash_equivalent", "other") },
      { key: "invested", label: "Invested value", kind: "money" },
      { key: "current", label: "Current value", kind: "money" },
    ],
    blank: { instrument: "", assetClass: "equity", invested: "", current: "" },
    isFilled: (r) => !!(r.current || r.invested),
    toBody: (rows) => rows.filter((r) => r.current || r.invested).map((r) => ({ instrument: r.instrument || "Investment", assetClass: r.assetClass, investedValue: toPaise(r.invested || r.current!), currentValue: toPaise(r.current || r.invested!), valuationDate: today() })),
  },
  {
    key: "liabilities", title: "Liabilities", subtitle: "Loans, credit cards, EMIs", icon: "card-outline", addLabel: "Add debt", skipIfEmpty: false,
    fields: [
      { key: "type", label: "Type", kind: "choice", options: opts("home_loan", "car_loan", "personal_loan", "education_loan", "credit_card", "other") },
      { key: "label", label: "Label", kind: "text", placeholder: "Personal loan" },
      { key: "balance", label: "Outstanding balance", kind: "money" },
      { key: "rate", label: "Interest rate (% p.a.)", kind: "number", placeholder: "11" },
      { key: "emi", label: "Monthly EMI", kind: "money", placeholder: "Leave blank to estimate" },
      { key: "months", label: "Months remaining", kind: "number", placeholder: "24" },
    ],
    blank: { type: "personal_loan", label: "", balance: "", rate: "", emi: "", months: "" },
    isFilled: (r) => !!r.balance,
    toBody: (rows) => rows.filter((r) => r.balance).map((r) => ({ type: r.type, label: r.label || "Loan", balance: toPaise(r.balance!), annualRatePct: Number(r.rate) || 0, emi: r.emi ? toPaise(r.emi) : null, remainingMonths: r.months ? Number(r.months) : null })),
  },
  {
    key: "insurance", title: "Insurance", subtitle: "Health, life, vehicle policies", icon: "shield-checkmark-outline", addLabel: "Add policy", skipIfEmpty: false,
    fields: [
      { key: "type", label: "Type", kind: "choice", options: opts("term_life", "health", "vehicle", "other") },
      { key: "premium", label: "Premium", kind: "money" },
      { key: "frequency", label: "Premium frequency", kind: "choice", options: FREQ },
      { key: "sumInsured", label: "Sum insured", kind: "money" },
    ],
    blank: { type: "term_life", premium: "", frequency: "annual", sumInsured: "" },
    isFilled: (r) => !!r.premium,
    toBody: (rows) => rows.filter((r) => r.premium).map((r) => ({ type: r.type, premium: toPaise(r.premium!), frequency: r.frequency, sumInsured: r.sumInsured ? toPaise(r.sumInsured) : null, renewalDate: null })),
  },
  {
    key: "goals", title: "Goals", subtitle: "Travel, house, retirement, etc.", icon: "flag-outline", addLabel: "Add goal", skipIfEmpty: true,
    fields: [
      { key: "title", label: "Goal", kind: "text", placeholder: "Emergency fund" },
      { key: "target", label: "Target amount", kind: "money" },
      { key: "targetDate", label: "Target date", kind: "date", placeholder: "YYYY-MM-DD" },
      { key: "priority", label: "Priority", kind: "choice", options: opts("high", "medium", "low") },
      { key: "saved", label: "Already saved", kind: "money" },
    ],
    blank: { title: "", target: "", targetDate: "", priority: "medium", saved: "" },
    isFilled: (r) => !!r.target,
    toBody: (rows) => rows.filter((r) => r.target).map((r) => ({ title: r.title || "Goal", targetAmount: toPaise(r.target!), targetDate: r.targetDate || today(), priority: r.priority, currentSaved: r.saved ? toPaise(r.saved) : 0 })),
  },
];

const rs = (paise: number | null | undefined) => (paise ? String(Math.round(paise) / 100) : "");

function fromProfile(p: FinancialTwinResponse): Record<string, Row[]> {
  return {
    income: p.income.map((r) => ({ label: r.label, type: r.type, amount: rs(r.amount), frequency: r.frequency, variability: r.variability })),
    expenses: p.expenses.map((r) => ({ label: r.label, category: r.category, amount: rs(r.amount), frequency: r.frequency, essential: r.essential ? "yes" : "no" })),
    accounts: p.accounts.map((r) => ({ type: r.type, label: r.label, balance: rs(r.balance) })),
    assets: p.assets.map((r) => ({ type: r.type, label: r.label, value: rs(r.estimatedValue), liquidity: r.liquidity })),
    investments: p.investments.map((r) => ({ instrument: r.instrument, assetClass: r.assetClass, invested: rs(r.investedValue), current: rs(r.currentValue) })),
    liabilities: p.liabilities.map((r) => ({ type: r.type, label: r.label, balance: rs(r.balance), rate: r.annualRatePct ? String(r.annualRatePct) : "", emi: rs(r.emi), months: r.remainingMonths != null ? String(r.remainingMonths) : "" })),
    insurance: p.insurance.map((r) => ({ type: r.type, premium: rs(r.premium), frequency: r.frequency, sumInsured: rs(r.sumInsured) })),
    goals: p.goals.map((r) => ({ title: r.title, target: rs(r.targetAmount), targetDate: r.targetDate.slice(0, 10), priority: r.priority, saved: rs(r.currentSaved) })),
  };
}

export default function Onboarding() {
  const { c } = useTheme();
  const [data, setData] = useState<Record<string, Row[]>>({});
  const [active, setActive] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.profile
      .get()
      .then((p) => setData(fromProfile(p)))
      .catch(() => {});
  }, []);

  const section = SECTIONS.find((s) => s.key === active) ?? null;
  const rowsOf = (s: SectionDef): Row[] => data[s.key] ?? [];
  const doneCount = SECTIONS.filter((s) => rowsOf(s).some(s.isFilled)).length;

  const open = (s: SectionDef) => {
    setError(null);
    if (rowsOf(s).length === 0) setData((d) => ({ ...d, [s.key]: [{ ...s.blank }] }));
    setActive(s.key);
  };

  const saveSection = async () => {
    if (!section) return;
    const rows = rowsOf(section);
    const body = section.toBody(rows);
    setSaving(true);
    setError(null);
    try {
      if (!(section.skipIfEmpty && body.length === 0)) await api.profile.update({ [section.key]: body });
      setActive(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const finish = async () => {
    setFinishing(true);
    setError(null);
    try {
      await api.profile.update({ completeOnboarding: true });
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not finish setup.");
    } finally {
      setFinishing(false);
    }
  };

  const setCell = (i: number, key: string, value: string) =>
    setData((d) => ({ ...d, [section!.key]: rowsOf(section!).map((r, j) => (j === i ? { ...r, [key]: value } : r)) }));

  /* ------------------------------------------------------------- editor view */
  if (section) {
    const rows = rowsOf(section);
    return (
      <Screen>
        <View style={{ marginHorizontal: -14 }}><BackBar title={section.title} right={<Pressable onPress={() => setActive(null)}><T color={c.textDim} size={13}>Cancel</T></Pressable>} /></View>
        <T dim size={13}>{section.subtitle}. Everything is optional and you can change it later.</T>
        {error ? <Alert tone="danger">{error}</Alert> : null}
        {rows.map((row, i) => (
          <Card key={i} style={{ gap: 14 }}>
            {section.fields.map((f) =>
              f.kind === "money" ? (
                <MoneyField key={f.key} label={f.label} value={row[f.key] ?? ""} onChange={(v) => setCell(i, f.key, v)} placeholder={f.placeholder} />
              ) : f.kind === "choice" ? (
                <View key={f.key} style={{ gap: 6 }}>
                  <T size={12} weight="medium" dim>{f.label}</T>
                  <ChipRow>{f.options!.map(([v, l]) => <Chip key={v} label={l} active={row[f.key] === v} onPress={() => setCell(i, f.key, v)} />)}</ChipRow>
                </View>
              ) : (
                <Field
                  key={f.key}
                  label={f.label}
                  value={row[f.key] ?? ""}
                  placeholder={f.placeholder}
                  keyboardType={f.kind === "number" ? "decimal-pad" : "default"}
                  autoCapitalize={f.kind === "date" ? "none" : "sentences"}
                  onChangeText={(t) => setCell(i, f.key, f.kind === "number" ? t.replace(/[^0-9.]/g, "") : t)}
                />
              ),
            )}
            <Pressable onPress={() => setData((d) => ({ ...d, [section.key]: rows.filter((_, j) => j !== i) }))} style={{ alignSelf: "flex-start", flexDirection: "row", gap: 6, alignItems: "center" }}>
              <Icon name="trash-outline" size={15} color={c.danger} />
              <T size={12} color={c.danger}>Remove</T>
            </Pressable>
          </Card>
        ))}
        <Button label={section.addLabel} variant="secondary" icon="add" onPress={() => setData((d) => ({ ...d, [section.key]: [...rows, { ...section.blank, label: "" }] }))} />
        <Button label="Save" loading={saving} onPress={saveSection} />
      </Screen>
    );
  }

  /* --------------------------------------------------------------- list view */
  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar right={<T size={12} faint>{doneCount} of {SECTIONS.length} added</T>} /></View>
      <View style={{ gap: 8 }}>
        <Text style={{ fontFamily: fonts.serif, fontSize: 28, color: c.text, lineHeight: 34 }}>Let's understand your financial life</Text>
        <T dim>This helps us build your Financial Twin and give personalised insights. Add as much or as little as you like.</T>
        <Progress value={doneCount / SECTIONS.length} />
      </View>
      {error ? <Alert tone="danger">{error}</Alert> : null}
      <View style={{ gap: 10 }}>
        {SECTIONS.map((s) => {
          const done = rowsOf(s).some(s.isFilled);
          return (
            <Card key={s.key} onPress={() => open(s)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 }}>
              <IconTile icon={s.icon} tint={c.brand} />
              <View style={{ flex: 1 }}>
                <T weight="semi">{s.title}</T>
                <T size={12} dim>{s.subtitle}</T>
              </View>
              {done ? <Icon name="checkmark-circle" size={24} color={c.positive} /> : <Icon name="add-circle-outline" size={24} color={c.textFaint} />}
            </Card>
          );
        })}
      </View>
      <T size={12} faint align="center">Bank and card sync isn't available yet — details are entered manually and stay private to you.</T>
      <Button label="Continue" trailingIcon="arrow-forward" loading={finishing} onPress={finish} />
      <Button label="Skip for now" variant="ghost" onPress={() => router.replace("/")} />
    </Screen>
  );
}
