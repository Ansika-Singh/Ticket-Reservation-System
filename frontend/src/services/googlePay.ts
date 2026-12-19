const GOOGLE_PAY_SCRIPT_SRC = 'https://pay.google.com/gp/p/js/pay.js';
const GOOGLE_PAY_LOAD_TIMEOUT_MS = 10000;

export type GooglePayAuthMethod = 'PAN_ONLY' | 'CRYPTOGRAM_3DS';
export type GooglePayCardNetwork = 'VISA' | 'MASTERCARD';

export interface GooglePayIsReadyToPayRequest {
  apiVersion: 2;
  apiVersionMinor: 0;
  allowedPaymentMethods: Array<{
    type: 'CARD';
    parameters: {
      allowedAuthMethods: GooglePayAuthMethod[];
      allowedCardNetworks: GooglePayCardNetwork[];
    };
  }>;
}

export interface GooglePayPaymentDataRequest {
  apiVersion: 2;
  apiVersionMinor: 0;
  allowedPaymentMethods: Array<{
    type: 'CARD';
    parameters: {
      allowedAuthMethods: GooglePayAuthMethod[];
      allowedCardNetworks: GooglePayCardNetwork[];
    };
    tokenizationSpecification: {
      type: 'PAYMENT_GATEWAY';
      parameters: {
        gateway: string;
        gatewayMerchantId: string;
      };
    };
  }>;
  merchantInfo: {
    merchantName: string;
  };
  transactionInfo: {
    totalPriceStatus: 'FINAL';
    totalPrice: string;
    currencyCode: 'INR';
    countryCode: 'IN';
  };
}

export interface GooglePayPaymentData {
  paymentMethodData?: {
    tokenizationData?: {
      token?: string;
    };
  };
}

export interface GooglePayButtonOptions {
  onClick: () => void;
  buttonColor?: 'default' | 'black' | 'white';
  buttonType?: 'buy' | 'donate' | 'plain' | 'pay' | 'checkout' | 'order' | 'subscribe' | 'book';
  buttonSizeMode?: 'static' | 'fill';
}

export interface GooglePayClient {
  isReadyToPay(request: GooglePayIsReadyToPayRequest): Promise<{ result: boolean }>;
  createButton(options: GooglePayButtonOptions): HTMLElement;
  loadPaymentData(request: GooglePayPaymentDataRequest): Promise<GooglePayPaymentData>;
}

interface GooglePayErrorLike {
  statusCode?: string;
  statusMessage?: string;
  message?: string;
}

declare global {
  interface Window {
    google?: {
      payments?: {
        api?: {
          PaymentsClient: new (options: { environment: 'TEST' | 'PRODUCTION' }) => GooglePayClient;
        };
      };
    };
  }
}

const ALLOWED_AUTH_METHODS: GooglePayAuthMethod[] = ['PAN_ONLY', 'CRYPTOGRAM_3DS'];
const ALLOWED_CARD_NETWORKS: GooglePayCardNetwork[] = ['VISA', 'MASTERCARD'];

const BASE_CARD_PAYMENT_METHOD = {
  type: 'CARD' as const,
  parameters: {
    allowedAuthMethods: ALLOWED_AUTH_METHODS,
    allowedCardNetworks: ALLOWED_CARD_NETWORKS,
  },
};

const CARD_PAYMENT_METHOD = {
  ...BASE_CARD_PAYMENT_METHOD,
  tokenizationSpecification: {
    type: 'PAYMENT_GATEWAY' as const,
    parameters: {
      gateway: 'example',
      gatewayMerchantId: 'exampleGatewayMerchantId',
    },
  },
};

let sdkLoadPromise: Promise<GooglePayClient> | null = null;

function createTestPaymentsClient(): GooglePayClient {
  const PaymentsClient = window.google?.payments?.api?.PaymentsClient;
  if (!PaymentsClient) {
    throw new Error('Google Pay SDK loaded without PaymentsClient.');
  }
  return new PaymentsClient({ environment: 'TEST' });
}

export function loadGooglePayClient(): Promise<GooglePayClient> {
  if (window.google?.payments?.api?.PaymentsClient) {
    return Promise.resolve(createTestPaymentsClient());
  }

  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise<GooglePayClient>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${GOOGLE_PAY_SCRIPT_SRC}"]`
    );
    const script = existingScript ?? document.createElement('script');

    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timeoutId);
      script.removeEventListener('load', handleLoad);
      script.removeEventListener('error', handleError);
    };

    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      script.remove();
      sdkLoadPromise = null;
      reject(new Error(message));
    };

    const handleLoad = () => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        resolve(createTestPaymentsClient());
      } catch (err) {
        sdkLoadPromise = null;
        reject(err instanceof Error ? err : new Error('Failed to initialize Google Pay client.'));
      }
    };

    const handleError = () => {
      fail('Unable to load Google Pay SDK. Check your connection or disable ad-blockers and retry.');
    };

    const timeoutId = window.setTimeout(() => {
      fail('Google Pay SDK timed out while loading. It may be blocked by an ad-blocker or network policy.');
    }, GOOGLE_PAY_LOAD_TIMEOUT_MS);

    script.addEventListener('load', handleLoad);
    script.addEventListener('error', handleError);

    if (!existingScript) {
      script.src = GOOGLE_PAY_SCRIPT_SRC;
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return sdkLoadPromise;
}

export function buildIsReadyToPayRequest(): GooglePayIsReadyToPayRequest {
  return {
    apiVersion: 2,
    apiVersionMinor: 0,
    allowedPaymentMethods: [BASE_CARD_PAYMENT_METHOD],
  };
}

export function buildPaymentDataRequest(amount: number): GooglePayPaymentDataRequest {
  return {
    apiVersion: 2,
    apiVersionMinor: 0,
    allowedPaymentMethods: [CARD_PAYMENT_METHOD],
    merchantInfo: {
      merchantName: 'BookHub (TEST)',
    },
    transactionInfo: {
      totalPriceStatus: 'FINAL',
      totalPrice: Math.max(0, amount).toFixed(2),
      currencyCode: 'INR',
      countryCode: 'IN',
    },
  };
}

export function extractGooglePayToken(paymentData: GooglePayPaymentData): string | null {
  const token = paymentData.paymentMethodData?.tokenizationData?.token;
  return typeof token === 'string' && token.trim().length > 0 ? token : null;
}

export function formatGooglePayError(error: unknown): string {
  const err = (error ?? {}) as GooglePayErrorLike;
  if (err.statusCode === 'CANCELED') {
    return 'Google Pay checkout was cancelled. Your seat lock is still active—retry payment before the timer expires.';
  }
  if (typeof err.statusMessage === 'string' && err.statusMessage.trim().length > 0) {
    return `Google Pay authorization failed: ${err.statusMessage}`;
  }
  if (typeof err.message === 'string' && err.message.trim().length > 0) {
    return err.message;
  }
  return 'Google Pay authorization failed. Your seat lock is still active—please retry payment.';
}
