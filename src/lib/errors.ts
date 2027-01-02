/**
 * Maps database, network, authentication, and API errors to clear,
 * user-friendly messages without exposing raw internal details.
 */

export function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = extractRawMessage(error).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('fetch failed') ||
    msg.includes('err_internet_disconnected') ||
    msg.includes('offline')
  );
}

export function isAuthExpiredError(error: unknown): boolean {
  const code = extractCode(error).toUpperCase();
  const msg = extractRawMessage(error).toLowerCase();
  return (
    code === 'PGRST301' ||
    msg.includes('jwt expired') ||
    msg.includes('token is expired') ||
    msg.includes('invalid jwt') ||
    msg.includes('refresh token not found') ||
    msg.includes('session not found') ||
    msg.includes('auth session missing')
  );
}

function extractCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && (error as { code?: unknown }).code) {
    return String((error as { code: unknown }).code);
  }
  return '';
}

function extractRawMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message?: unknown }).message === 'string'
  ) {
    return (error as { message: string }).message;
  }
  return '';
}

export function toFriendlyError(error: unknown, fallback: string): string {
  if (isNetworkError(error)) {
    return 'Unable to reach the server. Check your internet connection and try again.';
  }

  if (isAuthExpiredError(error)) {
    return 'Your session has expired. Please sign in again to continue.';
  }

  const code = extractCode(error);
  if (code === '23505') return 'A record with these details already exists.';
  if (code === '42501') return 'You do not have permission to perform this action.';
  if (code === '23503') {
    return 'This record is linked to existing historical records and cannot be removed.';
  }
  if (code === 'PGRST116') return 'The requested record could not be found.';
  if (code === '22P02' || code === '23514') {
    return 'Some provided details are invalid. Please review your input and try again.';
  }
  if (code === '23502') {
    return 'Please complete all required fields before saving.';
  }

  const raw = extractRawMessage(error).trim();
  const lower = raw.toLowerCase();

  if (lower.includes('duplicate key') || lower.includes('already exists')) {
    return 'A record with these details already exists.';
  }
  if (lower.includes('permission denied') || lower.includes('row-level security')) {
    return 'You do not have permission to perform this action.';
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return 'The request took too long to complete. Please try again.';
  }
  if (lower.includes('too many requests') || lower.includes('rate limit')) {
    return 'Too many requests in a short time. Please wait a moment and try again.';
  }

  // Avoid showing raw JSON/stack/SQL internals to users
  if (!raw || raw.length > 180 || lower.includes('syntaxerror') || lower.includes('postgres')) {
    return fallback;
  }
  return raw;
}

export function toFriendlyHttpError(status: number, serverMessage?: string, fallback?: string): string {
  if (status === 401) {
    return 'Your session has expired or is unauthorized. Please sign in again.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (status === 404) {
    return serverMessage || 'The requested record could not be found.';
  }
  if (status === 409) {
    return serverMessage || 'A record with these details already exists.';
  }
  if (status === 400 || status === 422) {
    return serverMessage || 'Please check the entered details and try again.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status >= 500) {
    return 'The studio server encountered a temporary error. Please try again shortly.';
  }
  return serverMessage || fallback || 'Something went wrong. Please try again.';
}

export async function parseJsonSafe<T>(response: Response): Promise<T | null> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    return null;
  }
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
