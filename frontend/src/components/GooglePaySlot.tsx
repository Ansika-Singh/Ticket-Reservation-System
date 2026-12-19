import React, { useState } from 'react';
import { CreditCard, ShieldCheck, XCircle } from 'lucide-react';

/**
 * Isolated payment slot mirroring Angular `<app-google-pay-slot>` contract for Role 5.
 * Accepts `amount` and emits `onPaymentSuccess(token)` or `onPaymentFailed(reason)`.
 */
export interface GooglePaySlotProps {
  amount: number;
  disabled?: boolean;
  onPaymentSuccess: (paymentToken: string) => void;
  onPaymentFailed: (errorMessage: string) => void;
}

export const GooglePaySlot: React.FC<GooglePaySlotProps> = ({
  amount,
  disabled = false,
  onPaymentSuccess,
  onPaymentFailed,
}) => {
  const [processing, setProcessing] = useState<'pay' | 'decline' | null>(null);

  const handleTestPay = () => {
    if (disabled || processing) return;
    setProcessing('pay');
    window.setTimeout(() => {
      const token = `gpay_test_tok_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      setProcessing(null);
      onPaymentSuccess(token);
    }, 650);
  };

  const handleSimulateDecline = () => {
    if (disabled || processing) return;
    setProcessing('decline');
    window.setTimeout(() => {
      setProcessing(null);
      onPaymentFailed(
        'Google Pay TEST authorization declined by issuer (ERR_DECLINED_TEST). Your seat lock is still active—retry payment before the timer expires.'
      );
    }, 450);
  };

  return (
    <div className="rounded-[4px] border border-white/[0.12] bg-[#141418] p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div>
          <h3 className="text-sm font-semibold text-white">Google Pay Checkout Slot</h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Isolated TEST MODE integration boundary · No real card will be charged
          </p>
        </div>
        <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
      </div>

      <div className="mt-5 space-y-3">
        {/* Primary Google Pay TEST MODE button */}
        <button
          type="button"
          disabled={disabled || processing !== null}
          onClick={handleTestPay}
          className="w-full h-12 rounded-[4px] bg-white hover:bg-zinc-100 disabled:opacity-50 disabled:cursor-not-allowed text-[#0D0D0F] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          {processing === 'pay' ? (
            <span>Authorizing Google Pay TEST...</span>
          ) : (
            <>
              <CreditCard className="h-4 w-4 text-[#0D0D0F]" />
              <span>
                Pay ₹{amount.toLocaleString('en-IN')} with Google Pay (TEST MODE)
              </span>
            </>
          )}
        </button>

        {/* Payment Decline Verification Button (preserves lock timer) */}
        <button
          type="button"
          disabled={disabled || processing !== null}
          onClick={handleSimulateDecline}
          className="w-full h-10 rounded-[4px] border border-white/[0.14] bg-[#1A1A21] hover:border-[#EF231A]/60 hover:text-red-200 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium text-zinc-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <XCircle className="h-3.5 w-3.5 text-[#EF231A]" />
          <span>
            {processing === 'decline'
              ? 'Simulating issuer decline...'
              : 'Simulate Payment Decline'}
          </span>
        </button>
      </div>

      <p className="mt-4 text-[11px] text-zinc-500 leading-relaxed">
        Amount passed to slot:{' '}
        <span className="font-mono-num text-zinc-300">₹{amount.toLocaleString('en-IN')}</span>.
        Declined attempts preserve your remaining 5-minute seat lock countdown.
      </p>
    </div>
  );
};
