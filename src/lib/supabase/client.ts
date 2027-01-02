import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './types';

function cleanEnvValue(raw?: string): string {
  return (raw ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
}

function readBuildEnv() {
  return {
    url: cleanEnvValue(import.meta.env.VITE_SUPABASE_URL),
    anonKey: cleanEnvValue(import.meta.env.VITE_SUPABASE_ANON_KEY),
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

function isSafeBrowserKey(raw: string): boolean {
  return Boolean(raw) && !raw.startsWith('sb_secret_');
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
  initialEnv.url && isSafeBrowserKey(initialEnv.anonKey) && isValidHttpUrl(initialEnv.url)
);

export let supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? buildClient(initialEnv.url, initialEnv.anonKey)
  : null;

let lastConfigError: string | null = null;
let initPromise: Promise<boolean> | null = null;

export function getSupabaseConfigErrorMessage(): string {
  return (
    lastConfigError ??
    'Authentication service is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your hosting environment settings.'
  );
}

export function ensureSupabaseInitialized(): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    lastConfigError = null;
    return Promise.resolve(true);
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch('/api/config', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok) {
        lastConfigError = `Authentication config endpoint returned HTTP ${res.status}. Confirm the Node server (server.ts) is running on this host.`;
        return false;
      }
      if (!contentType.includes('application/json')) {
        lastConfigError =
          'This deployment is serving static files without the backend server (/api/config returned HTML). Either deploy with the Node server enabled or provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY at build time.';
        return false;
      }
      const data = (await res.json()) as {
        supabaseUrl?: unknown;
        supabaseAnonKey?: unknown;
        missing?: unknown;
      };
      const url = typeof data.supabaseUrl === 'string' ? cleanEnvValue(data.supabaseUrl) : '';
      const anonKey =
        typeof data.supabaseAnonKey === 'string' ? cleanEnvValue(data.supabaseAnonKey) : '';

      if (!url || !anonKey) {
        const missingList = Array.isArray(data.missing)
          ? data.missing.filter((m): m is string => typeof m === 'string')
          : [];
        const label =
          missingList.length > 0
            ? missingList.join(' and ')
            : 'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY';
        lastConfigError = `Authentication service is not configured on this deployed site (missing ${label}). Add them to this deployment's environment variables / secrets and redeploy.`;
        return false;
      }
      if (!isValidHttpUrl(url)) {
        lastConfigError =
          'VITE_SUPABASE_URL must be a valid https:// Supabase project URL.';
        return false;
      }
      if (!isSafeBrowserKey(anonKey)) {
        lastConfigError =
          'VITE_SUPABASE_ANON_KEY must be your public anon/publishable key, not a secret key.';
        return false;
      }

      supabase = buildClient(url, anonKey);
      isSupabaseConfigured = true;
      lastConfigError = null;
      return true;
    } catch {
      lastConfigError =
        'Unable to reach /api/config to load authentication settings. Check that the deployed server is running and try again.';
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
    throw new Error(getSupabaseConfigErrorMessage());
  }
  return supabase;
}
