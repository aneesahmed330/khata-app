import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from 'react';
import { getToken, setToken, clearToken } from './auth';
import { setUnauthorizedHandler, ApiError, hydrateCache } from './api';
import { API_BASE_URL } from './config';

interface AuthState {
  ready: boolean; // keychain read on boot finished
  loggedIn: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
}

async function tokenLogin(path: string, body: Record<string, string>) {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const responseBody = await res.json();
  if (!res.ok) {
    throw new ApiError(responseBody.error ?? 'Login failed', res.status);
  }
  return responseBody.token as string;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    Promise.all([getToken(), hydrateCache()]).then(([token]) => {
      setLoggedIn(Boolean(token));
      setReady(true);
    });
    // A 401 from ANY apiFetch call means the token is dead — same "clear and
    // send to Login" behaviour as the web app's middleware.ts redirect.
    setUnauthorizedHandler(() => {
      clearToken();
      setLoggedIn(false);
    });
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const token = await tokenLogin('/api/auth/login', { email, password });
    await setToken(token);
    setLoggedIn(true);
  }, []);

  const loginWithGoogle = useCallback(async (idToken: string) => {
    const token = await tokenLogin('/api/auth/google', { idToken });
    await setToken(token);
    setLoggedIn(true);
  }, []);

  const logout = useCallback(async () => {
    await clearToken();
    setLoggedIn(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{ ready, loggedIn, login, loginWithGoogle, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
