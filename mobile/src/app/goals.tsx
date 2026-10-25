import type { DecisionResult, Goal } from "@afi/shared-types";
import { useState } from "react";
import { Alert as RNAlert, Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScenarioView } from "@/components/ScenarioView";
import { Alert, BackBar, Badge, Button, Card, Chip, ChipRow, EmptyState, ErrorState, Field, Icon, MoneyField, Progress, Screen, Skeleton, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate, formatINR, toPaise } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { useTheme } from "@/theme";

const toPayload = (g: Goal) => ({ title: g.title, targetAmount: g.targetAmount, targetDate: g.targetDate, priority: g.priority, currentSaved: g.currentSaved });

export default function Goals() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const profile = useAsync(() => api.profile.get(), []);
  const goals = profile.data?.goals ?? [];
  const [addOpen, setAddOpen] = useState(false);
  const [plan, setPlan] = useState<DecisionResult | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [planLoading, setPlanLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const openPlan = async (id: string) => {
    setPlan(null);
    setPlanOpen(true);
    setPlanLoading(true);
    try {
      setPlan(await api.decisions.create({ type: "goal_contribution", params: { goalId: id } }));
    } catch {
      setPlanOpen(false);
      setMsg("Could not build a plan for this goal.");
    } finally {
      setPlanLoading(false);
    }
  };

  const remove = (g: Goal) =>
    RNAlert.alert("Remove goal?", `"${g.title}" will be deleted.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await api.profile.update({ goals: goals.filter((x) => x.id !== g.id).map(toPayload) });
            profile.reload();
          } catch {
            setMsg("Could not remove this goal.");
          }
        },
      },
    ]);

  return (
    <Screen onRefresh={profile.reload} refreshing={profile.loading && !!profile.data}>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Goals" right={<Button size="sm" label="Add" icon="add" onPress={() => setAddOpen(true)} />} /></View>
      <T dim>Turn a target into a monthly plan you can act on.</T>
      {msg ? <Alert tone="danger">{msg}</Alert> : null}
      {profile.loading && !profile.data ? (
        <Skeleton height={140} />
      ) : profile.error ? (
        <ErrorState error={profile.error} onRetry={profile.reload} />
      ) : goals.length === 0 ? (
        <EmptyState icon="flag-outline" title="No goals yet" hint="An emergency fund, a trip or a down payment — add one to see what to save each month." />
      ) : (
        goals.map((g) => {
          const pct = g.targetAmount > 0 ? g.currentSaved / g.targetAmount : 0;
          return (
            <Card key={g.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <View style={{ flex: 1 }}>
                  <T weight="semi" size={15} numberOfLines={1}>{g.title}</T>
                  <T size={12} faint>Target {formatDate(g.targetDate)}</T>
                </View>
                <Badge tone={g.priority === "high" ? "warning" : "neutral"}>{g.priority}</Badge>
              </View>
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <T weight="semi">{formatINR(g.currentSaved)}</T>
                <T dim size={13}>of {formatINR(g.targetAmount)}</T>
              </View>
              <Progress value={pct} />
              <T size={12} faint>{Math.round(pct * 100)}% funded · {formatINR(Math.max(0, g.targetAmount - g.currentSaved))} to go</T>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <Button size="sm" variant="secondary" icon="sparkles-outline" label="Plan it" onPress={() => openPlan(g.id)} />
                <Pressable onPress={() => remove(g)} hitSlop={8}><T size={12} color={c.danger}>Remove</T></Pressable>
              </View>
            </Card>
          );
        })
      )}

      <AddGoal open={addOpen} existing={goals} onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); profile.reload(); }} />

      <Modal visible={planOpen} animationType="slide" onRequestClose={() => setPlanOpen(false)}>
        <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }}>
          <BackBar title="Goal plan" right={<Pressable onPress={() => setPlanOpen(false)} hitSlop={10}><Icon name="close" size={22} /></Pressable>} />
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 20 }}>
            {planLoading || !plan ? <Skeleton height={200} /> : <ScenarioView result={plan} />}
          </ScrollView>
        </View>
      </Modal>
    </Screen>
  );
}

function AddGoal({ open, existing, onClose, onSaved }: { open: boolean; existing: Goal[]; onClose: () => void; onSaved: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [date, setDate] = useState("");
  const [saved, setSaved] = useState("");
  const [priority, setPriority] = useState("medium");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!title.trim() || !target || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("A goal needs a name, a target amount and a date (YYYY-MM-DD).");
    setBusy(true);
    setError(null);
    try {
      await api.profile.update({ goals: [...existing.map(toPayload), { title: title.trim(), targetAmount: toPaise(target), targetDate: date, priority, currentSaved: saved ? toPaise(saved) : 0 }] });
      setTitle(""); setTarget(""); setDate(""); setSaved("");
      onSaved();
    } catch {
      setError("Could not save this goal.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#0008" }}>
        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: insets.bottom + 20, maxHeight: "92%" }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
            <T serif size={22}>Add a goal</T>
            <Pressable onPress={onClose} hitSlop={10}><Icon name="close" size={22} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <Field label="Goal name" value={title} onChangeText={setTitle} placeholder="Goa trip" />
            <MoneyField label="Target amount" value={target} onChange={setTarget} />
            <Field label="Target date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" />
            <MoneyField label="Already saved" value={saved} onChange={setSaved} />
            <ChipRow>{["high", "medium", "low"].map((p) => <Chip key={p} label={p} active={priority === p} onPress={() => setPriority(p)} />)}</ChipRow>
            <Button label="Save goal" loading={busy} onPress={save} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
