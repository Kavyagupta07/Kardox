import type { Transaction } from "@afi/shared-types";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Alert as RNAlert, Pressable, ScrollView, TextInput, View } from "react-native";
import { QuickAdd } from "@/components/QuickAdd";
import { Alert, AppBar, Badge, Button, Card, Chip, ChipRow, EmptyState, ErrorState, Icon, PageTitle, Screen, Skeleton, T } from "@/components/ui";
import { api, type TransactionsPage } from "@/lib/api";
import { formatINR, formatShortDate, monthLabel } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { fonts, useTheme } from "@/theme";

type Filter = "All" | "Spent" | "Received" | "Saved" | "One-offs" | "Review";
const FILTERS: Filter[] = ["All", "Spent", "Received", "Saved", "One-offs", "Review"];

const isSaving = (t: Transaction) => t.direction === "debit" && t.category.toLowerCase() === "savings";
const isTransfer = (t: Transaction) => t.category.toLowerCase() === "transfer";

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
  const [notice, setNotice] = useState<string | null>(null);

  const first = useAsync<TransactionsPage>(async () => {
    const res = await api.transactions.list({ page: 1, pageSize: 100 });
    setExtra([]);
    setPage(1);
    setTotalPages(res.totalPages);
    return res;
  }, []);

  const all = useMemo(() => [...(first.data?.items ?? []), ...extra], [first.data, extra]);
  const months = useMemo(() => [...new Set(all.map((t) => monthLabel(t.occurredAt)))], [all]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all.filter((t) => {
      if (month && monthLabel(t.occurredAt) !== month) return false;
      if (filter === "Spent" && !(t.direction === "debit" && !isSaving(t) && !isTransfer(t))) return false;
      if (filter === "Received" && !(t.direction === "credit" && !isTransfer(t))) return false;
      if (filter === "Saved" && !isSaving(t)) return false;
      if (filter === "One-offs" && !t.tag) return false;
      if (filter === "Review" && t.reviewStatus !== "needs_review") return false;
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

  const openActions = (t: Transaction) =>
    RNAlert.alert(t.description, `${t.direction === "credit" ? "+" : "−"}${formatINR(t.amountMinor)} · ${formatShortDate(t.occurredAt)}${t.source === "csv" ? " · imported" : ""}`, [
      ...(t.reviewStatus === "needs_review"
        ? [{ text: "Not a duplicate", onPress: () => void markReviewed(t) }]
        : []),
      ...(t.direction === "debit" && !isSaving(t)
        ? [{ text: t.tag ? "Mark as everyday" : "Mark as one-off", onPress: () => void retag(t) }]
        : []),
      { text: "Delete", style: "destructive" as const, onPress: () => void remove(t) },
      { text: "Cancel", style: "cancel" as const },
    ]);

  const markReviewed = async (t: Transaction) => {
    try {
      await api.transactions.update(t.id, { reviewStatus: "confirmed" });
      first.reload();
    } catch {
      setNotice("Could not update the transaction.");
    }
  };

  const retag = async (t: Transaction) => {
    try {
      await api.transactions.update(t.id, { tag: t.tag ? null : "other" });
      first.reload();
    } catch {
      setNotice("Could not update the transaction.");
    }
  };

  const remove = async (t: Transaction) => {
    try {
      await api.transactions.remove(t.id);
      setNotice(`Deleted ${t.description}.`);
      first.reload();
    } catch {
      setNotice("Could not delete the transaction.");
    }
  };

  const tileColor = (name: string) => c.chart[[...name].reduce((a, ch) => a + ch.charCodeAt(0), 0) % c.chart.length]!;

  return (
    <Screen onRefresh={first.reload} refreshing={first.loading && !!first.data}>
      <AppBar />
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 8 }}>
        <View style={{ flex: 1 }}><PageTitle title="Transactions" subtitle="Credits, debits and savings." /></View>
        <Pressable onPress={() => router.push("/import")} accessibilityLabel="Import a statement" style={{ borderColor: c.border, borderWidth: 1, borderRadius: 999, padding: 9 }}>
          <Icon name="cloud-upload-outline" size={18} color={c.brand} />
        </Pressable>
        <Pressable onPress={() => setAddOpen(true)} style={{ backgroundColor: c.brand, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 9, flexDirection: "row", gap: 6, alignItems: "center" }}>
          <Icon name="add" size={16} color="#fff" />
          <T size={13} weight="semi" color="#fff">Add</T>
        </Pressable>
      </View>

      {notice ? <Alert tone="info">{notice}</Alert> : null}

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
        <>
          <EmptyState icon="swap-vertical-outline" title="No transactions" hint={all.length ? "Nothing matches these filters." : "Add your first entry, or import a CSV statement."} />
          {all.length === 0 && <Button label="Import a statement" variant="secondary" icon="cloud-upload-outline" onPress={() => router.push("/import")} />}
        </>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {list.map((t, i) => (
            <Pressable
              key={t.id}
              onPress={() => openActions(t)}
              accessibilityRole="button"
              accessibilityHint="Opens actions for this transaction"
              style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border, opacity: pressed ? 0.6 : 1 })}
            >
              <View style={{ width: 38, height: 38, borderRadius: 11, backgroundColor: tileColor(t.description) + "26", alignItems: "center", justifyContent: "center" }}>
                <T weight="semi" color={tileColor(t.description)}>{t.description.charAt(0).toUpperCase()}</T>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <T size={14} weight="medium" numberOfLines={1}>{t.description}</T>
                <View style={{ flexDirection: "row", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <T size={11} faint>{formatShortDate(t.occurredAt)} · {t.category}</T>
                  {t.tag ? <Badge tone="warning">{t.tag}</Badge> : null}
                  {t.source === "csv" ? <Badge>CSV</Badge> : null}
                  {t.reviewStatus === "needs_review" ? <Badge tone="danger">possible duplicate</Badge> : null}
                </View>
              </View>
              <T size={14} weight="semi" color={t.direction === "credit" ? c.positive : isSaving(t) ? c.brand : c.text}>
                {t.direction === "credit" ? "+" : "−"}{formatINR(t.amountMinor)}
              </T>
            </Pressable>
          ))}
        </Card>
      )}

      {page < totalPages && <Button label="Load older transactions" variant="secondary" loading={loadingMore} onPress={loadMore} />}

      <QuickAdd
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={(t) => {
          setAddOpen(false);
          setNotice(`Added ${t.description} · ${formatINR(t.amountMinor)}.`);
          first.reload();
        }}
      />
    </Screen>
  );
}
