import { useState } from "react";
import { Alert as RNAlert, Share, View } from "react-native";
import { Alert, BackBar, Badge, Button, Card, EmptyState, Screen, Skeleton, T } from "@/components/ui";
import { api, BASE, getToken } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

export default function Privacy() {
  const consents = useAsync(() => api.privacy.consents(), []);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [exporting, setExporting] = useState(false);

  const revoke = async (id: string) => {
    try {
      await api.privacy.revoke(id);
      consents.reload();
    } catch {
      setMsg({ ok: false, text: "Could not revoke consent." });
    }
  };

  const exportData = async () => {
    setExporting(true);
    setMsg(null);
    try {
      const res = await fetch(`${BASE}/privacy/export`, { headers: { authorization: `Bearer ${getToken() ?? ""}` } });
      if (!res.ok) throw new Error();
      await Share.share({ message: await res.text(), title: "Kayvyas data export" });
    } catch {
      setMsg({ ok: false, text: "Export failed. Please try again." });
    } finally {
      setExporting(false);
    }
  };

  const requestDeletion = () =>
    RNAlert.alert("Request data deletion?", "This records a deletion request for your account. It is queued and confirmed rather than executed instantly.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Record request",
        style: "destructive",
        onPress: async () => {
          try {
            const r = await api.privacy.deletionRequest();
            setMsg({ ok: true, text: r.message });
          } catch {
            setMsg({ ok: false, text: "Could not record the request." });
          }
        },
      },
    ]);

  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Security & Privacy" /></View>
      <T dim>Control what you've agreed to and what we hold about you.</T>
      {msg ? <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert> : null}

      <T weight="semi">Consent records</T>
      {consents.loading && !consents.data ? (
        <Skeleton height={70} />
      ) : (consents.data?.consents.length ?? 0) === 0 ? (
        <EmptyState icon="document-text-outline" title="No consent records" />
      ) : (
        consents.data!.consents.map((c) => (
          <Card key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T size={14} weight="medium">{c.purpose.replace(/_/g, " ")}</T>
              <T size={11} faint>Granted {formatDate(c.grantedAt)}</T>
            </View>
            {c.revokedAt ? <Badge tone="danger">revoked</Badge> : <Button size="sm" variant="ghost" label="Revoke" onPress={() => revoke(c.id)} />}
          </Card>
        ))
      )}

      <Card style={{ gap: 8 }}>
        <T weight="semi">Export your data</T>
        <T size={13} dim>Share everything Kayvyas holds about you as JSON.</T>
        <Button label="Export data" variant="secondary" icon="download-outline" loading={exporting} onPress={exportData} />
      </Card>
      <Card style={{ gap: 8 }}>
        <T weight="semi">Delete your data</T>
        <T size={13} dim>Request erasure of your financial data.</T>
        <Button label="Request deletion" variant="danger" icon="trash-outline" onPress={requestDeletion} />
      </Card>
      <Alert tone="info" title="How your data is handled">
        Sessions are stored in your device's secure storage and expire. We never ask for or store bank passwords.
      </Alert>
    </Screen>
  );
}
