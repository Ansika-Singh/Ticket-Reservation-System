export type ApiMode = 'MOCK' | 'LOCAL_SEARCH' | 'LIVE_GATEWAY';

export interface AppEnvironment {
  production: boolean;
  apiMode: ApiMode;
  localSearchUrl: string;
  gatewayUrl: string;
  lockDurationSeconds: number;
  convenienceFeeRate: number;
  maxSeatsPerTransaction: number;
}

const API_MODE_STORAGE_KEY = 'bookhub_api_mode_v1';

export const environment: AppEnvironment = {
  production: false,
  apiMode: 'MOCK',
  localSearchUrl: 'http://localhost:8081',
  gatewayUrl: 'https://api-gateway-placeholder.uc.gateway.dev',
  lockDurationSeconds: 300,
  convenienceFeeRate: 0.08,
  maxSeatsPerTransaction: 6,
};

export function getSavedApiMode(): ApiMode {
  try {
    const saved = localStorage.getItem(API_MODE_STORAGE_KEY);
    if (saved === 'MOCK' || saved === 'LOCAL_SEARCH' || saved === 'LIVE_GATEWAY') {
      return saved;
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return environment.apiMode;
}

export function saveApiMode(mode: ApiMode): void {
  environment.apiMode = mode;
  try {
    localStorage.setItem(API_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage write errors
  }
}
