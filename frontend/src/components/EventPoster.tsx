import React, { useId, useState } from 'react';
import { EventCategory } from '../models/ticket.models';

interface EventPosterProps {
  posterUrl?: string;
  title: string;
  category: EventCategory;
  formatTag?: string;
  location?: string;
  posterTheme?: 'crimson' | 'amber' | 'slate' | 'emerald';
  className?: string;
}

const THEME_GRADIENTS: Record<string, { bg: string; stroke: string; accent: string }> = {
  crimson: {
    bg: 'from-[#1C1214] via-[#131317] to-[#0D0D0F]',
    stroke: '#EF231A',
    accent: 'text-[#EF231A]',
  },
  amber: {
    bg: 'from-[#1B1712] via-[#141418] to-[#0D0D0F]',
    stroke: '#D97706',
    accent: 'text-amber-400',
  },
  emerald: {
    bg: 'from-[#101A17] via-[#131518] to-[#0D0D0F]',
    stroke: '#10B981',
    accent: 'text-emerald-400',
  },
  slate: {
    bg: 'from-[#1B1C22] via-[#141418] to-[#0D0D0F]',
    stroke: '#E4E4E7',
    accent: 'text-zinc-200',
  },
};

export const EventPoster: React.FC<EventPosterProps> = ({
  posterUrl,
  title,
  category,
  formatTag,
  location,
  posterTheme = 'crimson',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const gradientId = useId();
  const theme = THEME_GRADIENTS[posterTheme] || THEME_GRADIENTS.crimson;

  if (posterUrl && !failed) {
    return (
      <div className={`relative overflow-hidden bg-[#141418] ${className}`}>
        <img
          src={posterUrl}
          alt={`${title} — ${category} poster`}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/15" />
      </div>
    );
  }

  // Bespoke editorial architectural poster fallback (used for events 7 & 8 or broken URLs)
  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-b ${theme.bg} flex flex-col justify-between p-5 border border-white/[0.06] ${className}`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 300 400"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-35"
        preserveAspectRatio="xMidYMid slice"
      >
        <defs>
          <radialGradient id={gradientId} cx="50%" cy="35%" r="55%">
            <stop offset="0%" stopColor={theme.stroke} stopOpacity="0.45" />
            <stop offset="100%" stopColor="#0D0D0F" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="300" height="400" fill={`url(#${gradientId})`} />
        <circle cx="150" cy="148" r="78" fill="none" stroke={theme.stroke} strokeWidth="0.9" strokeOpacity="0.45" />
        <circle cx="150" cy="148" r="112" fill="none" stroke="#FFFFFF" strokeWidth="0.5" strokeOpacity="0.14" />
        <line x1="24" y1="258" x2="276" y2="258" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="0.75" />
        <line x1="150" y1="30" x2="150" y2="258" stroke="#FFFFFF" strokeOpacity="0.08" strokeWidth="0.75" />
        {category === 'Comedy' ? (
          <g transform="translate(150 148)" stroke="#FFFFFF" strokeOpacity="0.65" fill="none" strokeWidth="1.5">
            <rect x="-12" y="-30" width="24" height="42" rx="12" />
            <path d="M-22 4 C-22 22 22 22 22 4" />
            <line x1="0" y1="20" x2="0" y2="42" />
            <line x1="-14" y1="42" x2="14" y2="42" />
          </g>
        ) : (
          <g transform="translate(150 148)" stroke="#FFFFFF" strokeOpacity="0.65" fill="none" strokeWidth="1.5">
            <polygon points="0,-34 30,0 0,34 -30,0" />
            <polygon points="0,-18 16,0 0,18 -16,0" stroke={theme.stroke} />
          </g>
        )}
      </svg>

      <div className="relative z-10 flex items-center justify-between text-[10px] tracking-[0.2em] uppercase text-zinc-400">
        <span>{category}</span>
        {location && <span className="font-mono-num">{location}</span>}
      </div>

      <div className="relative z-10 mt-auto">
        {formatTag && (
          <div className={`text-[10px] font-semibold tracking-[0.18em] uppercase mb-1.5 ${theme.accent}`}>
            {formatTag}
          </div>
        )}
        <div className="font-display text-2xl font-bold uppercase tracking-tight text-white leading-[1.06]">
          {title}
        </div>
        <div className="mt-3 h-px w-10 bg-[#EF231A]" />
      </div>
    </div>
  );
};
