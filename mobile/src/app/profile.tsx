import { useState } from "react";
import { View } from "react-native";
import { Alert, BackBar, Button, Card, Chip, ChipRow, Field, Screen, T } from "@/components/ui";
import { api } from "@/lib/api";
import { initials } from "@/lib/format";
import { useAuth } from "@/state/auth";
import { fonts, useTheme } from "@/theme";
import { Text } from "react-native";

const TYPES: Array<[string, string]> = [["salaried", "Salaried"], ["freelancer", "Freelancer"], ["business_owner", "Business owner"], ["student", "Student"], ["homemaker", "Homemaker"], ["other", "Other"]];

export default function Profile() {
  const { c } = useTheme();
  const { user, refresh } = useAuth();
  const [name, setName] = useState(user?.preferences?.displayName ?? "");
  const [type, setType] = useState<string>(user?.preferences?.profileType ?? "salaried");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const save = async () => {
    if (!name.trim()) return setMsg({ ok: false, text: "Name can't be empty." });
    setBusy(true);
    setMsg(null);
    try {
      await api.me.updatePreferences({ displayName: name.trim(), profileType: type as never });
      await refresh();
      setMsg({ ok: true, text: "Profile saved." });
    } catch {
      setMsg({ ok: false, text: "Could not save your profile." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ marginHorizontal: -14 }}><BackBar title="Profile" /></View>
      <View style={{ alignItems: "center", gap: 8 }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.brand, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: fonts.serif, fontSize: 26, color: "#fff" }}>{initials(name || user?.email || "K")}</Text>
        </View>
        <T dim size={13}>{user?.email}</T>
        <T size={12} color={user?.verified ? c.positive : c.warning}>{user?.verified ? "Email verified" : "Email not verified"}</T>
      </View>
      {msg ? <Alert tone={msg.ok ? "success" : "danger"}>{msg.text}</Alert> : null}
      <Card style={{ gap: 14 }}>
        <Field label="Display name" value={name} onChangeText={setName} autoCapitalize="words" />
        <View style={{ gap: 6 }}>
          <T size={12} weight="medium" dim>I am a…</T>
          <ChipRow>{TYPES.map(([v, l]) => <Chip key={v} label={l} active={type === v} onPress={() => setType(v)} />)}</ChipRow>
        </View>
      </Card>
      <Button label="Save changes" loading={busy} onPress={save} />
    </Screen>
  );
}
