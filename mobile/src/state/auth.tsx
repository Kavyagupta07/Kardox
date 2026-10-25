import type { SessionUser } from "@afi/shared-types";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiClientError, loadToken, setToken } from "@/lib/api";

interface AuthValue {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (input: { email: string; password: string; displayName: string; profileType: string }) => Promise<void>;
  demoLogin: () => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const token = await loadToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      setUser(await api.me.get());
    } catch (e) {
      if (e instanceof ApiClientError && (e.status === 401 || e.status === 0)) {
        await setToken(null);
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const accept = useCallback(async (res: { token: string; user: SessionUser }) => {
    await setToken(res.token);
    setUser(res.user);
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      loading,
      refresh,
      login: async (email, password) => accept(await api.auth.login({ email, password })),
      signup: async (input) => accept(await api.auth.signup(input)),
      demoLogin: async () => accept(await api.auth.demoLogin()),
      logout: async () => {
        try {
          await api.auth.logout();
        } catch {
          /* ignore */
        }
        await setToken(null);
        setUser(null);
      },
    }),
    [user, loading, refresh, accept],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
