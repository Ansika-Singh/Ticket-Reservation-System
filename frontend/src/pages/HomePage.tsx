import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { EventCategory, EventItem, SearchResponse } from '../models/ticket.models';
import { BookingService } from '../services/bookingService';
import { EventService } from '../services/eventService';
import { SUPPORTED_CATEGORIES, SUPPORTED_CITIES } from '../services/mockCatalog';
import { EventPoster } from '../components/EventPoster';
import { RotatingGlobeBackground } from '../components/RotatingGlobeBackground';

function formatEventDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export const HomePage: React.FC = () => {
  const { apiMode, seatMapVersion } = useAppContext();

  const [queryInput, setQueryInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCity, setSelectedCity] = useState<string>('All Cities');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<EventCategory | 'All'>('All');
  const [page, setPage] = useState<number>(0);
  const [searchFocused, setSearchFocused] = useState<boolean>(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [events, setEvents] = useState<EventItem[]>([]);
  const [searchMeta, setSearchMeta] = useState<SearchResponse>({
    eventIds: [],
    page: 0,
    size: 6,
    totalHits: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [offlineFallback, setOfflineFallback] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);
  const [validationError, setValidationError] = useState<string | undefined>(undefined);
  const [resultSource, setResultSource] = useState<
    'MOCK' | 'ELASTICSEARCH' | 'GATEWAY' | 'CACHED_FALLBACK'
  >('MOCK');

  const hasActiveFilters =
    Boolean(queryInput.trim()) ||
    selectedCity !== 'All Cities' ||
    Boolean(selectedDate) ||
    selectedCategory !== 'All';

  // Enter docked top-bar + compact list mode the moment the user begins searching or filtering
  const isSearchMode = searchFocused || hasActiveFilters;

  // 350ms debounce for full-text search input (`q`)
  useEffect(() => {
    if (queryInput === debouncedQuery) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(queryInput);
      setPage(0);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [queryInput, debouncedQuery]);

  // Execute search whenever filters, pagination, or API mode change
  useEffect(() => {
    let cancelled = false;
    if (apiMode !== 'MOCK') {
      setLoading(true);
    }

    const pageSize = apiMode === 'MOCK' ? (isSearchMode ? 8 : 6) : 10;

    EventService.searchEvents(
      {
        q: debouncedQuery,
        location: selectedCity,
        date: selectedDate,
        category: selectedCategory,
        page,
        size: pageSize,
      },
      apiMode
    ).then((envelope) => {
      if (cancelled) return;
      setEvents(envelope.events);
      setSearchMeta(envelope.response);
      setOfflineFallback(envelope.offlineFallback);
      setErrorMessage(envelope.errorMessage);
      setValidationError(envelope.validationError);
      setResultSource(envelope.source);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, selectedCity, selectedDate, selectedCategory, page, apiMode, isSearchMode]);

  const handleResetFilters = () => {
    setQueryInput('');
    setDebouncedQuery('');
    setSelectedCity('All Cities');
    setSelectedDate('');
    setSelectedCategory('All');
    setPage(0);
  };

  const handleExitSearchMode = () => {
    handleResetFilters();
    setSearchFocused(false);
    searchInputRef.current?.blur();
  };

  return (
    <div>
      {/* Hero / Docked Top Search Header */}
      <section
        className={`relative overflow-hidden border-b border-white/[0.08] transition-all duration-300 ease-out ${
          isSearchMode
            ? 'min-h-0 py-5 sm:py-6 bg-[#111115]'
            : 'min-h-[540px] sm:min-h-[590px] flex items-center justify-center'
        }`}
      >
        {/* Zoomed-in Blurred Rotating Globe Carousel (softly dimmed when docked in search mode) */}
        <div
          className={`transition-opacity duration-300 ${
            isSearchMode ? 'opacity-25' : 'opacity-100'
          }`}
        >
          <RotatingGlobeBackground />
        </div>

        <div
          className={`relative z-10 mx-auto w-full px-4 sm:px-8 transition-all duration-300 ${
            isSearchMode ? 'max-w-[1120px] py-0 text-left' : 'max-w-[920px] py-16 sm:py-20 text-center'
          }`}
        >
          {/* Editorial Hero Title — smoothly collapsed when user starts searching */}
          {!isSearchMode && (
            <div className="mb-9">
              <p className="text-xs font-medium tracking-[0.22em] uppercase text-zinc-400 mb-3">
                Movies · Concerts · Stand-Up Comedy · Live Sports
              </p>

              <h1 className="font-display text-4xl sm:text-6xl font-bold uppercase tracking-tight text-white [text-wrap:balance] leading-[1.04]">
                Reserve Your Seat Before The Curtain Rises
              </h1>

              <p className="mx-auto mt-4 max-w-xl text-sm sm:text-[15px] text-zinc-300 leading-relaxed">
                Discover live shows across Bengaluru, Mumbai, Delhi, and Chennai with real-time 60-seat theater maps and 5-minute checkout locks.
              </p>
            </div>
          )}

          {/* Top Bar Context Row when docked in Search Mode */}
          {isSearchMode && (
            <div className="mb-3 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={handleExitSearchMode}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Explore
              </button>

              <span className="text-[11px] text-zinc-500 font-mono-num">
                {searchMeta.totalHits} {searchMeta.totalHits === 1 ? 'result' : 'results'}
                {resultSource === 'ELASTICSEARCH' ? ` · Elasticsearch Hits: ${searchMeta.totalHits}` : ''}
              </span>
            </div>
          )}

          {/* Multi-Filter Search Hub (Centered in Hero | Docked to Top in Search Mode) */}
          <div
            className={`rounded-[4px] border border-white/[0.14] bg-[#141418]/94 backdrop-blur-xl text-left transition-all duration-300 ${
              isSearchMode
                ? 'p-3 shadow-[0_12px_36px_rgba(0,0,0,0.6)]'
                : 'p-3 sm:p-4 shadow-[0_24px_80px_rgba(0,0,0,0.75)]'
            }`}
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              {/* 1. Debounced Typo-Tolerant Search Input (q) */}
              <div className="md:col-span-6 relative">
                <label htmlFor="event-search-q" className="sr-only">
                  Search events, artists, or venues
                </label>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <input
                  ref={searchInputRef}
                  id="event-search-q"
                  type="text"
                  value={queryInput}
                  onFocus={() => setSearchFocused(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape' && !hasActiveFilters) {
                      handleExitSearchMode();
                    }
                  }}
                  onChange={(e) => {
                    setSearchFocused(true);
                    setQueryInput(e.target.value);
                  }}
                  placeholder="Search movies, concerts, comedy, venues..."
                  className="w-full h-11 rounded-[4px] border border-white/[0.10] bg-[#0D0D0F] pl-10 pr-9 text-sm text-white placeholder:text-zinc-500 focus:border-[#EF231A] focus:outline-none transition-colors"
                />
                {queryInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setQueryInput('');
                      setDebouncedQuery('');
                      setPage(0);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search query"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-500 hover:text-white transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* 2. City Dropdown (location) */}
              <div className="md:col-span-3 relative">
                <label htmlFor="event-city-select" className="sr-only">
                  Filter by city
                </label>
                <MapPin className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                <select
                  id="event-city-select"
                  value={selectedCity}
                  onChange={(e) => {
                    setSelectedCity(e.target.value);
                    setPage(0);
                  }}
                  className="w-full h-11 rounded-[4px] border border-white/[0.10] bg-[#0D0D0F] pl-9 pr-3 text-sm text-white focus:border-[#EF231A] focus:outline-none transition-colors appearance-none cursor-pointer"
                >
                  {SUPPORTED_CITIES.map((city) => (
                    <option key={city} value={city} className="bg-[#141418] text-white">
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Date Picker (yyyy-MM-dd) + Clear Date Button */}
              <div className="md:col-span-3 flex items-center gap-1.5">
                <div className="relative flex-1">
                  <label htmlFor="event-date-input" className="sr-only">
                    Filter by event date (yyyy-MM-dd)
                  </label>
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                  <input
                    id="event-date-input"
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      setPage(0);
                    }}
                    className="w-full h-11 rounded-[4px] border border-white/[0.10] bg-[#0D0D0F] pl-9 pr-2.5 text-sm font-mono-num text-white focus:border-[#EF231A] focus:outline-none transition-colors"
                  />
                </div>
                {selectedDate && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate('');
                      setPage(0);
                    }}
                    title="Clear Date"
                    className="h-11 px-2.5 rounded-[4px] border border-white/[0.12] bg-[#1A1A20] text-xs font-medium text-zinc-300 hover:text-white hover:border-white/25 transition-colors whitespace-nowrap shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* 4. Interactive Category Filter Buttons & Search Hint */}
            <div className="mt-3 pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Filter by category"
                className="flex items-center gap-1 overflow-x-auto"
              >
                {SUPPORTED_CATEGORIES.map((category) => {
                  const active = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedCategory(category);
                        setPage(0);
                      }}
                      className={`px-3.5 py-1.5 rounded-[3px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#EF231A] text-white'
                          : 'bg-transparent text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>

              {hasActiveFilters && (
                <div className="flex items-center gap-3 text-[11px] text-zinc-500">
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-zinc-300 hover:text-white underline underline-offset-4 transition-colors"
                  >
                    Reset filters
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Results Area: Compact Scannable List in Search Mode | Poster Grid in Idle Explore Mode */}
      <section
        id="events-catalog"
        className={`mx-auto px-4 sm:px-8 ${
          isSearchMode ? 'max-w-[1120px] pt-7' : 'max-w-[1280px] pt-12'
        }`}
      >
        {/* 503 Offline Fallback Banner */}
        {offlineFallback && errorMessage && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-200"
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <span className="font-mono-num text-xs text-amber-300/80">
              HTTP 503 · Fallback Active
            </span>
          </div>
        )}

        {/* 400 Bad Request Validation Error Banner */}
        {validationError && (
          <div
            role="alert"
            className="mb-5 flex items-center gap-2.5 rounded-[4px] border border-[#EF231A]/45 bg-[#EF231A]/10 px-4 py-3 text-sm text-red-200"
          >
            <AlertTriangle className="h-4 w-4 text-[#EF231A] shrink-0" />
            <span>{validationError}</span>
          </div>
        )}

        {/* Section Header Row */}
        <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h2
              className={`font-display font-bold uppercase tracking-tight text-white ${
                isSearchMode ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
              }`}
            >
              {isSearchMode
                ? queryInput.trim()
                  ? `Search Results for “${queryInput.trim()}”`
                  : selectedCategory === 'All'
                  ? 'Matching Shows'
                  : `${selectedCategory} Results`
                : 'Now Showing & Upcoming'}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
              <span className="font-mono-num text-zinc-300">
                {searchMeta.totalHits} {searchMeta.totalHits === 1 ? 'event' : 'events'}
              </span>
              {selectedCity !== 'All Cities' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{selectedCity}</span>
                </>
              )}
              {selectedDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">{selectedDate}</span>
                </>
              )}
              {resultSource === 'ELASTICSEARCH' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-emerald-400">
                    Elasticsearch Hits: {searchMeta.totalHits}
                  </span>
                </>
              )}
              {resultSource === 'GATEWAY' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num text-sky-400">
                    Gateway Hits: {searchMeta.totalHits}
                  </span>
                </>
              )}
            </div>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="text-xs font-medium text-zinc-400 hover:text-white underline underline-offset-4 transition-colors"
            >
              Clear all filters
            </button>
          )}
        </div>

        {/* Loading State */}
        {loading ? (
          isSearchMode ? (
            <div className="mt-4 divide-y divide-white/[0.07] rounded-[4px] border border-white/[0.08] bg-[#141418]">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={idx} className="flex items-center gap-4 p-4 animate-pulse">
                  <div className="h-16 w-12 rounded-[3px] bg-white/10 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-56 bg-white/15 rounded" />
                    <div className="h-3 w-72 bg-white/10 rounded" />
                  </div>
                  <div className="h-5 w-16 bg-white/10 rounded" />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div
                  key={idx}
                  className="rounded-[4px] border border-white/[0.07] bg-[#141418] overflow-hidden animate-pulse"
                >
                  <div className="aspect-[3/4] bg-[#1B1B21]" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-3 w-28 bg-white/10 rounded" />
                    <div className="h-5 w-3/4 bg-white/15 rounded" />
                    <div className="h-3 w-1/2 bg-white/10 rounded" />
                  </div>
                </div>
              ))}
            </div>
          )
        ) : events.length === 0 ? (
          /* Empty State */
          <div className="mt-8 rounded-[4px] border border-white/[0.08] bg-[#141418] px-6 py-14 text-center">
            <h3 className="font-display text-2xl font-semibold uppercase text-white">
              No Matching Shows Found
            </h3>
            <p className="mt-2 text-sm text-zinc-400 max-w-md mx-auto">
              Try a broader search term, switch cities, or clear the date filter to browse all available shows.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-6 rounded-[4px] bg-[#EF231A] hover:bg-[#D91B12] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors"
            >
              Show All Events
            </button>
          </div>
        ) : isSearchMode ? (
          /* COMPACT SCANNABLE LIST VIEW (Search Mode) */
          <div
            key={`list-${seatMapVersion}`}
            className="mt-4 rounded-[4px] border border-white/[0.09] bg-[#141418] divide-y divide-white/[0.07] overflow-hidden"
          >
            {events.map((event) => {
              const avail = BookingService.getEventAvailability(event.id);
              const fillingFast = avail.availableCount <= 18;
              return (
                <Link
                  key={event.id}
                  to={`/event/${event.id}`}
                  className="group relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-4 sm:px-5 py-3.5 hover:bg-white/[0.035] transition-colors focus-visible:outline-none focus-visible:bg-white/[0.05]"
                >
                  {/* Left Thumbnail + Title & Venue Details */}
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <EventPoster
                      posterUrl={event.posterUrl}
                      title={event.name}
                      category={event.category}
                      formatTag={event.formatTag}
                      location={event.location}
                      posterTheme={event.posterTheme}
                      className="h-[74px] w-[54px] rounded-[3px] shrink-0"
                    />

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-zinc-400">
                        <span className="text-zinc-200">{event.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{event.location}</span>
                        {event.formatTag && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-zinc-500">{event.formatTag}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono-num ${
                            fillingFast ? 'text-[#EF231A]' : 'text-zinc-400'
                          }`}
                        >
                          {avail.availableCount}/{avail.totalCount} seats left
                        </span>
                      </div>

                      <h3 className="mt-0.5 font-display text-lg sm:text-xl font-bold uppercase tracking-tight text-white group-hover:text-[#EF231A] transition-colors truncate">
                        {event.name}
                      </h3>

                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-zinc-400">
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                          <span className="truncate">{event.venue}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-mono-num text-zinc-300 shrink-0">
                          <Clock className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                          {formatEventDate(event.eventDate)} · {event.showTime}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Price & Direct Book Action */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 pl-[70px] sm:pl-4 shrink-0">
                    <div className="font-mono-num text-base font-bold text-white">
                      ₹{event.price.toLocaleString('en-IN')}
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#EF231A] group-hover:translate-x-0.5 transition-transform whitespace-nowrap">
                      Select Seats
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>

                  {/* Hairline Seat-Fill Progress Edge */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-white/[0.04]"
                  >
                    <div
                      className={`h-full transition-all duration-300 ${
                        fillingFast ? 'bg-[#EF231A]' : 'bg-white/25 group-hover:bg-[#EF231A]/75'
                      }`}
                      style={{ width: `${avail.occupiedPercent}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          /* EDITORIAL POSTER GRID (Default Explore Mode) */
          <div
            key={`grid-${seatMapVersion}`}
            className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7"
          >
            {events.map((event) => {
              const avail = BookingService.getEventAvailability(event.id);
              const fillingFast = avail.availableCount <= 18;
              return (
                <Link
                  key={event.id}
                  to={`/event/${event.id}`}
                  className="group relative flex flex-col rounded-[4px] border border-white/[0.09] bg-[#141418] overflow-hidden transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:border-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF231A]"
                >
                  <EventPoster
                    posterUrl={event.posterUrl}
                    title={event.name}
                    category={event.category}
                    formatTag={event.formatTag}
                    location={event.location}
                    posterTheme={event.posterTheme}
                    className="aspect-[3/4] w-full"
                  />

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-zinc-400">
                        <div className="flex items-center gap-2 min-w-0 truncate">
                          <span className="text-zinc-300">{event.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{event.location}</span>
                        </div>
                        <span
                          className={`font-mono-num shrink-0 ${
                            fillingFast ? 'text-[#EF231A]' : 'text-zinc-500'
                          }`}
                        >
                          {avail.availableCount}/{avail.totalCount} left
                        </span>
                      </div>

                      <h3 className="mt-2 font-display text-xl font-bold uppercase tracking-tight text-white group-hover:text-[#EF231A] transition-colors leading-snug">
                        {event.name}
                      </h3>

                      <p className="mt-1.5 text-xs text-zinc-400 truncate">{event.venue}</p>
                    </div>

                    <div className="mt-4 pt-3.5 border-t border-white/[0.07] flex items-center justify-between gap-2">
                      <div className="text-xs text-zinc-400 font-mono-num">
                        {formatEventDate(event.eventDate)} · {event.showTime}
                      </div>
                      <div className="font-mono-num text-sm font-semibold text-white">
                        ₹{event.price.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>

                  {/* Hairline Seat-Fill Indicator */}
                  <div
                    aria-hidden="true"
                    className="h-[2px] w-full bg-white/[0.05] overflow-hidden"
                  >
                    <div
                      className={`h-full transition-all duration-300 ${
                        fillingFast ? 'bg-[#EF231A]' : 'bg-white/25 group-hover:bg-[#EF231A]/80'
                      }`}
                      style={{ width: `${avail.occupiedPercent}%` }}
                    />
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        {/* Pagination Bar driven by page, size, totalPages */}
        {!loading && events.length > 0 && (
          <div className="mt-8 pt-6 border-t border-white/[0.08] flex items-center justify-between gap-4">
            <button
              type="button"
              disabled={searchMeta.page <= 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/[0.12] bg-[#141418] px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-white/25 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>

            <div className="font-mono-num text-xs text-zinc-400">
              Page <span className="text-white font-semibold">{searchMeta.page + 1}</span> of{' '}
              <span className="text-white font-semibold">{searchMeta.totalPages}</span>
            </div>

            <button
              type="button"
              disabled={searchMeta.page + 1 >= searchMeta.totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1.5 rounded-[4px] border border-white/[0.12] bg-[#141418] px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-white/25 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
