import type {
  CsrfResponseData,
  LoginInput,
  LoginResponseData,
  MeResponseData,
  SessionResponseData,
} from '@campusdesk/shared';
import { apiRequest } from './client.js';

export async function loginRequest(input: LoginInput): Promise<LoginResponseData> {
  const result = await apiRequest<LoginResponseData>('/api/auth/login', {
    method: 'POST',
    body: input,
    skipCsrf: true,
    ignoreUnauthorized: true,
  });
  return result.data;
}

export async function logoutRequest(): Promise<void> {
  await apiRequest<{ message: string }>('/api/auth/logout', {
    method: 'POST',
    body: {},
    ignoreUnauthorized: true,
  });
}

export async function getSessionRequest(): Promise<SessionResponseData> {
  const result = await apiRequest<SessionResponseData>('/api/auth/session', {
    method: 'GET',
    ignoreUnauthorized: true,
  });
  return result.data;
}

export async function getCsrfRequest(): Promise<CsrfResponseData> {
  const result = await apiRequest<CsrfResponseData>('/api/auth/csrf', {
    method: 'GET',
  });
  return result.data;
}

export async function getMeRequest(): Promise<MeResponseData> {
  const result = await apiRequest<MeResponseData>('/api/me', {
    method: 'GET',
  });
  return result.data;
}
