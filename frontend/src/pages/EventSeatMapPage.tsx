import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Lock,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { environment } from '../environments/environment';
import { EventItem, Seat } from '../models/ticket.models';
import { BookingService, isLockConflictError } from '../services/bookingService';
import { EventService } from '../services/eventService';
import { SEAT_ROWS } from '../services/mockCatalog';
import { BookingStepper } from '../components/BookingStepper';
import { EventPoster } from '../components/EventPoster';

function parseDateBadge(isoDate: string): { day: string; month: string } {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { day: '--', month: '---' };
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return {
    day: String(d.getDate()).padStart(2, '0'),
    month: d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase(),
  };
}

function formatOrdinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

interface AmbientPalette {
  heroGlow: string;
  coneStrong: string;
  coneSoft: string;
  screenShadow: string;
  accentText: string;
}

function getAmbientStagePalette(event: EventItem): AmbientPalette {
  const theme = event.posterTheme;
  if (theme === 'amber' || event.category === 'Comedy') {
    return {
      heroGlow: 'radial-gradient(ellipse 60% 90% at 55% 0%, rgba(245, 158, 11, 0.20) 0%, rgba(13, 13, 15, 0) 72%)',
      coneStrong: 'rgba(251, 191, 36, 0.22)',
      coneSoft: 'rgba(245, 158, 11, 0.08)',
      screenShadow: '0 14px 38px rgba(245, 158, 11, 0.16)',
      accentText: 'text-amber-300',
    };
  }
  if (theme === 'emerald' || event.category === 'Sports') {
    return {
      heroGlow: 'radial-gradient(ellipse 60% 90% at 55% 0%, rgba(16, 185, 129, 0.20) 0%, rgba(13, 13, 15, 0) 72%)',
      coneStrong: 'rgba(52, 211, 153, 0.22)',
      coneSoft: 'rgba(16, 185, 129, 0.08)',
      screenShadow: '0 14px 38px rgba(16, 185, 129, 0.16)',
      accentText: 'text-emerald-300',
    };
  }
  if (theme === 'slate') {
    return {
      heroGlow: 'radial-gradient(ellipse 60% 90% at 55% 0%, rgba(228, 228, 231, 0.14) 0%, rgba(13, 13, 15, 0) 72%)',
      coneStrong: 'rgba(244, 244, 245, 0.18)',
      coneSoft: 'rgba(228, 228, 231, 0.07)',
      screenShadow: '0 14px 38px rgba(255, 255, 255, 0.12)',
      accentText: 'text-zinc-200',
    };
  }
  // Default cinema crimson
  return {
    heroGlow: 'radial-gradient(ellipse 60% 90% at 55% 0%, rgba(239, 35, 26, 0.22) 0%, rgba(13, 13, 15, 0) 72%)',
    coneStrong: 'rgba(239, 35, 26, 0.20)',
    coneSoft: 'rgba(255, 255, 255, 0.07)',
    screenShadow: '0 14px 38px rgba(239, 35, 26, 0.18)',
    accentText: 'text-red-300',
  };
}

function describeSightline(seat: Seat): {
  title: string;
  detail: string;
  beamOriginX: number;
  tiltDeg: number;
  depthScale: number;
} {
  const rowIndex = SEAT_ROWS.indexOf(seat.row as (typeof SEAT_ROWS)[number]); // 0 (A) to 5 (F)
  const normCol = (seat.number - 5.5) / 4.5; // -1 (left) to +1 (right)
  const beamOriginX = Math.round(50 + normCol * 28); // 22% to 78%
  const tiltDeg = Number((-normCol * 4.5).toFixed(2));
  const depthScale = Number((1.03 - rowIndex * 0.012).toFixed(3));

  const isCenter = seat.number >= 4 && seat.number <= 7;
  const sideLabel = isCenter ? 'Center' : seat.number <= 3 ? 'Left Wing' : 'Right Wing';

  if (rowIndex <= 1) {
    return {
      title: `Front ${sideLabel}`,
      detail: 'Close-up wide angle · High immersion',
      beamOriginX,
      tiltDeg,
      depthScale,
    };
  }
  if (rowIndex <= 3) {
    return {
      title: isCenter ? 'Center Sweet Spot' : `Mid ${sideLabel}`,
      detail: isCenter ? 'Optimal acoustics · Eye-level framing' : 'Balanced sightline · Clear stage view',
      beamOriginX,
      tiltDeg,
      depthScale,
    };
  }
  return {
    title: `Elevated ${sideLabel}`,
    detail: 'Panoramic full-auditorium perspective',
    beamOriginX,
    tiltDeg,
    depthScale,
  };
}

export const EventSeatMapPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    apiMode,
    currentUser,
    refreshActiveLock,
    pushToast,
    seatMapVersion,
    bumpSeatMapVersion,
  } = useAppContext();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [seats, setSeats] = useState<Seat[]>([]);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [hoveredSeat, setHoveredSeat] = useState<Seat | null>(null);
  const [locking, setLocking] = useState(false);
  const [conflictError, setConflictError] = useState<{
    message: string;
    unavailableSeats: string[];
  } | null>(null);

  const loadSeatInventory = useCallback(
    (targetEvent: EventItem) => {
      const freshSeats = BookingService.getSeatMap(targetEvent);
      setSeats(freshSeats);

      // Remove any selected seats that became booked/locked by another user
      setSelectedSeatIds((prev) =>
        prev.filter((seatId) => {
          const seat = freshSeats.find((s) => s.id === seatId);
          if (!seat) return false;
          if (seat.status === 'booked') return false;
          if (seat.status === 'locked' && seat.lockedByUserId !== currentUser.id) return false;
          return true;
        })
      );
    },
    [currentUser.id]
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setConflictError(null);
    setSelectedSeatIds([]);

    if (!id) {
      setLoading(false);
      return;
    }

    EventService.getEventById(id, apiMode).then((found) => {
      if (cancelled) return;
      setEvent(found);
      if (found) {
        loadSeatInventory(found);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [id, apiMode, loadSeatInventory]);

  // Refresh seat map when switching Demo User 1 <-> User 2 or when locks expire
  useEffect(() => {
    if (!event) return;
    loadSeatInventory(event);
    const interval = window.setInterval(() => {
      loadSeatInventory(event);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [event, seatMapVersion, loadSeatInventory]);

  const otherUsersLocks = useMemo(() => {
    if (!event) return [];
    return BookingService.getOtherUsersLockedSeats(event.id, currentUser.id);
  }, [event, currentUser.id, seats]);

  const seatsByRow = useMemo(() => {
    const grouped: Record<string, Seat[]> = {};
    for (const row of SEAT_ROWS) {
      grouped[row] = seats
        .filter((s) => s.row === row)
        .sort((a, b) => a.number - b.number);
    }
    return grouped;
  }, [seats]);

  const handleToggleSeat = (seat: Seat) => {
    setConflictError(null);

    const isHeldByOther = seat.status === 'locked' && seat.lockedByUserId !== currentUser.id;
    if (seat.status === 'booked' || isHeldByOther) {
      return;
    }

    if (selectedSeatIds.includes(seat.id)) {
      setSelectedSeatIds((prev) => prev.filter((s) => s !== seat.id));
      return;
    }

    if (selectedSeatIds.length >= environment.maxSeatsPerTransaction) {
      pushToast(
        `Maximum ${environment.maxSeatsPerTransaction} seats allowed per transaction.`,
        'warning'
      );
      return;
    }

    setSelectedSeatIds((prev) => [...prev, seat.id].sort());
  };

  const handleLockAndProceed = async (overrideSeatIds?: string[]) => {
    if (!event) return;
    const seatsToLock = overrideSeatIds ?? selectedSeatIds;
    if (seatsToLock.length === 0) return;

    setLocking(true);
    setConflictError(null);

    try {
      await BookingService.lockSeats(
        {
          eventId: event.id,
          seatIds: seatsToLock,
          userId: currentUser.id,
        },
        event,
        apiMode
      );

      refreshActiveLock();
      bumpSeatMapVersion();
      pushToast(
        `Locked ${seatsToLock.join(', ')} for 5 minutes. Complete payment to confirm.`,
        'success'
      );
      navigate('/checkout');
    } catch (err) {
      if (isLockConflictError(err)) {
        setConflictError({
          message: err.message,
          unavailableSeats: err.unavailableSeats,
        });
        loadSeatInventory(event);
        pushToast(`409 Conflict: ${err.unavailableSeats.join(', ')} already taken`, 'error');
      } else {
        pushToast('Unable to lock selected seats. Please try again.', 'error');
      }
    } finally {
      setLocking(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8 py-20 text-center text-zinc-400">
        Loading auditorium seat inventory...
      </div>
    );
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8 py-24 text-center">
        <h1 className="font-display text-3xl font-bold uppercase text-white">Event Not Found</h1>
        <p className="mt-2 text-sm text-zinc-400">
          This event ID could not be loaded from the catalog or backend service.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex items-center gap-2 rounded-[4px] bg-[#EF231A] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#D91B12]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Search
        </Link>
      </div>
    );
  }

  const dateBadge = parseDateBadge(event.eventDate);
  const selectedTotal = selectedSeatIds.length * event.price;

  return (
    <div className="pb-24">
      {/* Top Cinematic Full-Bleed Artwork Backdrop Header (matching attached visual reference) */}
      <div className="relative h-[220px] sm:h-[260px] w-full overflow-hidden border-b border-white/[0.08] bg-[#111114]">
        {event.posterUrl && (
          <img
            src={event.posterUrl}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full object-cover object-center opacity-35 scale-105 blur-[2px] saturate-75"
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(13,13,15,0.92) 0%, rgba(13,13,15,0.58) 45%, rgba(13,13,15,0.88) 100%)',
          }}
        />
        {/* Per-Event Ambient Stage Lighting Wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: getAmbientStagePalette(event).heroGlow }}
        />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0D0D0F] to-transparent" />

        <div className="relative z-10 mx-auto max-w-[1280px] h-full px-4 sm:px-8 flex flex-col justify-between py-6">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs font-medium text-zinc-300 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to all shows
            </Link>
          </div>

          <div className="lg:pl-[312px] pb-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-300 mb-1.5">
              <span>{event.category}</span>
              <span aria-hidden="true">·</span>
              <span>{event.venue}</span>
              <span aria-hidden="true">·</span>
              <span>{event.location}</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold uppercase tracking-tight text-white leading-none">
              {event.name}
            </h1>
          </div>
        </div>
      </div>

      {/* Main Content Grid (Reference Left Poster + Seat Summary | Center Theater Map | Right Show Details) */}
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8 pt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* LEFT COLUMN: Overlapping Poster + Selected Ticket Cards + Total */}
          <aside className="lg:col-span-3 space-y-6">
            <div className="lg:-mt-40 relative z-20 mx-auto max-w-[260px] lg:max-w-none">
              <EventPoster
                posterUrl={event.posterUrl}
                title={event.name}
                category={event.category}
                formatTag={event.formatTag}
                location={event.location}
                posterTheme={event.posterTheme}
                className="aspect-[3/4] w-full rounded-[4px] border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
              />
            </div>

            <p className="text-xs leading-relaxed text-zinc-400">{event.description}</p>

            {/* Selected Seat Breakdown Stack (matches reference left seat row cards) */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>Selected Seats</span>
                <span className="font-mono-num">
                  {selectedSeatIds.length}/{environment.maxSeatsPerTransaction} max
                </span>
              </div>

              {selectedSeatIds.length === 0 ? (
                <div className="rounded-[4px] border border-dashed border-white/[0.12] bg-[#131317] px-4 py-5 text-center text-xs text-zinc-500">
                  Select up to {environment.maxSeatsPerTransaction} available seats on the theater grid.
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedSeatIds.map((seatId) => {
                    const row = seatId[0];
                    const seatNum = Number(seatId.slice(1));
                    return (
                      <div
                        key={seatId}
                        className="flex items-center justify-between rounded-[4px] border border-white/[0.12] bg-[#141418] px-3.5 py-2.5 text-sm"
                      >
                        <div className="flex items-baseline gap-2.5">
                          <span className="font-mono-num text-base font-semibold text-white">
                            {row}
                          </span>
                          <span className="text-[11px] text-zinc-400">row</span>
                          <span className="font-mono-num text-base font-semibold text-white">
                            {formatOrdinal(seatNum)}
                          </span>
                          <span className="text-[11px] text-zinc-400">seat</span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-mono-num text-xs text-zinc-300">
                            ₹{event.price.toLocaleString('en-IN')}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedSeatIds((prev) => prev.filter((s) => s !== seatId))
                            }
                            aria-label={`Remove seat ${seatId}`}
                            className="text-zinc-500 hover:text-white transition-colors"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Total Line */}
              <div className="flex items-baseline justify-end gap-3 pt-2">
                <span className="text-xs text-zinc-400">Total:</span>
                <span className="font-mono-num text-2xl font-semibold text-white">
                  ₹{selectedTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </aside>

          {/* RIGHT AREA (9 COLS): Stepper + Center 6x10 Interactive Seat Map + Right Metadata Column */}
          <div className="lg:col-span-9">
            <BookingStepper currentStep={1} eventId={event.id} />

            {/* 409 Conflict Alert Banner */}
            {conflictError && (
              <div
                role="alert"
                className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[4px] border border-[#EF231A]/55 bg-[#EF231A]/12 px-4 py-3.5 text-sm text-red-100"
              >
                <div className="flex items-start gap-3">
                  <ShieldAlert className="h-5 w-5 text-[#EF231A] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold text-white">
                      409 Conflict — Seat Already Taken
                    </div>
                    <p className="text-xs text-red-200/90 mt-0.5">
                      {conflictError.message}. The seat map has been refreshed automatically—please pick different seats.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    loadSeatInventory(event);
                    setConflictError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/15 bg-black/30 px-3 py-1.5 text-xs font-medium text-white hover:bg-black/50 whitespace-nowrap shrink-0 self-start sm:self-center"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Refresh Map
                </button>
              </div>
            )}

            {/* Demo Double-Booking Conflict Helper when another Demo User holds locks on this event */}
            {otherUsersLocks.length > 0 && (
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-amber-500/30 bg-amber-500/[0.08] px-4 py-2.5 text-xs text-amber-200">
                <div className="flex items-center gap-2">
                  <Lock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span>
                    Another user currently holds a 5-minute lock on{' '}
                    <strong className="font-mono-num text-white">
                      {otherUsersLocks.map((l) => l.seatId).join(', ')}
                    </strong>
                    .
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleLockAndProceed([otherUsersLocks[0].seatId])}
                  className="rounded-[3px] border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/25 transition-colors whitespace-nowrap shrink-0"
                >
                  Test 409 Conflict on {otherUsersLocks[0].seatId}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
              {/* CENTER THEATER SCREEN & 6x10 SEAT GRID */}
              <div className="md:col-span-9 flex flex-col items-center">
                {(() => {
                  const ambient = getAmbientStagePalette(event);
                  const focusSeat =
                    hoveredSeat ??
                    (selectedSeatIds.length > 0
                      ? seats.find((s) => s.id === selectedSeatIds[selectedSeatIds.length - 1]) ?? null
                      : null);
                  const sightline = focusSeat ? describeSightline(focusSeat) : null;
                  const beamX = sightline ? sightline.beamOriginX : 50;
                  const tilt = sightline ? sightline.tiltDeg : 0;
                  const scale = sightline ? sightline.depthScale : 1;

                  return (
                    <div className="w-full max-w-[520px] flex flex-col items-center mb-2">
                      <div
                        className="w-full flex flex-col items-center"
                        style={{ perspective: '700px' }}
                      >
                        <div
                          className="w-[88%] h-12 sm:h-14 bg-gradient-to-b from-[#94949F] to-[#5A5A64] theater-screen-trapezoid flex items-center justify-center transition-transform duration-200 ease-out"
                          style={{
                            transform: `rotateY(${tilt}deg) scale(${scale})`,
                            boxShadow: ambient.screenShadow,
                          }}
                        >
                          <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.22em] text-[#0D0D0F]/90 uppercase">
                            ALL EYES THIS WAY — SCREEN / STAGE
                          </span>
                        </div>

                        {/* Dynamic Per-Event Ambient Light Cone shifting toward active seat */}
                        <div
                          aria-hidden="true"
                          className="w-full h-16 -mt-1 pointer-events-none transition-all duration-200 ease-out"
                          style={{
                            background: `radial-gradient(ellipse 62% 88% at ${beamX}% 0%, ${ambient.coneStrong} 0%, ${ambient.coneSoft} 46%, rgba(13, 13, 15, 0) 82%)`,
                          }}
                        />
                      </div>

                      {/* Quiet Sightline Cue */}
                      <div className="h-5 -mt-3 mb-2 flex items-center justify-center text-[11px] text-zinc-400">
                        {focusSeat && sightline ? (
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`font-mono-num font-semibold ${ambient.accentText}`}>
                              Row {focusSeat.row} · Seat {focusSeat.number}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="text-zinc-200 font-medium">{sightline.title}</span>
                            <span className="hidden sm:inline text-zinc-500">
                              — {sightline.detail}
                            </span>
                          </span>
                        ) : (
                          <span className="text-zinc-500">
                            Hover or select a seat to preview sightline angle
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Column Numbers Header (1-5 | Aisle | 6-10) */}
                <div className="w-full max-w-[540px] overflow-x-auto pb-2">
                  <div className="min-w-[430px] px-2">
                    <div className="flex items-center justify-center gap-2 mb-3 text-[10px] font-mono-num text-zinc-500">
                      <span className="w-6 text-center shrink-0" />
                      <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                        {[1, 2, 3, 4, 5].map((num) => (
                          <span key={num} className="w-8 sm:w-9 text-center">
                            {num}
                          </span>
                        ))}
                      </div>
                      <div className="w-7 sm:w-10 text-center text-[9px] uppercase tracking-widest text-zinc-600 shrink-0">
                        Aisle
                      </div>
                      <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                        {[6, 7, 8, 9, 10].map((num) => (
                          <span key={num} className="w-8 sm:w-9 text-center">
                            {num}
                          </span>
                        ))}
                      </div>
                      <span className="w-6 shrink-0" />
                    </div>

                    {/* 6 Rows (A - F), 10 Seats each with Center Aisle Gap between 5 & 6 */}
                    <div className="space-y-2.5">
                      {SEAT_ROWS.map((row) => {
                        const rowSeats = seatsByRow[row] || [];
                        const leftHalf = rowSeats.slice(0, 5);
                        const rightHalf = rowSeats.slice(5, 10);

                        const renderSeatButton = (seat: Seat) => {
                          const isSelected = selectedSeatIds.includes(seat.id);
                          const isLockedByMe =
                            seat.status === 'locked' && seat.lockedByUserId === currentUser.id;
                          const isLockedByOther =
                            seat.status === 'locked' && seat.lockedByUserId !== currentUser.id;
                          const isBooked = seat.status === 'booked';
                          const isDisabled = isBooked || isLockedByOther;

                          let seatStyle =
                            'bg-[#74747E] text-[#0D0D0F] hover:bg-white hover:scale-105 cursor-pointer';
                          let tooltip = `Row ${seat.row}, Seat ${seat.number} — Available · ₹${seat.price}`;

                          if (isSelected) {
                            seatStyle =
                              'bg-[#EF231A] text-white scale-105 shadow-[0_0_14px_rgba(239,35,26,0.65)] ring-1 ring-red-300/60 cursor-pointer';
                            tooltip = `Row ${seat.row}, Seat ${seat.number} — Selected (click to remove)`;
                          } else if (isLockedByMe) {
                            seatStyle =
                              'bg-[#EF231A]/45 border border-[#EF231A] text-white hover:bg-[#EF231A] cursor-pointer';
                            tooltip = `Row ${seat.row}, Seat ${seat.number} — Held by your active lock`;
                          } else if (isLockedByOther) {
                            seatStyle =
                              'bg-[#2C2420] border border-amber-500/35 text-amber-400/70 cursor-not-allowed';
                            tooltip = `Row ${seat.row}, Seat ${seat.number} — Temporarily locked by another user (5m hold)`;
                          } else if (isBooked) {
                            seatStyle =
                              'bg-[#2A2A31] text-zinc-600 cursor-not-allowed';
                            tooltip = `Row ${seat.row}, Seat ${seat.number} — Already booked`;
                          }

                          return (
                            <button
                              key={seat.id}
                              type="button"
                              disabled={isDisabled}
                              onClick={() => handleToggleSeat(seat)}
                              onMouseEnter={() => {
                                if (!isDisabled) setHoveredSeat(seat);
                              }}
                              onMouseLeave={() => {
                                setHoveredSeat((curr) => (curr?.id === seat.id ? null : curr));
                              }}
                              onFocus={() => {
                                if (!isDisabled) setHoveredSeat(seat);
                              }}
                              onBlur={() => {
                                setHoveredSeat((curr) => (curr?.id === seat.id ? null : curr));
                              }}
                              title={tooltip}
                              aria-label={tooltip}
                              aria-pressed={isSelected}
                              className={`relative h-8 w-8 sm:h-9 sm:w-9 rounded-[4px] font-mono-num text-[10px] font-semibold transition-all duration-150 flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white ${seatStyle}`}
                            >
                              {isLockedByOther ? (
                                <Lock className="h-3 w-3" />
                              ) : (
                                <span>{seat.id}</span>
                              )}
                            </button>
                          );
                        };

                        return (
                          <div key={row} className="flex items-center justify-center gap-2">
                            <span className="w-6 text-center font-mono-num text-xs font-semibold text-zinc-400 shrink-0">
                              {row}
                            </span>

                            <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                              {leftHalf.map(renderSeatButton)}
                            </div>

                            {/* Center Aisle Gap */}
                            <div className="w-7 sm:w-10 shrink-0 flex items-center justify-center">
                              <span className="h-3 w-px bg-white/[0.06]" />
                            </div>

                            <div className="grid grid-cols-5 gap-2 sm:gap-2.5">
                              {rightHalf.map(renderSeatButton)}
                            </div>

                            <span className="w-6 text-center font-mono-num text-xs font-semibold text-zinc-500 shrink-0">
                              {row}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Clean Seat Legend */}
                <div className="mt-8 pt-5 border-t border-white/[0.08] w-full max-w-[520px] flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-zinc-400">
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 rounded-[3px] bg-[#74747E]" />
                    <span>Available</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 rounded-[3px] bg-[#EF231A] shadow-[0_0_8px_rgba(239,35,26,0.5)]" />
                    <span>Selected</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 rounded-[3px] bg-[#2C2420] border border-amber-500/40" />
                    <span>Locked (5m Hold)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-3.5 w-3.5 rounded-[3px] bg-[#2A2A31]" />
                    <span>Booked</span>
                  </div>
                </div>
              </div>

              {/* RIGHT INFO RAIL (matches attached reference Date box, Time, Venue, Type) */}
              <div className="md:col-span-3 flex flex-row md:flex-col flex-wrap gap-6 md:pl-4 md:border-l md:border-white/[0.07]">
                <div>
                  <div className="text-xs text-zinc-500 mb-2">Date:</div>
                  <div className="inline-flex flex-col items-center justify-center h-[74px] w-[74px] rounded-[4px] border border-white/[0.14] bg-[#141418]">
                    <span className="font-mono-num text-2xl font-semibold text-white leading-none">
                      {dateBadge.day}
                    </span>
                    <span className="mt-1 text-[11px] font-semibold tracking-widest text-zinc-300">
                      {dateBadge.month}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-xs text-zinc-500 mb-1">Time:</div>
                  <div className="font-mono-num text-lg font-medium text-white">
                    {event.showTime}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-zinc-500 mb-1">Venue:</div>
                  <div className="text-sm font-medium text-zinc-200 leading-snug">
                    {event.venue}
                  </div>
                  <div className="text-xs text-zinc-400 mt-0.5">{event.location}</div>
                </div>

                <div>
                  <div className="text-xs text-zinc-500 mb-1">Type:</div>
                  <div className="font-display text-base font-bold tracking-wide uppercase text-white">
                    {event.formatTag || event.category}
                  </div>
                </div>

                <div>
                  <div className="text-xs text-zinc-500 mb-1">Ticket Fare:</div>
                  <div className="font-mono-num text-base font-semibold text-white">
                    ₹{event.price.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Checkout Bar (Active when 1+ seats are selected) */}
      {selectedSeatIds.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/[0.12] bg-[#121216]/95 backdrop-blur-lg shadow-[0_-16px_40px_rgba(0,0,0,0.75)]">
          <div className="mx-auto max-w-[1280px] px-4 sm:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
              <div>
                <div className="text-[11px] text-zinc-400">Selected Seats</div>
                <div className="font-mono-num text-sm font-semibold text-white">
                  {selectedSeatIds.join(', ')}
                </div>
              </div>
              <div className="hidden sm:block h-7 w-px bg-white/10" />
              <div>
                <div className="text-[11px] text-zinc-400">Fare Calculation</div>
                <div className="font-mono-num text-sm font-semibold text-white">
                  {selectedSeatIds.length} × ₹{event.price.toLocaleString('en-IN')} ={' '}
                  <span className="text-[#EF231A]">
                    ₹{selectedTotal.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                5-min Redis lock on proceed
              </span>
              <button
                type="button"
                disabled={locking}
                onClick={() => setSelectedSeatIds([])}
                className="rounded-[4px] border border-white/[0.15] bg-transparent hover:border-white/30 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-zinc-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={locking}
                onClick={() => handleLockAndProceed()}
                className="rounded-[4px] bg-[#EF231A] hover:bg-[#D91B12] disabled:opacity-50 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors whitespace-nowrap shrink-0"
              >
                {locking ? 'Locking Seats...' : 'Lock Seats & Proceed'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
