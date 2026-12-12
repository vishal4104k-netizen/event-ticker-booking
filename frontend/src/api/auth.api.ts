import { AuthResponseData } from '../types';
import { apiRequest } from './client';

export function registerUser(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthResponseData> {
  return apiRequest<AuthResponseData>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthResponseData> {
  return apiRequest<AuthResponseData>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}
