import type { Request } from 'express';

export interface ApiErrorShape {
  timestamp: string;
  status: number;
  error: string;
  message: string;
}

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  authSource: 'firebase' | 'demo';
}

export interface GatewayRequest extends Request {
  user?: AuthenticatedUser;
}

const STATUS_REASONS: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
};

export function buildApiError(status: number, message: string): ApiErrorShape {
  return {
    timestamp: new Date().toISOString(),
    status,
    error: STATUS_REASONS[status] ?? 'Error',
    message,
  };
}
