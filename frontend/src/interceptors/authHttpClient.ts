import { ApiErrorShape } from '../models/ticket.models';

export class HttpApiError extends Error {
  status: number;
  body?: Partial<ApiErrorShape> & { unavailableSeats?: string[] };

  constructor(
    status: number,
    message: string,
    body?: Partial<ApiErrorShape> & { unavailableSeats?: string[] }
  ) {
    super(message);
    this.name = 'HttpApiError';
    this.status = status;
    this.body = body;
  }
}

let currentAuthTokenProvider: () => string | null = () => null;

/**
 * Mirrors Angular HttpInterceptor pattern: registers the active Firebase / Demo Bearer token
 * provider so all Cloud API Gateway requests receive `Authorization: Bearer <token>`.
 */
export function registerAuthTokenProvider(provider: () => string | null): void {
  currentAuthTokenProvider = provider;
}

export interface AuthRequestOptions extends RequestInit {
  attachAuthHeader?: boolean;
  timeoutMs?: number;
}

export async function authFetchJson<T>(
  url: string,
  options: AuthRequestOptions = {}
): Promise<T> {
  const { attachAuthHeader = false, timeoutMs = 6000, headers, ...rest } = options;

  const mergedHeaders = new Headers(headers);
  if (!mergedHeaders.has('Accept')) {
    mergedHeaders.set('Accept', 'application/json');
  }
  if (rest.body && !mergedHeaders.has('Content-Type')) {
    mergedHeaders.set('Content-Type', 'application/json');
  }

  if (attachAuthHeader) {
    const token = currentAuthTokenProvider();
    if (token) {
      mergedHeaders.set('Authorization', `Bearer ${token}`);
    }
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...rest,
      headers: mergedHeaders,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json().catch(() => undefined) : undefined;

    if (!response.ok) {
      const message =
        payload?.message ||
        payload?.error ||
        `Request failed with status ${response.status}`;
      throw new HttpApiError(response.status, message, payload);
    }

    return payload as T;
  } catch (err) {
    if (err instanceof HttpApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new HttpApiError(503, 'Request timed out contacting backend service');
    }
    throw new HttpApiError(503, 'Service unavailable or unreachable');
  } finally {
    window.clearTimeout(timeoutId);
  }
}
