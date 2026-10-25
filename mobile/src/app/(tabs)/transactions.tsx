import type { Transaction } from "@afi/shared-types";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Alert, AppBar, Button, Card, Chip, ChipRow, EmptyState, ErrorState, Field, Icon, MoneyField, PageTitle, Screen, Skeleton, T } from "@/components/ui";
import { api, type TransactionsPage } from "@/lib/api";
import { formatINR, formatShortDate, monthLabel, toPaise } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { fonts, useTheme } from "@/theme";

type Filter = "All" | "Expenses" | "Income" | "Transfers";
const FILTERS: Filter[] = ["All", "Expenses", "Income", "Transfers"];
const CATEGORIES = ["Food", "Shopping", "Transport", "Housing", "Utilities", "Lifestyle", "Subscriptions", "Health", "Education", "Income", "Other"];

const isTransfer = (t: Transaction) => /transfer/i.test(t.category);

export default function Transactions() {
  const { c } = useTheme();
  const [extra, setExtra] = useState<Transaction[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [filter, setFilter] = useState<Filter>("All");
  const [month, setMonth] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);

  const first = useAsync<TransactionsPage>(async () => {
    const res = await api.transactions.list({ page: 1, pageSize: 100 });
    setExtra([]);
    setPage(1);
    setTotalPages(res.totalPages);
    return res;
  }, []);

  const all = useMemo(() => [...(first.data?.items ?? []), ...extra], [first.data, extra]);
  const months = useMemo(() => [...new Set(all.map((t) => monthLabel(t.date)))], [all]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((t) => {
      if (month && monthLabel(t.date) !== month) return false;
      if (filter === "Expenses" && !(t.amount < 0 && !isTransfer(t))) return false;
      if (filter === "Income" && !(t.amount > 0 && !isTransfer(t))) return false;
      if (filter === "Transfers" && !isTransfer(t)) return false;
      if (q && !`${t.description} ${t.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [all, filter, month, query]);

  const loadMore = async () => {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    try {
      const res = await api.transactions.list({ page: page + 1, pageSize: 100 });
      setExtra((e) => [...e, ...res.items]);
      setPage(res.page);
      setTotalPages(res.totalPages);
    } catch {
      /* leave the button available to retry */
    } finally {
      setLoadingMore(false);
    }
  };

  const tileColor = (name: string) => c.chart[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % c.chart.length]!;

  return (
    <Screen onRefresh={first.reload} refreshing={first.loading && !!first.data}>
      <AppBar />
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <View style={{ flex: 1 }}><PageTitle title="Transactions" subtitle="All your financial activity in one place." /></View>
        <Pressable onPress={() => setAddOpen(true)} style={{ backgroundColor: c.brand, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Icon name="add" size={16} color="#fff" />
          <T size={13} weight="semi" color="#fff">Add</T>
        </Pressable>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.surface, borderRadius: 12, borderWidth: 1, borderColor: c.border, paddingHorizontal: 12 }}>
        <Icon name="search-outline" size={18} color={c.textFaint} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Search transactions…" placeholderTextColor={c.textFaint} style={{ flex: 1, paddingVertical: 12, fontFamily: fonts.sans, fontSize: 14, color: c.text }} />
        {query ? <Pressable onPress={() => setQuery("")}><Icon name="close-circle" size={18} color={c.textFaint} /></Pressable> : null}
      </View>

      <ChipRow>{FILTERS.map((f) => <Chip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} />)}</ChipRow>

      {months.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label="All time" active={month === null} onPress={() => setMonth(null)} icon="calendar-outline" />
          {months.map((m) => <Chip key={m} label={m} active={month === m} onPress={() => setMonth(m)} />)}
        </ScrollView>
      )}

      {first.loading && !first.data ? (
        <View style={{ gap: 10 }}>{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} height={52} />)}</View>
      ) : first.error ? (
        <ErrorState error={first.error} onRetry={first.reload} />
      ) : list.length === 0 ? (
        <EmptyState icon="swap-vertical-outline" title="No transactions" hint={all.length ? "Nothing matches these filters." : "Add your first expense or income entry."} />
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {list.map((t, i) => (
            <View key={t.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: tileColor(t.description) + "26", alignItems: "center", justifyContent: "center" }}>
                <T weight="semi" color={tileColor(t.description)}>{t.description.charAt(0).toUpperCase()}</T>
              </View>
              <View style={{ flex: 1 }}>
                <T size={14} weight="medium" numberOfLines={1}>{t.description}</T>
                <T size={11} faint>{formatShortDate(t.date)} · {t.category}</T>
              </View>
              <T size={14} weight="semi" color={t.amount > 0 ? c.positive : c.text}>{formatINR(t.amount, { sign: true })}</T>
            </View>
          ))}
        </Card>
      )}

      {page < totalPages && <Button label="Load older transactions" variant="secondary" loading={loadingMore} onPress={loadMore} />}

      <AddTransaction open={addOpen} onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); first.reload(); }} />
    </Screen>
  );
}

function AddTransaction({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [desc, setDesc] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Food");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!desc.trim() || !amount) return setError("Add a description and an amount.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError("Use the date format YYYY-MM-DD.");
    setBusy(true);
    setError(null);
    try {
      const paise = toPaise(amount);
      await api.transactions.create({ date, description: desc.trim(), amount: kind === "expense" ? -paise : paise, currency: "INR", category: kind === "income" ? "Income" : category });
      setDesc("");
      setAmount("");
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#0008" }}>
        <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: insets.bottom + 20, gap: 14, maxHeight: "90%" }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <T serif size={22}>Add transaction</T>
            <Pressable onPress={onClose} hitSlop={10}><Icon name="close" size={22} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 14 }} keyboardShouldPersistTaps="handled">
            {error ? <Alert tone="danger">{error}</Alert> : null}
            <ChipRow>
              <Chip label="Expense" active={kind === "expense"} onPress={() => setKind("expense")} />
              <Chip label="Income" active={kind === "income"} onPress={() => setKind("income")} />
            </ChipRow>
            <Field label="Description" value={desc} onChangeText={setDesc} placeholder="Zomato" />
            <MoneyField label="Amount" value={amount} onChange={setAmount} />
            <Field label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" />
            {kind === "expense" && (
              <View style={{ gap: 6 }}>
                <T size={12} weight="medium" dim>Category</T>
                <ChipRow>{CATEGORIES.filter((x) => x !== "Income").map((x) => <Chip key={x} label={x} active={category === x} onPress={() => setCategory(x)} />)}</ChipRow>
              </View>
            )}
            <Button label="Save" loading={busy} onPress={save} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
