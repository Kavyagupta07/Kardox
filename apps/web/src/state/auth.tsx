import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { SessionUser } from "@afi/shared-types";
import { api, ApiClientError, getToken, setToken } from "../lib/api";

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: { email: string; password: string; displayName: string; profileType: string; acceptedTermsVersion: string; acceptedPrivacyNoticeVersion: string }) => Promise<string | undefined>;
  demoLogin: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  markVerified: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.me.get();
      setUser(me);
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 0)) {
        setToken(null);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.auth.login({ email, password });
    setToken(res.token);
    setUser(res.user);
  }, []);

  const signup = useCallback<AuthContextValue["signup"]>(async (input) => {
    const res = await api.auth.signup(input);
    setToken(res.token);
    setUser(res.user);
    return res.devVerificationToken;
  }, []);

  const demoLogin = useCallback(async () => {
    const res = await api.auth.demoLogin();
    setToken(res.token);
    setUser(res.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.auth.logout();
    } catch {
      // ignore network errors on logout
    }
    setToken(null);
    setUser(null);
  }, []);

  const markVerified = useCallback(() => {
    setUser((u) => (u ? { ...u, verified: true } : u));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, signup, demoLogin, logout, refresh, markVerified }),
    [user, loading, login, signup, demoLogin, logout, refresh, markVerified],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
