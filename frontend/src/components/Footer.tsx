import React from 'react';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-white/[0.08] bg-[#0A0A0C] mt-20">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8 py-12">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
          <Link
            to="/"
            className="font-display text-xl font-bold tracking-[0.08em] uppercase text-white"
          >
            BOOKHUB
          </Link>

          <nav className="flex items-center gap-7 text-xs font-medium text-zinc-400">
            <Link to="/" className="hover:text-white transition-colors">
              Home
            </Link>
            <Link to="/#events-catalog" className="hover:text-white transition-colors">
              Events
            </Link>
            <Link to="/my-bookings" className="hover:text-white transition-colors">
              My Bookings
            </Link>
          </nav>

          <div className="text-xs text-zinc-500">
            support@bookhub.in · Bengaluru · Mumbai · Delhi · Chennai
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-zinc-500">
          <span>BookHub Ticket Reservation System</span>
          <span>© 2026 BookHub. All rights reserved.</span>
        </div>
      </div>
    </footer>
  );
};
