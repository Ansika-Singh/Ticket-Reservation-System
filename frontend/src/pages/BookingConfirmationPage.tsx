import React, { useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Ticket } from 'lucide-react';
import { BookingService } from '../services/bookingService';
import { BookingStepper } from '../components/BookingStepper';
import { EventPoster } from '../components/EventPoster';

/**
 * Generates a crisp, deterministic scannable-style QR SVG pattern from a Booking ID.
 */
const TicketQrCode: React.FC<{ value: string }> = ({ value }) => {
  const cells = useMemo(() => {
    const size = 21;
    const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

    const drawFinder = (startR: number, startC: number) => {
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 7; c++) {
          const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
          const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          grid[startR + r][startC + c] = isBorder || isCenter;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    let seed = 0;
    for (let i = 0; i < value.length; i++) {
      seed = (seed * 31 + value.charCodeAt(i)) % 1000003;
    }

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inFinder =
          (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);
        if (inFinder) continue;
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        grid[r][c] = seed % 3 !== 0;
      }
    }

    return grid;
  }, [value]);

  return (
    <svg
      viewBox="0 0 21 21"
      className="h-32 w-32 bg-white p-2 rounded-[4px]"
      role="img"
      aria-label={`QR Ticket Code for ${value}`}
    >
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0D0D0F" /> : null
        )
      )}
    </svg>
  );
};

export const BookingConfirmationPage: React.FC = () => {
  const { bookingId } = useParams<{ bookingId: string }>();
  const booking = bookingId ? BookingService.getBookingById(bookingId) : null;

  const ticketRef = useRef<HTMLDivElement | null>(null);
  const sheenRef = useRef<HTMLDivElement | null>(null);
  const [sheenActive, setSheenActive] = useState(false);

  const handleTicketPointerMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!ticketRef.current || !sheenRef.current) return;
    const rect = ticketRef.current.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100;
    sheenRef.current.style.background = `radial-gradient(circle 340px at ${xPct.toFixed(
      1
    )}% ${yPct.toFixed(
      1
    )}%, rgba(255,255,255,0.13) 0%, rgba(239,35,26,0.06) 35%, rgba(255,255,255,0) 70%)`;
  };

  if (!booking) {
    return (
      <div className="mx-auto max-w-[920px] px-4 sm:px-8 py-24 text-center">
        <h1 className="font-display text-3xl font-bold uppercase text-white">Ticket Not Found</h1>
        <p className="mt-2 text-sm text-zinc-400">
          We couldn’t locate a reservation matching booking ID{' '}
          <span className="font-mono-num text-zinc-200">{bookingId}</span>.
        </p>
        <Link
          to="/my-bookings"
          className="mt-6 inline-flex items-center gap-2 rounded-[4px] bg-[#EF231A] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#D91B12]"
        >
          Go to My Bookings
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[960px] px-4 sm:px-8 py-10">
      <BookingStepper currentStep={3} eventId={booking.eventId} />

      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-bold uppercase tracking-tight text-white">
              Booking Confirmed
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              Your seats are committed and your digital pass is ready at the gate.
            </p>
          </div>
        </div>

        <div className="text-right">
          <div className="text-[11px] uppercase tracking-wider text-zinc-500">Booking ID</div>
          <div className="font-mono-num text-base font-semibold text-white">
            {booking.bookingId}
          </div>
        </div>
      </div>

      {/* Tactile Embossed Dark Cinema Ticket Stub with Foil Sheen & Perforation Reveal */}
      <motion.div
        ref={ticketRef}
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        onMouseEnter={() => setSheenActive(true)}
        onMouseLeave={() => setSheenActive(false)}
        onMouseMove={handleTicketPointerMove}
        className="relative rounded-[4px] border border-white/[0.15] bg-[#141418] overflow-hidden shadow-[0_28px_80px_rgba(0,0,0,0.82)]"
      >
        {/* Subtle Embossed Top Metallic Hairline */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />

        {/* Cursor-Reactive Matte Foil Sheen Overlay */}
        <div
          ref={sheenRef}
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-20 transition-opacity duration-300 ${
            sheenActive ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Top & Bottom Perforation Semicircle Cutouts at the 8/4 Seam on Desktop */}
        <div
          aria-hidden="true"
          className="hidden md:block pointer-events-none absolute -top-3 left-[66.666%] -translate-x-1/2 z-30 h-6 w-6 rounded-full bg-[#0D0D0F] border border-white/[0.15]"
        />
        <div
          aria-hidden="true"
          className="hidden md:block pointer-events-none absolute -bottom-3 left-[66.666%] -translate-x-1/2 z-30 h-6 w-6 rounded-full bg-[#0D0D0F] border border-white/[0.15]"
        />

        <div className="relative z-10 grid grid-cols-1 md:grid-cols-12">
          {/* Main Stub Details */}
          <div className="md:col-span-8 p-6 sm:p-8 flex flex-col sm:flex-row gap-6">
            <EventPoster
              posterUrl={booking.posterUrl}
              title={booking.eventName}
              category={booking.category || 'Concerts'}
              location={booking.location}
              className="w-28 sm:w-32 aspect-[3/4] rounded-[4px] shrink-0 border border-white/10"
            />

            <div className="flex-1 min-w-0 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs text-zinc-400">
                  <span className="text-emerald-400 font-semibold">{booking.status}</span>
                  <span aria-hidden="true">·</span>
                  <span>{booking.category || 'Live Event'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-zinc-500">BOOKHUB PASS</span>
                </div>

                <h2 className="mt-1.5 font-display text-3xl font-bold uppercase tracking-tight text-white leading-tight">
                  {booking.eventName}
                </h2>

                <div className="mt-4 space-y-2 text-sm text-zinc-300">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-zinc-500 shrink-0" />
                    <span>
                      {booking.venue}, {booking.location}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono-num text-xs text-zinc-300">
                    <Calendar className="h-4 w-4 text-zinc-500 shrink-0" />
                    <span>
                      {booking.eventDate} · {booking.showTime}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-white/[0.08] flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-[11px] text-zinc-500 uppercase tracking-wider mb-1.5">
                    Assigned Seats
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {booking.seatIds.map((seat) => (
                      <span
                        key={seat}
                        className="font-mono-num px-2.5 py-1 rounded-[3px] bg-[#EF231A] text-xs font-semibold text-white"
                      >
                        {seat}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="text-right">
                  <div className="text-[11px] text-zinc-500 uppercase tracking-wider">
                    Total Paid
                  </div>
                  <div className="font-mono-num text-2xl font-bold text-white">
                    ₹{booking.totalAmount.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Perforated QR Side Stub with Tear-Snap Entrance */}
          <motion.div
            initial={{ opacity: 0, x: 14, rotate: 1.5 }}
            animate={{ opacity: 1, x: 0, rotate: 0 }}
            transition={{ duration: 0.5, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="md:col-span-4 border-t md:border-t-0 md:border-l border-dashed border-white/20 bg-[#111115] p-6 sm:p-8 flex flex-col items-center justify-center text-center"
          >
            <TicketQrCode value={booking.bookingId} />
            <div className="mt-4 font-mono-num text-xs font-semibold tracking-widest text-white">
              {booking.bookingId}
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">Present QR pass at entry gate</p>
          </motion.div>
        </div>
      </motion.div>

      {/* Quick Navigation Actions */}
      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-[4px] border border-white/[0.14] bg-[#141418] hover:border-white/30 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-zinc-200 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Browse More Shows
        </Link>

        <Link
          to="/my-bookings"
          className="inline-flex items-center gap-2 rounded-[4px] bg-[#EF231A] hover:bg-[#D91B12] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors"
        >
          <Ticket className="h-4 w-4" />
          View My Bookings
        </Link>
      </div>
    </div>
  );
};
