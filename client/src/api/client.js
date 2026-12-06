import { createClient } from '@supabase/supabase-js';

const API_BASE = import.meta.env.VITE_API_URL || '/api';
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let coldStartListener = null;

export function setColdStartListener(fn) {
  coldStartListener = fn;
}

export async function apiRequest(path, { method = 'GET', body, token } = {}) {
  const timer = setTimeout(() => {
    coldStartListener?.(true);
  }, 800);

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.details = data;
      err.status = res.status;
      throw err;
    }
    return data;
  } finally {
    clearTimeout(timer);
    coldStartListener?.(false);
  }
}
