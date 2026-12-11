import type { APIRequestContext } from '@playwright/test';
import { env } from '../../config/env';
import type { ApiEnvelope } from './models';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiResponse<T> {
  status: number;
  body: ApiEnvelope<T>;
}

/**
 * Thin wrapper over Playwright's APIRequestContext. Never throws on non-2xx:
 * the status and body go back to the test, so negative scenarios assert them directly.
 */
export class BaseApiClient {
  constructor(
    protected readonly request: APIRequestContext,
    protected readonly token?: string,
  ) {}

  protected async send<T>(
    method: HttpMethod,
    path: string,
    body?: unknown,
    token: string | undefined = this.token,
  ): Promise<ApiResponse<T>> {
    const response = await this.request.fetch(env.API_BASE_URL + path, {
      method,
      data: body,
      headers: token ? { token } : undefined,
    });
    const text = await response.text();
    return { status: response.status(), body: parseEnvelope<T>(text, response.ok()) };
  }
}

function parseEnvelope<T>(text: string, ok: boolean): ApiEnvelope<T> {
  // An empty body (e.g. 204 No Content) carries no envelope: success follows the status.
  if (text.trim() === '') return { success: ok, timestamp: '' };
  try {
    return JSON.parse(text) as ApiEnvelope<T>;
  } catch {
    // Non-JSON answer (proxy error page, crash): keep it readable in the assertion diff.
    return { success: false, timestamp: '', error: `Non-JSON response: ${text.slice(0, 200)}` };
  }
}
