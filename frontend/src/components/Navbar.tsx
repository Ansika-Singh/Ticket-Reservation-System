import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ChevronDown, Server, UserCheck, Users } from 'lucide-react';
import { DEMO_USERS, useAppContext } from '../context/AppContext';
import { ApiMode } from '../environments/environment';

const API_MODE_OPTIONS: { mode: ApiMode; label: string; detail: string }[] = [
  { mode: 'MOCK', label: 'Mock Mode', detail: 'Offline 8-event catalog & local fuzzy search' },
  { mode: 'LOCAL_SEARCH', label: 'Local :8081', detail: 'Spring Boot + Elasticsearch (localhost:8081)' },
  { mode: 'LIVE_GATEWAY', label: 'API Gateway', detail: 'Cloud API Gateway + Bearer Auth header' },
];

export const Navbar: React.FC = () => {
  const location = useLocation();
  const { apiMode, setApiMode, currentUser, switchUser, activeLock } = useAppContext();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const isHome = location.pathname === '/';
  const isEvent = location.pathname.startsWith('/event');
  const isCheckout = location.pathname === '/checkout';
  const isBookings = location.pathname === '/my-bookings';

  const modeShortLabel =
    apiMode === 'MOCK' ? 'Mock' : apiMode === 'LOCAL_SEARCH' ? 'Local :8081' : 'Gateway';

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0D0D0F]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-6 px-4 sm:px-8 h-16">
        {/* Zone 1: Brand Wordmark */}
        <Link
          to="/"
          className="font-display text-2xl font-bold tracking-[0.06em] uppercase text-white whitespace-nowrap shrink-0 hover:text-zinc-200 transition-colors"
        >
          BOOKHUB
        </Link>

        {/* Zone 2: Clean single-line Navigation Links */}
        <nav className="hidden md:flex items-center gap-8 text-[13px] font-medium">
          <Link
            to="/"
            className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
              isHome ? 'text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Home
            {isHome && (
              <span className="absolute left-1/2 -top-1.5 -translate-x-1/2 h-1 w-1 rounded-full bg-[#EF231A]" />
            )}
          </Link>

          <Link
            to="/#events-catalog"
            onClick={(e) => {
              if (location.pathname === '/') {
                e.preventDefault();
                document.getElementById('events-catalog')?.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
              isEvent ? 'text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Events
            {isEvent && (
              <span className="absolute left-1/2 -top-1.5 -translate-x-1/2 h-1 w-1 rounded-full bg-[#EF231A]" />
            )}
          </Link>

          <Link
            to="/my-bookings"
            className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
              isBookings ? 'text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            My Bookings
            {isBookings && (
              <span className="absolute left-1/2 -top-1.5 -translate-x-1/2 h-1 w-1 rounded-full bg-[#EF231A]" />
            )}
          </Link>

          {activeLock && (
            <Link
              to="/checkout"
              className={`relative py-1 whitespace-nowrap shrink-0 transition-colors ${
                isCheckout ? 'text-white' : 'text-[#EF231A] hover:text-red-400'
              }`}
            >
              Active Checkout
              {isCheckout && (
                <span className="absolute left-1/2 -top-1.5 -translate-x-1/2 h-1 w-1 rounded-full bg-[#EF231A]" />
              )}
            </Link>
          )}
        </nav>

        {/* Zone 3: Developer API Mode & User Switcher Control */}
        <div className="relative flex items-center gap-2.5 shrink-0" ref={menuRef}>
          {/* Quick 1-click Developer Mode Switcher */}
          <div
            role="group"
            aria-label="Backend API Mode"
            className="hidden lg:flex items-center rounded-[4px] border border-white/10 bg-[#15151A] p-0.5 text-[11px] font-medium"
          >
            {API_MODE_OPTIONS.map((opt) => {
              const active = apiMode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  onClick={() => setApiMode(opt.mode)}
                  title={opt.detail}
                  className={`px-2.5 py-1.5 rounded-[3px] whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-white/[0.12] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Primary Right Action Button: Active Demo User Switcher (mirrors reference red Sign In CTA) */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            className="inline-flex items-center gap-2 rounded-[4px] bg-[#EF231A] hover:bg-[#D91B12] px-3.5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EF231A]/60"
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span>{currentUser.shortLabel}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
          </button>

          {/* Demo Account & API Switcher Popover */}
          {menuOpen && (
            <div className="absolute right-0 top-[calc(100%+10px)] w-72 rounded-[4px] border border-white/12 bg-[#16161B] shadow-2xl p-3 z-50">
              <div className="pb-2.5 mb-2.5 border-b border-white/[0.08]">
                <div className="text-[11px] font-semibold text-zinc-400 mb-2">
                  Switch Demo User (Conflict Testing)
                </div>
                <div className="space-y-1">
                  {DEMO_USERS.map((user) => {
                    const selected = user.id === currentUser.id;
                    return (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => {
                          switchUser(user.id);
                          setMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between rounded-[4px] px-2.5 py-2 text-left transition-colors ${
                          selected
                            ? 'bg-[#EF231A]/15 text-white border border-[#EF231A]/40'
                            : 'text-zinc-300 hover:bg-white/[0.05] border border-transparent'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold">{user.name}</div>
                          <div className="text-[11px] text-zinc-400">{user.roleLabel}</div>
                        </div>
                        {selected && <UserCheck className="h-4 w-4 text-[#EF231A] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile & Tablet API Mode Switcher + Gateway Info */}
              <div>
                <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400 mb-2">
                  <span className="inline-flex items-center gap-1.5">
                    <Server className="h-3 w-3" />
                    Backend Environment
                  </span>
                  <span className="font-mono-num text-zinc-300">{modeShortLabel}</span>
                </div>
                <div className="space-y-1">
                  {API_MODE_OPTIONS.map((opt) => {
                    const active = apiMode === opt.mode;
                    return (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => {
                          setApiMode(opt.mode);
                          setMenuOpen(false);
                        }}
                        className={`w-full rounded-[4px] px-2.5 py-1.5 text-left transition-colors ${
                          active
                            ? 'bg-white/[0.10] text-white'
                            : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                        }`}
                      >
                        <div className="text-xs font-medium">{opt.label}</div>
                        <div className="text-[10px] text-zinc-500">{opt.detail}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile quick links */}
              <div className="mt-3 pt-2.5 border-t border-white/[0.08] flex md:hidden items-center justify-between text-xs">
                <Link
                  to="/"
                  onClick={() => setMenuOpen(false)}
                  className="text-zinc-300 hover:text-white"
                >
                  Home
                </Link>
                <Link
                  to="/my-bookings"
                  onClick={() => setMenuOpen(false)}
                  className="text-zinc-300 hover:text-white"
                >
                  My Bookings
                </Link>
                {activeLock && (
                  <Link
                    to="/checkout"
                    onClick={() => setMenuOpen(false)}
                    className="text-[#EF231A] font-semibold"
                  >
                    Checkout
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
