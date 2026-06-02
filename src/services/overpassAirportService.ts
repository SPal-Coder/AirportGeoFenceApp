import { AirportData, TerminalData } from '../utils/geoutils';

const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const SEARCH_RADIUS_METERS = 15000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface CacheEntry {
  airports: AirportData[];
  fetchedAt: number;
}

const airportCache = new Map<string, CacheEntry>();

interface OsmGeometryPoint {
  lat: number;
  lon: number;
}

interface OsmMember {
  role: string;
  geometry?: OsmGeometryPoint[];
}

interface OsmElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: OsmGeometryPoint[];
  members?: OsmMember[];
}

interface OverpassResponse {
  elements: OsmElement[];
}

function cacheKey(lat: number, lng: number): string {
  return `${lat.toFixed(2)},${lng.toFixed(2)}`;
}

function extractPolygon(el: OsmElement): [number, number][] | null {
  if (el.type === 'way' && el.geometry && el.geometry.length >= 3) {
    return el.geometry.map(pt => [pt.lat, pt.lon]);
  }

  if (el.type === 'relation' && el.members) {
    const outerMembers = el.members.filter(m => m.role === 'outer' && m.geometry);
    if (outerMembers.length > 0) {
      const coords: [number, number][] = [];
      for (const member of outerMembers) {
        if (member.geometry) {
          for (const pt of member.geometry) {
            coords.push([pt.lat, pt.lon]);
          }
        }
      }
      return coords.length >= 3 ? coords : null;
    }
  }

  return null;
}

function getElementCenter(el: OsmElement): { lat: number; lng: number } | null {
  if (el.type === 'node' && el.lat !== undefined && el.lon !== undefined) {
    return { lat: el.lat, lng: el.lon };
  }

  if (el.geometry && el.geometry.length > 0) {
    let latSum = 0;
    let lonSum = 0;
    for (const pt of el.geometry) {
      latSum += pt.lat;
      lonSum += pt.lon;
    }
    return {
      lat: latSum / el.geometry.length,
      lng: lonSum / el.geometry.length,
    };
  }

  if (el.members) {
    for (const member of el.members) {
      if (member.geometry && member.geometry.length > 0) {
        let latSum = 0;
        let lonSum = 0;
        for (const pt of member.geometry) {
          latSum += pt.lat;
          lonSum += pt.lon;
        }
        return {
          lat: latSum / member.geometry.length,
          lng: lonSum / member.geometry.length,
        };
      }
    }
  }

  return null;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function resolveCity(tags: Record<string, string>): string {
  return (
    tags['addr:city'] ??
    tags['is_in:city'] ??
    tags['addr:place'] ??
    tags['addr:town'] ??
    tags['addr:suburb'] ??
    'Unknown'
  );
}

function normalizeTerminalName(rawName: string): string | null {
  const cleanName = rawName.toLowerCase();
  if (cleanName.includes('terminal 1') || cleanName.includes('t1')) return 'Terminal 1';
  if (cleanName.includes('terminal 2') || cleanName.includes('t2')) return 'Terminal 2';
  if (cleanName.includes('terminal 3') || cleanName.includes('t3')) return 'Terminal 3';
  if (cleanName.includes('terminal 4') || cleanName.includes('t4')) return 'Terminal 4';
  if (cleanName.includes('terminal 5') || cleanName.includes('t5')) return 'Terminal 5';
  if (cleanName.includes('terminal 6') || cleanName.includes('t6')) return 'Terminal 6';
  if (cleanName.includes('international')) return 'International Terminal';
  if (cleanName.includes('domestic')) return 'Domestic Terminal';
  return null;
}

function cleanTerminals(terminals: TerminalData[]): TerminalData[] {
  const filtered: TerminalData[] = [];
  const namesSeen = new Set<string>();

  for (const terminal of terminals) {
    const normName = normalizeTerminalName(terminal.name);
    if (normName && !namesSeen.has(normName)) {
      namesSeen.add(normName);
      filtered.push({ ...terminal, name: normName });
    }
  }

  if (filtered.length >= 2) {
    return filtered;
  }

  const uniqueById = new Map<string, TerminalData>();
  for (const terminal of terminals) {
    if (!uniqueById.has(terminal.id)) {
      uniqueById.set(terminal.id, terminal);
    }
  }

  return Array.from(uniqueById.values()).slice(0, 6);
}

function buildOverpassQuery(lat: number, lng: number): string {
  return `[out:json][timeout:90];
(
  nwr["aeroway"="aerodrome"](around:${SEARCH_RADIUS_METERS},${lat},${lng});
  nwr["aeroway"="terminal"](around:${SEARCH_RADIUS_METERS},${lat},${lng});
  nwr["building"="terminal"](around:${SEARCH_RADIUS_METERS},${lat},${lng});
);
out geom;`;
}

function parseOverpassElements(elements: OsmElement[], userLat: number, userLng: number): AirportData[] {
  const aerodromes = elements.filter(e => e.tags?.aeroway === 'aerodrome');
  const terminalElements = elements.filter(
    e => e.tags?.aeroway === 'terminal' || e.tags?.building === 'terminal',
  );

  const airports: AirportData[] = [];

  for (const aerodrome of aerodromes) {
    const tags = aerodrome.tags ?? {};
    const boundary = extractPolygon(aerodrome);
    if (!boundary || boundary.length < 3) {
      continue;
    }

    const iata = tags.iata ?? tags.ref ?? `OSM${aerodrome.id}`;
    const center = getElementCenter(aerodrome);
    const apLat = center?.lat ?? userLat;
    const apLng = center?.lng ?? userLng;

    const airportTerminals: TerminalData[] = [];

    for (const terminalEl of terminalElements) {
      const terminalCenter = getElementCenter(terminalEl);
      if (!terminalCenter) {
        continue;
      }

      const distToAirport = haversineMeters(apLat, apLng, terminalCenter.lat, terminalCenter.lng);
      if (distToAirport > 8000) {
        continue;
      }

      const poly = extractPolygon(terminalEl);
      if (!poly || poly.length < 3) {
        continue;
      }

      const terminalTags = terminalEl.tags ?? {};
      const name =
        terminalTags.name ?? terminalTags.ref ?? `Terminal ${terminalEl.id}`;

      airportTerminals.push({
        id: String(terminalEl.id),
        name,
        boundary: poly,
      });
    }

    airports.push({
      iata: iata.toUpperCase(),
      name: tags.name ?? tags['name:en'] ?? `Airport ${iata}`,
      city: resolveCity(tags),
      boundary,
      terminals: cleanTerminals(airportTerminals),
    });
  }

  return airports;
}

export interface FetchAirportsResult {
  airports: AirportData[];
  source: 'cache' | 'network';
  fetchedAt: number;
}

/**
 * Fetches real airport + terminal polygons from OpenStreetMap via the Overpass API,
 * centered on the user's coordinates. Results are cached per ~1.1 km grid cell.
 */
export async function fetchAirportsNearLocation(
  lat: number,
  lng: number,
): Promise<FetchAirportsResult> {
  const key = cacheKey(lat, lng);
  const cached = airportCache.get(key);
  const now = Date.now();

  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return { airports: cached.airports, source: 'cache', fetchedAt: cached.fetchedAt };
  }

  const query = buildOverpassQuery(lat, lng);
  const url = `${OVERPASS_URL}?data=${encodeURIComponent(query)}`;

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': 'AirportGeofenceApp/1.0 (React Native)',
    },
  });

  if (!response.ok) {
    throw new Error(`Overpass API error: HTTP ${response.status}`);
  }

  const data = (await response.json()) as OverpassResponse;
  const airports = parseOverpassElements(data.elements ?? [], lat, lng);

  airportCache.set(key, { airports, fetchedAt: now });

  return { airports, source: 'network', fetchedAt: now };
}
