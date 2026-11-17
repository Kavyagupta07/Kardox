import type { Transaction, TransactionTag } from "@afi/shared-types";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Alert, Button, Chip, ChipRow, Field, Icon, T } from "@/components/ui";
import { api } from "@/lib/api";
import { clientRef, formatShortDate, localDate, toPaise } from "@/lib/format";
import { fonts, useTheme } from "@/theme";

type Kind = "spent" | "received" | "saved";

const SPEND_CATEGORIES = ["Food", "Transport", "Shopping", "Lifestyle", "Housing", "Utilities", "Health", "Education", "Subscriptions", "Other"];
const RECEIVE_CATEGORIES = ["Income", "Refund", "Gift", "Other"];
const TAGS: Array<[TransactionTag, string]> = [
  ["emergency", "Emergency"],
  ["medical", "Medical"],
  ["trip", "Trip"],
  ["social", "Social"],
  ["other", "Other one-off"],
];

/**
 * Manual quick-add sheet (brief: "Manual quick-add of transactions").
 * Amounts are converted to integer paise on the device and sent with a
 * client idempotency key, so a retried tap is stored once.
 */
export function QuickAdd({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (t: Transaction) => void }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<Kind>("spent");
  const [amount, setAmount] = useState("");
  const [desc, setDesc] = useState("");
  const [category, setCategory] = useState("Food");
  const [tag, setTag] = useState<TransactionTag | null>(null);
  const [day, setDay] = useState<"today" | "yesterday" | "custom">("today");
  const [customDate, setCustomDate] = useState(localDate());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef(clientRef());
  const amountInput = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (open) {
      ref.current = clientRef();
      setError(null);
      setTimeout(() => amountInput.current?.focus(), 250);
    }
  }, [open]);

  const pickKind = (k: Kind) => {
    setKind(k);
    setTag(null);
    setCategory(k === "spent" ? "Food" : k === "received" ? "Income" : "Savings");
  };

  const reset = () => {
    setAmount("");
    setDesc("");
    setTag(null);
    setDay("today");
    setCustomDate(localDate());
  };

  const save = async () => {
    const paise = toPaise(amount);
    if (paise <= 0) return setError("Enter an amount greater than zero.");
    const occurredAt = day === "today" ? localDate() : day === "yesterday" ? localDate(-1) : customDate.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(occurredAt)) return setError("Use the date format YYYY-MM-DD.");
    if (occurredAt > localDate()) return setError("Future dates are not counted in your plan. Pick today or earlier.");
    setBusy(true);
    setError(null);
    try {
      const res = await api.transactions.create({
        occurredAt,
        amountMinor: paise,
        direction: kind === "received" ? "credit" : "debit",
        description: desc.trim() || (kind === "saved" ? "Moved to savings" : category),
        category: kind === "saved" ? "Savings" : category,
        tag: kind === "spent" ? tag : null,
        clientRef: ref.current,
      });
      reset();
      onSaved(res.transaction);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const categories = kind === "spent" ? SPEND_CATEGORIES : kind === "received" ? RECEIVE_CATEGORIES : [];

  return (
    <Modal visible={open} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#0008" }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="Close" />
          <View style={{ backgroundColor: c.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 16, maxHeight: "92%" }}>
            <View style={{ alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 10 }} />
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <T serif size={22}>Quick add</T>
              <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close"><Icon name="close" size={22} /></Pressable>
            </View>
            <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 4 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 12, padding: 4 }}>
                {(["spent", "received", "saved"] as const).map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => pickKind(k)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: kind === k }}
                    style={{ flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: "center", backgroundColor: kind === k ? c.surface : "transparent" }}
                  >
                    <T weight="semi" size={14} color={kind === k ? c.text : c.textDim}>{k === "spent" ? "Spent" : k === "received" ? "Received" : "Saved"}</T>
                  </Pressable>
                ))}
              </View>

              {error ? <Alert tone="danger">{error}</Alert> : null}

              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 6 }}>
                <T serif size={36} dim>₹</T>
                <TextInput
                  ref={amountInput}
                  value={amount}
                  onChangeText={(t) => setAmount(t.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1"))}
                  keyboardType="decimal-pad"
                  placeholder="0"
                  placeholderTextColor={c.textFaint}
                  accessibilityLabel="Amount in rupees"
                  style={{ fontFamily: fonts.serif, fontSize: 44, color: c.text, minWidth: 80, textAlign: "center", paddingVertical: 0 }}
                />
              </View>

              <Field
                label={kind === "saved" ? "Note (optional)" : "What was it?"}
                value={desc}
                onChangeText={setDesc}
                placeholder={kind === "spent" ? "Swiggy, auto, groceries…" : kind === "received" ? "Salary, refund…" : "SIP, RD, savings account"}
                maxLength={140}
              />

              {categories.length > 0 && (
                <View style={{ gap: 6 }}>
                  <T size={12} weight="medium" dim>Category</T>
                  <ChipRow>{categories.map((x) => <Chip key={x} label={x} active={category === x} onPress={() => setCategory(x)} />)}</ChipRow>
                </View>
              )}

              {kind === "spent" && (
                <View style={{ gap: 6 }}>
                  <T size={12} weight="medium" dim>Was this a one-off?</T>
                  <ChipRow>
                    <Chip label="No, everyday" active={tag === null} onPress={() => setTag(null)} />
                    {TAGS.map(([v, l]) => <Chip key={v} label={l} active={tag === v} onPress={() => setTag(v)} />)}
                  </ChipRow>
                  {tag ? <T size={11} faint>One-offs come out of the savings you haven't made yet, so your daily limit stays steady.</T> : null}
                </View>
              )}

              {kind === "saved" && (
                <T size={12} dim>Money moved to savings counts towards your monthly savings target, not your spending.</T>
              )}

              <View style={{ gap: 6 }}>
                <T size={12} weight="medium" dim>When</T>
                <ChipRow>
                  <Chip label="Today" active={day === "today"} onPress={() => setDay("today")} />
                  <Chip label={`Yesterday · ${formatShortDate(localDate(-1))}`} active={day === "yesterday"} onPress={() => setDay("yesterday")} />
                  <Chip label="Other date" icon="calendar-outline" active={day === "custom"} onPress={() => setDay("custom")} />
                </ChipRow>
                {day === "custom" && <Field value={customDate} onChangeText={setCustomDate} placeholder="YYYY-MM-DD" autoCapitalize="none" keyboardType="numbers-and-punctuation" />}
              </View>

              <Button label={kind === "spent" ? "Add spending" : kind === "received" ? "Add income" : "Add savings"} loading={busy} onPress={save} />
            </ScrollView>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
