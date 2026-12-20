import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  buildIsReadyToPayRequest,
  buildPaymentDataRequest,
  extractGooglePayToken,
  formatGooglePayError,
  GooglePayClient,
  loadGooglePayClient,
} from '../services/googlePay';

export interface GooglePaySlotProps {
  amount: number;
  disabled?: boolean;
  onPaymentSuccess: (paymentToken: string) => void;
  onPaymentFailed: (errorMessage: string) => void;
}

type SlotStatus = 'loading' | 'ready' | 'unavailable';

export const GooglePaySlot: React.FC<GooglePaySlotProps> = ({
  amount,
  disabled = false,
  onPaymentSuccess,
  onPaymentFailed,
}) => {
  const [status, setStatus] = useState<SlotStatus>('loading');
  const [unavailableMessage, setUnavailableMessage] = useState<string>('');
  const [processing, setProcessing] = useState(false);
  const [initAttempt, setInitAttempt] = useState(0);

  const clientRef = useRef<GooglePayClient | null>(null);
  const buttonContainerRef = useRef<HTMLDivElement | null>(null);

  const latestPropsRef = useRef({
    amount,
    disabled,
    processing,
    onPaymentSuccess,
    onPaymentFailed,
  });

  latestPropsRef.current = {
    amount,
    disabled,
    processing,
    onPaymentSuccess,
    onPaymentFailed,
  };

  const handlePayClick = useCallback(async () => {
    const current = latestPropsRef.current;
    const client = clientRef.current;
    if (!client || current.disabled || current.processing) return;

    setProcessing(true);
    try {
      const paymentData = await client.loadPaymentData(buildPaymentDataRequest(current.amount));
      const token = extractGooglePayToken(paymentData);
      if (!token) {
        current.onPaymentFailed(
          'Google Pay did not return a payment token. Your seat lock is still active—please retry.'
        );
        return;
      }
      current.onPaymentSuccess(token);
    } catch (err) {
      current.onPaymentFailed(formatGooglePayError(err));
    } finally {
      setProcessing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    setUnavailableMessage('');

    const initGooglePay = async () => {
      try {
        const client = await loadGooglePayClient();
        if (!active) return;

        const readiness = await client.isReadyToPay(buildIsReadyToPayRequest());
        if (!active) return;

        if (!readiness.result) {
          setUnavailableMessage(
            'Google Pay is not available in this browser or device. Try Chrome or another supported browser.'
          );
          setStatus('unavailable');
          return;
        }

        clientRef.current = client;
        setStatus('ready');
      } catch (err) {
        if (!active) return;
        const message = formatGooglePayError(err);
        setUnavailableMessage(message);
        setStatus('unavailable');
        latestPropsRef.current.onPaymentFailed(message);
      }
    };

    void initGooglePay();

    return () => {
      active = false;
    };
  }, [initAttempt]);

  useEffect(() => {
    const container = buttonContainerRef.current;
    const client = clientRef.current;
    if (status !== 'ready' || !container || !client) return;

    container.replaceChildren();
    const button = client.createButton({
      onClick: () => {
        void handlePayClick();
      },
      buttonColor: 'white',
      buttonType: 'pay',
      buttonSizeMode: 'fill',
    });
    container.appendChild(button);

    return () => {
      container.replaceChildren();
    };
  }, [status, handlePayClick]);

  const isInteractionBlocked = disabled || processing;

  return (
    <div className="rounded-[4px] border border-white/[0.12] bg-[#141418] p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <h3 className="text-sm font-semibold text-white">Google Pay Checkout</h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Google Pay TEST environment · No real card will be charged
          </p>
        </div>
        <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
      </div>

      <div className="mt-5">
        {status === 'loading' && (
          <div
            role="status"
            aria-live="polite"
            className="w-full h-12 rounded-[4px] border border-white/[0.10] bg-[#1A1A21] text-zinc-300 text-xs font-medium flex items-center justify-center gap-2.5"
          >
            <Loader2 className="h-4 w-4 animate-spin text-zinc-300" />
            <span>Loading Google Pay...</span>
          </div>
        )}

        {status === 'ready' && (
          <div className="space-y-3">
            <div
              aria-disabled={isInteractionBlocked}
              aria-busy={processing}
              className={`w-full h-12 transition-opacity ${
                isInteractionBlocked ? 'opacity-50 pointer-events-none select-none' : ''
              }`}
            >
              <div ref={buttonContainerRef} className="w-full h-12" />
            </div>

            {(processing || disabled) && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center justify-center gap-2 text-xs text-zinc-300"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
                <span>
                  {processing ? 'Authorizing with Google Pay...' : 'Finalizing your booking...'}
                </span>
              </div>
            )}
          </div>
        )}

        {status === 'unavailable' && (
          <div className="rounded-[4px] border border-amber-500/35 bg-amber-500/10 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-100 leading-relaxed">
              <AlertCircle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white">Google Pay Unavailable</div>
                <p className="mt-1 text-zinc-300">
                  {unavailableMessage ||
                    'Google Pay could not be initialized. Check your browser support or disable ad-blockers.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setInitAttempt((n) => n + 1)}
              className="w-full h-9 rounded-[4px] border border-white/[0.14] bg-[#1A1A21] hover:border-white/30 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium text-zinc-200 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry Google Pay</span>
            </button>
          </div>
        )}
      </div>

      <p className="mt-4 text-[11px] text-zinc-500 leading-relaxed">
        Amount payable:{' '}
        <span className="font-mono-num text-zinc-300">₹{amount.toLocaleString('en-IN')}</span>{' '}
        (INR). Cancelled or failed attempts preserve your remaining 5-minute seat lock countdown.
      </p>
    </div>
  );
};
