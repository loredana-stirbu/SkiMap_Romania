// Modelele de date – corespund nodurilor din Firebase Realtime Database
// (vezi Documentație tehnică → Structurarea datelor / Diagrama de clase).

export type Role = 'schior' | 'operator' | 'admin';
export type SkillLevel = 'incepator' | 'mediu' | 'avansat';
export type ReportType = 'coada' | 'aglomeratie' | 'zapada' | 'pericol';
export type SnowType = 'pudra' | 'batuta' | 'gheata' | 'umeda';

/** Dificultatea din OpenStreetMap (piste:difficulty). */
export type OsmDifficulty = 'novice' | 'easy' | 'intermediate' | 'advanced' | 'expert' | 'freeride';

export interface AppUser {
  uid: string;
  displayName: string;
  email: string;
  role: Role;
  skillLevel: SkillLevel;
  operatorOf?: string;
  favorites?: Record<string, boolean>;
  createdAt: number;
}

export interface Resort {
  id: string;
  name: string;
  osmSkiAreaId?: string;
  baseLat: number;
  baseLon: number;
  isOpen: boolean;
  snowDepthCm?: number;
  snowfall24hCm?: number;
  schedule?: string;
  updatedBy?: string;
  updatedAt?: number;
}

export interface SlopeStatus {
  open: boolean;
  groomed: boolean;
  nightSkiing?: boolean;
  note?: string;
  updatedBy?: string;
  updatedAt?: number;
}

export interface Report {
  id?: string;
  uid: string;
  resortId: string;
  targetId?: string | null;
  type: ReportType;
  crowdLevel: number; // 1..5
  waitMinutes?: number | null;
  snowType?: SnowType | null;
  lat: number;
  lon: number;
  comment?: string;
  createdAt: number;
  expiresAt: number;
  stillValid: number;
  notValid: number;
}

export interface ResortScore {
  resort: Resort;
  score: number; // 0..100
  travelMinutes: number;
  travelEstimated: boolean; // true dacă rutarea a folosit fallback-ul
  explanation: string;
  components: { p: number; a: number; c: number; z: number; t: number };
  /** Valorile din spatele scorului, afișate pe cardul recomandării. */
  details?: { suitableKm: number; avgWait: number | null; snowCm: number | null; reports: number };
}

/** Culorile folosite în România pentru dificultatea pârtiilor. */
export const DIFFICULTY_COLORS: Record<string, string> = {
  novice: '#2E7D32',
  easy: '#1565C0',
  intermediate: '#C62828',
  advanced: '#212121',
  expert: '#212121',
  freeride: '#F9A825',
};

/** Ce dificultăți OSM sunt potrivite pentru fiecare nivel (folosit în SkiScore și în filtre). */
export const LEVEL_DIFFICULTIES: Record<SkillLevel, OsmDifficulty[]> = {
  incepator: ['novice', 'easy'],
  mediu: ['easy', 'intermediate'],
  avansat: ['novice', 'easy', 'intermediate', 'advanced', 'expert'],
};
