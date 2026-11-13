import type { DataConsent, ImportResult } from "@afi/shared-types";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { router } from "expo-router";
import { useState } from "react";
import { Alert as RNAlert, View } from "react-native";
import { Alert, BackBar, Badge, Button, Card, EmptyState, ErrorState, Icon, Screen, Skeleton, T } from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { formatDate, formatINR, formatShortDate } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { useTheme } from "@/theme";

const MAX_BYTES = 512 * 1024;

interface Picked {
  name: string;
  content: string;
}

export default function ImportScreen() {
  const { c } = useTheme();
  const data = useAsync(async () => {
    const [consents, imports] = await Promise.all([api.dataConsents.list(), api.imports.list()]);
    return { consents: consents.consents, batches: imports.batches };
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);

  const active = data.data?.consents.find((x) => x.status === "active") ?? null;
  const pending = data.data?.consents.find((x) => x.status === "pending") ?? null;

  const grantConsent = async () => {
    setBusy(true);
    setError(null);
    try {
      const consent = pending ?? (await api.dataConsents.create()).consent;
      await api.dataConsents.approve(consent.id);
      data.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record your consent.");
    } finally {
      setBusy(false);
    }
  };

  const pickFile = async () => {
    if (!active) return;
    setError(null);
    setPreview(null);
    setDone(null);
    const res = await DocumentPicker.getDocumentAsync({
      type: ["text/csv", "text/comma-separated-values", "application/csv", "application/vnd.ms-excel", "text/plain"],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    if (!/\.csv$/i.test(asset.name)) return setError("Choose a .csv file. Export your statement as CSV from your bank's app or website.");
    if (asset.size != null && asset.size > MAX_BYTES) return setError("This file is larger than 512 KB. Export a shorter date range.");
    setBusy(true);
    try {
      const content = await new File(asset.uri).text();
      if (content.length > MAX_BYTES) throw new Error("This file is larger than 512 KB. Export a shorter date range.");
      const file = { name: asset.name, content };
      setPicked(file);
      setPreview(await api.imports.csv({ consentId: active.id, fileName: file.name, content: file.content, dryRun: true }));
    } catch (e) {
      setPicked(null);
      setError(e instanceof Error ? e.message : "Could not read that file.");
    } finally {
      setBusy(false);
    }
  };

  const confirmImport = async () => {
    if (!active || !picked) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.imports.csv({ consentId: active.id, fileName: picked.name, content: picked.content, dryRun: false });
      setDone(result);
      setPreview(null);
      setPicked(null);
      data.reload();
    } catch (e) {
      setError(e instanceof ApiClientError && e.code === "consent_inactive" ? `${e.message}` : e instanceof Error ? e.message : "Import failed.");
      if (e instanceof ApiClientError && e.code === "consent_inactive") data.reload();
    } finally {
      setBusy(false);
    }
  };

  const removeBatch = (id: string, name: string) =>
    RNAlert.alert("Delete this import?", `All transactions from ${name} and the stored copy of the file will be removed.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await api.imports.remove(id);
            data.reload();
          } catch {
            setError("Could not delete the import.");
          }
        },
      },
    ]);

  return (
    <Screen onRefresh={data.reload} refreshing={data.loading && !!data.data}>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Import statement" /></View>
      <T dim>Add many transactions at once from a CSV bank statement. Duplicates are skipped automatically.</T>
      {error ? <Alert tone="danger">{error}</Alert> : null}

      {data.loading && !data.data ? (
        <Skeleton height={180} />
      ) : data.error ? (
        <ErrorState error={data.error} onRetry={data.reload} />
      ) : !active ? (
        <ConsentGate pending={pending} busy={busy} onAgree={grantConsent} />
      ) : (
        <>
          {done ? (
            <Alert tone="success" title="Import complete">
              {done.importedCount} added · {done.duplicateCount} already there · {done.errorCount} skipped
            </Alert>
          ) : null}

          {preview && picked ? (
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Icon name="document-text-outline" size={20} color={c.brand} />
                <T weight="semi" style={{ flex: 1 }} numberOfLines={1}>{picked.name}</T>
              </View>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Stat label="New" value={preview.importedCount} color={c.positive} />
                <Stat label="Duplicates" value={preview.duplicateCount} />
                <Stat label="Skipped" value={preview.errorCount} color={preview.errorCount ? c.warning : undefined} />
              </View>
              {preview.preview.length > 0 && (
                <View style={{ gap: 8 }}>
                  <T size={12} dim>First few rows</T>
                  {preview.preview.map((p, i) => (
                    <View key={i} style={{ flexDirection: "row", gap: 8 }}>
                      <T size={12} faint style={{ width: 48 }}>{formatShortDate(p.occurredAt)}</T>
                      <T size={12} style={{ flex: 1 }} numberOfLines={1}>{p.description}</T>
                      <T size={12} weight="semi" color={p.direction === "credit" ? c.positive : c.text}>
                        {p.direction === "credit" ? "+" : "−"}{formatINR(p.amountMinor)}
                      </T>
                    </View>
                  ))}
                </View>
              )}
              {preview.rowErrors.length > 0 && (
                <View style={{ gap: 4 }}>
                  <T size={12} dim>Rows we could not read</T>
                  {preview.rowErrors.slice(0, 5).map((r) => <T key={r.row} size={12} faint>Row {r.row}: {r.message}</T>)}
                  {preview.rowErrors.length > 5 && <T size={12} faint>…and {preview.rowErrors.length - 5} more</T>}
                </View>
              )}
              {preview.importedCount > 0 ? (
                <Button label={`Import ${preview.importedCount} transaction${preview.importedCount === 1 ? "" : "s"}`} loading={busy} onPress={confirmImport} />
              ) : (
                <T size={13} dim>Nothing new to import. Everything in this file is already in your history.</T>
              )}
              <Button label="Choose a different file" variant="ghost" onPress={pickFile} disabled={busy} />
            </Card>
          ) : (
            <Card style={{ gap: 12 }}>
              <T weight="semi">Choose a CSV file</T>
              <T size={13} dim>
                Needs a Date column, a Description or Narration column, and either an Amount column (spending as negative numbers) or separate Debit and Credit columns.
              </T>
              <Button label="Choose file" icon="folder-open-outline" loading={busy} onPress={pickFile} />
              <T size={11} faint>Max 512 KB and 5,000 rows. Dates like 05/11/2026 are read day first.</T>
            </Card>
          )}

          {done ? <Button label="See transactions" variant="secondary" onPress={() => router.replace("/transactions")} /> : null}

          <Card style={{ flexDirection: "row", alignItems: "center", gap: 10 }} onPress={() => router.push("/consents")}>
            <Icon name="shield-checkmark-outline" size={20} color={c.positive} />
            <View style={{ flex: 1 }}>
              <T size={13} weight="medium">Statement import consent is active</T>
              <T size={12} dim>Valid until {formatDate(active.validUntil)}. Manage or revoke.</T>
            </View>
            <Icon name="chevron-forward" size={18} color={c.textFaint} />
          </Card>
        </>
      )}

      <T weight="semi">Past imports</T>
      {(data.data?.batches.length ?? 0) === 0 ? (
        <EmptyState icon="cloud-upload-outline" title="No imports yet" />
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {data.data!.batches.map((b, i) => (
            <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.border }}>
              <View style={{ flex: 1 }}>
                <T size={14} weight="medium" numberOfLines={1}>{b.fileName}</T>
                <T size={11} faint>{formatDate(b.createdAt)} · {b.importedCount} added · {b.duplicateCount} duplicates</T>
              </View>
              {b.sourcePayloadRef ? <Badge>file kept</Badge> : null}
              <Button size="sm" variant="ghost" label="Delete" onPress={() => removeBatch(b.id, b.fileName)} />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

function ConsentGate({ pending, busy, onAgree }: { pending: DataConsent | null; busy: boolean; onAgree: () => void }) {
  const { c } = useTheme();
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
        <Icon name="shield-outline" size={22} color={c.brand} />
        <T weight="semi" size={16} style={{ flex: 1 }}>Allow statement import</T>
      </View>
      <T size={13} dim>
        This is a separate permission from the Terms and Privacy Notice you accepted at sign-up. You can revoke it at any time.
      </T>
      <Fact label="What we read" value="Transactions in the CSV files you choose" />
      <Fact label="Why" value="To build and explain your daily spending plan" />
      <Fact label="Who receives it" value="Only this app. No bank login, no third party." />
      <Fact label="How long" value="180 days, then it expires. Uploaded files are deleted after 30 days." />
      <Button label={pending ? "Approve pending consent" : "I agree, continue"} loading={busy} onPress={onAgree} />
      <Button label="Not now" variant="ghost" onPress={() => router.back()} />
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ gap: 2 }}>
      <T size={11} faint>{label}</T>
      <T size={13}>{value}</T>
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: number; color?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface2, borderRadius: 12, padding: 10, gap: 2 }}>
      <T size={11} faint>{label}</T>
      <T size={18} weight="semi" color={color}>{value}</T>
    </View>
  );
}
