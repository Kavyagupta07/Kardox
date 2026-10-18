import { useState } from "react";
import type { DecisionResult, Goal } from "@afi/shared-types";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../state/toast";
import { formatDate, formatINR, toPaise } from "../lib/format";
import { Alert, Badge, Button, Card, EmptyState, Field, Input, MoneyInput, Modal, Progress, Select, SkeletonCard, Spinner } from "../components/ui";
import { ScenarioView } from "../components/ScenarioView";
import { IconPlus, IconSparkles, IconTarget } from "../components/icons";

export default function Goals() {
  const { push } = useToast();
  const profile = useAsync(() => api.profile.get(), []);
  const [addOpen, setAddOpen] = useState(false);
  const [planGoal, setPlanGoal] = useState<string | null>(null);
  const [plan, setPlan] = useState<DecisionResult | null>(null);
  const [planLoading, setPlanLoading] = useState(false);

  const goals = profile.data?.goals ?? [];

  const openPlan = async (goalId: string) => {
    setPlanGoal(goalId);
    setPlan(null);
    setPlanLoading(true);
    try {
      const result = await api.decisions.create({ type: "goal_contribution", params: { goalId } });
      setPlan(result);
    } catch {
      push("error", "Could not build a plan for this goal.");
      setPlanGoal(null);
    } finally {
      setPlanLoading(false);
    }
  };

  const removeGoal = async (goal: Goal) => {
    try {
      const remaining = goals.filter((g) => g.id !== goal.id);
      await api.profile.update({
        goals: remaining.map((g) => ({
          title: g.title,
          targetAmount: g.targetAmount,
          targetDate: g.targetDate,
          priority: g.priority,
          currentSaved: g.currentSaved,
        })),
      });
      push("success", "Goal removed.");
      profile.reload();
    } catch {
      push("error", "Could not remove this goal.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink-100">Goals</h1>
          <p className="mt-1 text-sm text-ink-400">Turn a target into a monthly plan you can act on.</p>
        </div>
        <Button onClick={() => setAddOpen(true)}><IconPlus className="h-4 w-4" /> Add goal</Button>
      </div>

      {profile.loading && (
        <div className="grid gap-4 sm:grid-cols-2">
          <SkeletonCard /> <SkeletonCard />
        </div>
      )}

      {profile.error && <Alert tone="danger" title="Couldn't load goals">{profile.error.message}</Alert>}

      {!profile.loading && goals.length === 0 && (
        <EmptyState
          icon={<IconTarget className="h-6 w-6" />}
          title="No goals yet"
          description="Goals like an emergency fund, a trip or a down payment let us compute what to save each month."
          action={<Button onClick={() => setAddOpen(true)}>Create your first goal</Button>}
        />
      )}

      {goals.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {goals.map((goal) => {
            const pct = goal.targetAmount > 0 ? goal.currentSaved / goal.targetAmount : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentSaved);
            return (
              <Card key={goal.id} className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold text-ink-100">{goal.title}</h3>
                    <p className="mt-0.5 text-xs text-ink-500">Target {formatDate(goal.targetDate)}</p>
                  </div>
                  <Badge tone={goal.priority === "high" ? "warning" : "neutral"}>{goal.priority}</Badge>
                </div>
                <div className="mt-4">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="tnum text-ink-100">{formatINR(goal.currentSaved)}</span>
                    <span className="tnum text-ink-400">of {formatINR(goal.targetAmount)}</span>
                  </div>
                  <Progress value={pct} className="mt-2" />
                  <p className="mt-1.5 text-xs text-ink-500">{Math.round(pct * 100)}% funded · {formatINR(remaining)} to go</p>
                </div>
                <div className="mt-4 flex items-center justify-between gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openPlan(goal.id)}>
                    <IconSparkles className="h-4 w-4" /> Plan it
                  </Button>
                  <button onClick={() => removeGoal(goal)} className="text-xs text-ink-500 hover:text-rose-300">Remove</button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AddGoalModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        existing={goals}
        onSaved={() => {
          setAddOpen(false);
          push("success", "Goal added.");
          profile.reload();
        }}
      />

      <Modal open={planGoal != null} onClose={() => { setPlanGoal(null); setPlan(null); }} title="Goal plan" size="lg">
        {planLoading || !plan ? (
          <div className="grid place-items-center py-12"><Spinner className="h-6 w-6 text-brand-400" /></div>
        ) : (
          <ScenarioView result={plan} />
        )}
      </Modal>
    </div>
  );
}

function AddGoalModal({
  open,
  onClose,
  existing,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  existing: Goal[];
  onSaved: () => void;
}) {
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [priority, setPriority] = useState("medium");
  const [saved, setSaved] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!title.trim() || !target || !targetDate) {
      setError("A goal needs a name, a target amount and a date.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const payload = [
        ...existing.map((g) => ({
          title: g.title, targetAmount: g.targetAmount, targetDate: g.targetDate, priority: g.priority, currentSaved: g.currentSaved,
        })),
        { title: title.trim(), targetAmount: toPaise(target), targetDate, priority, currentSaved: saved ? toPaise(saved) : 0 },
      ];
      await api.profile.update({ goals: payload });
      setTitle(""); setTarget(""); setTargetDate(""); setSaved("");
      onSaved();
    } catch {
      setError("Could not save this goal.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a goal"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={submit}>Save goal</Button>
        </>
      }
    >
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Goal name" className="sm:col-span-2">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Emergency fund" />
        </Field>
        <Field label="Target amount"><MoneyInput value={target} onChange={setTarget} /></Field>
        <Field label="Target date"><Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} /></Field>
        <Field label="Priority">
          <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
            {["high", "medium", "low"].map((p) => <option key={p} value={p} className="bg-surface">{p}</option>)}
          </Select>
        </Field>
        <Field label="Already saved"><MoneyInput value={saved} onChange={setSaved} /></Field>
      </div>
    </Modal>
  );
}
