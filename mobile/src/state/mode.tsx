import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/api";

export type AssistantMode = "calm" | "roast";
/** 0 = Gentle, 1 = Medium, 2 = Savage */
export type RoastLevel = 0 | 1 | 2;

interface ModeValue {
  mode: AssistantMode;
  level: RoastLevel;
  setMode: (m: AssistantMode) => void;
  setLevel: (l: RoastLevel) => void;
}

const Ctx = createContext<ModeValue | null>(null);
const KEY = "moneyandmaps.mode";

export function ModeProvider({ children }: { children: ReactNode }) {
  const [mode, setModeState] = useState<AssistantMode>("calm");
  const [level, setLevelState] = useState<RoastLevel>(1);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const v = JSON.parse(raw) as { mode?: AssistantMode; level?: RoastLevel };
        if (v.mode === "calm" || v.mode === "roast") setModeState(v.mode);
        if (v.level === 0 || v.level === 1 || v.level === 2) setLevelState(v.level);
      })
      .catch(() => {});
  }, []);

  const persist = (m: AssistantMode, l: RoastLevel) => {
    AsyncStorage.setItem(KEY, JSON.stringify({ mode: m, level: l })).catch(() => {});
  };

  const setMode = useCallback(
    (m: AssistantMode) => {
      setModeState(m);
      persist(m, level);
      // Keep the account-level tone preference in step so the web app agrees.
      api.me.updatePreferences({ tone: m === "roast" ? "playful" : "neutral" }).catch(() => {});
    },
    [level],
  );

  const setLevel = useCallback(
    (l: RoastLevel) => {
      setLevelState(l);
      persist(mode, l);
    },
    [mode],
  );

  const value = useMemo(() => ({ mode, level, setMode, setLevel }), [mode, level, setMode, setLevel]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMode(): ModeValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useMode outside ModeProvider");
  return v;
}
