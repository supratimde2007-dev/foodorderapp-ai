import type {
  AdminStats,
  CalendarDayEvent,
  CampusCity,
  DiscountRules,
  LiveOrder,
  MenuItem,
  OfflineOrder,
  OrderStatus,
  SpecialDayOffer,
} from '../types';

const CLIENT_ID_KEY = 'campus_bite_client_id';
const ADMIN_TOKEN_KEY = 'campus_bite_admin_token';

export interface ServerSyncSnapshot {
  version: number;
  adminAuthorized: boolean;
  orders: LiveOrder[];
  adminStats: AdminStats | null;
  offlineOrders: OfflineOrder[] | null;
  catalog: MenuItem[] | null;
  discountRules: DiscountRules | null;
  specialOffers: SpecialDayOffer[] | null;
  calendarEvents: Record<string, CalendarDayEvent> | null;
  weatherCity: CampusCity | null;
}

export function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `cb-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(CLIENT_ID_KEY, generated);
    return generated;
  } catch {
    return `cb-${Date.now()}-temp`;
  }
}

export function getStoredAdminToken(): string {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY) || sessionStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredAdminToken(token: string): void {
  try {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
    sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
  } catch {
    // Ignore storage quota issues
  }
}

export function clearStoredAdminToken(): void {
  try {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // Ignore
  }
}

function adminHeaders(): Record<string, string> {
  const token = getStoredAdminToken();
  return token
    ? { 'Content-Type': 'application/json', 'x-admin-token': token }
    : { 'Content-Type': 'application/json' };
}

export async function unlockAdminOnServer(
  passcode: string
): Promise<{ ok: true; adminToken: string } | { ok: false; error: string; networkError?: boolean }> {
  try {
    const res = await fetch('/api/admin/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: 'Live server sync is unavailable here.', networkError: true };
    }
    const data = (await res.json()) as { ok?: boolean; adminToken?: string; error?: string };
    if (!res.ok || !data.ok || !data.adminToken) {
      return { ok: false, error: data.error || 'Incorrect admin passcode.' };
    }
    setStoredAdminToken(data.adminToken);
    return { ok: true, adminToken: data.adminToken };
  } catch {
    return {
      ok: false,
      error: 'Unable to reach server. Please check your connection.',
      networkError: true,
    };
  }
}

export async function logoutAdminOnServer(): Promise<void> {
  const token = getStoredAdminToken();
  clearStoredAdminToken();
  if (!token) return;
  try {
    await fetch('/api/admin/logout', {
      method: 'POST',
      headers: { 'x-admin-token': token },
    });
  } catch {
    // Ignore network error on logout
  }
}

export async function fetchServerSyncState(): Promise<ServerSyncSnapshot | null> {
  try {
    const clientId = encodeURIComponent(getOrCreateClientId());
    const token = getStoredAdminToken();
    const res = await fetch(`/api/sync/state?clientId=${clientId}`, {
      headers: token ? { 'x-admin-token': token } : undefined,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerSyncSnapshot;
  } catch {
    return null;
  }
}

export async function pushOrdersToServer(orders: LiveOrder[]): Promise<boolean> {
  try {
    const res = await fetch('/api/sync/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: getOrCreateClientId(),
        orders,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function cancelOrderOnServer(token: string): Promise<boolean> {
  try {
    const res = await fetch('/api/sync/orders/cancel', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ token, clientId: getOrCreateClientId() }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function updateOrderStatusOnServer(
  token: string,
  id: string,
  status: OrderStatus
): Promise<{ ok: boolean; unauthorized?: boolean }> {
  try {
    const res = await fetch('/api/sync/orders/status', {
      method: 'PATCH',
      headers: adminHeaders(),
      body: JSON.stringify({ token, id, status }),
    });
    if (res.status === 401) return { ok: false, unauthorized: true };
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function deleteOrderOnServer(
  token: string,
  id: string
): Promise<{ ok: boolean; unauthorized?: boolean }> {
  try {
    const res = await fetch('/api/sync/orders', {
      method: 'DELETE',
      headers: adminHeaders(),
      body: JSON.stringify({ token, id }),
    });
    if (res.status === 401) return { ok: false, unauthorized: true };
    return { ok: res.ok };
  } catch {
    return { ok: false };
  }
}

export async function pushCatalogToServer(items: MenuItem[]): Promise<boolean> {
  if (!getStoredAdminToken()) return false;
  try {
    const res = await fetch('/api/sync/menu', {
      method: 'PUT',
      headers: adminHeaders(),
      body: JSON.stringify({ items }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pushRulesToServer(rules: DiscountRules): Promise<boolean> {
  if (!getStoredAdminToken()) return false;
  try {
    const res = await fetch('/api/sync/rules', {
      method: 'PUT',
      headers: adminHeaders(),
      body: JSON.stringify({ rules }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pushOffersToServer(offers: SpecialDayOffer[]): Promise<boolean> {
  if (!getStoredAdminToken()) return false;
  try {
    const res = await fetch('/api/sync/offers', {
      method: 'PUT',
      headers: adminHeaders(),
      body: JSON.stringify({ offers }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pushCalendarToServer(
  events: Record<string, CalendarDayEvent>
): Promise<boolean> {
  if (!getStoredAdminToken()) return false;
  try {
    const res = await fetch('/api/sync/calendar', {
      method: 'PUT',
      headers: adminHeaders(),
      body: JSON.stringify({ events }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pushWeatherCityToServer(city: CampusCity): Promise<boolean> {
  if (!getStoredAdminToken()) return false;
  try {
    const res = await fetch('/api/sync/weather', {
      method: 'PUT',
      headers: adminHeaders(),
      body: JSON.stringify({ city }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function pushOfflineOrderToServer(entry: OfflineOrder): Promise<boolean> {
  if (!getStoredAdminToken()) return false;
  try {
    const res = await fetch('/api/sync/offline-orders', {
      method: 'POST',
      headers: adminHeaders(),
      body: JSON.stringify({ entry }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteOfflineOrderOnServer(id: string): Promise<boolean> {
  if (!getStoredAdminToken()) return false;
  try {
    const res = await fetch(`/api/sync/offline-orders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: adminHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function subscribeToLiveServerSync(onSyncSignal: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;

  let es: EventSource | null = null;
  if (typeof EventSource !== 'undefined') {
    try {
      es = new EventSource('/api/sync/stream');
      es.addEventListener('sync', () => {
        onSyncSignal();
      });
    } catch {
      es = null;
    }
  }

  // Also refresh cleanly when mobile wakes up or user switches back to tab
  const onVisibility = () => {
    if (document.visibilityState === 'visible') onSyncSignal();
  };
  document.addEventListener('visibilitychange', onVisibility);

  // Light safety poll every 15s for mobile networks that occasionally pause SSE
  const poll = window.setInterval(onSyncSignal, 15_000);

  return () => {
    if (es) es.close();
    document.removeEventListener('visibilitychange', onVisibility);
    window.clearInterval(poll);
  };
}
