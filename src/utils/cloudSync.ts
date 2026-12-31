import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  IMG_GRAIN_BOWL,
  IMG_LATTE_CROISSANT,
  IMG_TACOS,
  IMG_THALI,
} from '../data/catalog';
import { OperationType, auth, db, handleFirestoreError } from '../firebase';
import type {
  AdminStats,
  CalendarDayEvent,
  CampusCity,
  Category,
  DiscountRules,
  LiveOrder,
  MenuItem,
  OfflineOrder,
  OrderStatus,
  SpecialDayOffer,
} from '../types';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const ISO_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const ALLOWED_CATEGORIES: Category[] = ['thali', 'truck', 'bowl', 'coffee'];
const ALLOWED_ORDER_STATUSES: OrderStatus[] = [
  'Confirmed',
  'Preparing',
  'Prepared',
  'Ready',
  'Rejected',
  'Cancelled',
];

const FALLBACK_IMG_BY_CATEGORY: Record<Category, string> = {
  thali: IMG_THALI,
  truck: IMG_TACOS,
  bowl: IMG_GRAIN_BOWL,
  coffee: IMG_LATTE_CROISSANT,
};

export function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
  if (cleaned && VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `${fallbackPrefix}_${Date.now()}`;
}

export function getOrderDocId(token: string, itemId: string): string {
  return sanitizeDocId(`${token || 'ORDER'}_${itemId || 'item'}`, 'ord');
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : String(val ?? '').trim();
  const out = s || fallback;
  return out.slice(0, maxLen);
}

function clampNumber(val: unknown, min: number, max: number, fallback = min): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeImagePath(img: string | undefined, category: Category): string {
  const trimmed = (img || '').trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.length > 500) {
    return FALLBACK_IMG_BY_CATEGORY[category];
  }
  return trimmed;
}

export function sanitizeMenuItemPayload(item: MenuItem): Record<string, unknown> {
  const id = sanitizeDocId(item.id, 'dish').slice(0, 80);
  const category: Category = ALLOWED_CATEGORIES.includes(item.category) ? item.category : 'thali';
  const payload: Record<string, unknown> = {
    id,
    category,
    name: clampString(item.name, 120, 'Campus Dish'),
    kitchen: clampString(item.kitchen, 100, 'Campus Kitchen'),
    prep: clampString(item.prep, 24, '10m'),
    price: Number(clampNumber(item.price, 0, 10000, 0).toFixed(2)),
    stock: Math.round(clampNumber(item.stock, 0, 5000, 0)),
    img: sanitizeImagePath(item.img, category),
    updatedAt: serverTimestamp(),
  };

  if (typeof item.ingredientCost === 'number' && Number.isFinite(item.ingredientCost)) {
    payload.ingredientCost = Number(clampNumber(item.ingredientCost, 0, 10000, 0).toFixed(2));
  }
  if (typeof item.featured === 'boolean') {
    payload.featured = item.featured;
  }
  if (typeof item.isVeg === 'boolean') {
    payload.isVeg = item.isVeg;
  }
  if (
    item.specialOffer &&
    item.specialOffer.label &&
    ISO_DATE_REGEX.test(item.specialOffer.date)
  ) {
    const so: Record<string, unknown> = {
      label: clampString(item.specialOffer.label, 80, 'Special Offer'),
      date: item.specialOffer.date,
    };
    if (
      typeof item.specialOffer.specialPrice === 'number' &&
      Number.isFinite(item.specialOffer.specialPrice)
    ) {
      so.specialPrice = Number(clampNumber(item.specialOffer.specialPrice, 0, 10000, 0).toFixed(2));
    }
    if (
      typeof item.specialOffer.discountPct === 'number' &&
      Number.isFinite(item.specialOffer.discountPct)
    ) {
      so.discountPct = Number(clampNumber(item.specialOffer.discountPct, 0, 95, 0).toFixed(2));
    }
    if (typeof item.specialOffer.onlyOnDate === 'boolean') {
      so.onlyOnDate = item.specialOffer.onlyOnDate;
    }
    payload.specialOffer = so;
  }
  return payload;
}

export async function checkCatalogSeeded(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'meta'));
    return snap.exists() && snap.data()?.catalogSeeded === true;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/meta');
    return false;
  }
}

export async function seedMenuCatalogToCloud(items: MenuItem[]): Promise<void> {
  try {
    const batchSize = 200;
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = writeBatch(db);
      for (const item of items.slice(i, i + batchSize)) {
        const clean = sanitizeMenuItemPayload(item);
        const ref = doc(db, 'menu_items', String(clean.id));
        batch.set(ref, clean);
      }
      await batch.commit();
    }
    await setDoc(doc(db, 'settings', 'meta'), {
      catalogSeeded: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'menu_items');
    throw err;
  }
}

export async function upsertMenuItemCloud(item: MenuItem): Promise<void> {
  const clean = sanitizeMenuItemPayload(item);
  const id = String(clean.id);
  try {
    await setDoc(doc(db, 'menu_items', id), clean);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `menu_items/${id}`);
    throw err;
  }
}

export async function updateMenuItemStockCloud(id: string, stock: number): Promise<void> {
  const docId = sanitizeDocId(id, 'dish').slice(0, 80);
  try {
    await updateDoc(doc(db, 'menu_items', docId), {
      stock: Math.round(clampNumber(stock, 0, 5000, 0)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `menu_items/${docId}`);
    throw err;
  }
}

export async function createOrdersBatchCloud(orders: LiveOrder[]): Promise<void> {
  const uid = auth.currentUser?.uid;
  const email = auth.currentUser?.email || '';
  if (!uid) return;

  try {
    const batch = writeBatch(db);
    for (const order of orders) {
      const docId = getOrderDocId(order.token, order.id);
      const ref = doc(collection(db, 'orders'), docId);
      const payload: Record<string, unknown> = {
        id: clampString(order.id, 80, 'item'),
        token: clampString(order.token, 40, 'CB-0000'),
        name: clampString(order.name, 120, 'Campus Meal'),
        kitchen: clampString(order.kitchen, 100, 'Campus Kitchen'),
        qty: Math.round(clampNumber(order.qty, 1, 200, 1)),
        price: Number(clampNumber(order.price, 0, 50000, 0).toFixed(2)),
        saved: Number(clampNumber(order.saved, 0, 50000, 0).toFixed(2)),
        role: clampString(order.role, 50, 'Guest'),
        status: 'Confirmed',
        time: clampString(order.time, 40, 'Just now'),
        date: clampString(order.date || '', 10),
        paymentMethod: clampString(order.paymentMethod || '', 40),
        ownerUid: uid,
        ownerEmail: clampString(email, 160),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, payload);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'orders');
    throw err;
  }
}

export async function createKitchenOrdersCloud(orders: LiveOrder[]): Promise<void> {
  if (orders.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const order of orders) {
      const docId = getOrderDocId(order.token, order.id);
      const ref = doc(collection(db, 'kitchen_orders'), docId);
      const payload: Record<string, unknown> = {
        id: clampString(order.id, 80, 'item'),
        token: clampString(order.token, 40, 'CB-0000'),
        name: clampString(order.name, 120, 'Campus Meal'),
        kitchen: clampString(order.kitchen, 100, 'Campus Kitchen'),
        qty: Math.round(clampNumber(order.qty, 1, 200, 1)),
        price: Number(clampNumber(order.price, 0, 50000, 0).toFixed(2)),
        saved: Number(clampNumber(order.saved, 0, 50000, 0).toFixed(2)),
        role: clampString(order.role, 50, 'Guest'),
        status: 'Confirmed',
        time: clampString(order.time, 40, 'Just now'),
        date: clampString(order.date || '', 10),
        paymentMethod: clampString(order.paymentMethod || '', 40),
        dismissed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(ref, payload);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'kitchen_orders');
    throw err;
  }
}

export async function updateKitchenOrderStatusCloud(
  token: string,
  itemId: string,
  status: OrderStatus
): Promise<void> {
  if (!ALLOWED_ORDER_STATUSES.includes(status)) return;
  const docId = getOrderDocId(token, itemId);
  try {
    await updateDoc(doc(db, 'kitchen_orders', docId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `kitchen_orders/${docId}`);
  }
}

export async function dismissKitchenOrderCloud(token: string, itemId: string): Promise<void> {
  const docId = getOrderDocId(token, itemId);
  try {
    await updateDoc(doc(db, 'kitchen_orders', docId), {
      dismissed: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `kitchen_orders/${docId}`);
  }
}

export async function cancelKitchenOrdersCloud(ordersToCancel: LiveOrder[]): Promise<void> {
  if (ordersToCancel.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const o of ordersToCancel) {
      const docId = getOrderDocId(o.token, o.id);
      batch.update(doc(db, 'kitchen_orders', docId), {
        status: 'Cancelled',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'kitchen_orders');
  }
}

export async function updateOrderStatusCloud(
  token: string,
  itemId: string,
  status: OrderStatus
): Promise<void> {
  if (!ALLOWED_ORDER_STATUSES.includes(status)) return;
  const docId = getOrderDocId(token, itemId);
  try {
    await updateDoc(doc(db, 'orders', docId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `orders/${docId}`);
    throw err;
  }
}

export async function cancelOrderTokenCloud(
  ordersToCancel: LiveOrder[]
): Promise<void> {
  if (ordersToCancel.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const o of ordersToCancel) {
      const docId = getOrderDocId(o.token, o.id);
      batch.update(doc(db, 'orders', docId), {
        status: 'Cancelled',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'orders');
    throw err;
  }
}

export async function deleteOrderCloud(token: string, itemId: string): Promise<void> {
  const docId = getOrderDocId(token, itemId);
  try {
    await deleteDoc(doc(db, 'orders', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `orders/${docId}`);
    throw err;
  }
}

export async function saveDiscountRulesCloud(rules: DiscountRules): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'discount_rules'), {
      studentRate: Number(clampNumber(rules.studentRate, 0, 90, 0).toFixed(2)),
      facultyRate: Number(clampNumber(rules.facultyRate, 0, 90, 0).toFixed(2)),
      studentActive: Boolean(rules.studentActive),
      facultyActive: Boolean(rules.facultyActive),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/discount_rules');
    throw err;
  }
}

export async function saveWeatherCityCloud(city: CampusCity): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'weather_city'), {
      name: clampString(city.name, 80, 'Kolkata'),
      lat: clampNumber(city.lat, -90, 90, 22.5726),
      lon: clampNumber(city.lon, -180, 180, 88.3639),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/weather_city');
    throw err;
  }
}

export async function saveAdminStatsCloud(stats: AdminStats): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'admin_stats'), {
      orders: Math.max(0, Number(stats.orders) || 0),
      studentRedemptions: Math.max(0, Number(stats.studentRedemptions) || 0),
      facultyRedemptions: Math.max(0, Number(stats.facultyRedemptions) || 0),
      savingsIssued: Math.max(0, Number(Number(stats.savingsIssued || 0).toFixed(2))),
      revenueIssued: Math.max(0, Number(Number(stats.revenueIssued || 0).toFixed(2))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/admin_stats');
    throw err;
  }
}

export async function saveSpecialOfferCloud(offer: SpecialDayOffer): Promise<void> {
  const id = sanitizeDocId(offer.id, 'offer').slice(0, 80);
  if (!ISO_DATE_REGEX.test(offer.date)) return;
  const payload: Record<string, unknown> = {
    id,
    label: clampString(offer.label, 100, 'Special Offer'),
    date: offer.date,
    discountPct: Number(clampNumber(offer.discountPct, 0, 95, 0).toFixed(2)),
    category: ['all', 'thali', 'truck', 'bowl', 'coffee'].includes(offer.category)
      ? offer.category
      : 'all',
    updatedAt: serverTimestamp(),
  };
  if (offer.note !== undefined && offer.note.trim()) {
    payload.note = clampString(offer.note, 240);
  }
  try {
    await setDoc(doc(db, 'special_offers', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `special_offers/${id}`);
    throw err;
  }
}

export async function deleteSpecialOfferCloud(id: string): Promise<void> {
  const docId = sanitizeDocId(id, 'offer').slice(0, 80);
  try {
    await deleteDoc(doc(db, 'special_offers', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `special_offers/${docId}`);
    throw err;
  }
}

export async function addOfflineOrderCloud(entry: OfflineOrder): Promise<void> {
  const id = sanitizeDocId(entry.id, 'off').slice(0, 80);
  const category: Category = ALLOWED_CATEGORIES.includes(entry.category) ? entry.category : 'thali';
  const payload: Record<string, unknown> = {
    id,
    date: ISO_DATE_REGEX.test(entry.date) ? entry.date : new Date().toISOString().slice(0, 10),
    time: clampString(entry.time, 30, '12:00'),
    itemId: clampString(entry.itemId, 80, 'item'),
    itemName: clampString(entry.itemName, 120, 'Counter Dish'),
    category,
    kitchen: clampString(entry.kitchen, 100, 'Campus Counter'),
    qty: Math.round(clampNumber(entry.qty, 1, 500, 1)),
    unitPrice: Number(clampNumber(entry.unitPrice, 0, 10000, 0).toFixed(2)),
    totalPrice: Number(clampNumber(entry.totalPrice, 0, 500000, 0).toFixed(2)),
    customerType: ['student', 'faculty', 'others'].includes(entry.customerType)
      ? entry.customerType
      : 'others',
    paymentMethod: ['Cash', 'Counter UPI', 'Card', 'Campus Coupon'].includes(entry.paymentMethod)
      ? entry.paymentMethod
      : 'Cash',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (entry.note !== undefined && entry.note.trim()) {
    payload.note = clampString(entry.note, 240);
  }
  try {
    await setDoc(doc(db, 'offline_orders', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `offline_orders/${id}`);
    throw err;
  }
}

export async function deleteOfflineOrderCloud(id: string): Promise<void> {
  const docId = sanitizeDocId(id, 'off').slice(0, 80);
  try {
    await deleteDoc(doc(db, 'offline_orders', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `offline_orders/${docId}`);
    throw err;
  }
}

export async function saveCalendarEventCloud(event: CalendarDayEvent): Promise<void> {
  if (!ISO_DATE_REGEX.test(event.date)) return;
  const payload: Record<string, unknown> = {
    date: event.date,
    type: ['regular', 'holiday', 'special', 'exam', 'half_day'].includes(event.type)
      ? event.type
      : 'regular',
    title: clampString(event.title, 120, 'Campus Event'),
    updatedAt: serverTimestamp(),
  };
  if (event.note !== undefined && event.note.trim()) {
    payload.note = clampString(event.note, 300);
  }
  if (
    event.weatherOverride &&
    ['sunny', 'cloudy', 'rainy', 'storm', 'hot', 'cold', 'humid'].includes(event.weatherOverride)
  ) {
    payload.weatherOverride = event.weatherOverride;
  }
  if (typeof event.tempOverrideC === 'number' && Number.isFinite(event.tempOverrideC)) {
    payload.tempOverrideC = clampNumber(event.tempOverrideC, -30, 60, 25);
  }
  if (typeof event.multiplierOverride === 'number' && Number.isFinite(event.multiplierOverride)) {
    payload.multiplierOverride = clampNumber(event.multiplierOverride, 0, 10, 1);
  }
  try {
    await setDoc(doc(db, 'calendar_events', event.date), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `calendar_events/${event.date}`);
    throw err;
  }
}

export async function deleteCalendarEventCloud(dateISO: string): Promise<void> {
  if (!ISO_DATE_REGEX.test(dateISO)) return;
  try {
    await deleteDoc(doc(db, 'calendar_events', dateISO));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `calendar_events/${dateISO}`);
    throw err;
  }
}
