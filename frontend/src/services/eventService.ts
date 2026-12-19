import { ApiMode, environment } from '../environments/environment';
import { authFetchJson, HttpApiError } from '../interceptors/authHttpClient';
import {
  EventItem,
  InternalEventSummary,
  SearchParams,
  SearchResponse,
  SearchResultEnvelope,
} from '../models/ticket.models';
import { ALL_SEAT_IDS, hydrateFallbackEvent, MOCK_EVENTS } from './mockCatalog';

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// In-memory cache of hydrated events so /event/:id loads cleanly even for ES-only IDs
const eventCache = new Map<string, EventItem>(MOCK_EVENTS.map((e) => [e.id, e]));

/**
 * Standard Levenshtein edit distance for local typo-tolerant search simulation
 * (e.g., "comdy" -> "comedy", "arijt" -> "arijit", "bengluru" -> "bengaluru").
 */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

function fuzzyScoreEvent(event: EventItem, rawQuery: string): number {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 1;

  const haystack = `${event.name} ${event.description} ${event.venue} ${event.location} ${event.category} ${event.formatTag ?? ''}`.toLowerCase();
  const titleLower = event.name.toLowerCase();
  const categoryLower = event.category.toLowerCase();

  let score = 0;
  if (titleLower.includes(query)) score += 100;
  if (haystack.includes(query)) score += 50;

  const queryTokens = query.split(/\s+/).filter(Boolean);
  const hayTokens = haystack
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);

  let matchedTokens = 0;
  for (const qToken of queryTokens) {
    if (titleLower.includes(qToken)) {
      score += 40;
      matchedTokens++;
      continue;
    }
    if (categoryLower.includes(qToken) || haystack.includes(qToken)) {
      score += 25;
      matchedTokens++;
      continue;
    }

    // Typo tolerance matching Elasticsearch AUTO fuzziness (1 edit for 3-5 chars, 2 edits for 6+ chars)
    const maxDist = qToken.length <= 2 ? 0 : qToken.length <= 5 ? 1 : 2;
    let bestDist = Infinity;
    for (const hToken of hayTokens) {
      if (Math.abs(hToken.length - qToken.length) > maxDist + 2) continue;
      // Also allow prefix fuzzy match
      const slice = hToken.length > qToken.length ? hToken.slice(0, qToken.length + 1) : hToken;
      const dist = Math.min(levenshtein(qToken, hToken), levenshtein(qToken, slice));
      if (dist < bestDist) bestDist = dist;
      if (bestDist === 0) break;
    }

    if (bestDist <= maxDist) {
      score += Math.max(10, 30 - bestDist * 10);
      matchedTokens++;
    }
  }

  return matchedTokens === queryTokens.length ? score : 0;
}

function runLocalMockSearch(params: SearchParams): { events: EventItem[]; response: SearchResponse } {
  const page = Math.max(0, params.page ?? 0);
  const size = Math.min(50, Math.max(1, params.size ?? 6));

  const locationFilter =
    params.location && params.location !== 'All Cities' ? params.location.trim().toLowerCase() : '';
  const dateFilter = params.date?.trim() || '';
  const categoryFilter = params.category && params.category !== 'All' ? params.category : '';
  const query = params.q?.trim() || '';

  const scored = MOCK_EVENTS.map((event) => {
    if (locationFilter && event.location.toLowerCase() !== locationFilter) {
      return { event, score: 0 };
    }
    if (dateFilter && event.eventDate !== dateFilter) {
      return { event, score: 0 };
    }
    if (categoryFilter && event.category !== categoryFilter) {
      return { event, score: 0 };
    }
    const score = query ? fuzzyScoreEvent(event, query) : 1;
    return { event, score };
  })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  const totalHits = scored.length;
  const totalPages = Math.max(1, Math.ceil(totalHits / size));
  const safePage = Math.min(page, totalPages - 1);
  const start = safePage * size;
  const pageItems = scored.slice(start, start + size).map((s) => s.event);

  pageItems.forEach((ev) => eventCache.set(ev.id, ev));

  return {
    events: pageItems,
    response: {
      eventIds: pageItems.map((e) => e.id),
      page: safePage,
      size,
      totalHits,
      totalPages,
    },
  };
}

function normalizeRemoteEvent(raw: Partial<EventItem> & { id: string }): EventItem {
  const fallback = hydrateFallbackEvent({
    id: String(raw.id),
    name: raw.name || '',
    description: raw.description || '',
    venue: raw.venue || '',
    location: raw.location || '',
    eventDate: raw.eventDate || '',
    artistId: raw.artistId || '',
  });

  return {
    ...fallback,
    ...raw,
    id: String(raw.id),
    seat_ids: Array.isArray(raw.seat_ids) && raw.seat_ids.length > 0 ? raw.seat_ids : ALL_SEAT_IDS,
  };
}

async function fetchInternalEventsMap(baseUrl: string, attachAuth: boolean): Promise<Map<string, EventItem>> {
  const map = new Map<string, EventItem>();
  try {
    const data = await authFetchJson<
      InternalEventSummary[] | { content?: InternalEventSummary[]; events?: InternalEventSummary[] }
    >(`${baseUrl}/internal/v1/events?page=0&size=50`, {
      attachAuthHeader: attachAuth,
      timeoutMs: 3500,
    });
    const list = Array.isArray(data) ? data : data?.content || data?.events || [];
    for (const item of list) {
      if (item && item.id != null) {
        const hydrated = hydrateFallbackEvent({ ...item, id: String(item.id) });
        map.set(hydrated.id, hydrated);
        eventCache.set(hydrated.id, hydrated);
      }
    }
  } catch {
    // Internal endpoint may not be exposed in gateway mode; ignore gracefully
  }
  return map;
}

/**
 * Smart Hydration Flow (mirrors Angular forkJoin):
 * Hydrates Elasticsearch `eventIds: string[]` in parallel while strictly preserving
 * the exact relevance order returned by Elasticsearch.
 */
async function hydrateEventIdsInOrder(
  eventIds: string[],
  baseUrl: string,
  mode: ApiMode
): Promise<EventItem[]> {
  if (eventIds.length === 0) return [];

  const attachAuth = mode === 'LIVE_GATEWAY';
  const internalMap =
    mode === 'LOCAL_SEARCH' ? await fetchInternalEventsMap(baseUrl, false) : new Map<string, EventItem>();

  const hydratedList = await Promise.all(
    eventIds.map(async (id) => {
      const strId = String(id);

      // 1. Try full Event Service `/events/:id`
      try {
        const remote = await authFetchJson<Partial<EventItem> & { id: string }>(
          `${baseUrl}/events/${encodeURIComponent(strId)}`,
          { attachAuthHeader: attachAuth, timeoutMs: 2500 }
        );
        if (remote && remote.id) {
          const normalized = normalizeRemoteEvent(remote);
          eventCache.set(normalized.id, normalized);
          return normalized;
        }
      } catch {
        // Event service might not be running alongside local Search Service (:8081)
      }

      // 2. Match against `/internal/v1/events`
      const internalHit = internalMap.get(strId);
      if (internalHit) return internalHit;

      // 3. Match against local cache / seed catalog
      const cached = eventCache.get(strId);
      if (cached) return cached;

      // 4. Deterministic graceful fallback so an ES-only ID still renders cleanly
      const synthetic = hydrateFallbackEvent({
        id: strId,
        name: `Live Event #${strId}`,
        description: 'Indexed in Elasticsearch — awaiting full Event Service metadata.',
        venue: 'Main Arena',
        location: 'Bengaluru',
        eventDate: '2026-12-20',
        artistId: `artist-${strId}`,
      });
      eventCache.set(synthetic.id, synthetic);
      return synthetic;
    })
  );

  // Strict relevance order preservation from Elasticsearch `eventIds`
  return hydratedList;
}

export const EventService = {
  async searchEvents(params: SearchParams, apiMode: ApiMode = environment.apiMode): Promise<SearchResultEnvelope> {
    // Client-side validation matching backend 400 Bad Request contract
    if (params.date && !DATE_REGEX.test(params.date)) {
      return {
        events: [],
        response: { eventIds: [], page: 0, size: params.size ?? 6, totalHits: 0, totalPages: 1 },
        source: apiMode === 'MOCK' ? 'MOCK' : 'ELASTICSEARCH',
        offlineFallback: false,
        validationError: 'Invalid date format. Please use yyyy-MM-dd.',
      };
    }

    if (apiMode === 'MOCK') {
      // Brief micro-delay to show smooth state transitions without lag
      const result = runLocalMockSearch(params);
      return {
        events: result.events,
        response: result.response,
        source: 'MOCK',
        offlineFallback: false,
      };
    }

    const baseUrl = apiMode === 'LOCAL_SEARCH' ? environment.localSearchUrl : environment.gatewayUrl;
    const attachAuth = apiMode === 'LIVE_GATEWAY';

    const queryParams = new URLSearchParams();
    if (params.q?.trim()) queryParams.set('q', params.q.trim());
    if (params.location && params.location !== 'All Cities') queryParams.set('location', params.location);
    if (params.date?.trim()) queryParams.set('date', params.date.trim());
    queryParams.set('page', String(Math.max(0, params.page ?? 0)));
    queryParams.set('size', String(Math.min(50, Math.max(1, params.size ?? 10))));

    try {
      const searchRes = await authFetchJson<SearchResponse>(
        `${baseUrl}/v1/search?${queryParams.toString()}`,
        { attachAuthHeader: attachAuth, timeoutMs: 4500 }
      );

      let hydrated = await hydrateEventIdsInOrder(searchRes.eventIds || [], baseUrl, apiMode);

      // Apply optional client-side category filter if selected (Search API filters q/location/date)
      if (params.category && params.category !== 'All') {
        hydrated = hydrated.filter((ev) => ev.category === params.category);
      }

      return {
        events: hydrated,
        response: {
          eventIds: searchRes.eventIds || [],
          page: searchRes.page ?? 0,
          size: searchRes.size ?? 10,
          totalHits: searchRes.totalHits ?? hydrated.length,
          totalPages: Math.max(1, searchRes.totalPages ?? 1),
        },
        source: apiMode === 'LOCAL_SEARCH' ? 'ELASTICSEARCH' : 'GATEWAY',
        offlineFallback: false,
      };
    } catch (err) {
      if (err instanceof HttpApiError && err.status === 400) {
        return {
          events: [],
          response: { eventIds: [], page: 0, size: params.size ?? 10, totalHits: 0, totalPages: 1 },
          source: apiMode === 'LOCAL_SEARCH' ? 'ELASTICSEARCH' : 'GATEWAY',
          offlineFallback: false,
          validationError: err.message || 'Invalid search parameters (400 Bad Request).',
        };
      }

      // 503 Service Unavailable or unreachable backend -> Graceful Cached Events Fallback
      const fallback = runLocalMockSearch(params);
      return {
        events: fallback.events,
        response: fallback.response,
        source: 'CACHED_FALLBACK',
        offlineFallback: true,
        errorMessage: 'Search engine offline — showing cached events',
      };
    }
  },

  async getEventById(id: string, apiMode: ApiMode = environment.apiMode): Promise<EventItem | null> {
    const strId = String(id);

    if (apiMode !== 'MOCK') {
      const baseUrl = apiMode === 'LOCAL_SEARCH' ? environment.localSearchUrl : environment.gatewayUrl;
      const attachAuth = apiMode === 'LIVE_GATEWAY';
      try {
        const remote = await authFetchJson<Partial<EventItem> & { id: string }>(
          `${baseUrl}/events/${encodeURIComponent(strId)}`,
          { attachAuthHeader: attachAuth, timeoutMs: 3000 }
        );
        if (remote && remote.id) {
          const normalized = normalizeRemoteEvent(remote);
          eventCache.set(normalized.id, normalized);
          return normalized;
        }
      } catch {
        // Fall through to cache/internal lookup
      }
    }

    const cached = eventCache.get(strId);
    if (cached) return cached;

    const fromSeed = MOCK_EVENTS.find((e) => e.id === strId);
    if (fromSeed) {
      eventCache.set(strId, fromSeed);
      return fromSeed;
    }

    return null;
  },

  getAllCachedEvents(): EventItem[] {
    return Array.from(eventCache.values());
  },
};
