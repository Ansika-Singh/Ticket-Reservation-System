import { EventCategory, EventItem, InternalEventSummary } from '../models/ticket.models';

export const SEAT_ROWS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export const SEATS_PER_ROW = 10;

export function generateAllSeatIds(): string[] {
  const ids: string[] = [];
  for (const row of SEAT_ROWS) {
    for (let num = 1; num <= SEATS_PER_ROW; num++) {
      ids.push(`${row}${num}`);
    }
  }
  return ids;
}

export const ALL_SEAT_IDS: string[] = generateAllSeatIds();

export const SUPPORTED_CITIES = ['All Cities', 'Bengaluru', 'Mumbai', 'Delhi', 'Chennai'] as const;
export const SUPPORTED_CATEGORIES: Array<EventCategory | 'All'> = [
  'All',
  'Movies',
  'Concerts',
  'Comedy',
  'Sports',
];

export const MOCK_EVENTS: EventItem[] = [
  {
    id: '1',
    name: 'Arijit Singh Live',
    description:
      'An intimate open-air orchestral concert featuring Arijit Singh performing acoustic arrangements, timeless ballads, and full symphony renditions under the Bengaluru night sky.',
    venue: 'Palace Grounds',
    location: 'Bengaluru',
    eventDate: '2026-12-20',
    artistId: 'a1',
    showTime: '07:30 PM',
    category: 'Concerts',
    price: 1450,
    posterUrl: '/src/assets/images/poster_arijit_concert_1797088390251.jpg',
    seat_ids: ALL_SEAT_IDS,
    formatTag: 'ARENA LIVE',
    posterTheme: 'crimson',
  },
  {
    id: '2',
    name: 'Eclipse Citadel',
    description:
      'When nomadic frontier cities collide across a dying plateau, one cartographer carries the key to stop an unstoppable iron fortress. Presented in laser IMAX 3D with Dolby Atmos.',
    venue: 'PVR Director’s Cut — Orion Mall',
    location: 'Bengaluru',
    eventDate: '2026-12-14',
    artistId: 'm2',
    showTime: '09:40 PM',
    category: 'Movies',
    price: 550,
    posterUrl: '/src/assets/images/poster_eclipse_cinema_1797088392677.jpg',
    seat_ids: ALL_SEAT_IDS,
    formatTag: 'IMAX 3D',
    posterTheme: 'crimson',
  },
  {
    id: '3',
    name: 'Zakir Khan: Tathastu Live',
    description:
      'Storytelling stand-up comedy special weaving family nostalgia, sharp observational wit, and unfiltered crowd work in an intimate Bengaluru auditorium.',
    venue: 'Good Shepherd Auditorium',
    location: 'Bengaluru',
    eventDate: '2026-12-18',
    artistId: 'c3',
    showTime: '08:00 PM',
    category: 'Comedy',
    price: 899,
    posterUrl: '/src/assets/images/poster_comedy_standup_1797088391550.jpg',
    seat_ids: ALL_SEAT_IDS,
    formatTag: 'COMEDY SPECIAL',
    posterTheme: 'amber',
  },
  {
    id: '4',
    name: 'Bengaluru Blazers vs Mumbai Mariners',
    description:
      'Floodlit T20 night clash at Chinnaswamy Stadium featuring power-play fireworks, death-over drama, and electric stadium atmosphere.',
    venue: 'M. Chinnaswamy Stadium',
    location: 'Bengaluru',
    eventDate: '2026-12-22',
    artistId: 's4',
    showTime: '07:00 PM',
    category: 'Sports',
    price: 1200,
    posterUrl: '/src/assets/images/poster_cricket_stadium_1797088395025.jpg',
    seat_ids: ALL_SEAT_IDS,
    formatTag: 'T20 NIGHT CLASH',
    posterTheme: 'emerald',
  },
  {
    id: '5',
    name: 'Prateek Kuhad & Strings',
    description:
      'Twilight amphitheatre concert pairing indie-folk songwriting with a six-piece chamber string ensemble overlooking Mumbai’s waterfront.',
    venue: 'Jio World Garden Amphitheatre',
    location: 'Mumbai',
    eventDate: '2026-12-19',
    artistId: 'a5',
    showTime: '06:45 PM',
    category: 'Concerts',
    price: 1650,
    posterUrl: '/src/assets/images/poster_indie_symphony_1797088395264.jpg',
    seat_ids: ALL_SEAT_IDS,
    formatTag: 'CHAMBER ACOUSTIC',
    posterTheme: 'amber',
  },
  {
    id: '6',
    name: 'Midnight in Malabar',
    description:
      'A rain-drenched Mumbai neo-noir detective thriller shot on 35mm anamorphic film following a late-night radio host who intercepts a confession live on air.',
    venue: 'Maison INOX — BKC',
    location: 'Mumbai',
    eventDate: '2026-12-16',
    artistId: 'm6',
    showTime: '10:15 PM',
    category: 'Movies',
    price: 450,
    posterUrl: '/src/assets/images/poster_noir_thriller_1797088395212.jpg',
    seat_ids: ALL_SEAT_IDS,
    formatTag: '35MM DOLBY',
    posterTheme: 'crimson',
  },
  {
    id: '7',
    name: 'Kenny Sebastian: Professor of Tomfoolery',
    description:
      'Musical stand-up comedy blending improvised guitar riffs, tea-time obsessions, and crisp deadpan humor live in Mumbai.',
    venue: 'Tata Theatre — NCPA',
    location: 'Mumbai',
    eventDate: '2026-12-24',
    artistId: 'c7',
    showTime: '07:30 PM',
    category: 'Comedy',
    price: 750,
    posterUrl: '',
    seat_ids: ALL_SEAT_IDS,
    formatTag: 'LIVE STAND-UP',
    posterTheme: 'slate',
  },
  {
    id: '8',
    name: 'Pro Kabaddi & Arena Finals',
    description:
      'High-intensity indoor championship double-header bringing elite raiders and defensive squads together for the winter title decider.',
    venue: 'Indira Gandhi Indoor Arena',
    location: 'Delhi',
    eventDate: '2026-12-27',
    artistId: 's8',
    showTime: '08:15 PM',
    category: 'Sports',
    price: 650,
    posterUrl: '',
    seat_ids: ALL_SEAT_IDS,
    formatTag: 'CHAMPIONSHIP',
    posterTheme: 'crimson',
  },
];

// Deterministic pre-booked seats per event so every theater map immediately looks realistic
export const BASELINE_BOOKED_SEATS: Record<string, string[]> = {
  '1': ['A4', 'A5', 'B3', 'B6', 'B7', 'C2', 'C8', 'D5', 'D6', 'E1', 'E9', 'F4'],
  '2': ['A2', 'A8', 'B4', 'B5', 'B6', 'C3', 'C7', 'D2', 'D9', 'E5', 'E6', 'F3', 'F8'],
  '3': ['A5', 'A6', 'B2', 'B8', 'C4', 'C5', 'D3', 'D7', 'E4', 'F6'],
  '4': ['A1', 'A10', 'B5', 'B6', 'C3', 'C6', 'C7', 'D4', 'D8', 'E2', 'E7', 'F5'],
  '5': ['A3', 'A7', 'B4', 'B7', 'C2', 'C9', 'D5', 'E3', 'E8', 'F2'],
  '6': ['A4', 'A6', 'B3', 'B5', 'C6', 'C8', 'D1', 'D7', 'E5', 'F4', 'F7'],
  '7': ['A2', 'A9', 'B6', 'C3', 'C4', 'D6', 'D8', 'E2', 'F5'],
  '8': ['A5', 'B3', 'B4', 'B8', 'C5', 'C7', 'D2', 'D9', 'E6', 'F3'],
};

const FALLBACK_POSTERS = [
  '/src/assets/images/poster_arijit_concert_1797088390251.jpg',
  '/src/assets/images/poster_eclipse_cinema_1797088392677.jpg',
  '/src/assets/images/poster_comedy_standup_1797088391550.jpg',
  '/src/assets/images/poster_cricket_stadium_1797088395025.jpg',
  '/src/assets/images/poster_indie_symphony_1797088395264.jpg',
  '/src/assets/images/poster_noir_thriller_1797088395212.jpg',
];

function inferCategory(text: string): EventCategory {
  const lower = text.toLowerCase();
  if (lower.includes('comedy') || lower.includes('stand-up') || lower.includes('standup') || lower.includes('laugh')) {
    return 'Comedy';
  }
  if (lower.includes('cricket') || lower.includes('football') || lower.includes('kabaddi') || lower.includes('match') || lower.includes('stadium')) {
    return 'Sports';
  }
  if (lower.includes('movie') || lower.includes('film') || lower.includes('imax') || lower.includes('cinema') || lower.includes('thriller')) {
    return 'Movies';
  }
  return 'Concerts';
}

export function hydrateFallbackEvent(summary: InternalEventSummary): EventItem {
  const existing = MOCK_EVENTS.find((ev) => ev.id === summary.id);
  if (existing) {
    return {
      ...existing,
      ...summary,
    };
  }

  const numericHash = Array.from(summary.id).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const category = inferCategory(`${summary.name} ${summary.description} ${summary.venue}`);
  const defaultPrices: Record<EventCategory, number> = {
    Movies: 450,
    Comedy: 799,
    Sports: 950,
    Concerts: 1250,
  };

  return {
    id: summary.id,
    name: summary.name || `Live Event #${summary.id}`,
    description: summary.description || 'Live ticketed showcase indexed via BookHub Search Service.',
    venue: summary.venue || 'Main Auditorium',
    location: summary.location || 'Bengaluru',
    eventDate: summary.eventDate || '2026-12-20',
    artistId: summary.artistId || `artist-${summary.id}`,
    showTime: '07:30 PM',
    category,
    price: defaultPrices[category],
    posterUrl: FALLBACK_POSTERS[numericHash % FALLBACK_POSTERS.length],
    seat_ids: ALL_SEAT_IDS,
    formatTag: category.toUpperCase(),
    posterTheme: 'crimson',
  };
}
