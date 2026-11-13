import { router } from "expo-router";
import { useState } from "react";
import { Alert as RNAlert, Share, View } from "react-native";
import { Alert, BackBar, Badge, Button, Card, EmptyState, Icon, Screen, Skeleton, T } from "@/components/ui";
import { api, BASE, getToken } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { useAuth } from "@/state/auth";
import { useTheme } from "@/theme";

const DOC_LABEL = { terms: "Terms of Service", privacy_notice: "Privacy Notice" } as const;

export default function Privacy() {
  const { c } = useTheme();
  const { logout } = useAuth();
  const consents = useAsync(() => api.privacy.consents(), []);
  const legal = useAsync(() => api.legal.status(), []);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);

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
      await Share.share({ message: await res.text(), title: "Money & Maps data export" });
    } catch {
      setMsg({ ok: false, text: "Export failed. Please try again." });
    } finally {
      setExporting(false);
    }
  };

  const doDelete = async () => {
    setDeleting(true);
    try {
      await api.privacy.deleteAccount();
      await logout();
      router.replace("/welcome");
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not delete your account." });
      setDeleting(false);
    }
  };

  const confirmDelete = () =>
    RNAlert.alert(
      "Delete your account?",
      "This permanently deletes your profile, transactions, imports, uploaded files, plans and consents. It cannot be undone. Export your data first if you want a copy.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () =>
            RNAlert.alert("Are you sure?", "Your account and all its data will be erased now.", [
              { text: "Keep my account", style: "cancel" },
              { text: "Delete everything", style: "destructive", onPress: () => void doDelete() },
            ]),
        },
      ],
    );

  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Security & Privacy" /></View>
      <T dim>Control what you've agreed to and what we hold about you.</T>
      {msg ? <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert> : null}

      <T weight="semi">Terms and Privacy Notice</T>
      {legal.loading && !legal.data ? (
        <Skeleton height={70} />
      ) : (
        <Card style={{ gap: 10 }}>
          {(["terms", "privacy_notice"] as const).map((kind) => {
            const accepted = [...(legal.data?.acceptances ?? [])].reverse().find((a) => a.document === kind);
            const outdated = legal.data?.outdated.includes(kind);
            return (
              <View key={kind} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <T size={14} weight="medium">{DOC_LABEL[kind]}</T>
                  <T size={11} faint>{accepted ? `Accepted v${accepted.version} on ${formatDate(accepted.acceptedAt)}` : "Not accepted"}</T>
                </View>
                {outdated ? <Badge tone="warning">update</Badge> : <Badge tone="positive">accepted</Badge>}
                <Button size="sm" variant="ghost" label="Read" onPress={() => router.push({ pathname: "/legal", params: { doc: kind } })} />
              </View>
            );
          })}
        </Card>
      )}

      <Card style={{ flexDirection: "row", alignItems: "center", gap: 12 }} onPress={() => router.push("/consents")}>
        <Icon name="key-outline" size={20} color={c.brand} />
        <View style={{ flex: 1 }}>
          <T weight="semi">Data consents</T>
          <T size={12} dim>Permission to read statements you import. Revoke any time.</T>
        </View>
        <Icon name="chevron-forward" size={18} color={c.textFaint} />
      </Card>

      <T weight="semi">Processing purposes</T>
      {consents.loading && !consents.data ? (
        <Skeleton height={70} />
      ) : (consents.data?.consents.length ?? 0) === 0 ? (
        <EmptyState icon="document-text-outline" title="No consent records" />
      ) : (
        consents.data!.consents.map((x) => (
          <Card key={x.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T size={14} weight="medium">{x.purpose.replace(/_/g, " ")}</T>
              <T size={11} faint>Granted {formatDate(x.grantedAt)}</T>
            </View>
            {x.revokedAt ? <Badge tone="danger">revoked</Badge> : <Button size="sm" variant="ghost" label="Revoke" onPress={() => revoke(x.id)} />}
          </Card>
        ))
      )}

      <Card style={{ gap: 8 }}>
        <T weight="semi">Export your data</T>
        <T size={13} dim>Share everything we hold about you as JSON.</T>
        <Button label="Export data" variant="secondary" icon="download-outline" loading={exporting} onPress={exportData} />
      </Card>
      <Card style={{ gap: 8 }}>
        <T weight="semi">Delete your account</T>
        <T size={13} dim>Erases your profile, transactions, imports, stored files, plans and consents right away. Security logs keep only an anonymous record that a deletion happened.</T>
        <Button label="Delete account" variant="danger" icon="trash-outline" loading={deleting} onPress={confirmDelete} />
      </Card>
      <Alert tone="info" title="How your data is handled">
        Sessions are kept in your device's secure storage and expire. We never ask for or store bank passwords. Uploaded files are encrypted and deleted after 30 days.
      </Alert>
    </Screen>
  );
}
