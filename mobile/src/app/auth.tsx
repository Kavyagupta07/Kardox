import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, View } from "react-native";
import { Alert, BackBar, Button, Chip, ChipRow, Field, Icon, Logo, Screen, T } from "@/components/ui";
import { api, ApiClientError } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";
import { useAuth } from "@/state/auth";
import { fonts, useTheme } from "@/theme";
import { Text } from "react-native";

const PROFILE_TYPES: Array<[string, string]> = [
  ["salaried", "Salaried"],
  ["freelancer", "Freelancer"],
  ["business_owner", "Business owner"],
  ["student", "Student"],
  ["homemaker", "Homemaker"],
  ["other", "Other"],
];

export default function AuthScreen() {
  const { c } = useTheme();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { login, signup, demoLogin } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">(params.mode === "login" ? "login" : "signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [profileType, setProfileType] = useState("salaried");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const legal = useAsync(() => api.legal.documents(), []);
  const version = (kind: string) => legal.data?.documents.find((d) => d.kind === kind)?.version;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSignup = mode === "signup";

  const submit = async () => {
    setError(null);
    if (!email.trim() || !password) return setError("Enter your email and password.");
    if (isSignup) {
      if (!name.trim()) return setError("Tell us your name.");
      if (password.length < 8) return setError("Use a password of at least 8 characters.");
      if (!agreeTerms) return setError("Please accept the Terms of Service.");
      if (!agreePrivacy) return setError("Please read and accept the Privacy Notice.");
      if (!version("terms") || !version("privacy_notice")) return setError("Could not load the Terms and Privacy Notice. Check your connection and try again.");
    }
    setBusy(true);
    try {
      if (isSignup) {
        await signup({
          email: email.trim(),
          password,
          displayName: name.trim(),
          profileType,
          acceptedTermsVersion: version("terms")!,
          acceptedPrivacyNoticeVersion: version("privacy_notice")!,
        });
        router.replace("/onboarding");
      } else {
        await login(email.trim(), password);
        router.replace("/");
      }
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const comingSoon = (who: string) => setError(`${who} sign-in isn't available yet. Please use email and password.`);

  const tryDemo = async () => {
    setBusy(true);
    setError(null);
    try {
      await demoLogin();
      router.replace("/");
    } catch (e) {
      setError(e instanceof ApiClientError ? e.message : "Demo account unavailable.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen>
        <View style={{ marginHorizontal: -14 }}><BackBar /></View>
          <View style={{ alignItems: "center", gap: 14, marginTop: 4 }}>
            <Logo size={28} />
            <Text style={{ fontFamily: fonts.serif, fontSize: 30, color: c.text, textAlign: "center" }}>
              {isSignup ? "Create your account" : "Welcome back"}
            </Text>
            <T dim align="center">
              {isSignup ? "Start your journey towards smarter financial decisions." : "Log in to your financial intelligence."}
            </T>
          </View>

          <View style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 12, padding: 4 }}>
            {(["login", "signup"] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => { setMode(m); setError(null); }}
                style={{ flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: "center", backgroundColor: mode === m ? c.surface : "transparent" }}
              >
                <T weight="semi" size={14} color={mode === m ? c.text : c.textDim}>{m === "login" ? "Log In" : "Sign Up"}</T>
              </Pressable>
            ))}
          </View>

          {error ? <Alert tone="danger">{error}</Alert> : null}

          {isSignup && <Field icon="person-outline" placeholder="Full name" value={name} onChangeText={setName} autoCapitalize="words" textContentType="name" />}
          <Field icon="mail-outline" placeholder="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" textContentType="emailAddress" />
          <Field icon="lock-closed-outline" placeholder="Password" value={password} onChangeText={setPassword} secure autoCapitalize="none" textContentType={isSignup ? "newPassword" : "password"} />

          {isSignup && (
            <>
              <View style={{ gap: 8 }}>
                <T size={12} weight="medium" dim>I am a…</T>
                <ChipRow>
                  {PROFILE_TYPES.map(([v, l]) => (
                    <Chip key={v} label={l} active={profileType === v} onPress={() => setProfileType(v)} />
                  ))}
                </ChipRow>
              </View>
              <Consent checked={agreeTerms} onToggle={() => setAgreeTerms((a) => !a)} label="I agree to the" link="Terms of Service" doc="terms" />
              <Consent checked={agreePrivacy} onToggle={() => setAgreePrivacy((a) => !a)} label="I have read the" link="Privacy Notice" doc="privacy_notice" suffix=" (what we collect, why, and for how long)." />
              <T size={11} faint>Connecting bank data needs a separate consent later. Accepting these does not give it.</T>
            </>
          )}

          <Button label={isSignup ? "Sign Up" : "Log In"} loading={busy} onPress={submit} />

          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
            <T size={12} faint>or continue with</T>
            <View style={{ flex: 1, height: 1, backgroundColor: c.border }} />
          </View>

          <View style={{ flexDirection: "row", gap: 12 }}>
            <Button label="Google" variant="secondary" icon="logo-google" style={{ flex: 1 }} onPress={() => comingSoon("Google")} />
            {Platform.OS !== "android" && <Button label="Apple" variant="secondary" icon="logo-apple" style={{ flex: 1 }} onPress={() => comingSoon("Apple")} />}
          </View>

          {__DEV__ && <Button label="Use demo account (dev only)" variant="ghost" onPress={tryDemo} disabled={busy} />}
      </Screen>
    </KeyboardAvoidingView>
  );
}

function Consent({ checked, onToggle, label, link, doc, suffix = "." }: { checked: boolean; onToggle: () => void; label: string; link: string; doc: "terms" | "privacy_notice"; suffix?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <Pressable onPress={onToggle} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={`${label} ${link}`}>
        <Icon name={checked ? "checkbox" : "square-outline"} size={22} color={checked ? c.brand : c.textFaint} />
      </Pressable>
      <Text style={{ flex: 1, fontFamily: fonts.sans, fontSize: 13, color: c.textDim, lineHeight: 19 }}>
        {label}{" "}
        <Text onPress={() => router.push({ pathname: "/legal", params: { doc } })} style={{ color: c.brand, fontFamily: fonts.sansSemi }}>
          {link}
        </Text>
        {suffix}
      </Text>
    </View>
  );
}
