import { useState } from "react";
import { api, getToken } from "../lib/api";
import { useAsync } from "../lib/useAsync";
import { useAuth } from "../state/auth";
import { useToast } from "../state/toast";
import { formatDate } from "../lib/format";
import { Alert, Badge, Button, Card, CardHeader, Field, Input, Modal, Select, SkeletonCard } from "../components/ui";
import { IconDownload, IconShield, IconTrash } from "../components/icons";

export default function Privacy() {
  const { user, refresh } = useAuth();
  const { push } = useToast();
  const consents = useAsync(() => api.privacy.consents(), []);

  const [displayName, setDisplayName] = useState(user?.preferences?.displayName ?? "");
  const [tone, setTone] = useState(user?.preferences?.tone ?? "neutral");
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const savePrefs = async () => {
    setSavingPrefs(true);
    try {
      await api.me.updatePreferences({ displayName, tone: tone as "neutral" | "direct" | "playful" });
      await refresh();
      push("success", "Preferences saved.");
    } catch {
      push("error", "Could not save preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const res = await fetch(api.privacy.exportUrl(), {
        headers: { authorization: `Bearer ${getToken() ?? ""}` },
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "kardox-export.json";
      a.click();
      URL.revokeObjectURL(url);
      push("success", "Your data export has been downloaded.");
    } catch {
      push("error", "Export failed. Please try again.");
    } finally {
      setExporting(false);
    }
  };

  const requestDeletion = async () => {
    setDeleteLoading(true);
    try {
      const res = await api.privacy.deletionRequest();
      push("info", res.message);
      setDeleteOpen(false);
    } catch {
      push("error", "Could not record the request.");
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-ink-100">Profile & Privacy</h1>
        <p className="mt-1 text-sm text-ink-400">Your data, your controls. Everything here is a product feature, not an afterthought.</p>
      </div>

      <Card>
        <CardHeader icon={<IconShield className="h-4 w-4" />} title="Your workspace" subtitle={user?.email} />
        <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <Field label="Display name"><Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} /></Field>
          <Field label="Communication tone" hint="Roast-style tones are opt-in and never shame you about debt or hardship.">
            <Select value={tone} onChange={(e) => setTone(e.target.value as typeof tone)}>
              <option value="neutral" className="bg-surface">Neutral</option>
              <option value="direct" className="bg-surface">Direct</option>
              <option value="playful" className="bg-surface">Playful</option>
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Button loading={savingPrefs} onClick={savePrefs}>Save preferences</Button>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          icon={<IconShield className="h-4 w-4" />}
          title="Consent records"
          subtitle="What you've agreed to, and when"
        />
        <div className="p-5 sm:p-6">
          {consents.loading ? (
            <SkeletonCard lines={2} />
          ) : (
            <ul className="space-y-3">
              {(consents.data?.consents ?? []).map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas/40 px-4 py-3">
                  <div>
                    <p className="text-sm text-ink-100">{c.purpose.replace(/_/g, " ")}</p>
                    <p className="text-xs text-ink-500">Granted {formatDate(c.grantedAt)}</p>
                  </div>
                  {c.revokedAt ? (
                    <Badge tone="danger">revoked</Badge>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        try {
                          await api.privacy.revoke(c.id);
                          push("success", "Consent revoked.");
                          consents.reload();
                        } catch {
                          push("error", "Could not revoke consent.");
                        }
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </li>
              ))}
              {(consents.data?.consents.length ?? 0) === 0 && <p className="text-sm text-ink-500">No consent records.</p>}
            </ul>
          )}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-ink-100">Export your data</h3>
          <p className="mt-1.5 text-sm text-ink-400">Download everything Kardox holds about you as JSON.</p>
          <Button variant="secondary" className="mt-4" loading={exporting} onClick={exportData}>
            <IconDownload className="h-4 w-4" /> Download export
          </Button>
        </Card>
        <Card className="border-rose-500/20 p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-ink-100">Delete your data</h3>
          <p className="mt-1.5 text-sm text-ink-400">Request erasure of your financial data. In production this is verified and completed with confirmation.</p>
          <Button variant="danger" className="mt-4" onClick={() => setDeleteOpen(true)}>
            <IconTrash className="h-4 w-4" /> Request deletion
          </Button>
        </Card>
      </div>

      <Alert tone="info" title="Security posture (Phase 1)">
        Sessions are opaque, hashed server-side, and expire. We never store bank or broker passwords and never promise
        end-to-end encryption unless the architecture truly supports it. This prototype stores data in a local JSON file
        — production uses PostgreSQL with encryption at rest and least-privilege access.
      </Alert>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Request data deletion?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={deleteLoading} onClick={requestDeletion}>Yes, record request</Button>
          </>
        }
      >
        <p className="text-sm text-ink-300">
          This records a deletion request against your account. In this prototype it is logged and queued rather than
          executed immediately, so you can see the flow. A production system would verify your identity, honour any
          legal retention duties, then erase or anonymise your data and confirm.
        </p>
      </Modal>
    </div>
  );
}
