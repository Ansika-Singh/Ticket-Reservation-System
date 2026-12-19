import React, { useEffect } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Ticket } from 'lucide-react';
import { BookingRecord } from '../models/ticket.models';

interface PaymentSuccessSplashProps {
  booking: BookingRecord;
  onComplete: () => void;
}

/**
 * Full-screen animated confirmation splash shown immediately after payment succeeds,
 * before seamlessly transitioning into the digital ticket stub.
 */
export const PaymentSuccessSplash: React.FC<PaymentSuccessSplashProps> = ({
  booking,
  onComplete,
}) => {
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onComplete();
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [onComplete]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="payment-splash-title"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0D0D0F] px-6 overflow-hidden"
    >
      {/* Expanding ambient spotlight glow */}
      <motion.div
        aria-hidden="true"
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1.35, opacity: 1 }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        className="pointer-events-none absolute h-[520px] w-[520px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(16,185,129,0.22) 0%, rgba(239,35,26,0.08) 45%, rgba(13,13,15,0) 72%)',
        }}
      />

      <div className="relative z-10 flex flex-col items-center text-center max-w-lg w-full">
        {/* Expanding concentric rings + self-drawing checkmark */}
        <div className="relative flex h-28 w-28 items-center justify-center mb-8">
          <motion.div
            initial={{ scale: 0.5, opacity: 0.8 }}
            animate={{ scale: 1.75, opacity: 0 }}
            transition={{ duration: 1.15, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-full border border-emerald-400/60"
          />
          <motion.div
            initial={{ scale: 0.6, opacity: 0.6 }}
            animate={{ scale: 1.35, opacity: 0 }}
            transition={{ duration: 1.15, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 rounded-full border border-emerald-400/40"
          />

          <motion.div
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex h-24 w-24 items-center justify-center rounded-full border border-emerald-400/50 bg-emerald-500/15 shadow-[0_0_50px_rgba(16,185,129,0.28)]"
          >
            <svg viewBox="0 0 52 52" className="h-12 w-12" fill="none">
              <motion.path
                d="M14 27.5 L22.5 36 L38.5 17.5"
                stroke="#34D399"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.5, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
          </motion.div>
        </div>

        {/* Headline & Confirmation Details */}
        <motion.div
          initial={{ y: 18, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-2"
        >
          <p className="font-mono-num text-xs uppercase tracking-[0.24em] text-emerald-400">
            Payment Authorized · {booking.bookingId}
          </p>
          <h1
            id="payment-splash-title"
            className="font-display text-4xl sm:text-5xl font-bold uppercase tracking-tight text-white"
          >
            Booking Confirmed
          </h1>
          <p className="text-sm text-zinc-400">
            Your seats are secured and your digital QR ticket is ready.
          </p>
        </motion.div>

        {/* Compact Confirmation Summary Strip */}
        <motion.div
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.45, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="mt-8 w-full rounded-[4px] border border-white/[0.12] bg-[#141418]/90 px-5 py-4 text-left"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="font-display text-xl font-bold uppercase text-white truncate">
                {booking.eventName}
              </div>
              <div className="mt-1 text-xs text-zinc-400 truncate">
                {booking.venue} · {booking.location}
              </div>
              <div className="mt-2 font-mono-num text-xs text-zinc-300">
                {booking.eventDate} · {booking.showTime}
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="text-[11px] text-zinc-500">Seats</div>
              <div className="font-mono-num text-sm font-semibold text-white">
                {booking.seatIds.join(', ')}
              </div>
              <div className="mt-1.5 font-mono-num text-base font-bold text-emerald-400">
                ₹{booking.totalAmount.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Smooth Auto-Redirect Progress Bar + Instant Skip CTA */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.55 }}
          className="mt-7 w-full flex flex-col items-center gap-4"
        >
          <div className="w-full h-1 rounded-full bg-white/[0.08] overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 2.35, ease: 'linear' }}
              style={{ transformOrigin: '0% 50%' }}
              className="h-full w-full bg-emerald-400"
            />
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="inline-flex items-center gap-2 rounded-[4px] border border-white/[0.14] bg-[#18181D] hover:border-white/30 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-zinc-200 hover:text-white transition-colors"
          >
            <Ticket className="h-3.5 w-3.5 text-[#EF231A]" />
            <span>Open Digital Ticket</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </motion.div>
      </div>
    </motion.div>
  );
};
