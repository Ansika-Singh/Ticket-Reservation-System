import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Clock, Lock, TimerOff } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { environment } from '../environments/environment';
import { BookingRecord } from '../models/ticket.models';
import { BookingService, isLockConflictError } from '../services/bookingService';
import { BookingStepper } from '../components/BookingStepper';
import { EventPoster } from '../components/EventPoster';
import { GooglePaySlot } from '../components/GooglePaySlot';
import { PaymentSuccessSplash } from '../components/PaymentSuccessSplash';

function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, totalSeconds);
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    apiMode,
    currentUser,
    activeLock,
    refreshActiveLock,
    pushToast,
    bumpSeatMapVersion,
  } = useAppContext();

  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    if (!activeLock) return 0;
    return Math.max(0, Math.ceil((activeLock.expiresAt - Date.now()) / 1000));
  });
  const [timedOutEventId, setTimedOutEventId] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Track active lock snapshot so timeout modal can still navigate back to /event/:id after release
  const lockRef = useRef(activeLock);
  useEffect(() => {
    if (activeLock) {
      lockRef.current = activeLock;
    }
  }, [activeLock]);

  const triggerTimeoutRelease = useCallback(() => {
    const current = lockRef.current;
    if (!current) return;
    BookingService.releaseLock(current.eventId, current.seatIds, current.userId);
    refreshActiveLock();
    bumpSeatMapVersion();
    setTimedOutEventId(current.eventId);
  }, [refreshActiveLock, bumpSeatMapVersion]);

  useEffect(() => {
    if (!activeLock || timedOutEventId || confirmedBooking) return;

    const updateTick = () => {
      const remaining = Math.max(0, Math.ceil((activeLock.expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        triggerTimeoutRelease();
      }
    };

    updateTick();
    const timer = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(timer);
  }, [activeLock, timedOutEventId, confirmedBooking, triggerTimeoutRelease]);

  // Full-screen animated confirmation splash after payment succeeds
  if (confirmedBooking) {
    return (
      <PaymentSuccessSplash
        booking={confirmedBooking}
        onComplete={() =>
          navigate(`/booking-confirmation/${confirmedBooking.bookingId}`, { replace: true })
        }
      />
    );
  }

  // Guarded Route: Redirect to `/` if no seats are locked (and timeout/confirmation screens are not displayed)
  if (!activeLock && !timedOutEventId) {
    return <Navigate to="/" replace />;
  }

  // Reservation Timed Out Modal -> returns user to `/event/:id`
  if (timedOutEventId) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="timeout-modal-title"
          className="w-full max-w-md rounded-[4px] border border-[#EF231A]/45 bg-[#16161B] p-6 sm:p-7 shadow-2xl text-center"
        >
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#EF231A]/15 text-[#EF231A]">
            <TimerOff className="h-6 w-6" />
          </div>
          <h2
            id="timeout-modal-title"
            className="font-display text-2xl font-bold uppercase text-white"
          >
            Reservation Timed Out — Seats Released
          </h2>
          <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed">
            Your 5-minute seat lock has expired and the seats have been released back to the auditorium map for other fans.
          </p>
          <button
            type="button"
            onClick={() => navigate(`/event/${timedOutEventId}`, { replace: true })}
            className="mt-6 w-full h-11 rounded-[4px] bg-[#EF231A] hover:bg-[#D91B12] text-xs font-semibold uppercase tracking-[0.1em] text-white transition-colors"
          >
            Return to Seat Map
          </button>
        </div>
      </div>
    );
  }

  // Safe non-null activeLock below
  const lock = activeLock!;
  const baseFare = lock.seatIds.length * lock.unitPrice;
  const convenienceFee = Math.round(baseFare * environment.convenienceFeeRate);
  const totalAmount = baseFare + convenienceFee;
  const isUrgent = secondsLeft < 60;

  const handlePaymentSuccess = async (paymentToken: string) => {
    setConfirming(true);
    setPaymentError(null);
    try {
      const booking = await BookingService.confirmBooking(
        {
          eventId: lock.eventId,
          seatIds: lock.seatIds,
          userId: currentUser.id,
          paymentToken,
          totalAmount,
        },
        {
          eventName: lock.eventName,
          venue: lock.venue,
          location: lock.location,
          eventDate: lock.eventDate,
          showTime: lock.showTime,
          category: lock.category,
          posterUrl: lock.posterUrl,
        },
        apiMode
      );

      refreshActiveLock();
      bumpSeatMapVersion();
      setConfirmedBooking(booking);
    } catch (err) {
      if (isLockConflictError(err)) {
        setPaymentError(err.message);
      } else {
        setPaymentError('Unable to finalize booking. Please retry payment.');
      }
    } finally {
      setConfirming(false);
    }
  };

  const handlePaymentFailed = (reason: string) => {
    setPaymentError(reason);
    pushToast('Payment declined — your seat lock timer is still active.', 'error');
  };

  const handleCancelLock = () => {
    BookingService.releaseLock(lock.eventId, lock.seatIds, lock.userId);
    refreshActiveLock();
    bumpSeatMapVersion();
    pushToast(`Released seats ${lock.seatIds.join(', ')} back to seat map.`, 'info');
    navigate(`/event/${lock.eventId}`);
  };

  return (
    <div className="mx-auto max-w-[1140px] px-4 sm:px-8 py-10">
      <div className="mb-6 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={handleCancelLock}
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Release seats & return to map
        </button>

        <button
          type="button"
          onClick={() => triggerTimeoutRelease()}
          className="text-[11px] font-medium text-zinc-500 hover:text-zinc-300 underline underline-offset-4 transition-colors"
          title="Demo helper to preview the 00:00 Reservation Timed Out modal immediately"
        >
          Simulate 00:00 Timeout
        </button>
      </div>

      <BookingStepper currentStep={2} eventId={lock.eventId} />

      {/* Live 5-Minute Redis Lock Countdown Banner with Circular Progress Ring */}
      <div
        role="status"
        aria-live="polite"
        className={`mb-8 flex flex-wrap items-center justify-between gap-4 rounded-[4px] border px-5 py-4 transition-colors ${
          isUrgent
            ? 'border-[#EF231A] bg-[#EF231A]/18 text-red-100'
            : 'border-white/[0.12] bg-[#15151A] text-zinc-200'
        }`}
      >
        <div className="flex items-center gap-3.5">
          <Clock
            className={`h-5 w-5 shrink-0 ${
              isUrgent ? 'text-[#EF231A] animate-pulse' : 'text-zinc-300'
            }`}
          />
          <div>
            <div className="text-sm font-semibold text-white">
              {isUrgent
                ? 'Hurry — Less than 1 minute left on your seat lock!'
                : 'Seats temporarily locked for 5 minutes'}
            </div>
            <div className="text-xs text-zinc-400 mt-0.5">
              Holding{' '}
              <span className="font-mono-num text-zinc-200">{lock.seatIds.join(', ')}</span> for{' '}
              {currentUser.name}
            </div>
          </div>
        </div>

        {/* Circular SVG Countdown Ring + Live Digital Timer */}
        <div className="flex items-center gap-3">
          <div className="relative h-12 w-12 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 44 44" className="h-12 w-12 -rotate-90" aria-hidden="true">
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="rgba(255,255,255,0.10)"
                strokeWidth="3"
              />
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke={isUrgent ? '#EF231A' : '#E4E4E7'}
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={2 * Math.PI * 18}
                strokeDashoffset={
                  2 * Math.PI * 18 * (1 - Math.min(1, Math.max(0, secondsLeft / environment.lockDurationSeconds)))
                }
                className="transition-[stroke-dashoffset,stroke] duration-700 ease-linear"
              />
            </svg>
            <Lock
              className={`absolute h-3.5 w-3.5 ${
                isUrgent ? 'text-[#EF231A] animate-pulse' : 'text-zinc-300'
              }`}
            />
          </div>

          <div className="text-right">
            <div className="text-[10px] uppercase tracking-widest text-zinc-500">Time Left</div>
            <span
              className={`font-mono-num text-2xl font-bold tracking-wider ${
                isUrgent ? 'text-[#EF231A] animate-pulse' : 'text-white'
              }`}
            >
              {formatCountdown(secondsLeft)}
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Checkout Split: Order & Fare Breakdown | Payment Slot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Order & Fare Breakdown Card */}
        <div className="lg:col-span-7 rounded-[4px] border border-white/[0.10] bg-[#141418] p-5 sm:p-6">
          <h1 className="font-display text-2xl font-bold uppercase tracking-tight text-white pb-4 border-b border-white/[0.08]">
            Order & Fare Summary
          </h1>

          <div className="mt-5 flex flex-col sm:flex-row gap-5 pb-6 border-b border-white/[0.08]">
            <EventPoster
              posterUrl={lock.posterUrl}
              title={lock.eventName}
              category={lock.category}
              location={lock.location}
              className="w-24 sm:w-28 aspect-[3/4] rounded-[4px] shrink-0"
            />

            <div className="flex-1 min-w-0">
              <div className="text-xs text-zinc-400">
                {lock.category} · {lock.location}
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold uppercase text-white leading-tight">
                {lock.eventName}
              </h2>
              <p className="mt-1.5 text-sm text-zinc-300">{lock.venue}</p>
              <div className="mt-3 font-mono-num text-xs text-zinc-400">
                {lock.eventDate} · {lock.showTime}
              </div>

              <div className="mt-4">
                <div className="text-[11px] text-zinc-500 uppercase tracking-wider mb-1.5">
                  Locked Seats
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {lock.seatIds.map((seat) => (
                    <span
                      key={seat}
                      className="font-mono-num inline-flex items-center px-2.5 py-1 rounded-[3px] border border-[#EF231A]/45 bg-[#EF231A]/12 text-xs font-semibold text-white"
                    >
                      {seat}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Itemized Fare Table */}
          <div className="mt-5 space-y-3 text-sm">
            <div className="flex items-center justify-between text-zinc-300">
              <span>
                Base Ticket Fare ({lock.seatIds.length} × ₹{lock.unitPrice.toLocaleString('en-IN')})
              </span>
              <span className="font-mono-num">₹{baseFare.toLocaleString('en-IN')}</span>
            </div>

            <div className="flex items-center justify-between text-zinc-400">
              <span>Convenience & Platform Fee (8%)</span>
              <span className="font-mono-num">₹{convenienceFee.toLocaleString('en-IN')}</span>
            </div>

            <div className="pt-4 mt-4 border-t border-white/[0.10] flex items-baseline justify-between">
              <span className="text-sm font-semibold text-white">Total Payable</span>
              <span className="font-mono-num text-2xl font-bold text-white">
                ₹{totalAmount.toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Payment Section embedding <GooglePaySlot> */}
        <div className="lg:col-span-5 space-y-4">
          {paymentError && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-[4px] border border-[#EF231A]/55 bg-[#EF231A]/12 p-4 text-xs text-red-100 leading-relaxed"
            >
              <AlertTriangle className="h-4 w-4 text-[#EF231A] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-white mb-0.5">Payment Declined</div>
                <p>{paymentError}</p>
              </div>
            </div>
          )}

          <GooglePaySlot
            amount={totalAmount}
            disabled={confirming}
            onPaymentSuccess={handlePaymentSuccess}
            onPaymentFailed={handlePaymentFailed}
          />
        </div>
      </div>
    </div>
  );
};
