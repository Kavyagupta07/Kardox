import type { ConsentStatus, DataConsent } from "@afi/shared-types";
import { router } from "expo-router";
import { useState } from "react";
import { Alert as RNAlert, View } from "react-native";
import { Alert, BackBar, Badge, Button, Card, EmptyState, ErrorState, Screen, Skeleton, T } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

const TONE: Record<ConsentStatus, "positive" | "warning" | "danger" | "neutral" | "brand"> = {
  active: "positive",
  pending: "warning",
  rejected: "neutral",
  revoked: "danger",
  expired: "neutral",
  failed: "danger",
};

const EVENT_LABEL: Record<DataConsent["events"][number]["type"], string> = {
  requested: "Requested",
  status_changed: "Status changed",
  fetch: "File imported",
  fetch_denied: "Import blocked",
};

/** Data-connection consents (CONS-1, CONS-3): lifecycle, history and revocation. */
export default function ConsentsScreen() {
  const state = useAsync(() => api.dataConsents.list(), []);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
      state.reload();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." });
    }
  };

  const revoke = (c: DataConsent) =>
    RNAlert.alert("Revoke this consent?", "New imports will be blocked. Transactions already imported stay until you delete them.", [
      { text: "Cancel", style: "cancel" },
      { text: "Revoke", style: "destructive", onPress: () => void act(() => api.dataConsents.revoke(c.id), "Consent revoked.") },
    ]);

  return (
    <Screen onRefresh={state.reload} refreshing={state.loading && !!state.data}>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Data consents" /></View>
      <T dim>Permissions to read your financial data. Separate from the Terms and Privacy Notice.</T>
      {msg ? <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert> : null}

      {state.loading && !state.data ? (
        <Skeleton height={140} />
      ) : state.error ? (
        <ErrorState error={state.error} onRetry={state.reload} />
      ) : (state.data?.consents.length ?? 0) === 0 ? (
        <>
          <EmptyState icon="shield-outline" title="No data consents" hint="You'll be asked when you first import a statement." />
          <Button label="Import a statement" variant="secondary" onPress={() => router.push("/import")} />
        </>
      ) : (
        state.data!.consents.map((c) => (
          <Card key={c.id} style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <T weight="semi" style={{ flex: 1 }}>{c.provider === "manual_csv" ? "Statement import (CSV)" : "Account aggregator"}</T>
              <Badge tone={TONE[c.status]}>{c.status}</Badge>
            </View>
            <T size={13} dim>{c.purpose}</T>
            <T size={12} faint>
              Data from {formatDate(c.dataFrom)} to {formatDate(c.dataTo)} · {c.frequency.replace("_", " ")} · valid until {formatDate(c.validUntil)}
            </T>
            <T size={12} faint>Recipient: {c.recipient}</T>
            <View style={{ gap: 4 }}>
              {c.events.slice(-6).reverse().map((e, i) => (
                <T key={i} size={11} faint>
                  {formatDate(e.at)} · {EVENT_LABEL[e.type]}{e.to ? ` → ${e.to}` : ""}
                </T>
              ))}
            </View>
            {c.status === "active" && <Button size="sm" variant="danger" label="Revoke" onPress={() => revoke(c)} />}
            {c.status === "pending" && (
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button size="sm" label="Approve" style={{ flex: 1 }} onPress={() => void act(() => api.dataConsents.approve(c.id), "Consent approved.")} />
                <Button size="sm" variant="secondary" label="Decline" style={{ flex: 1 }} onPress={() => void act(() => api.dataConsents.reject(c.id), "Consent declined.")} />
              </View>
            )}
          </Card>
        ))
      )}
    </Screen>
  );
}
