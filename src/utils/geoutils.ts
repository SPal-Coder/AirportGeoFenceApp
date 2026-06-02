export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy: number; // in meters
  timestamp: number;
}

export interface TerminalData {
  id: string;
  name: string;
  boundary: [number, number][]; // Array of [lat, lng]
}

export interface AirportData {
  iata: string;
  name: string;
  city: string;
  boundary: [number, number][]; // Array of [lat, lng]
  terminals: TerminalData[];
}

export type GeofenceStatus = 'inside' | 'outside' | 'uncertain';

export interface AirportDetectionResult {
  status: GeofenceStatus;
  airport: AirportData | null;
  /** Closest airport by boundary distance when outside all polygons */
  nearestAirport: AirportData | null;
  distanceToBoundary: number; // in meters
}

export interface TerminalDetectionResult {
  status: GeofenceStatus | 'ambiguous';
  primaryTerminal: string | null;
  overlappingTerminals: string[];
  distances: Record<string, number>; // distance to each terminal boundary
}

/**
 * Standard ray-casting algorithm for checking if a point is inside a polygon.
 * Coords are represented as [latitude, longitude].
 */
export function isPointInPolygon(point: [number, number], polygon: [number, number][]): boolean {
  const [lat, lng] = point;
  let inside = false;
  
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [latI, lngI] = polygon[i];
    const [latJ, lngJ] = polygon[j];
    
    // Check intersection of ray going downwards with the polygon edge
    const intersect = ((lngI > lng) !== (lngJ > lng)) &&
      (lat < ((latJ - latI) * (lng - lngI)) / (lngJ - lngI) + latI);
      
    if (intersect) {
      inside = !inside;
    }
  }
  
  return inside;
}

/**
 * Calculates the shortest distance in meters from a point to a line segment.
 * Uses a local flat-Earth Cartesian projection around the point.
 */
export function getDistanceToSegment(
  point: [number, number],
  segA: [number, number],
  segB: [number, number]
): number {
  const [pLat, pLng] = point;
  const [aLat, aLng] = segA;
  const [bLat, bLng] = segB;

  // Degrees to meters conversion factors
  const latRef = pLat;
  const latToMeters = 111139;
  const lngToMeters = 111139 * Math.cos((latRef * Math.PI) / 180);

  // Convert to local Cartesian coordinate system (meters) with point P as origin (0, 0)
  const ax = (aLng - pLng) * lngToMeters;
  const ay = (aLat - pLat) * latToMeters;
  const bx = (bLng - pLng) * lngToMeters;
  const by = (bLat - pLat) * latToMeters;
  const px = 0;
  const py = 0;

  // Vector AB
  const abx = bx - ax;
  const aby = by - ay;

  // Vector AP
  const apx = px - ax;
  const apy = py - ay;

  // Projection parameter t
  const abLenSq = abx * abx + aby * aby;
  let t = 0;
  if (abLenSq > 0) {
    t = (apx * abx + apy * aby) / abLenSq;
    t = Math.max(0, Math.min(1, t)); // Clamp to segment
  }

  // Closest point C on segment AB
  const cx = ax + t * abx;
  const cy = ay + t * aby;

  // Distance from P(0,0) to C
  return Math.sqrt(cx * cx + cy * cy);
}

/**
 * Calculates the minimum distance in meters from a point to a polygon boundary.
 */
export function getDistanceToPolygonBoundary(
  point: [number, number],
  polygon: [number, number][]
): number {
  let minDistance = Infinity;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const dist = getDistanceToSegment(point, polygon[j], polygon[i]);
    if (dist < minDistance) {
      minDistance = dist;
    }
  }

  return minDistance;
}

/**
 * Checks if a point is inside, outside, or uncertain relative to an airport boundary.
 */
export function detectAirport(
  point: [number, number],
  accuracy: number,
  airports: AirportData[]
): AirportDetectionResult {
  if (airports.length === 0) {
    return {
      status: 'outside',
      airport: null,
      nearestAirport: null,
      distanceToBoundary: Infinity,
    };
  }

  const candidates = airports.map(airport => {
    const isInside = isPointInPolygon(point, airport.boundary);
    const dist = getDistanceToPolygonBoundary(point, airport.boundary);
    return { airport, isInside, dist };
  });

  const insideMatches = candidates
    .filter(c => c.isInside)
    .sort((a, b) => a.dist - b.dist);

  if (insideMatches.length > 0) {
    const best = insideMatches[0];
    if (best.dist <= accuracy) {
      return {
        status: 'uncertain',
        airport: best.airport,
        nearestAirport: best.airport,
        distanceToBoundary: best.dist,
      };
    }
    return {
      status: 'inside',
      airport: best.airport,
      nearestAirport: best.airport,
      distanceToBoundary: best.dist,
    };
  }

  const nearBoundary = candidates
    .filter(c => c.dist <= accuracy)
    .sort((a, b) => a.dist - b.dist);

  if (nearBoundary.length > 0) {
    const best = nearBoundary[0];
    return {
      status: 'uncertain',
      airport: best.airport,
      nearestAirport: best.airport,
      distanceToBoundary: best.dist,
    };
  }

  const closest = candidates.sort((a, b) => a.dist - b.dist)[0];
  return {
    status: 'outside',
    airport: null,
    nearestAirport: closest.airport,
    distanceToBoundary: closest.dist,
  };
}

/**
 * Resolves which terminal the user is inside or near, handling GPS accuracy uncertainty and overlap.
 */
export function detectTerminal(
  point: [number, number],
  accuracy: number,
  terminals: TerminalData[]
): TerminalDetectionResult {
  const insideTerminals: TerminalData[] = [];
  const nearTerminals: TerminalData[] = [];
  const distances: Record<string, number> = {};

  for (const terminal of terminals) {
    const isInside = isPointInPolygon(point, terminal.boundary);
    const dist = getDistanceToPolygonBoundary(point, terminal.boundary);
    distances[terminal.name] = dist;

    if (isInside) {
      insideTerminals.push(terminal);
    }
    
    // User is near the terminal boundary if the accuracy radius overlaps the boundary
    // OR if the user is inside (which means they overlap)
    if (dist <= accuracy || isInside) {
      nearTerminals.push(terminal);
    }
  }

  // Case 1: Geometrically inside exactly one terminal and confidently away from others
  if (insideTerminals.length === 1) {
    const primary = insideTerminals[0];
    const dist = distances[primary.name];

    // Check if we are near the boundary of this terminal
    if (dist <= accuracy) {
      // If we are close to the boundary, is there another terminal nearby that causes ambiguity?
      const others = nearTerminals.filter(t => t.id !== primary.id);
      if (others.length > 0) {
        return {
          status: 'ambiguous',
          primaryTerminal: primary.name,
          overlappingTerminals: others.map(t => t.name),
          distances
        };
      }
      return {
        status: 'uncertain',
        primaryTerminal: primary.name,
        overlappingTerminals: [],
        distances
      };
    }

    // Confidently inside
    return {
      status: 'inside',
      primaryTerminal: primary.name,
      overlappingTerminals: [],
      distances
    };
  }

  // Case 2: Geometrically inside multiple terminals (polygons overlap or GPS coordinates overlap them)
  if (insideTerminals.length > 1) {
    const primary = insideTerminals[0]; // pick first as primary
    const others = insideTerminals.slice(1).map(t => t.name);
    return {
      status: 'ambiguous',
      primaryTerminal: primary.name,
      overlappingTerminals: others,
      distances
    };
  }

  // Case 3: Inside no terminals, but close to one or more boundaries
  if (nearTerminals.length > 0) {
    if (nearTerminals.length === 1) {
      return {
        status: 'uncertain',
        primaryTerminal: nearTerminals[0].name,
        overlappingTerminals: [],
        distances
      };
    }
    // Near multiple boundaries
    const primary = nearTerminals[0];
    const others = nearTerminals.slice(1).map(t => t.name);
    return {
      status: 'ambiguous',
      primaryTerminal: primary.name,
      overlappingTerminals: others,
      distances
    };
  }

  // Case 4: Confidently outside all terminals (meaning in airside or non-terminal zone)
  return {
    status: 'outside',
    primaryTerminal: null,
    overlappingTerminals: [],
    distances
  };
}
