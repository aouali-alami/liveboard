import { useAuthStore } from '../stores/auth';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
}

/** Calls the REST API on the app's own origin, attaching the session token when there is one. */
export async function api<T>(
  path: string,
  { method = 'GET', body }: RequestOptions = {},
): Promise<T> {
  const { token, signOut } = useAuthStore.getState();

  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    // An expired session is not recoverable in place: send the user back to sign in.
    if (response.status === 401 && token) signOut();
    throw new ApiError(response.status, await errorMessage(response));
  }
  return (await response.json()) as T;
}

async function errorMessage(response: Response): Promise<string> {
  const data: { message?: string | string[] } | null = await response.json().catch(() => null);
  if (Array.isArray(data?.message)) return data.message.join('. ');
  return data?.message ?? 'The server could not be reached. Check that the API is running.';
}
