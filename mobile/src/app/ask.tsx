import type { ChatConfidence, ChatResponse, DecisionResult } from "@afi/shared-types";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScenarioView } from "@/components/ScenarioView";
import { Badge, Button, Card, Icon, Progress, T } from "@/components/ui";
import { api } from "@/lib/api";
import { useMode } from "@/state/mode";
import { fonts, useTheme } from "@/theme";

interface Msg {
  id: number;
  role: "user" | "assistant";
  text: string;
  decision?: DecisionResult | null;
  missing?: string[];
  confidence?: ChatConfidence | null;
  basedOn?: string[];
  question?: string;
}

const SUGGESTIONS = ["Can I afford a 2 lakh bike?", "Should I take a loan for an 8 lakh car at 11% for 48 months?", "How much should I save for my emergency fund?", "What if I add a 2,000 subscription?"];

let counter = 0;

export default function Ask() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { mode } = useMode();
  const { q } = useLocalSearchParams<{ q?: string }>();
  const roast = mode === "roast";
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: ++counter, role: "assistant", text: "Hi — I turn your questions into transparent calculations. Ask me about affordability, loans, waiting vs buying, goals, or expense changes. I never move money, and I always show my assumptions." },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const started = useRef(false);

  const send = useCallback(async (text: string) => {
    const t = text.trim();
    if (!t || sending) return;
    setMsgs((m) => [...m, { id: ++counter, role: "user", text: t }]);
    setInput("");
    setSending(true);
    try {
      const res: ChatResponse = await api.chat.send(t);
      setMsgs((m) => [...m, { id: ++counter, role: "assistant", text: res.reply, decision: res.decision, missing: res.missingInputs, confidence: res.confidence, basedOn: res.basedOn, question: t }]);
    } catch {
      setMsgs((m) => [...m, { id: ++counter, role: "assistant", text: "I couldn't reach the calculation service just now. Please try again." }]);
    } finally {
      setSending(false);
    }
  }, [sending]);

  useEffect(() => {
    if (q && !started.current) {
      started.current = true;
      void send(q);
    }
  }, [q, send]);

  const bubbleBg = roast ? c.dangerSoft : c.positiveSoft;
  const accent = roast ? c.danger : c.positive;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10 }}>
        <Pressable onPress={() => router.back()} hitSlop={12}><Icon name="arrow-back" size={22} /></Pressable>
        <T weight="semi" size={17} style={{ flex: 1 }}>Ask AI</T>
        <Pressable onPress={() => router.push("/mode")} style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: bubbleBg, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
          <Icon name={roast ? "flame" : "leaf"} size={14} color={accent} />
          <T size={12} weight="medium" color={accent}>{roast ? "Roast Mode" : "Calm Mode"}</T>
          <Icon name="chevron-down" size={12} color={accent} />
        </Pressable>
      </View>

      <ScrollView ref={scroller} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })} contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        {msgs.map((m) =>
          m.role === "user" ? (
            <View key={m.id} style={{ alignSelf: "flex-end", maxWidth: "82%", backgroundColor: c.brand, borderRadius: 18, borderBottomRightRadius: 4, paddingHorizontal: 14, paddingVertical: 10 }}>
              <T color="#fff">{m.text}</T>
            </View>
          ) : (
            <Assistant key={m.id} m={m} bg={bubbleBg} accent={accent} onAction={send} />
          ),
        )}
        {sending && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ActivityIndicator size="small" color={c.brand} />
            <T dim size={13}>Thinking through the numbers…</T>
          </View>
        )}
        {msgs.length === 1 && (
          <View style={{ gap: 8 }}>
            {SUGGESTIONS.map((s) => (
              <Pressable key={s} onPress={() => send(s)} style={{ borderWidth: 1, borderColor: c.border, backgroundColor: c.surface, borderRadius: 14, padding: 12 }}>
                <T size={13} dim>{s}</T>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: c.border }}>
        <TextInput
          value={input}
          onChangeText={setInput}
          onSubmitEditing={() => send(input)}
          editable={!sending}
          returnKeyType="send"
          placeholder="Ask anything about your money…"
          placeholderTextColor={c.textFaint}
          style={{ flex: 1, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 11, fontFamily: fonts.sans, fontSize: 14, color: c.text }}
        />
        <Pressable onPress={() => send(input)} disabled={sending || !input.trim()} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: c.brand, alignItems: "center", justifyContent: "center", opacity: sending || !input.trim() ? 0.5 : 1 }} accessibilityLabel="Send">
          <Icon name="arrow-up" size={18} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Assistant({ m, bg, accent, onAction }: { m: Msg; bg: string; accent: string; onAction: (t: string) => void }) {
  const { c } = useTheme();
  const [why, setWhy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const hasAnalysis = !!(m.confidence || m.decision);

  return (
    <View style={{ gap: 10, maxWidth: "94%" }}>
      <View style={{ backgroundColor: bg, borderRadius: 18, borderTopLeftRadius: 4, padding: 14, gap: 8 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="sparkles" size={14} color={accent} />
          <T size={12} weight="semi" color={accent}>Money & Maps</T>
        </View>
        <T style={{ lineHeight: 21 }}>{m.text}</T>
        {m.missing && m.missing.length > 0 && (
          <View style={{ gap: 3 }}>{m.missing.map((x) => <T key={x} size={12} color={c.warning}>• {x}</T>)}</View>
        )}
      </View>

      {m.confidence && (
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <T weight="semi" size={13} color={m.confidence.level === "high" ? c.positive : m.confidence.level === "medium" ? c.warning : c.danger}>
              {m.confidence.level === "high" ? "High" : m.confidence.level === "medium" ? "Medium" : "Low"} confidence
            </T>
            <T size={12} dim>{m.confidence.score}% sure</T>
          </View>
          <Progress value={m.confidence.score / 100} color={m.confidence.level === "high" ? c.positive : m.confidence.level === "medium" ? c.warning : c.danger} />
        </Card>
      )}

      {why && (
        <View style={{ gap: 10 }}>
          {m.confidence?.factors.map((f) => (
            <T key={f.label} size={12} dim>• <T size={12} weight="semi">{f.label}.</T> {f.detail}</T>
          ))}
          {m.basedOn && m.basedOn.length > 0 && <T size={12} faint>Based on your financial twin: {m.basedOn.join(", ")}</T>}
          {m.decision && <ScenarioView result={m.decision} />}
        </View>
      )}

      {note && <Badge tone="warning">{note}</Badge>}

      {hasAnalysis && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Button size="sm" variant="secondary" icon="flask-outline" label="Simulate" onPress={() => onAction(m.question ? `What if I wait 30 days on this? ${m.question}` : "Simulate waiting 30 days")} />
          <Button size="sm" variant="secondary" icon="cart-outline" label="Buy Anyway" onPress={() => setNote("Noted. Nothing was bought or moved — plan unchanged.")} />
          <Button size="sm" variant="secondary" icon="document-text-outline" label={why ? "Hide why" : "Show Me Why"} onPress={() => setWhy((w) => !w)} />
        </View>
      )}
    </View>
  );
}
