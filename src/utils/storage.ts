import type {
  AdminStats,
  CalendarDayEvent,
  CampusCity,
  DiscountRules,
  EmailEvalResult,
  Language,
  LiveOrder,
  MenuItem,
  OfflineOrder,
  Role,
  SpecialDayOffer,
  UserSession,
  WalletState,
} from '../types';
import {
  IMG_GRAIN_BOWL,
  IMG_LATTE_CROISSANT,
  IMG_TACOS,
  IMG_THALI,
  INITIAL_CATALOG,
} from '../data/catalog';

const PERSONAL_DOMAINS = [
  'gmail.com',
  'googlemail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'proton.me',
];

export const KEYS = {
  role: 'campus_bite_role',
  email: 'campus_bite_email',
  name: 'campus_bite_name',
  verified: 'campus_bite_verified',
  lang: 'campus_bite_lang',
  avatar: 'campus_bite_avatar',
  liveOrders: 'campus_bite_live_orders',
  profileOrders: 'campus_bite_profile_orders',
  adminStats: 'campus_bite_admin_stats',
  adminUnlocked: 'campus_bite_admin_unlocked',
  catalog: 'campus_bite_catalog',
  discountRules: 'campus_bite_discount_rules',
  cart: 'campus_bite_cart',
  offlineOrders: 'campus_bite_offline_orders',
  calendarEvents: 'campus_bite_calendar_events',
  weatherCity: 'campus_bite_weather_city',
  specialOffers: 'campus_bite_special_offers',
  wallet: 'campus_bite_wallet',
  favorites: 'campus_bite_favorites',
} as const;

export const DEFAULT_CITY: CampusCity = {
  name: 'Kolkata',
  lat: 22.5726,
  lon: 88.3639,
};

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_STATS: AdminStats = {
  orders: 0,
  studentRedemptions: 0,
  facultyRedemptions: 0,
  savingsIssued: 0,
  revenueIssued: 0,
};

export const DEFAULT_DISCOUNT_RULES: DiscountRules = {
  studentRate: 15,
  facultyRate: 20,
  studentActive: true,
  facultyActive: true,
};

export const DEFAULT_SESSION: UserSession = {
  role: 'student',
  name: '',
  email: '',
  verified: false,
};

const FRESH_RESET_KEY = 'campus_bite_fresh_reset_v1';

/**
 * Clears all persisted Campus Bite browser storage (saved accounts, emails,
 * orders, savings, cart, logbook, calendar, offers, avatar, chat history)
 * once per browser so the app starts completely fresh without wiping data
 * created afterward.
 */
export function runOneTimeFreshReset(): void {
  try {
    if (localStorage.getItem(FRESH_RESET_KEY) === 'done') return;

    const toRemoveLocal: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('campus_bite_') && k !== FRESH_RESET_KEY) {
        toRemoveLocal.push(k);
      }
    }
    toRemoveLocal.forEach((k) => localStorage.removeItem(k));

    const toRemoveSession: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith('campus_bite_')) {
        toRemoveSession.push(k);
      }
    }
    toRemoveSession.forEach((k) => sessionStorage.removeItem(k));

    localStorage.setItem(FRESH_RESET_KEY, 'done');
  } catch {
    // Ignore storage access errors
  }
}

export function formatINR(amount: number): string {
  return `₹${amount.toFixed(2)}`;
}

export function formatNameFromEmail(email: string): string {
  const local = (email.split('@')[0] || 'Campus User').replace(/[._-]+/g, ' ').trim();
  return local.replace(/\b\w/g, (c) => c.toUpperCase()) || 'Campus User';
}

export function evaluateEmail(email: string, role: Role): EmailEvalResult {
  const cleaned = (email || '').trim().toLowerCase();
  const validFormat = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned);
  if (!validFormat) {
    return { valid: false, verified: false, effectiveRole: 'others', reason: 'invalid' };
  }

  const domain = cleaned.split('@')[1] || '';
  if (domain === 'technoindiaeducation.com' || domain.endsWith('.technoindiaeducation.com')) {
    return { valid: true, verified: true, effectiveRole: 'student', reason: 'verified' };
  }

  const isPersonal = PERSONAL_DOMAINS.includes(domain);
  const isCampusDomain =
    !isPersonal &&
    (domain.endsWith('.edu') ||
      domain.endsWith('.edu.in') ||
      domain.endsWith('.ac.in') ||
      domain.includes('oakridge') ||
      domain.includes('campus') ||
      domain.includes('university') ||
      domain.includes('college') ||
      domain.includes('student') ||
      domain.includes('faculty'));

  if (isPersonal) {
    return { valid: true, verified: false, effectiveRole: 'others', reason: 'personal' };
  }
  if (!isCampusDomain) {
    return { valid: true, verified: false, effectiveRole: 'others', reason: 'unverified_domain' };
  }
  if (role === 'others') {
    return { valid: true, verified: false, effectiveRole: 'others', reason: 'others_role' };
  }
  return { valid: true, verified: true, effectiveRole: role, reason: 'verified' };
}

export function safeGet<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeSet(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

export function safeRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function broadcastSync(payload: Record<string, unknown>): void {
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel('campus_bite_sync');
      ch.postMessage(payload);
      ch.close();
    }
  } catch {
    // Ignore
  }
}

export function loadInitialSession(): UserSession {
  try {
    const rawRole = localStorage.getItem(KEYS.role);
    const role: Role = rawRole === 'faculty' || rawRole === 'others' ? rawRole : 'student';
    const email = localStorage.getItem(KEYS.email) || DEFAULT_SESSION.email;
    const name = localStorage.getItem(KEYS.name) || DEFAULT_SESSION.name;
    const rawVerified = localStorage.getItem(KEYS.verified);
    const verified = rawVerified === 'true' ? true : rawVerified === 'false' ? false : Boolean(email) && role !== 'others';
    return { role, name, email, verified };
  } catch {
    return DEFAULT_SESSION;
  }
}

export function loadInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(KEYS.lang);
    if (saved === 'en' || saved === 'hi' || saved === 'bn') return saved;
  } catch {
    // Ignore
  }
  return 'en';
}

export function loadInitialCatalog(): MenuItem[] {
  const saved = safeGet<MenuItem[] | null>(KEYS.catalog, null);
  if (Array.isArray(saved) && saved.length > 0) {
    const fallbackById = new Map(INITIAL_CATALOG.map((item) => [item.id, item]));
    return saved.map((item) => {
      if (!item.img || item.img.includes('googleusercontent.com')) {
        const canonical = fallbackById.get(item.id);
        const catImg =
          item.category === 'thali'
            ? IMG_THALI
            : item.category === 'truck'
              ? IMG_TACOS
              : item.category === 'bowl'
                ? IMG_GRAIN_BOWL
                : IMG_LATTE_CROISSANT;
        return {
          ...item,
          img: canonical?.img || catImg,
          featured: item.featured ?? canonical?.featured,
        };
      }
      return item;
    });
  }
  return INITIAL_CATALOG;
}

export function loadInitialOrders(): LiveOrder[] {
  const saved = safeGet<LiveOrder[]>(KEYS.liveOrders, []);
  return Array.isArray(saved) ? saved : [];
}

export function loadInitialProfileOrders(): LiveOrder[] {
  const saved = safeGet<LiveOrder[]>(KEYS.profileOrders, []);
  return Array.isArray(saved) ? saved : [];
}

export function loadInitialStats(): AdminStats {
  const saved = safeGet<Partial<AdminStats>>(KEYS.adminStats, {});
  return { ...DEFAULT_STATS, ...saved };
}

export function loadInitialDiscountRules(): DiscountRules {
  const saved = safeGet<Partial<DiscountRules>>(KEYS.discountRules, {});
  return { ...DEFAULT_DISCOUNT_RULES, ...saved };
}

export function loadInitialAdminUnlocked(): boolean {
  try {
    return (
      sessionStorage.getItem(KEYS.adminUnlocked) === 'true' ||
      localStorage.getItem(KEYS.adminUnlocked) === 'true'
    );
  } catch {
    return false;
  }
}

export function loadInitialAvatar(): string {
  try {
    return localStorage.getItem(KEYS.avatar) || '';
  } catch {
    return '';
  }
}

export function loadInitialCart(): Record<string, number> {
  const saved = safeGet<Record<string, number>>(KEYS.cart, {});
  return saved && typeof saved === 'object' ? saved : {};
}

export function loadInitialOfflineOrders(): OfflineOrder[] {
  const saved = safeGet<OfflineOrder[]>(KEYS.offlineOrders, []);
  return Array.isArray(saved) ? saved : [];
}

export function loadInitialCalendarEvents(): Record<string, CalendarDayEvent> {
  const saved = safeGet<Record<string, CalendarDayEvent>>(KEYS.calendarEvents, {});
  return saved && typeof saved === 'object' ? saved : {};
}

export function loadInitialWeatherCity(): CampusCity {
  const saved = safeGet<CampusCity | null>(KEYS.weatherCity, null);
  if (
    saved &&
    typeof saved.name === 'string' &&
    typeof saved.lat === 'number' &&
    typeof saved.lon === 'number'
  ) {
    return saved;
  }
  return DEFAULT_CITY;
}

export function loadInitialSpecialOffers(): SpecialDayOffer[] {
  const saved = safeGet<SpecialDayOffer[]>(KEYS.specialOffers, []);
  return Array.isArray(saved) ? saved : [];
}

export const DEFAULT_WALLET: WalletState = {
  balance: 0,
  transactions: [],
};

export function loadInitialWallet(): WalletState {
  const saved = safeGet<Partial<WalletState> | null>(KEYS.wallet, null);
  if (!saved || typeof saved !== 'object') return DEFAULT_WALLET;
  const balance =
    typeof saved.balance === 'number' && Number.isFinite(saved.balance) && saved.balance >= 0
      ? Number(saved.balance.toFixed(2))
      : 0;
  const transactions = Array.isArray(saved.transactions) ? saved.transactions.slice(0, 50) : [];
  return { balance, transactions };
}

export function loadInitialFavorites(): string[] {
  const saved = safeGet<string[]>(KEYS.favorites, []);
  return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
}

const NON_VEG_KEYWORDS = [
  'chicken',
  'fish',
  'machher',
  'egg',
  'seekh',
  'mutton',
  'prawn',
  'shrimp',
  'beef',
  'pork',
  'al pastor',
  'meat',
  'lamb',
];

export function isDishVegetarian(item: MenuItem): boolean {
  if (typeof item.isVeg === 'boolean') return item.isVeg;
  const lower = item.name.toLowerCase();
  return !NON_VEG_KEYWORDS.some((kw) => lower.includes(kw));
}

export function parsePrepMinutes(prep: string): number {
  const match = String(prep || '').match(/\d+/);
  return match ? Number(match[0]) : 10;
}

const BACKUP_FORMAT_TAG = 'campus-bite-backup-v1';
const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
const ALLOWED_BACKUP_KEYS = new Set<string>([
  ...Object.values(KEYS),
  'campus_bite_auth_accounts',
  'campus_bite_chat_history',
]);

export function buildCampusBiteBackupJson(): string {
  const data: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !ALLOWED_BACKUP_KEYS.has(k) || k === KEYS.adminUnlocked) continue;
      const val = localStorage.getItem(k);
      if (val !== null) data[k] = val;
    }
  } catch {
    // Ignore storage read error
  }
  return JSON.stringify(
    {
      format: BACKUP_FORMAT_TAG,
      exportedAt: new Date().toISOString(),
      data,
    },
    null,
    2
  );
}

export function importCampusBiteBackupJson(
  rawJson: string
): { ok: true; restoredCount: number } | { ok: false; error: string } {
  if (!rawJson || rawJson.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Backup file is empty or exceeds the 2 MB size limit.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Please choose a valid Campus Bite backup.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Backup format is not recognized.' };
  }
  const obj = parsed as { format?: unknown; data?: unknown };
  if (obj.format !== BACKUP_FORMAT_TAG || !obj.data || typeof obj.data !== 'object') {
    return { ok: false, error: 'This file does not appear to be a Campus Bite backup file.' };
  }

  let restoredCount = 0;
  try {
    for (const [k, v] of Object.entries(obj.data as Record<string, unknown>)) {
      if (!ALLOWED_BACKUP_KEYS.has(k) || k === KEYS.adminUnlocked) continue;
      if (typeof v !== 'string') continue;
      localStorage.setItem(k, v);
      restoredCount += 1;
    }
    localStorage.setItem(FRESH_RESET_KEY, 'done');
  } catch {
    return { ok: false, error: 'Could not write backup data to browser storage.' };
  }

  if (restoredCount === 0) {
    return { ok: false, error: 'No recognizable Campus Bite data was found in this backup.' };
  }
  return { ok: true, restoredCount };
}

/**
 * Checks whether an item should be visible on the given date (YYYY-MM-DD).
 * Items marked `onlyOnDate: true` only appear on that exact special day.
 */
export function isItemVisibleOnDate(item: MenuItem, dateISO: string): boolean {
  if (item.specialOffer?.onlyOnDate && item.specialOffer.date) {
    return item.specialOffer.date === dateISO;
  }
  return true;
}

/**
 * Resolves the active special-day offer (item-level or campus-wide) for a menu item on `dateISO`.
 * Returns the base price to charge BEFORE role discount, plus the active offer label if any.
 */
export function getItemOfferForDate(
  item: MenuItem,
  specialOffers: SpecialDayOffer[],
  dateISO: string
): { effectiveBasePrice: number; offerLabel: string | null; offerDiscountPct: number } {
  let bestPrice = item.price;
  let bestLabel: string | null = null;
  let bestPct = 0;

  // 1. Item-specific special-day offer
  if (item.specialOffer && item.specialOffer.date === dateISO) {
    const so = item.specialOffer;
    if (typeof so.specialPrice === 'number' && so.specialPrice > 0 && so.specialPrice < bestPrice) {
      bestPrice = so.specialPrice;
      bestLabel = so.label || 'Special Offer';
      bestPct = Math.round(((item.price - so.specialPrice) / Math.max(1, item.price)) * 100);
    } else if (typeof so.discountPct === 'number' && so.discountPct > 0) {
      const candidate = Number((item.price * (1 - so.discountPct / 100)).toFixed(2));
      if (candidate < bestPrice) {
        bestPrice = candidate;
        bestLabel = so.label || 'Special Offer';
        bestPct = so.discountPct;
      }
    } else if (so.onlyOnDate) {
      bestLabel = so.label || 'Special Today';
    }
  }

  // 2. Campus-wide / category special-day offers matching today
  for (const offer of specialOffers) {
    if (offer.date !== dateISO) continue;
    if (offer.category !== 'all' && offer.category !== item.category) continue;
    if (offer.discountPct <= 0) continue;
    const candidate = Number((item.price * (1 - offer.discountPct / 100)).toFixed(2));
    if (candidate < bestPrice) {
      bestPrice = candidate;
      bestLabel = offer.label;
      bestPct = offer.discountPct;
    }
  }

  return {
    effectiveBasePrice: Number(bestPrice.toFixed(2)),
    offerLabel: bestLabel,
    offerDiscountPct: bestPct,
  };
}
