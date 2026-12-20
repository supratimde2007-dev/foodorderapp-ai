import type {
  CalendarDayEvent,
  CalendarDayType,
  CampusCity,
  Category,
  DailyWeather,
  LiveOrder,
  MenuItem,
  OfflineOrder,
  WeatherCondition,
} from '../types';
import { getTodayISO } from './storage';

export const PRESET_CITIES: CampusCity[] = [
  { name: 'Kolkata', lat: 22.5726, lon: 88.3639 },
  { name: 'New Delhi', lat: 28.6139, lon: 77.209 },
  { name: 'Mumbai', lat: 19.076, lon: 72.8777 },
  { name: 'Bengaluru', lat: 12.9716, lon: 77.5946 },
  { name: 'Chennai', lat: 13.0827, lon: 80.2707 },
  { name: 'Hyderabad', lat: 17.385, lon: 78.4867 },
  { name: 'Pune', lat: 18.5204, lon: 73.8567 },
];

export const WEATHER_META: Record<
  WeatherCondition,
  { label: string; icon: string; badgeCls: string; description: string }
> = {
  sunny: {
    label: 'Sunny & Clear',
    icon: 'sunny',
    badgeCls: 'bg-light-tertiary-container text-light-on-tertiary-container',
    description: 'Normal campus footfall',
  },
  cloudy: {
    label: 'Cloudy / Mild',
    icon: 'partly_cloudy_day',
    badgeCls: 'bg-light-surface-container text-light-on-surface-variant',
    description: 'Comfortable weather, steady demand',
  },
  rainy: {
    label: 'Rainy',
    icon: 'rainy',
    badgeCls: 'bg-light-secondary-container text-light-on-secondary-container',
    description: 'Lower walk-ins; hot thalis & chai rise',
  },
  storm: {
    label: 'Heavy Rain / Storm',
    icon: 'thunderstorm',
    badgeCls: 'bg-light-error-container text-light-on-error-container',
    description: 'Sharp drop in walk-ins; keep prep lean',
  },
  hot: {
    label: 'Hot (35°C+)',
    icon: 'thermostat',
    badgeCls: 'bg-light-primary-container text-light-on-primary-container',
    description: 'Lighter bowls rise; heavy meals dip slightly',
  },
  cold: {
    label: 'Cool / Cold',
    icon: 'ac_unit',
    badgeCls: 'bg-light-secondary-container text-light-on-secondary-container',
    description: 'Warm thalis & hot drinks rise',
  },
  humid: {
    label: 'Warm & Humid',
    icon: 'water_drop',
    badgeCls: 'bg-light-surface-container text-light-on-surface-variant',
    description: 'Steady indoor dining, mild dip outdoors',
  },
};

export const DAY_TYPE_META: Record<
  CalendarDayType,
  { label: string; multiplier: number; badgeCls: string; summary: string }
> = {
  regular: {
    label: 'Regular Day',
    multiplier: 1.0,
    badgeCls: 'bg-light-surface-container-low text-light-on-surface-variant',
    summary: 'Standard campus class schedule',
  },
  holiday: {
    label: 'Holiday',
    multiplier: 0.2,
    badgeCls: 'bg-light-error-container text-light-on-error-container',
    summary: 'Campus closed / minimal hostel demand (-80%)',
  },
  special: {
    label: 'Special Day / Fest',
    multiplier: 1.45,
    badgeCls: 'bg-light-primary text-light-on-primary',
    summary: 'Events, guests & higher footfall (+45%)',
  },
  exam: {
    label: 'Exam Day',
    multiplier: 0.85,
    badgeCls: 'bg-light-tertiary-container text-light-on-tertiary-container',
    summary: 'Quicker bites; full thalis slightly lower (-15%)',
  },
  half_day: {
    label: 'Half Day',
    multiplier: 0.65,
    badgeCls: 'bg-light-secondary-container text-light-on-secondary-container',
    summary: 'Early dispersal; smaller lunch batch (-35%)',
  },
};

// Built-in reference holidays for 2026–2027 (user can edit/override any date)
export const BUILT_IN_HOLIDAYS: Record<string, CalendarDayEvent> = {
  '2026-01-01': { date: '2026-01-01', type: 'holiday', title: "New Year's Day" },
  '2026-01-23': { date: '2026-01-23', type: 'special', title: 'Saraswati Puja / Netaji Jayanti' },
  '2026-01-26': { date: '2026-01-26', type: 'holiday', title: 'Republic Day' },
  '2026-03-04': { date: '2026-03-04', type: 'holiday', title: 'Holi / Dol Yatra' },
  '2026-03-21': { date: '2026-03-21', type: 'holiday', title: 'Eid-ul-Fitr' },
  '2026-04-03': { date: '2026-04-03', type: 'holiday', title: 'Good Friday' },
  '2026-04-14': { date: '2026-04-14', type: 'holiday', title: 'Pohela Boishakh / Ambedkar Jayanti' },
  '2026-05-01': { date: '2026-05-01', type: 'holiday', title: 'May Day / Labour Day' },
  '2026-08-15': { date: '2026-08-15', type: 'holiday', title: 'Independence Day' },
  '2026-10-02': { date: '2026-10-02', type: 'holiday', title: 'Gandhi Jayanti' },
  '2026-10-19': { date: '2026-10-19', type: 'holiday', title: 'Maha Ashtami (Durga Puja)' },
  '2026-10-20': { date: '2026-10-20', type: 'holiday', title: 'Maha Navami' },
  '2026-10-21': { date: '2026-10-21', type: 'holiday', title: 'Vijaya Dashami' },
  '2026-11-08': { date: '2026-11-08', type: 'holiday', title: 'Diwali / Kali Puja' },
  '2026-11-24': { date: '2026-11-24', type: 'holiday', title: 'Guru Nanak Jayanti' },
  '2026-12-25': { date: '2026-12-25', type: 'holiday', title: 'Christmas Day' },
  '2026-12-31': { date: '2026-12-31', type: 'special', title: "New Year's Eve" },
  '2027-01-01': { date: '2027-01-01', type: 'holiday', title: "New Year's Day" },
  '2027-01-26': { date: '2027-01-26', type: 'holiday', title: 'Republic Day' },
  '2027-03-22': { date: '2027-03-22', type: 'holiday', title: 'Holi' },
  '2027-08-15': { date: '2027-08-15', type: 'holiday', title: 'Independence Day' },
  '2027-10-02': { date: '2027-10-02', type: 'holiday', title: 'Gandhi Jayanti' },
  '2027-10-29': { date: '2027-10-29', type: 'holiday', title: 'Diwali' },
  '2027-12-25': { date: '2027-12-25', type: 'holiday', title: 'Christmas Day' },
};

export function getMergedDayEvent(
  date: string,
  customEvents: Record<string, CalendarDayEvent>
): CalendarDayEvent | null {
  if (customEvents[date]) return customEvents[date];
  if (BUILT_IN_HOLIDAYS[date]) return BUILT_IN_HOLIDAYS[date];
  return null;
}

export function isWeekendDate(dateStr: string): boolean {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return false;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = d.getDay();
  return day === 0 || day === 6;
}

export function getWeekdayIndex(dateStr: string): number {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return -1;
  return new Date(parts[0], parts[1] - 1, parts[2]).getDay();
}

export function formatReadableDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return dateStr;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function mapWmoToCondition(code: number, tempMax: number, precipProb: number): WeatherCondition {
  if ([95, 96, 99, 65, 82].includes(code)) return 'storm';
  if ([51, 53, 55, 56, 57, 61, 63, 66, 67, 80, 81].includes(code) || precipProb >= 55) {
    return 'rainy';
  }
  if (tempMax >= 35) return 'hot';
  if (tempMax <= 18) return 'cold';
  if ([0, 1].includes(code)) return 'sunny';
  if ([2, 3, 45, 48].includes(code)) return 'cloudy';
  return 'cloudy';
}

export async function fetchOpenMeteoForecast(
  city: CampusCity
): Promise<Record<string, DailyWeather>> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
    String(city.lat)
  )}&longitude=${encodeURIComponent(
    String(city.lon)
  )}&daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=16`;

  const res = await fetch(url);
  if (!res.ok) {
    throw new Error('Could not fetch weather forecast');
  }
  const data = await res.json();
  const daily = data?.daily;
  if (!daily || !Array.isArray(daily.time)) {
    throw new Error('Invalid forecast response');
  }

  const out: Record<string, DailyWeather> = {};
  for (let i = 0; i < daily.time.length; i++) {
    const date = String(daily.time[i]);
    const code = Number(daily.weathercode?.[i] ?? 0);
    const tempMax = Math.round(Number(daily.temperature_2m_max?.[i] ?? 26));
    const tempMin = Math.round(Number(daily.temperature_2m_min?.[i] ?? 18));
    const precipProb = Math.round(Number(daily.precipitation_probability_max?.[i] ?? 0));
    const condition = mapWmoToCondition(code, tempMax, precipProb);
    out[date] = {
      date,
      condition,
      label: WEATHER_META[condition].label,
      tempMaxC: tempMax,
      tempMinC: tempMin,
      precipProb,
      source: 'forecast',
    };
  }
  return out;
}

export async function searchCityCoordinates(query: string): Promise<CampusCity[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=5&language=en&format=json`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data?.results)) return [];
  return data.results.map((r: { name: string; admin1?: string; country?: string; latitude: number; longitude: number }) => ({
    name: [r.name, r.admin1 || r.country].filter(Boolean).join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

export function resolveDayWeather(
  date: string,
  forecastMap: Record<string, DailyWeather>,
  event: CalendarDayEvent | null
): DailyWeather | null {
  if (event?.weatherOverride) {
    const base = forecastMap[date];
    const cond = event.weatherOverride;
    return {
      date,
      condition: cond,
      label: WEATHER_META[cond].label,
      tempMaxC: event.tempOverrideC ?? base?.tempMaxC ?? (cond === 'hot' ? 37 : cond === 'cold' ? 16 : 26),
      tempMinC: base?.tempMinC ?? (cond === 'cold' ? 9 : 20),
      precipProb: cond === 'storm' ? 90 : cond === 'rainy' ? 70 : base?.precipProb ?? 10,
      source: 'manual',
    };
  }
  return forecastMap[date] || null;
}

export function getWeatherCategoryMultiplier(
  condition: WeatherCondition | null,
  category: Category
): number {
  if (!condition) return 1.0;
  switch (condition) {
    case 'storm':
      if (category === 'coffee') return 0.9;
      if (category === 'thali') return 0.78;
      if (category === 'bowl') return 0.7;
      return 0.55; // trucks drop sharply
    case 'rainy':
      if (category === 'coffee') return 1.2;
      if (category === 'thali') return 1.08;
      if (category === 'bowl') return 0.9;
      return 0.78; // trucks lower in rain
    case 'hot':
      if (category === 'bowl') return 1.15;
      if (category === 'coffee') return 0.95;
      if (category === 'thali') return 0.92;
      return 1.0;
    case 'cold':
      if (category === 'coffee') return 1.18;
      if (category === 'thali') return 1.12;
      if (category === 'bowl') return 0.92;
      return 0.95;
    case 'humid':
      if (category === 'bowl') return 1.05;
      if (category === 'thali') return 0.95;
      return 0.96;
    case 'cloudy':
      return 1.02;
    case 'sunny':
    default:
      return 1.0;
  }
}

export function getOverallWeatherMultiplier(condition: WeatherCondition | null): number {
  if (!condition) return 1.0;
  switch (condition) {
    case 'storm':
      return 0.75;
    case 'rainy':
      return 0.88;
    case 'hot':
      return 0.97;
    case 'cold':
      return 1.08;
    case 'humid':
      return 0.96;
    case 'cloudy':
      return 1.02;
    case 'sunny':
    default:
      return 1.0;
  }
}

export interface CategoryForecast {
  category: Category;
  label: string;
  offlineQty: number;
  onlineQty: number;
  baseExpected: number;
  recommendedQty: number;
  minQty: number;
  maxQty: number;
  deltaPct: number;
  advice: string;
}

export interface DishForecast {
  id: string;
  name: string;
  category: Category;
  kitchen: string;
  offlineQty: number;
  onlineQty: number;
  baseQty: number;
  recommendedQty: number;
  minQty: number;
  maxQty: number;
  factor: number;
  riskTag: 'balanced' | 'surplus_risk' | 'shortage_risk';
}

export interface SmartPrepReport {
  targetDate: string;
  dayEvent: CalendarDayEvent | null;
  isWeekend: boolean;
  dayMultiplier: number;
  dayReason: string;
  weather: DailyWeather | null;
  weatherMultiplier: number;
  combinedMultiplier: number;
  bufferPct: number;
  offlineDaysTracked: number;
  offlineOnTargetDate: number;
  offlineDailyAvg: number;
  onlineOnTargetDate: number;
  onlineTotalConfirmed: number;
  totalRecommended: number;
  totalMin: number;
  totalMax: number;
  totalThalisRecommended: number;
  sparseData: boolean;
  categoryBreakdown: CategoryForecast[];
  dishBreakdown: DishForecast[];
  keyGuidance: string[];
}

const CATEGORY_LABELS: Record<Category, string> = {
  thali: 'Thalis',
  truck: 'Food trucks',
  bowl: 'Grain bowls',
  coffee: 'Coffee & Chai',
};

export function buildSmartPrepReport(params: {
  targetDate: string;
  offlineOrders: OfflineOrder[];
  liveOrders: LiveOrder[];
  profileOrders: LiveOrder[];
  catalog: MenuItem[];
  customEvents: Record<string, CalendarDayEvent>;
  forecastMap: Record<string, DailyWeather>;
  bufferPct: number;
}): SmartPrepReport {
  const {
    targetDate,
    offlineOrders,
    liveOrders,
    profileOrders,
    catalog,
    customEvents,
    forecastMap,
    bufferPct,
  } = params;

  const today = getTodayISO();
  const dayEvent = getMergedDayEvent(targetDate, customEvents);
  const isWeekend = isWeekendDate(targetDate);
  const weather = resolveDayWeather(targetDate, forecastMap, dayEvent);

  // Deduplicate confirmed online orders across liveOrders + profileOrders (excluding Rejected / draft)
  const onlineMap = new Map<string, LiveOrder>();
  for (const o of profileOrders) {
    if (o.status === 'Rejected' || o.status === 'In Order') continue;
    onlineMap.set(`${o.token || 'T'}::${o.id}`, o);
  }
  for (const o of liveOrders) {
    if (o.status === 'Rejected' || o.status === 'In Order') continue;
    onlineMap.set(`${o.token || 'T'}::${o.id}`, o);
  }
  const allOnline = Array.from(onlineMap.values());

  // Determine day multiplier
  let dayMultiplier = 1.0;
  let dayReason = 'Regular weekday schedule';
  if (dayEvent) {
    const meta = DAY_TYPE_META[dayEvent.type];
    dayMultiplier = dayEvent.multiplierOverride ?? meta.multiplier;
    dayReason = `${dayEvent.title || meta.label} (${meta.label})`;
  } else if (isWeekend) {
    dayMultiplier = 0.6;
    dayReason = 'Weekend schedule (lower campus attendance)';
  }

  const weatherMultiplier = getOverallWeatherMultiplier(weather?.condition ?? null);
  const combinedMultiplier = Number((dayMultiplier * weatherMultiplier).toFixed(2));

  // Offline aggregation
  const uniqueOfflineDates = new Set(offlineOrders.map((o) => o.date));
  const offlineDaysTracked = uniqueOfflineDates.size;
  const offlineForDate = offlineOrders.filter((o) => o.date === targetDate);
  const targetWeekday = getWeekdayIndex(targetDate);
  const sameWeekdayDates = new Set(
    offlineOrders.filter((o) => getWeekdayIndex(o.date) === targetWeekday).map((o) => o.date)
  );
  const offlineSameWeekday = offlineOrders.filter((o) => getWeekdayIndex(o.date) === targetWeekday);

  const totalOfflineUnits = offlineOrders.reduce((s, o) => s + o.qty, 0);
  const offlineOnTargetDate = offlineForDate.reduce((s, o) => s + o.qty, 0);
  const offlineDailyAvg =
    offlineDaysTracked > 0 ? totalOfflineUnits / offlineDaysTracked : 0;

  // Online aggregation (treat orders without date as today)
  const onlineForDate = allOnline.filter((o) => (o.date || today) === targetDate);
  const onlineOnTargetDate = onlineForDate.reduce((s, o) => s + o.qty, 0);
  const onlineTotalConfirmed = allOnline.reduce((s, o) => s + o.qty, 0);

  // Build item-level map across catalog + offline + online
  const catalogById = new Map<string, MenuItem>();
  for (const item of catalog) catalogById.set(item.id, item);

  const dishStats = new Map<
    string,
    {
      id: string;
      name: string;
      category: Category;
      kitchen: string;
      offlineTotal: number;
      offlineDate: number;
      offlineWeekday: number;
      onlineTotal: number;
      onlineDate: number;
    }
  >();

  const ensureDish = (
    id: string,
    name: string,
    category: Category,
    kitchen: string
  ) => {
    let entry = dishStats.get(id);
    if (!entry) {
      entry = {
        id,
        name,
        category,
        kitchen,
        offlineTotal: 0,
        offlineDate: 0,
        offlineWeekday: 0,
        onlineTotal: 0,
        onlineDate: 0,
      };
      dishStats.set(id, entry);
    }
    return entry;
  };

  for (const o of offlineOrders) {
    const e = ensureDish(o.itemId, o.itemName, o.category, o.kitchen);
    e.offlineTotal += o.qty;
    if (o.date === targetDate) e.offlineDate += o.qty;
    if (getWeekdayIndex(o.date) === targetWeekday) e.offlineWeekday += o.qty;
  }

  for (const o of allOnline) {
    const catItem = catalogById.get(o.id);
    const e = ensureDish(o.id, o.name, catItem?.category || 'thali', o.kitchen);
    e.onlineTotal += o.qty;
    if ((o.date || today) === targetDate) e.onlineDate += o.qty;
  }

  // Fallback baseline: include featured catalog items if no orders exist for that category
  const activeDishEntries = Array.from(dishStats.values());
  const hasAnyOrders = activeDishEntries.length > 0;
  if (!hasAnyOrders) {
    const starter = catalog.filter((c) => c.featured).slice(0, 6);
    for (const c of starter) {
      ensureDish(c.id, c.name, c.category, c.kitchen);
    }
  }

  const bufferFactor = 1 + bufferPct / 100;
  const dishBreakdown: DishForecast[] = Array.from(dishStats.values()).map((d) => {
    // Weighted baseline: prioritize same-day orders if already coming in, else same-weekday average, else overall daily average
    const offlineAvgPerDay =
      offlineDaysTracked > 0 ? d.offlineTotal / offlineDaysTracked : 0;
    const offlineWeekdayAvg =
      sameWeekdayDates.size > 0 ? d.offlineWeekday / sameWeekdayDates.size : offlineAvgPerDay;
    const offlineBaseline = Math.max(d.offlineDate, offlineWeekdayAvg * 0.7 + offlineAvgPerDay * 0.3);

    // Online orders: use actual target-date orders if present, else average across observed orders
    const onlineBaseline =
      onlineForDate.length > 0 ? d.onlineDate : targetDate === today ? d.onlineTotal : d.onlineTotal * 0.8;

    const rawBase = offlineBaseline + onlineBaseline;
    const catWeatherMult = getWeatherCategoryMultiplier(weather?.condition ?? null, d.category);
    const factor = Number((dayMultiplier * catWeatherMult).toFixed(2));

    // Apply adjustment to expected demand; never drop below already-confirmed orders for targetDate
    const committedToday = d.onlineDate + d.offlineDate;
    const adjusted = hasAnyOrders ? rawBase * factor : 0;
    const withBuffer = adjusted * bufferFactor;
    const recommendedQty = Math.max(committedToday, Math.ceil(withBuffer));
    const minQty = Math.max(committedToday, Math.floor(adjusted * 0.92));
    const maxQty = Math.max(recommendedQty, Math.ceil(adjusted * Math.max(1.12, bufferFactor + 0.08)));

    let riskTag: DishForecast['riskTag'] = 'balanced';
    if (factor <= 0.75) riskTag = 'surplus_risk';
    else if (factor >= 1.2 || (committedToday > 0 && committedToday >= recommendedQty)) {
      riskTag = 'shortage_risk';
    }

    return {
      id: d.id,
      name: d.name,
      category: d.category,
      kitchen: d.kitchen,
      offlineQty: targetDate === today ? d.offlineDate || Math.round(offlineAvgPerDay) : Math.round(offlineWeekdayAvg || d.offlineDate),
      onlineQty: d.onlineDate || (onlineForDate.length === 0 && targetDate === today ? d.onlineTotal : d.onlineTotal),
      baseQty: Number(rawBase.toFixed(1)),
      recommendedQty,
      minQty,
      maxQty,
      factor,
      riskTag,
    };
  });

  dishBreakdown.sort((a, b) => b.recommendedQty - a.recommendedQty);

  // Category aggregation
  const categories: Category[] = ['thali', 'truck', 'bowl', 'coffee'];
  const categoryBreakdown: CategoryForecast[] = categories.map((category) => {
    const items = dishBreakdown.filter((d) => d.category === category);
    const offlineQty = items.reduce((s, d) => s + d.offlineQty, 0);
    const onlineQty = items.reduce((s, d) => s + d.onlineQty, 0);
    const baseExpected = items.reduce((s, d) => s + d.baseQty, 0);
    const recommendedQty = items.reduce((s, d) => s + d.recommendedQty, 0);
    const minQty = items.reduce((s, d) => s + d.minQty, 0);
    const maxQty = items.reduce((s, d) => s + d.maxQty, 0);
    const catWeatherMult = getWeatherCategoryMultiplier(weather?.condition ?? null, category);
    const deltaPct = Math.round((dayMultiplier * catWeatherMult - 1) * 100);

    let advice = 'Hold steady batch';
    if (recommendedQty === 0) advice = 'Log orders to calculate batch';
    else if (deltaPct <= -20) advice = `Reduce batch by ${Math.abs(deltaPct)}% to prevent waste`;
    else if (deltaPct <= -5) advice = `Trim slightly (${deltaPct}%)`;
    else if (deltaPct >= 20) advice = `Scale up +${deltaPct}% to prevent shortage`;
    else if (deltaPct >= 5) advice = `Add +${deltaPct}% extra buffer`;

    return {
      category,
      label: CATEGORY_LABELS[category],
      offlineQty,
      onlineQty,
      baseExpected: Number(baseExpected.toFixed(1)),
      recommendedQty,
      minQty,
      maxQty,
      deltaPct,
      advice,
    };
  });

  const totalRecommended = categoryBreakdown.reduce((s, c) => s + c.recommendedQty, 0);
  const totalMin = categoryBreakdown.reduce((s, c) => s + c.minQty, 0);
  const totalMax = categoryBreakdown.reduce((s, c) => s + c.maxQty, 0);
  const totalThalisRecommended =
    categoryBreakdown.find((c) => c.category === 'thali')?.recommendedQty ?? 0;

  // Guidance bullets derived strictly from real signals
  const keyGuidance: string[] = [];
  if (dayEvent?.type === 'holiday') {
    keyGuidance.push(
      `Holiday detected (${dayEvent.title}): cut prep sharply to avoid food waste; keep only a minimal batch.`
    );
  } else if (dayEvent?.type === 'special') {
    keyGuidance.push(
      `Special day (${dayEvent.title}): expect higher footfall (+${Math.round(
        (dayMultiplier - 1) * 100
      )}%). Prep extra thalis and quick counters early.`
    );
  } else if (dayEvent?.type === 'exam') {
    keyGuidance.push(
      `Exam day (${dayEvent.title}): shift focus slightly toward quick Coffee/Chai and light bowls over heavy meals.`
    );
  } else if (dayEvent?.type === 'half_day') {
    keyGuidance.push(
      `Half day (${dayEvent.title}): lunch rush will end early — cook ~35% less than a normal weekday.`
    );
  } else if (isWeekend) {
    keyGuidance.push(
      `Weekend schedule: student walk-ins are usually lower — prepare around 60% of weekday volume.`
    );
  } else {
    keyGuidance.push(`Regular weekday: baseline follows your combined offline logbook and online orders.`);
  }

  if (weather?.condition === 'storm') {
    keyGuidance.push(
      `Heavy rain/storm forecast (${weather.tempMaxC}°C, ${weather.precipProb}% rain): keep food-truck and overall prep lean to avoid leftover waste.`
    );
  } else if (weather?.condition === 'rainy') {
    keyGuidance.push(
      `Rainy weather forecast (${weather.tempMaxC}°C, ${weather.precipProb}% rain): expect more hot Thalis (+8%) and Coffee/Chai (+20%), fewer outdoor truck walk-ins.`
    );
  } else if (weather?.condition === 'hot') {
    keyGuidance.push(
      `Hot day forecast (${weather.tempMaxC}°C): lighter grain bowls tend to outperform heavy thalis.`
    );
  } else if (weather?.condition === 'cold') {
    keyGuidance.push(
      `Cool weather forecast (${weather.tempMaxC}°C): plan extra hot Thalis (+12%) and Coffee/Chai (+18%).`
    );
  } else if (weather) {
    keyGuidance.push(
      `${weather.label} (${weather.tempMinC}°–${weather.tempMaxC}°C): weather is favorable for steady dining turnout.`
    );
  } else {
    keyGuidance.push(
      `No live forecast available for this date — you can set a manual weather condition on the Calendar tab.`
    );
  }

  if (bufferPct <= 3) {
    keyGuidance.push(`Lean mode (${bufferPct}% buffer): minimizes waste, watch live orders closely near peak lunch.`);
  } else if (bufferPct >= 15) {
    keyGuidance.push(`Safe peak mode (+${bufferPct}% buffer): protects against shortages during unexpected rushes.`);
  }

  const sparseData = offlineOrders.length < 3 && allOnline.length < 3;

  return {
    targetDate,
    dayEvent,
    isWeekend,
    dayMultiplier,
    dayReason,
    weather,
    weatherMultiplier,
    combinedMultiplier,
    bufferPct,
    offlineDaysTracked,
    offlineOnTargetDate,
    offlineDailyAvg: Number(offlineDailyAvg.toFixed(1)),
    onlineOnTargetDate,
    onlineTotalConfirmed,
    totalRecommended,
    totalMin,
    totalMax,
    totalThalisRecommended,
    sparseData,
    categoryBreakdown,
    dishBreakdown,
    keyGuidance,
  };
}

export function getWeatherForDateFallback(date: string): string {
  return formatReadableDate(date);
}
