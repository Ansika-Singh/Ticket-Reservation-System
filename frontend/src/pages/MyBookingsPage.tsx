import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Ticket, Trash2 } from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { BookingRecord } from '../models/ticket.models';
import { BookingService } from '../services/bookingService';
import { EventPoster } from '../components/EventPoster';

export const MyBookingsPage: React.FC = () => {
  const { apiMode, currentUser, pushToast, bumpSeatMapVersion } = useAppContext();

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'CONFIRMED' | 'CANCELLED'>('CONFIRMED');
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    const list = await BookingService.getBookingHistory(currentUser.id, apiMode);
    setBookings(list);
    setLoading(false);
  }, [currentUser.id, apiMode]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleCancelBooking = async (record: BookingRecord) => {
    setCancellingId(record.bookingId);
    try {
      await BookingService.cancelBooking(record.bookingId, apiMode);
      bumpSeatMapVersion();
      await loadBookings();
      pushToast(
        `Cancelled ${record.bookingId}. Seats ${record.seatIds.join(', ')} are now available on the seat map.`,
        'info'
      );
    } catch {
      pushToast('Failed to cancel booking. Please try again.', 'error');
    } finally {
      setCancellingId(null);
    }
  };

  const confirmedBookings = bookings.filter((b) => b.status === 'CONFIRMED');
  const cancelledBookings = bookings.filter((b) => b.status === 'CANCELLED');
  const displayed = activeTab === 'CONFIRMED' ? confirmedBookings : cancelledBookings;

  return (
    <div className="mx-auto max-w-[1120px] px-4 sm:px-8 py-12">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-white/[0.08]">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold uppercase tracking-tight text-white">
            My Bookings
          </h1>
          <p className="mt-1.5 text-xs text-zinc-400">
            Showing ticket history for <span className="text-zinc-200 font-medium">{currentUser.name}</span> · Cancelling releases seats immediately.
          </p>
        </div>

        {/* Confirmed vs Cancelled Tabs */}
        <div
          role="tablist"
          aria-label="Booking status filter"
          className="inline-flex items-center rounded-[4px] border border-white/[0.10] bg-[#141418] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CONFIRMED'}
            onClick={() => setActiveTab('CONFIRMED')}
            className={`px-4 py-1.5 rounded-[3px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'CONFIRMED'
                ? 'bg-[#EF231A] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Confirmed Tickets ({confirmedBookings.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'CANCELLED'}
            onClick={() => setActiveTab('CANCELLED')}
            className={`px-4 py-1.5 rounded-[3px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'CANCELLED'
                ? 'bg-white/[0.14] text-white'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Cancelled ({cancelledBookings.length})
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="py-20 text-center text-sm text-zinc-400">Loading your tickets...</div>
      ) : displayed.length === 0 ? (
        <div className="mt-10 rounded-[4px] border border-white/[0.08] bg-[#141418] px-6 py-16 text-center">
          <Ticket className="mx-auto h-8 w-8 text-zinc-600 mb-3" />
          <h2 className="font-display text-2xl font-semibold uppercase text-white">
            {activeTab === 'CONFIRMED' ? 'No Confirmed Tickets Yet' : 'No Cancelled Bookings'}
          </h2>
          <p className="mt-2 text-sm text-zinc-400 max-w-md mx-auto">
            {activeTab === 'CONFIRMED'
              ? `No active reservations found for ${currentUser.name}. Explore upcoming movies, concerts, comedy, and sports to book seats.`
              : 'Any cancelled reservations and released seats will appear here.'}
          </p>
          {activeTab === 'CONFIRMED' && (
            <Link
              to="/"
              className="mt-6 inline-flex items-center rounded-[4px] bg-[#EF231A] hover:bg-[#D91B12] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors"
            >
              Explore Events
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {displayed.map((record) => {
            const isConfirmed = record.status === 'CONFIRMED';
            return (
              <div
                key={record.bookingId}
                className="rounded-[4px] border border-white/[0.10] bg-[#141418] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-5"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <EventPoster
                    posterUrl={record.posterUrl}
                    title={record.eventName}
                    category={record.category || 'Concerts'}
                    location={record.location}
                    className="w-20 aspect-[3/4] rounded-[4px] shrink-0"
                  />

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          isConfirmed ? 'text-emerald-400' : 'text-zinc-500'
                        }`}
                      >
                        {record.status}
                      </span>
                      <span className="text-zinc-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono-num text-zinc-400">{record.bookingId}</span>
                    </div>

                    <h3 className="mt-1 font-display text-2xl font-bold uppercase text-white truncate">
                      {record.eventName}
                    </h3>

                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-zinc-500" />
                        {record.venue}, {record.location}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-num">
                        <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                        {record.eventDate} · {record.showTime}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-zinc-500">Seats:</span>
                      <span className="font-mono-num font-semibold text-zinc-200">
                        {record.seatIds.join(', ')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Fare & Actions */}
                <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-3 pt-4 md:pt-0 border-t md:border-t-0 border-white/[0.08] shrink-0">
                  <div className="text-left md:text-right">
                    <div className="text-[11px] text-zinc-500">Total Paid</div>
                    <div className="font-mono-num text-xl font-bold text-white">
                      ₹{record.totalAmount.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {isConfirmed ? (
                      <>
                        <Link
                          to={`/booking-confirmation/${record.bookingId}`}
                          className="rounded-[4px] border border-white/[0.14] bg-[#1A1A21] hover:border-white/30 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition-colors whitespace-nowrap"
                        >
                          View Ticket
                        </Link>
                        <button
                          type="button"
                          disabled={cancellingId === record.bookingId}
                          onClick={() => handleCancelBooking(record)}
                          className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#EF231A]/60 bg-transparent hover:bg-[#EF231A]/15 px-3.5 py-2 text-xs font-semibold text-[#EF231A] disabled:opacity-50 transition-colors whitespace-nowrap"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {cancellingId === record.bookingId ? 'Cancelling...' : 'Cancel Booking'}
                        </button>
                      </>
                    ) : (
                      <Link
                        to={`/event/${record.eventId}`}
                        className="rounded-[4px] border border-white/[0.14] bg-[#1A1A21] hover:border-white/30 px-3.5 py-2 text-xs font-semibold text-zinc-300 transition-colors whitespace-nowrap"
                      >
                        Rebook Show
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
