import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types';

function readBuildEnv() {
  return {
    url: import.meta.env.VITE_SUPABASE_URL?.trim() ?? '',
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '',
  };
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function buildClient(url: string, anonKey: string): SupabaseClient<Database> {
  return createClient<Database>(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
}

const initialEnv = readBuildEnv();

/**
 * Browser client uses ONLY the public anon/publishable key.
 * Falls back to runtime /api/config when hosting injects env vars at runtime instead of build time.
 * Privileged operations requiring SUPABASE_SERVICE_ROLE_KEY run solely on Express server routes.
 */
export let isSupabaseConfigured = Boolean(
  initialEnv.url && initialEnv.anonKey && isValidHttpUrl(initialEnv.url)
);

export let supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? buildClient(initialEnv.url, initialEnv.anonKey)
  : null;

let initPromise: Promise<boolean> | null = null;

export function ensureSupabaseInitialized(): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    return Promise.resolve(true);
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch('/api/config', { cache: 'no-store' });
      if (!res.ok) return false;
      const data = (await res.json()) as {
        supabaseUrl?: unknown;
        supabaseAnonKey?: unknown;
      };
      const url = typeof data.supabaseUrl === 'string' ? data.supabaseUrl.trim() : '';
      const anonKey = typeof data.supabaseAnonKey === 'string' ? data.supabaseAnonKey.trim() : '';
      if (!url || !anonKey || !isValidHttpUrl(url)) {
        return false;
      }
      supabase = buildClient(url, anonKey);
      isSupabaseConfigured = true;
      return true;
    } catch {
      return false;
    } finally {
      if (!isSupabaseConfigured) {
        initPromise = null;
      }
    }
  })();

  return initPromise;
}

export function requireSupabase(): SupabaseClient<Database> {
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.'
    );
  }
  return supabase;
}
