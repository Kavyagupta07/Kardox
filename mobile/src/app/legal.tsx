import type { LegalDocumentKind } from "@afi/shared-types";
import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { BackBar, Card, ErrorState, Screen, Skeleton, T } from "@/components/ui";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";

/** Versioned Terms / Privacy Notice (PRIV-1). Reachable before sign-in. */
export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc?: LegalDocumentKind }>();
  const state = useAsync(() => api.legal.documents(), []);
  const document = state.data?.documents.find((d) => d.kind === (doc ?? "privacy_notice"));

  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title={document?.title ?? "Legal"} /></View>
      {state.loading && !state.data ? (
        <Skeleton height={300} />
      ) : state.error || !document ? (
        <ErrorState error={state.error ?? new Error("Document not found.")} onRetry={state.reload} />
      ) : (
        <>
          <T size={12} faint>Version {document.version}</T>
          {document.sections.map((s) => (
            <Card key={s.heading} style={{ gap: 6 }}>
              <T weight="semi">{s.heading}</T>
              <T size={13} dim>{s.body}</T>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
