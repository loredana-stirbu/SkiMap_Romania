// Algoritmul SkiScore (elementul distinctiv) – funcții pure, ușor de testat.
// SkiScore = 100 × (0,35·P + 0,25·(1 − A) + 0,15·(1 − C) + 0,15·Z + 0,10·(1 − T))

export const WEIGHTS = { p: 0.35, a: 0.25, c: 0.15, z: 0.15, t: 0.1 };
export const NEUTRAL_CROWD = 0.5;
export const MAX_WAIT_MIN = 45;
export const SNOW_FULL_CM = 80;
export const MAX_TRAVEL_MIN = 240;
const DECAY_MIN = 90;

export interface ScoreInput {
  /** Lungimea (m) pârtiilor deschise potrivite nivelului, pentru stațiunea curentă. */
  suitableOpenLengthM: number;
  /** Maximul de mai sus dintre toate stațiunile candidate (pentru normalizare). */
  maxSuitableOpenLengthM: number;
  /** Rapoartele active: nivel 1..5, minute de așteptare (opțional), vechimea în minute. */
  reports: { crowdLevel: number; waitMinutes?: number | null; ageMin: number }[];
  snowDepthCm: number | null;
  snowfall24hCm: number | null;
  travelMinutes: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** A – aglomerația medie, ponderată cu vechimea raportului (w = e^(−Δt/90 min)). */
export function crowdTerm(reports: ScoreInput['reports']): number {
  if (!reports.length) return NEUTRAL_CROWD;
  let sw = 0, s = 0;
  for (const r of reports) {
    const w = Math.exp(-r.ageMin / DECAY_MIN);
    sw += w;
    s += w * ((r.crowdLevel - 1) / 4);
  }
  return sw ? clamp01(s / sw) : NEUTRAL_CROWD;
}

/** C – timpul mediu de așteptare raportat, împărțit la 45 min. */
export function queueTerm(reports: ScoreInput['reports']): number {
  const waits = reports.map((r) => r.waitMinutes).filter((w): w is number => typeof w === 'number');
  if (!waits.length) return NEUTRAL_CROWD;
  return clamp01(waits.reduce((a, b) => a + b, 0) / waits.length / MAX_WAIT_MIN);
}

/** Z – zăpada: min(strat / 80 cm, 1) + bonus de până la 0,2 pentru ninsoare proaspătă. */
export function snowTerm(depthCm: number | null, snowfall24hCm: number | null): number {
  const base = depthCm == null ? 0.5 : clamp01(depthCm / SNOW_FULL_CM);
  const bonus = snowfall24hCm ? clamp01(snowfall24hCm / 20) * 0.2 : 0;
  return clamp01(base + bonus);
}

export function skiScore(i: ScoreInput) {
  const p = i.maxSuitableOpenLengthM > 0 ? clamp01(i.suitableOpenLengthM / i.maxSuitableOpenLengthM) : 0;
  const a = crowdTerm(i.reports);
  const c = queueTerm(i.reports);
  const z = snowTerm(i.snowDepthCm, i.snowfall24hCm);
  const t = clamp01(i.travelMinutes / MAX_TRAVEL_MIN);
  const score = 100 * (WEIGHTS.p * p + WEIGHTS.a * (1 - a) + WEIGHTS.c * (1 - c) + WEIGHTS.z * z + WEIGHTS.t * (1 - t));
  return { score: Math.round(score), components: { p, a, c, z, t } };
}

/** Estimarea timpului de drum când serviciul de rutare nu răspunde: distanța în linie dreaptă × 1,4 la 60 km/h. */
export function fallbackTravelMinutes(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLon = toRad(lon2 - lon1);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const km = 2 * R * Math.asin(Math.sqrt(h));
  return Math.round(((km * 1.4) / 60) * 60);
}
