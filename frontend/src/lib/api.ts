import axios, {
  AxiosError,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from "axios";
import type { ApiErrorShape } from "./types";

// In production we leave NEXT_PUBLIC_API_BASE_URL unset and call the API on the
// SAME origin ("/api/v1"), which Next.js reverse-proxies to the backend (see
// next.config.mjs). This avoids CORS and keeps the refresh cookie first-party.
// For local dev, .env.local points this straight at the backend on :8000.
const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "/api/v1";
const TOKEN_KEY = "spendjot_token";
const DEMO_KEY = "spendjot_demo";

// ---- access token storage (memory + localStorage) ----
let accessToken: string | null = null;

export function getAccessToken(): string | null {
  if (accessToken) return accessToken;
  if (typeof window !== "undefined") {
    accessToken = window.localStorage.getItem(TOKEN_KEY);
  }
  return accessToken;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (typeof window !== "undefined") {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  }
}

// ---- demo mode (this browser only) ----
function isDemoOn(): boolean {
  return typeof window !== "undefined" && window.localStorage.getItem(DEMO_KEY) === "1";
}

export function setDemoOn(on: boolean) {
  if (on) window.localStorage.setItem(DEMO_KEY, "1");
  else window.localStorage.removeItem(DEMO_KEY);
}

export const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  withCredentials: true, // send the httpOnly refresh cookie
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = getAccessToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  // The server answers every request from the demo account while this is sent.
  if (isDemoOn()) config.headers["X-Demo-Mode"] = "1";
  return config;
});

// Called when the server says the session is over, so the app can show the login.
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

/** True when the server answered and rejected the sign-in (not a network problem). */
export function isAuthError(err: unknown): boolean {
  return axios.isAxiosError(err) && [401, 403].includes(err.response?.status ?? 0);
}

// ---- single-flight refresh handling ----
let refreshing: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  try {
    const resp = await axios.post(
      `${BASE_URL}/auth/refresh`,
      {},
      { withCredentials: true },
    );
    const token = resp.data?.access_token ?? null;
    setAccessToken(token);
    return token;
  } catch (err) {
    // Only a real rejection ends the session; a dropped connection must not sign
    // the user out.
    if (isAuthError(err)) {
      setAccessToken(null);
      onSessionExpired?.();
    }
    return null;
  }
}

api.interceptors.response.use(
  (resp) => resp,
  async (error: AxiosError) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retried?: boolean })
      | undefined;
    const status = error.response?.status;
    const url = original?.url ?? "";

    const isAuthEndpoint =
      url.includes("/auth/login") ||
      url.includes("/auth/signup") ||
      url.includes("/auth/refresh");

    if (status === 401 && original && !original._retried && !isAuthEndpoint) {
      original._retried = true;
      if (!refreshing) refreshing = refreshAccessToken();
      const token = await refreshing;
      refreshing = null;
      if (token) {
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      }
    }
    return Promise.reject(error);
  },
);

/** Extract a human-readable message from any error. */
export function getErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as ApiErrorShape | undefined;
    if (data?.error?.message) return data.error.message;
    if (err.code === "ERR_NETWORK")
      return "We couldn't reach the server. Please check your connection and try again.";
  }
  return "Something went wrong. Please try again.";
}
