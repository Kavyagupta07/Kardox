import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";

export interface Palette {
  dark: boolean;
  bg: string;
  surface: string;
  surface2: string;
  border: string;
  text: string;
  textDim: string;
  textFaint: string;
  brand: string;
  brandText: string;
  brandSoft: string;
  positive: string;
  positiveSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  chart: string[];
}

export const light: Palette = {
  dark: false,
  bg: "#FBF3EE",
  surface: "#FFFFFF",
  surface2: "#F6E9E2",
  border: "#EBD9D0",
  text: "#2B1517",
  textDim: "#6B5455",
  textFaint: "#A28E8C",
  brand: "#7A1E2E",
  brandText: "#FFFFFF",
  brandSoft: "#F5DFDF",
  positive: "#2E7D4F",
  positiveSoft: "#E4F1E8",
  warning: "#C77A1D",
  warningSoft: "#FBEBD3",
  danger: "#C0392B",
  dangerSoft: "#FADBD8",
  chart: ["#3FA796", "#E0A82E", "#D9534F", "#7A1E2E", "#5B8DEF", "#9B6FD1", "#A0A0A0"],
};

export const dark: Palette = {
  dark: true,
  bg: "#0E0809",
  surface: "#1A1011",
  surface2: "#241617",
  border: "#3A2325",
  text: "#F5EAE8",
  textDim: "#B9A5A3",
  textFaint: "#7E6A68",
  brand: "#A52A3C",
  brandText: "#FFFFFF",
  brandSoft: "#3A1A1F",
  positive: "#4CC38A",
  positiveSoft: "#12281E",
  warning: "#E5A33D",
  warningSoft: "#33250F",
  danger: "#E5645A",
  dangerSoft: "#3A1713",
  chart: ["#3FD1B0", "#E5A33D", "#E5645A", "#A52A3C", "#6FA0FF", "#B48AE6", "#8A8A8A"],
};

export const fonts = {
  serif: "PlayfairDisplay_600SemiBold",
  serifBold: "PlayfairDisplay_700Bold",
  sans: "Inter_400Regular",
  sansMedium: "Inter_500Medium",
  sansSemi: "Inter_600SemiBold",
};

export type ThemePref = "system" | "light" | "dark";

interface ThemeCtx {
  c: Palette;
  pref: ThemePref;
  setPref: (p: ThemePref) => void;
}

const Ctx = createContext<ThemeCtx | null>(null);
const KEY = "moneyandmaps.theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>("system");

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === "light" || v === "dark" || v === "system") setPrefState(v);
      })
      .catch(() => {});
  }, []);

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(KEY, p).catch(() => {});
  }, []);

  const value = useMemo<ThemeCtx>(() => {
    const isDark = pref === "dark" || (pref === "system" && system === "dark");
    return { c: isDark ? dark : light, pref, setPref };
  }, [pref, system, setPref]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTheme outside ThemeProvider");
  return v;
}
