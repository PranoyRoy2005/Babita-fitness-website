import { requireSupabase, supabase } from './client';
import { isNetworkError } from '../errors';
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
    return {
      data: null,
      error: 'Authentication service is not configured. Contact the studio administrator.',
    };
  }
  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (authError || !authData.user || !authData.session) {
      if (isNetworkError(authError)) {
        return {
          data: null,
          error: 'Unable to reach the sign-in server. Check your internet connection and try again.',
        };
      }
      return {
        data: null,
        error: 'Invalid email or password. Please check your credentials and try again.',
      };
    }

    const { data: userRow, error: profileError } = await supabase
      .from('users')
      .select('id, email, role, is_active')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (profileError || !userRow) {
      await supabase.auth.signOut();
      return {
        data: null,
        error: 'This account is not authorized to access Babita Fitness. Contact the studio administrator.',
      };
    }
    if (!userRow.is_active) {
      await supabase.auth.signOut();
      return {
        data: null,
        error: 'This studio account is currently inactive. Contact the studio administrator.',
      };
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
      error: isNetworkError(err)
        ? 'Unable to reach the sign-in server. Check your internet connection and try again.'
        : 'Unable to complete sign-in right now. Please try again.',
    };
  }
}

/**
 * Restores an active Supabase session on page reload, validates the JWT against
 * Supabase Auth (getUser), and verifies active role status from public.users.
 */
export async function getCurrentSupabaseSession(): Promise<DbResult<SupabaseAuthSession>> {
  if (!supabase) return { data: null, error: null };
  try {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !sessionData.session) {
      return { data: null, error: null };
    }

    const { data: verifiedAuth, error: verifyError } = await supabase.auth.getUser();
    if (verifyError || !verifiedAuth.user) {
      await supabase.auth.signOut();
      return { data: null, error: null };
    }

    const { data: userRow, error: profileError } = await supabase
      .from('users')
      .select('id, email, role, is_active')
      .eq('id', verifiedAuth.user.id)
      .maybeSingle();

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
      return {
        data: null,
        error: isNetworkError(error)
          ? 'Unable to reach the server. Check your internet connection and try again.'
          : 'Unable to send reset instructions right now. Please try again later.',
      };
    }
    return { data: true, error: null };
  } catch (err) {
    return {
      data: null,
      error: isNetworkError(err)
        ? 'Unable to reach the server. Check your internet connection and try again.'
        : 'Unable to send reset instructions right now.',
    };
  }
}

/**
 * Completes a password recovery flow for the currently verified recovery session.
 */
export async function updatePasswordWithSupabase(newPassword: string): Promise<DbResult<true>> {
  if (!supabase) {
    return { data: null, error: 'Authentication service is not configured.' };
  }
  if (!newPassword || newPassword.length < 8) {
    return { data: null, error: 'New password must be at least 8 characters long.' };
  }
  try {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) {
      return { data: null, error: 'Unable to update password. Please request a new reset link.' };
    }
    return { data: true, error: null };
  } catch {
    return { data: null, error: 'Unable to update password right now.' };
  }
}

export async function signOutFromSupabase(): Promise<DbResult<true>> {
  try {
    const client = requireSupabase();
    const { error } = await client.auth.signOut({ scope: 'global' });
    if (error) {
      await client.auth.signOut({ scope: 'local' });
    }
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
