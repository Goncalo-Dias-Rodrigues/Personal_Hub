export interface ToastOptions {
  tone?: 'neutral' | 'error';
  undoLabel?: string;
  onUndo?: () => Promise<void> | void;
}

export type ShowToastFn = (message: string, options?: ToastOptions) => void;

export async function extractError(
  res: Response,
  fallbackError?: string
): Promise<string> {
  try {
    const data = await res.json();
    if (data && typeof data.error === 'string' && data.error) {
      return data.error;
    }
  } catch {
    // ignore parse failure
  }
  return fallbackError || `Request failed (${res.status})`;
}

export async function requestJson<T>(
  input: RequestInfo | URL,
  init?: RequestInit,
  fallbackError?: string
): Promise<T> {
  const res = await fetch(input, init);
  if (!res.ok) {
    throw new Error(await extractError(res, fallbackError));
  }
  return (await res.json()) as T;
}

export async function requestJsonWithToast<T>(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  fallbackError: string,
  showToast: ShowToastFn
): Promise<T> {
  try {
    return await requestJson<T>(input, init, fallbackError);
  } catch (err) {
    const msg = err instanceof Error ? err.message : fallbackError;
    showToast(msg, { tone: 'error' });
    throw err instanceof Error ? err : new Error(msg);
  }
}
