import { useState } from "react";
import type { Transaction } from "@afi/shared-types";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../state/toast";
import { cn, formatDate, formatINR, toPaise } from "../lib/format";
import { Alert, Button, Card, CardHeader, EmptyState, Field, Input, MoneyInput, Modal, Skeleton, Select } from "../components/ui";
import { IconPlus, IconTrash } from "../components/icons";

const DEFAULT_CATEGORIES = ["Housing", "Food", "Transport", "Utilities", "Lifestyle", "Subscriptions", "Health", "Education", "Income", "Other"];

export default function Transactions() {
  const { push } = useToast();
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const list = useAsync(() => api.transactions.list({ page, pageSize: 15, category: category || undefined }), [page, category]);
  const categories = useAsync(() => api.transactions.categories(), []);

  const cats = Array.from(new Set([...(categories.data?.categories ?? []), ...DEFAULT_CATEGORIES])).sort();

  const mutate = async (fn: () => Promise<unknown>, message: string) => {
    try {
      await fn();
      push("success", message);
      list.reload();
    } catch {
      push("error", "That didn't work. Please try again.");
    }
  };

  const onCategoryChange = async (txn: Transaction, next: string) => {
    setBusyId(txn.id);
    await mutate(() => api.transactions.update(txn.id, { category: next }), "Category updated.");
    setBusyId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink-100">Transactions</h1>
          <p className="mt-1 text-sm text-ink-400">Review and correct your spending records.</p>
        </div>
        <div className="flex gap-2">
          <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="w-40">
            <option value="" className="bg-surface">All categories</option>
            {cats.map((c) => <option key={c} value={c} className="bg-surface">{c}</option>)}
          </Select>
          <Button onClick={() => setAddOpen(true)}><IconPlus className="h-4 w-4" /> Add</Button>
        </div>
      </div>

      {list.error && <Alert tone="danger" title="Couldn't load transactions">{list.error.message}</Alert>}

      <Card>
        <CardHeader title="Recent activity" subtitle={list.data ? `${list.data.total} records` : undefined} />
        <div className="p-2 sm:p-3">
          {list.loading ? (
            <div className="space-y-2 p-3">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : !list.data || list.data.items.length === 0 ? (
            <div className="p-4">
              <EmptyState title="No transactions" description="Add your first expense or income entry to see it here." action={<Button size="sm" onClick={() => setAddOpen(true)}>Add transaction</Button>} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wide text-ink-500">
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Description</th>
                    <th className="px-3 py-2 font-medium">Category</th>
                    <th className="px-3 py-2 text-right font-medium">Amount</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {list.data.items.map((t) => (
                    <tr key={t.id} className="table-row text-sm">
                      <td className="whitespace-nowrap px-3 py-3 text-ink-400">{formatDate(t.occurredAt)}</td>
                      <td className="px-3 py-3">
                        <span className="text-ink-100">{t.description}</span>
                        {t.reviewStatus === "corrected" && <span className="ml-2 text-[10px] uppercase text-brand-300">corrected</span>}
                        {t.source === "seed" && <span className="ml-2 text-[10px] uppercase text-ink-500">sample</span>}
                      </td>
                      <td className="px-3 py-3">
                        <Select
                          value={t.category}
                          disabled={busyId === t.id}
                          onChange={(e) => onCategoryChange(t, e.target.value)}
                          className="h-9 w-36 py-0 text-xs"
                        >
                          {cats.map((c) => <option key={c} value={c} className="bg-surface">{c}</option>)}
                        </Select>
                      </td>
                      <td className={cn("tnum whitespace-nowrap px-3 py-3 text-right font-medium", t.direction === "credit" ? "text-brand-300" : "text-ink-100")}>
                        {t.direction === "credit" ? "+" : "−"}{formatINR(t.amountMinor)}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <button
                          onClick={() => mutate(() => api.transactions.remove(t.id), "Transaction removed.")}
                          className="rounded-lg p-1.5 text-ink-500 transition hover:bg-surface-2 hover:text-rose-300"
                          aria-label="Delete"
                        >
                          <IconTrash className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {list.data && list.data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
            <span className="text-ink-500">Page {list.data.page} of {list.data.totalPages}</span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="secondary" size="sm" disabled={page >= list.data.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </Card>

      <AddTransactionModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        categories={cats}
        onSaved={() => {
          setAddOpen(false);
          push("success", "Transaction added.");
          list.reload();
        }}
      />
    </div>
  );
}

function AddTransactionModal({
  open,
  onClose,
  categories,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  categories: string[];
  onSaved: () => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(categories[0] ?? "Other");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!description.trim() || !amount) {
      setError("Add a description and an amount.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.transactions.create({ occurredAt: date, description: description.trim(), amountMinor: toPaise(amount), direction: category === "Income" ? "credit" : "debit", currency: "INR", category });
      setDescription("");
      setAmount("");
      onSaved();
    } catch {
      setError("Could not save this transaction.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add transaction"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={submit}>Save transaction</Button>
        </>
      }
    >
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Amount"><MoneyInput value={amount} onChange={setAmount} /></Field>
        <Field label="Description" className="sm:col-span-2">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="e.g. Groceries at BigBasket" />
        </Field>
        <Field label="Category" className="sm:col-span-2">
          <Select value={category} onChange={(e) => setCategory(e.target.value)}>
            {categories.map((c) => <option key={c} value={c} className="bg-surface">{c}</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}
