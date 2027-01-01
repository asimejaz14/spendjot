"use client";

import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, isAuthError, setAccessToken, setDemoOn, setSessionExpiredHandler } from "./api";
import type { LoginValues, SignupValues } from "./validators";
import type { User } from "./types";

interface AuthState {
  user: User | null;
  loading: boolean;
  /** The server couldn't be reached, so we don't know yet whether they're signed in. */
  unreachable: boolean;
  retry: () => Promise<void>;
  login: (values: LoginValues) => Promise<void>;
  signup: (values: SignupValues) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (u: User) => void;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const [unreachable, setUnreachable] = useState(false);
  const queryClient = useQueryClient();

  const loadMe = useCallback(async () => {
    const { data } = await api.get<User>("/me");
    setUser(data);
    setUnreachable(false);
  }, []);

  // On mount: a token or a refresh cookie may exist; the interceptor tries both.
  const restore = useCallback(async () => {
    setLoading(true);
    try {
      await loadMe();
    } catch (err) {
      setUser(null);
      setUnreachable(!isAuthError(err));
    }
    setLoading(false);
  }, [loadMe]);

  useEffect(() => {
    void restore();
  }, [restore]);

  // Nothing one person loaded may still be in memory for the next.
  const endSession = useCallback(() => {
    queryClient.clear();
    setDemoOn(false);
    setUser(null);
  }, [queryClient]);

  useEffect(() => {
    setSessionExpiredHandler(endSession);
    return () => setSessionExpiredHandler(null);
  }, [endSession]);

  const login = useCallback(async (values: LoginValues) => {
    const { data } = await api.post<{ access_token: string }>("/auth/login", values);
    setAccessToken(data.access_token);
    await loadMe();
  }, [loadMe]);

  const signup = useCallback(async (values: SignupValues) => {
    const payload = {
      email: values.email,
      phone: values.phone ? values.phone : undefined,
      display_name: values.display_name ? values.display_name : undefined,
      pin: values.pin,
    };
    const { data } = await api.post<{ access_token: string }>("/auth/signup", payload);
    setAccessToken(data.access_token);
    await loadMe();
  }, [loadMe]);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      /* ignore */
    }
    setAccessToken(null);
    endSession();
  }, [endSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        unreachable,
        retry: restore,
        login,
        signup,
        logout,
        refreshUser: loadMe,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
