import { requireSupabase, supabase } from './client';
import type { DbResult, DbUser } from './types';

export interface SupabaseAuthSession {
  userId: string;
  email: string;
  role: DbUser['role'];
  isActive: boolean;
  accessToken: string;
}

/**
 * Signs in via Supabase Auth and verifies an active profile row exists in public.users.
 * Public sign-up is never called or exposed here.
 */
export async function signInWithSupabase(
  email: string,
  password: string
): Promise<DbResult<SupabaseAuthSession>> {
  if (!supabase) {
    return { data: null, error: 'Supabase is not configured in this environment.' };
  }
  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (authError || !authData.user || !authData.session) {
      return { data: null, error: 'Invalid email or password. Please check your credentials and try again.' };
    }

    const { data: userRow, error: profileError } = await supabase
      .from('users')
      .select('id, email, role, is_active')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (profileError) {
      await supabase.auth.signOut();
      return {
        data: null,
        error: `Account lookup failed (${profileError.code ?? 'DB'}): ${profileError.message}`,
      };
    }
    if (!userRow) {
      await supabase.auth.signOut();
      return {
        data: null,
        error: `No matching row found in public.users for account ID ${authData.user.id}.`,
      };
    }
    if (!userRow.is_active) {
      await supabase.auth.signOut();
      return { data: null, error: 'This studio account is currently inactive.' };
    }

    return {
      data: {
        userId: userRow.id,
        email: userRow.email,
        role: userRow.role,
        isActive: userRow.is_active,
        accessToken: authData.session.access_token,
      },
      error: null,
    };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Unable to complete sign-in.',
    };
  }
}

/**
 * Restores an active Supabase session on page reload and verifies role from public.users.
 */
export async function getCurrentSupabaseSession(): Promise<DbResult<SupabaseAuthSession>> {
  if (!supabase) return { data: null, error: null };
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session?.user) {
      return { data: null, error: null };
    }

    const { data: userRow, error: profileError } = await supabase
      .from('users')
      .select('id, email, role, is_active')
      .eq('id', sessionData.session.user.id)
      .single();

    if (profileError || !userRow || !userRow.is_active) {
      await supabase.auth.signOut();
      return { data: null, error: null };
    }

    return {
      data: {
        userId: userRow.id,
        email: userRow.email,
        role: userRow.role,
        isActive: userRow.is_active,
        accessToken: sessionData.session.access_token,
      },
      error: null,
    };
  } catch {
    return { data: null, error: null };
  }
}

/**
 * Triggers a Supabase password recovery email for an existing account.
 * Returns a generic confirmation message to prevent account enumeration.
 */
export async function requestPasswordReset(email: string): Promise<DbResult<true>> {
  if (!supabase) {
    return {
      data: null,
      error: 'Password reset emails require Supabase to be configured. Please contact Babita Fitness directly.',
    };
  }
  try {
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      redirectTo ? { redirectTo } : undefined
    );
    if (error) {
      return { data: null, error: 'Unable to send reset instructions right now. Please try again later.' };
    }
    return { data: true, error: null };
  } catch {
    return { data: null, error: 'Unable to send reset instructions right now.' };
  }
}

export async function signOutFromSupabase(): Promise<DbResult<true>> {
  try {
    const client = requireSupabase();
    const { error } = await client.auth.signOut();
    if (error) return { data: null, error: error.message };
    return { data: true, error: null };
  } catch (err) {
    return { data: null, error: err instanceof Error ? err.message : 'Unable to sign out.' };
  }
}

export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}
