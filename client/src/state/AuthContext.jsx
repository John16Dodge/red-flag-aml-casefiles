import React, { createContext, useContext, useEffect, useState } from 'react';
import { apiRequest, isSupabaseConfigured, supabase } from '../api/client.js';

const AuthContext = createContext(null);
const GUEST_STORAGE_KEY = 'aml_casefiles_guest_v1';
const DEMO_TOKEN_KEY = 'aml_casefiles_demo_token';

const DEFAULT_GUEST = {
  isGuest: true,
  quiz_score: null,
  quiz_band: null,
  psych_profile: null,
  level1_best_score: null
};

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(DEMO_TOKEN_KEY) || null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [badges, setBadges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [guestState, setGuestState] = useState(() => {
    try {
      const saved = localStorage.getItem(GUEST_STORAGE_KEY);
      return saved ? JSON.parse(saved) : DEFAULT_GUEST;
    } catch {
      return DEFAULT_GUEST;
    }
  });

  function saveGuestState(patch) {
    setGuestState((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  async function refreshProfile(activeToken) {
    const t = activeToken ?? token;
    if (!t) {
      setUser(null);
      setProfile(null);
      setBadges([]);
      return;
    }
    try {
      const data = await apiRequest('/profile/me', { token: t });
      setUser(data.user);
      setProfile(data.profile);
      setBadges(data.badges || []);
    } catch {
      setToken(null);
      localStorage.removeItem(DEMO_TOKEN_KEY);
      setUser(null);
      setProfile(null);
      setBadges([]);
    }
  }

  useEffect(() => {
    let active = true;
    async function init() {
      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase.auth.getSession();
        const sessionToken = data?.session?.access_token || null;
        if (active && sessionToken) {
          setToken(sessionToken);
          await refreshProfile(sessionToken);
        }
        const { data: listener } = supabase.auth.onAuthStateChange(async (_event, session) => {
          const nextToken = session?.access_token || null;
          setToken(nextToken);
          if (nextToken) await refreshProfile(nextToken);
          else {
            setUser(null);
            setProfile(null);
            setBadges([]);
          }
        });
        if (active) setLoading(false);
        return () => listener.subscription.unsubscribe();
      }

      if (token) {
        await refreshProfile(token);
      }
      if (active) setLoading(false);
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  async function register({ email, password, displayName }) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { display_name: displayName } }
      });
      if (error) throw new Error(error.message);
      if (data?.session?.access_token) {
        setToken(data.session.access_token);
        await refreshProfile(data.session.access_token);
      }
      return data;
    }
    const res = await apiRequest('/auth/register', {
      method: 'POST',
      body: { email, password, displayName }
    });
    localStorage.setItem(DEMO_TOKEN_KEY, res.token);
    setToken(res.token);
    await refreshProfile(res.token);
    return res;
  }

  async function login({ email, password }) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      setToken(data.session.access_token);
      await refreshProfile(data.session.access_token);
      return data;
    }
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: { email, password }
    });
    localStorage.setItem(DEMO_TOKEN_KEY, res.token);
    setToken(res.token);
    await refreshProfile(res.token);
    return res;
  }

  async function resetPassword(email) {
    if (isSupabaseConfigured && supabase) {
      const { error } = await supabase.auth.resetPasswordForEmail(email);
      if (error) throw new Error(error.message);
      return { message: 'Password reset link sent to your email.' };
    }
    return apiRequest('/auth/reset-password', { method: 'POST', body: { email } });
  }

  async function logout() {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
    }
    localStorage.removeItem(DEMO_TOKEN_KEY);
    setToken(null);
    setUser(null);
    setProfile(null);
    setBadges([]);
  }

  async function deleteAccount() {
    if (!token) return;
    await apiRequest('/profile/me', { method: 'DELETE', token });
    await logout();
  }

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        profile,
        badges,
        loading,
        isAuthenticated: Boolean(token && profile),
        guestState,
        saveGuestState,
        refreshProfile,
        register,
        login,
        resetPassword,
        logout,
        deleteAccount
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
