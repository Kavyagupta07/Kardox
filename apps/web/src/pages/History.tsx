import { useState } from "react";
import type { DecisionResult } from "@afi/shared-types";
import { api } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../state/toast";
import { formatDateTime } from "../lib/format";
import { Alert, Badge, Button, Card, EmptyState, Modal, Skeleton, Spinner } from "../components/ui";
import { ScenarioView } from "../components/ScenarioView";
import { IconHistory, IconRefresh } from "../components/icons";

const TYPE_LABELS: Record<string, string> = {
  affordability: "Affordability",
  cash_vs_loan: "Cash vs loan",
  buy_now_vs_wait: "Buy now vs wait",
  goal_contribution: "Goal plan",
  expense_change: "Expense change",
};

export default function History() {
  const { push } = useToast();
  const list = useAsync(() => api.decisions.list(), []);
  const [open, setOpen] = useState<DecisionResult | null>(null);
  const [recalculating, setRecalculating] = useState(false);

  const recalc = async () => {
    if (!open) return;
    setRecalculating(true);
    try {
      const fresh = await api.decisions.recalculate(open.decisionId);
      setOpen(fresh);
      push("success", "Recomputed with your latest data.");
    } catch {
      push("error", "Could not recalculate.");
    } finally {
      setRecalculating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink-100">History</h1>
        <p className="mt-1 text-sm text-ink-400">Every analysis, with the snapshot and formula version behind it.</p>
      </div>

      {list.error && <Alert tone="danger" title="Couldn't load history">{list.error.message}</Alert>}

      {list.loading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-2xl" />)}
        </div>
      )}

      {!list.loading && (list.data?.decisions.length ?? 0) === 0 && (
        <EmptyState
          icon={<IconHistory className="h-6 w-6" />}
          title="No analyses yet"
          description="Run a scenario from Analyse or Ask AI and it will be saved here."
        />
      )}

      {!list.loading && (list.data?.decisions.length ?? 0) > 0 && (
        <div className="space-y-3">
          {list.data!.decisions.map((d) => (
            <Card key={d.decisionId} className="p-4 transition hover:border-brand-500/25">
              <button className="flex w-full items-start justify-between gap-4 text-left" onClick={() => setOpen(d)}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{TYPE_LABELS[d.type] ?? d.type}</Badge>
                    <span className="text-xs text-ink-500">{formatDateTime(d.generatedAt)}</span>
                  </div>
                  <p className="mt-1.5 truncate text-sm font-medium text-ink-100">{d.question}</p>
                  <p className="mt-0.5 text-xs text-ink-500">
                    {d.scenarios.length} scenario{d.scenarios.length > 1 ? "s" : ""} · snapshot v{d.dataSnapshotId.split("v").pop()} · data quality {d.dataQuality.completeness}
                  </p>
                </div>
                <span className="shrink-0 text-xs font-medium text-brand-300">View</span>
              </button>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={open != null}
        onClose={() => setOpen(null)}
        title={open ? `${TYPE_LABELS[open.type] ?? open.type}` : ""}
        size="lg"
        footer={
          <Button variant="secondary" loading={recalculating} onClick={recalc}>
            <IconRefresh className="h-4 w-4" /> Recalculate with latest data
          </Button>
        }
      >
        {open ? (
          recalculating ? (
            <div className="grid place-items-center py-12"><Spinner className="h-6 w-6 text-brand-400" /></div>
          ) : (
            <ScenarioView result={open} />
          )
        ) : null}
      </Modal>
    </div>
  );
}
