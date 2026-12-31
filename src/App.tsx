import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MenuScreen } from './screens/MenuScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { AdminScreen } from './screens/AdminScreen';
import {
  OperationType,
  auth,
  db,
  getQuotaUpgradeLink,
  handleFirestoreError,
  isPrimaryAdminUser,
  isQuotaExceededError,
  signInWithGooglePopup,
  signOutFirebase,
  testConnection,
} from './firebase';
import {
  addOfflineOrderCloud,
  cancelKitchenOrdersCloud,
  cancelOrderTokenCloud,
  createKitchenOrdersCloud,
  createOrdersBatchCloud,
  deleteCalendarEventCloud,
  deleteOfflineOrderCloud,
  deleteOrderCloud,
  deleteSpecialOfferCloud,
  dismissKitchenOrderCloud,
  saveCalendarEventCloud,
  saveDiscountRulesCloud,
  saveSpecialOfferCloud,
  saveWeatherCityCloud,
  seedMenuCatalogToCloud,
  updateKitchenOrderStatusCloud,
  updateMenuItemStockCloud,
  updateOrderStatusCloud,
  upsertMenuItemCloud,
} from './utils/cloudSync';
import {
  cancelOrderOnServer,
  clearStoredAdminToken,
  deleteOfflineOrderOnServer,
  deleteOrderOnServer,
  fetchServerSyncState,
  logoutAdminOnServer,
  pushCalendarToServer,
  pushCatalogToServer,
  pushOffersToServer,
  pushOfflineOrderToServer,
  pushOrdersToServer,
  pushRulesToServer,
  pushWeatherCityToServer,
  subscribeToLiveServerSync,
  unlockAdminOnServer,
  updateOrderStatusOnServer,
} from './utils/liveServerSync';
import {
  KEYS,
  broadcastSync,
  evaluateEmail,
  formatNameFromEmail,
  getItemOfferForDate,
  getTodayISO,
  loadInitialAdminUnlocked,
  loadInitialAvatar,
  loadInitialCalendarEvents,
  loadInitialCart,
  loadInitialCatalog,
  loadInitialDiscountRules,
  loadInitialFavorites,
  loadInitialLanguage,
  loadInitialOfflineOrders,
  loadInitialOrders,
  loadInitialProfileOrders,
  loadInitialSession,
  loadInitialSpecialOffers,
  loadInitialStats,
  loadInitialWallet,
  loadInitialWeatherCity,
  importCampusBiteBackupJson,
  safeRemove,
  safeSet,
} from './utils/storage';
import type {
  AdminStats,
  CalendarDayEvent,
  CampusCity,
  DiscountRules,
  Language,
  LiveOrder,
  MenuItem,
  MenuTab,
  OfflineOrder,
  OrderStatus,
  ScreenRoute,
  SpecialDayOffer,
  UserSession,
  WalletState,
  WalletTransaction,
} from './types';

function getDiscountContext(session: UserSession, rules: DiscountRules) {
  if (!session.verified || session.role === 'others') {
    return { rate: 0, roleName: 'Personal Gmail' };
  }
  if (session.role === 'faculty') {
    return {
      rate: rules.facultyActive ? rules.facultyRate / 100 : 0,
      roleName: 'Faculty Perk',
    };
  }
  return {
    rate: rules.studentActive ? rules.studentRate / 100 : 0,
    roleName: 'Student Pass',
  };
}

function deriveStatsFromOrders(orders: LiveOrder[]): AdminStats {
  const active = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Rejected');
  const tokens = new Set<string>();
  const studentTokens = new Set<string>();
  const facultyTokens = new Set<string>();
  let savingsIssued = 0;
  let revenueIssued = 0;

  for (const o of active) {
    const tok = o.token || `${o.id}-${o.time}`;
    tokens.add(tok);
    if (o.role === 'Student Pass') studentTokens.add(tok);
    if (o.role === 'Faculty Perk') facultyTokens.add(tok);
    savingsIssued += Number(o.saved || 0);
    revenueIssued += Number(o.price || 0);
  }

  return {
    orders: tokens.size,
    studentRedemptions: studentTokens.size,
    facultyRedemptions: facultyTokens.size,
    savingsIssued: Number(savingsIssued.toFixed(2)),
    revenueIssued: Number(revenueIssued.toFixed(2)),
  };
}

export default function App() {
  const [route, setRoute] = useState<ScreenRoute>('welcome');
  const [menuTab, setMenuTab] = useState<MenuTab>('menu');

  const [lang, setLang] = useState<Language>(loadInitialLanguage);
  const [session, setSession] = useState<UserSession>(loadInitialSession);
  const [avatar, setAvatar] = useState<string>(loadInitialAvatar);
  const [catalog, setCatalog] = useState<MenuItem[]>(loadInitialCatalog);
  const [cart, setCart] = useState<Record<string, number>>(loadInitialCart);
  const [liveOrders, setLiveOrders] = useState<LiveOrder[]>(loadInitialOrders);
  const [profileOrders, setProfileOrders] = useState<LiveOrder[]>(loadInitialProfileOrders);
  const [adminStats, setAdminStats] = useState<AdminStats>(loadInitialStats);
  const [discountRules, setDiscountRules] = useState<DiscountRules>(loadInitialDiscountRules);
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(loadInitialAdminUnlocked);
  const [offlineOrders, setOfflineOrders] = useState<OfflineOrder[]>(loadInitialOfflineOrders);
  const [calendarEvents, setCalendarEvents] = useState<Record<string, CalendarDayEvent>>(
    loadInitialCalendarEvents
  );
  const [weatherCity, setWeatherCity] = useState<CampusCity>(loadInitialWeatherCity);
  const [specialOffers, setSpecialOffers] = useState<SpecialDayOffer[]>(loadInitialSpecialOffers);
  const [wallet, setWallet] = useState<WalletState>(loadInitialWallet);
  const [favorites, setFavorites] = useState<string[]>(loadInitialFavorites);

  // Firebase Auth & Real-Time Sync State
  const [fbAuthReady, setFbAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [fbAuthBusy, setFbAuthBusy] = useState(false);
  const [cloudSeeded, setCloudSeeded] = useState<boolean | null>(null);
  const [cloudSeeding, setCloudSeeding] = useState(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const catalogSeededRef = useRef<boolean | null>(null);
  catalogSeededRef.current = cloudSeeded;
  const serverOrdersRef = useRef<LiveOrder[]>([]);
  const cloudOrdersRef = useRef<LiveOrder[]>([]);
  const kitchenOrdersRef = useRef<LiveOrder[]>([]);
  const dismissedKeysRef = useRef<Set<string>>(new Set());
  const isCloudAdminRef = useRef<boolean>(false);

  const isCloudReady = Boolean(fbAuthReady && fbUser && fbUser.emailVerified);
  const isCloudAdmin = isPrimaryAdminUser(fbUser);
  isCloudAdminRef.current = isCloudAdmin;

  const mergeAndApplyOrders = useCallback((adminView: boolean) => {
    const mergedMap = new Map<string, LiveOrder>();
    // Layer order sources so Firestore real-time state stays authoritative
    for (const o of serverOrdersRef.current) {
      const key = `${o.token}__${o.id}`;
      if (!dismissedKeysRef.current.has(key)) mergedMap.set(key, o);
    }
    for (const o of cloudOrdersRef.current) {
      const key = `${o.token}__${o.id}`;
      if (!dismissedKeysRef.current.has(key)) mergedMap.set(key, o);
    }
    for (const o of kitchenOrdersRef.current) {
      const key = `${o.token}__${o.id}`;
      if (!dismissedKeysRef.current.has(key)) mergedMap.set(key, o);
    }
    const merged = Array.from(mergedMap.values());
    if (
      merged.length === 0 &&
      serverOrdersRef.current.length === 0 &&
      cloudOrdersRef.current.length === 0 &&
      kitchenOrdersRef.current.length === 0 &&
      dismissedKeysRef.current.size === 0
    ) {
      return;
    }
    setLiveOrders(merged);
    safeSet(KEYS.liveOrders, merged);

    if (adminView) {
      const derived = deriveStatsFromOrders(merged);
      setAdminStats(derived);
      safeSet(KEYS.adminStats, derived);
    }

    setProfileOrders((prev) => {
      const byKey = new Map(merged.map((o) => [`${o.token}__${o.id}`, o]));
      let changed = false;
      const updated = prev.map((p) => {
        const hit = byKey.get(`${p.token}__${p.id}`);
        if (hit && hit.status !== p.status) {
          changed = true;
          return { ...p, status: hit.status };
        }
        return p;
      });
      const existingKeys = new Set(updated.map((p) => `${p.token}__${p.id}`));
      const missing = adminView ? [] : merged.filter((o) => !existingKeys.has(`${o.token}__${o.id}`));
      if (!changed && missing.length === 0) return prev;
      const nextProfile = [...missing, ...updated];
      safeSet(KEYS.profileOrders, nextProfile);
      return nextProfile;
    });
  }, []);

  const reportCloudWriteError = useCallback((err: unknown, fallbackLabel: string) => {
    if (isQuotaExceededError(err)) {
      setCloudNotice(
        `Cloud quota exceeded for today. Resets midnight Pacific. Manage quota: ${getQuotaUpgradeLink()}`
      );
      return;
    }
    const msg = err instanceof Error ? err.message : fallbackLabel;
    if (msg.toLowerCase().includes('permission')) {
      setCloudNotice(
        'Cloud sync needs an authorized admin Google account for this change.'
      );
      return;
    }
    setCloudNotice(`Cloud sync issue: ${fallbackLabel}`);
  }, []);

  // Initialize Firebase connection probe and auth listener once
  useEffect(() => {
    void testConnection();
    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
      setFbAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Zero-friction real-time cross-device sync via Express server + SSE
  const pullServerState = useCallback(async () => {
    const snap = await fetchServerSyncState();
    if (!snap) return;

    if (Array.isArray(snap.catalog) && snap.catalog.length > 0) {
      setCatalog(snap.catalog);
      safeSet(KEYS.catalog, snap.catalog);
    }
    if (snap.discountRules) {
      setDiscountRules(snap.discountRules);
      safeSet(KEYS.discountRules, snap.discountRules);
    }
    if (Array.isArray(snap.specialOffers)) {
      setSpecialOffers(snap.specialOffers);
      safeSet(KEYS.specialOffers, snap.specialOffers);
    }
    if (snap.calendarEvents) {
      setCalendarEvents(snap.calendarEvents);
      safeSet(KEYS.calendarEvents, snap.calendarEvents);
    }
    if (snap.weatherCity) {
      setWeatherCity(snap.weatherCity);
      safeSet(KEYS.weatherCity, snap.weatherCity);
    }

    if (snap.adminAuthorized) {
      serverOrdersRef.current = snap.orders;
      mergeAndApplyOrders(true);
      if (Array.isArray(snap.offlineOrders) && (snap.offlineOrders.length > 0 || !isCloudAdminRef.current)) {
        setOfflineOrders(snap.offlineOrders);
        safeSet(KEYS.offlineOrders, snap.offlineOrders);
      }
    } else {
      if (snap.orders.length > 0) {
        serverOrdersRef.current = snap.orders;
        mergeAndApplyOrders(isCloudAdminRef.current);
      }
    }
  }, [mergeAndApplyOrders]);

  useEffect(() => {
    void pullServerState();
    return subscribeToLiveServerSync(() => {
      void pullServerState();
    });
  }, [pullServerState]);

  // Global real-time kitchen_orders sync:
  // - Admin phones (unlocked with passcode, no owner Gmail needed) see all confirmed orders live
  // - Customer phones listen strictly to their own placed order tokens for live status tracking
  const myTrackedTokensKey = Array.from(
    new Set(profileOrders.map((o) => o.token).filter((t): t is string => Boolean(t && t.length > 0)))
  )
    .slice(0, 10)
    .join('|');

  useEffect(() => {
    if (adminUnlocked) {
      const q = query(collection(db, 'kitchen_orders'), limit(100));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const dismissed = new Set<string>();
          const rows: Array<{ order: LiveOrder; sortMs: number }> = [];
          snap.docs.forEach((d) => {
            const raw = d.data() as LiveOrder & {
              dismissed?: boolean;
              createdAt?: { toMillis?: () => number };
            };
            const key = `${raw.token}__${raw.id}`;
            if (raw.dismissed) {
              dismissed.add(key);
              return;
            }
            const sortMs =
              raw.createdAt && typeof raw.createdAt.toMillis === 'function'
                ? raw.createdAt.toMillis()
                : 0;
            rows.push({
              order: {
                id: raw.id,
                token: raw.token,
                name: raw.name,
                kitchen: raw.kitchen,
                qty: Number(raw.qty || 1),
                price: Number(raw.price || 0),
                saved: Number(raw.saved || 0),
                role: raw.role,
                status: raw.status,
                time: raw.time,
                date: raw.date || undefined,
                paymentMethod: raw.paymentMethod || undefined,
              },
              sortMs,
            });
          });
          rows.sort((a, b) => b.sortMs - a.sortMs);
          dismissedKeysRef.current = dismissed;
          kitchenOrdersRef.current = rows.map((r) => r.order);
          mergeAndApplyOrders(true);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'kitchen_orders');
        }
      );
      return () => unsub();
    }

    const tokens = myTrackedTokensKey ? myTrackedTokensKey.split('|').filter(Boolean) : [];
    if (tokens.length === 0) return;
    const q = query(collection(db, 'kitchen_orders'), where('token', 'in', tokens), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: Array<{ order: LiveOrder; sortMs: number }> = [];
        snap.docs.forEach((d) => {
          const raw = d.data() as LiveOrder & {
            dismissed?: boolean;
            createdAt?: { toMillis?: () => number };
          };
          const sortMs =
            raw.createdAt && typeof raw.createdAt.toMillis === 'function'
              ? raw.createdAt.toMillis()
              : 0;
          rows.push({
            order: {
              id: raw.id,
              token: raw.token,
              name: raw.name,
              kitchen: raw.kitchen,
              qty: Number(raw.qty || 1),
              price: Number(raw.price || 0),
              saved: Number(raw.saved || 0),
              role: raw.role,
              status: raw.status,
              time: raw.time,
              date: raw.date || undefined,
              paymentMethod: raw.paymentMethod || undefined,
            },
            sortMs,
          });
        });
        rows.sort((a, b) => b.sortMs - a.sortMs);
        kitchenOrdersRef.current = rows.map((r) => r.order);
        mergeAndApplyOrders(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'kitchen_orders');
      }
    );
    return () => unsub();
  }, [adminUnlocked, myTrackedTokensKey, mergeAndApplyOrders]);

  // Real-time Firestore subscriptions (active whenever signed in with a verified Google account)
  useEffect(() => {
    if (!fbAuthReady || !fbUser || !fbUser.emailVerified) {
      cloudOrdersRef.current = [];
      setCloudSeeded(null);
      return;
    }

    const adminMode = isPrimaryAdminUser(fbUser);
    const unsubs: Array<() => void> = [];

    // 1. Menu catalog (real-time across all devices)
    unsubs.push(
      onSnapshot(
        query(collection(db, 'menu_items'), limit(120)),
        (snap) => {
          if (snap.empty) return;
          const cloudItems: MenuItem[] = snap.docs.map((d) => {
            const raw = d.data() as MenuItem & { updatedAt?: unknown };
            const { updatedAt: _u, ...rest } = raw;
            void _u;
            return { ...rest, id: rest.id || d.id };
          });
          setCatalog((prev) => {
            if (catalogSeededRef.current === true || cloudItems.length >= 20) {
              safeSet(KEYS.catalog, cloudItems);
              return cloudItems;
            }
            const byId = new Map(cloudItems.map((item) => [item.id, item]));
            const merged = prev.map((p) => byId.get(p.id) ?? p);
            const knownIds = new Set(merged.map((m) => m.id));
            const extras = cloudItems.filter((c) => !knownIds.has(c.id));
            const next = [...extras, ...merged];
            safeSet(KEYS.catalog, next);
            return next;
          });
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'menu_items');
        }
      )
    );

    // 2. Discount rules
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'discount_rules'),
        (snap) => {
          if (!snap.exists()) return;
          const raw = snap.data() as Partial<DiscountRules>;
          const next: DiscountRules = {
            studentRate: Number(raw.studentRate ?? 15),
            facultyRate: Number(raw.facultyRate ?? 20),
            studentActive: Boolean(raw.studentActive ?? true),
            facultyActive: Boolean(raw.facultyActive ?? true),
          };
          setDiscountRules(next);
          safeSet(KEYS.discountRules, next);
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, 'settings/discount_rules');
        }
      )
    );

    // 3. Campus weather city
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'weather_city'),
        (snap) => {
          if (!snap.exists()) return;
          const raw = snap.data() as Partial<CampusCity>;
          if (
            typeof raw.name === 'string' &&
            typeof raw.lat === 'number' &&
            typeof raw.lon === 'number'
          ) {
            const next: CampusCity = { name: raw.name, lat: raw.lat, lon: raw.lon };
            setWeatherCity(next);
            safeSet(KEYS.weatherCity, next);
          }
        },
        (err) => {
          handleFirestoreError(err, OperationType.GET, 'settings/weather_city');
        }
      )
    );

    // 4. Special day offers
    unsubs.push(
      onSnapshot(
        query(collection(db, 'special_offers'), limit(50)),
        (snap) => {
          const next: SpecialDayOffer[] = snap.docs.map((d) => {
            const raw = d.data() as SpecialDayOffer & { updatedAt?: unknown };
            const { updatedAt: _u, ...rest } = raw;
            void _u;
            return { ...rest, id: rest.id || d.id };
          });
          setSpecialOffers(next);
          safeSet(KEYS.specialOffers, next);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'special_offers');
        }
      )
    );

    // 5. Calendar events
    unsubs.push(
      onSnapshot(
        query(collection(db, 'calendar_events'), limit(120)),
        (snap) => {
          const next: Record<string, CalendarDayEvent> = {};
          snap.docs.forEach((d) => {
            const raw = d.data() as CalendarDayEvent & { updatedAt?: unknown };
            const { updatedAt: _u, ...rest } = raw;
            void _u;
            const dateKey = rest.date || d.id;
            next[dateKey] = { ...rest, date: dateKey };
          });
          setCalendarEvents(next);
          safeSet(KEYS.calendarEvents, next);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'calendar_events');
        }
      )
    );

    // 6. Live incoming orders (Admin sees all campus orders; students see their own)
    const ordersQuery = adminMode
      ? query(collection(db, 'orders'), limit(100))
      : query(collection(db, 'orders'), where('ownerUid', '==', fbUser.uid), limit(100));

    unsubs.push(
      onSnapshot(
        ordersQuery,
        (snap) => {
          const rows = snap.docs.map((d) => {
            const raw = d.data() as LiveOrder & {
              createdAt?: { toMillis?: () => number };
              updatedAt?: unknown;
              ownerUid?: string;
              ownerEmail?: string;
            };
            const sortMs =
              raw.createdAt && typeof raw.createdAt.toMillis === 'function'
                ? raw.createdAt.toMillis()
                : 0;
            const order: LiveOrder = {
              id: raw.id,
              token: raw.token,
              name: raw.name,
              kitchen: raw.kitchen,
              qty: Number(raw.qty || 1),
              price: Number(raw.price || 0),
              saved: Number(raw.saved || 0),
              role: raw.role,
              status: raw.status,
              time: raw.time,
              date: raw.date || undefined,
              paymentMethod: raw.paymentMethod || undefined,
            };
            return { order, sortMs };
          });

          rows.sort((a, b) => b.sortMs - a.sortMs);
          const nextOrders = rows.map((r) => r.order);
          cloudOrdersRef.current = nextOrders;
          if (nextOrders.length === 0 && serverOrdersRef.current.length === 0) {
            setLiveOrders([]);
            safeSet(KEYS.liveOrders, []);
            if (adminMode) {
              const zeroStats = deriveStatsFromOrders([]);
              setAdminStats(zeroStats);
              safeSet(KEYS.adminStats, zeroStats);
            }
            return;
          }
          mergeAndApplyOrders(adminMode);
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'orders');
        }
      )
    );

    // 7. Admin-only real-time listeners: offline logbook & catalog seed meta flag
    if (adminMode) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'offline_orders'), limit(100)),
          (snap) => {
            const next: OfflineOrder[] = snap.docs.map((d) => {
              const raw = d.data() as OfflineOrder & { createdAt?: unknown; updatedAt?: unknown };
              const { createdAt: _c, updatedAt: _u, ...rest } = raw;
              void _c;
              void _u;
              return { ...rest, id: rest.id || d.id };
            });
            next.sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
            setOfflineOrders(next);
            safeSet(KEYS.offlineOrders, next);
          },
          (err) => {
            handleFirestoreError(err, OperationType.LIST, 'offline_orders');
          }
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'settings', 'meta'),
          (snap) => {
            setCloudSeeded(snap.exists() && snap.data()?.catalogSeeded === true);
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, 'settings/meta');
          }
        )
      );
    }

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  }, [fbAuthReady, fbUser]);

  const reloadFromStorage = useCallback(() => {
    setLang(loadInitialLanguage());
    setSession(loadInitialSession());
    setAvatar(loadInitialAvatar());
    setCatalog(loadInitialCatalog());
    setCart(loadInitialCart());
    setLiveOrders(loadInitialOrders());
    setProfileOrders(loadInitialProfileOrders());
    setAdminStats(loadInitialStats());
    setDiscountRules(loadInitialDiscountRules());
    setOfflineOrders(loadInitialOfflineOrders());
    setCalendarEvents(loadInitialCalendarEvents());
    setWeatherCity(loadInitialWeatherCity());
    setSpecialOffers(loadInitialSpecialOffers());
    setWallet(loadInitialWallet());
    setFavorites(loadInitialFavorites());
  }, []);

  // Cross-tab synchronization
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith('campus_bite_')) {
        reloadFromStorage();
      }
    };
    window.addEventListener('storage', onStorage);

    let ch: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        ch = new BroadcastChannel('campus_bite_sync');
        ch.onmessage = () => reloadFromStorage();
      }
    } catch {
      ch = null;
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      if (ch) ch.close();
    };
  }, [reloadFromStorage]);

  // Keep document title crisp per screen
  useEffect(() => {
    const titles: Record<ScreenRoute, string> = {
      welcome: 'Campus Bite — Warm meals, crafted for campus',
      login: 'Sign in — Campus Bite',
      menu: 'Menu — Campus Bite',
      profile: 'Profile — Campus Bite',
      admin: 'Admin Dashboard — Campus Bite',
    };
    document.title = titles[route];
  }, [route]);

  const handleGoogleSignIn = async (navigateToMenu = false) => {
    if (fbAuthBusy) return;
    setFbAuthBusy(true);
    setCloudNotice(null);
    try {
      const user = await signInWithGooglePopup();
      if (navigateToMenu && user.email) {
        const evalRes = evaluateEmail(user.email, 'student');
        const nextSession: UserSession = {
          role: evalRes.effectiveRole,
          name: user.displayName || formatNameFromEmail(user.email),
          email: user.email,
          verified: evalRes.verified,
        };
        setSession(nextSession);
        safeSet(KEYS.role, nextSession.role);
        safeSet(KEYS.email, nextSession.email);
        safeSet(KEYS.name, nextSession.name);
        safeSet(KEYS.verified, nextSession.verified ? 'true' : 'false');
        broadcastSync({ type: 'session_changed' });
        setMenuTab('menu');
        setRoute('menu');
        window.scrollTo({ top: 0 });
      } else {
        setCloudNotice(`Cloud sync connected as ${user.email || 'Google user'}.`);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setCloudNotice('Browser blocked the Google sign-in popup. Please allow popups and tap again.');
      } else if (code === 'auth/unauthorized-domain') {
        setCloudNotice('This domain is not yet allowed in Firebase Auth authorized domains.');
      } else {
        setCloudNotice(
          `Could not complete Google Sign-In${code ? ` (${code})` : ''}. Please allow popups and try again.`
        );
      }
    } finally {
      setFbAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setFbAuthBusy(true);
    try {
      await signOutFirebase();
      setCloudNotice('Cloud sync paused on this device.');
    } catch {
      setCloudNotice('Could not sign out from cloud sync.');
    } finally {
      setFbAuthBusy(false);
    }
  };

  const handlePublishCatalogToCloud = async () => {
    if (!isCloudAdmin || cloudSeeding) return;
    setCloudSeeding(true);
    setCloudNotice(null);
    try {
      await seedMenuCatalogToCloud(catalog);
      await saveDiscountRulesCloud(discountRules);
      await saveWeatherCityCloud(weatherCity);
      setCloudSeeded(true);
      setCloudNotice(`Published ${catalog.length} menu items and rules to live cloud sync.`);
    } catch (err) {
      reportCloudWriteError(err, 'publishing menu to cloud');
    } finally {
      setCloudSeeding(false);
    }
  };

  const handleSetLanguage = (nextLang: Language) => {
    setLang(nextLang);
    safeSet(KEYS.lang, nextLang);
    broadcastSync({ type: 'lang_changed', lang: nextLang });
  };

  const handleLogin = (nextSession: UserSession) => {
    setSession(nextSession);
    safeSet(KEYS.role, nextSession.role);
    safeSet(KEYS.email, nextSession.email);
    safeSet(KEYS.name, nextSession.name);
    safeSet(KEYS.verified, nextSession.verified ? 'true' : 'false');
    broadcastSync({ type: 'session_changed' });
    setMenuTab('menu');
    setRoute('menu');
    window.scrollTo({ top: 0 });
  };

  const handleSetAvatar = (dataUrl: string) => {
    setAvatar(dataUrl);
    if (dataUrl) safeSet(KEYS.avatar, dataUrl);
    else safeRemove(KEYS.avatar);
  };

  const handleUpdateQty = (id: string, delta: number) => {
    const item = catalog.find((c) => c.id === id);
    if (!item) return;

    const currentQty = cart[id] || 0;
    const nextQty = Math.max(0, Math.min(item.stock, currentQty + delta));
    const nextCart: Record<string, number> = { ...cart };
    if (nextQty === 0) delete nextCart[id];
    else nextCart[id] = nextQty;

    setCart(nextCart);
    safeSet(KEYS.cart, nextCart);
    broadcastSync({ type: 'cart_updated' });
  };

  const handleConfirmPayment = (methodLabel: string) => {
    const { rate, roleName } = getDiscountContext(session, discountRules);
    const selected = catalog.filter((c) => (cart[c.id] || 0) > 0);
    const tokenId = `CB-${Math.floor(1000 + Math.random() * 9000)}-${Date.now()
      .toString(36)
      .slice(-3)
      .toUpperCase()}`;

    const todayISO = getTodayISO();
    let subtotal = 0;
    let count = 0;
    const confirmedItems: LiveOrder[] = selected.map((c) => {
      const qty = cart[c.id];
      const { effectiveBasePrice } = getItemOfferForDate(c, specialOffers, todayISO);
      count += qty;
      subtotal += qty * effectiveBasePrice;
      return {
        id: c.id,
        token: tokenId,
        name: c.name,
        kitchen: c.kitchen,
        qty,
        price: Number((qty * effectiveBasePrice * (1 - rate)).toFixed(2)),
        saved: Number((qty * c.price - qty * effectiveBasePrice * (1 - rate)).toFixed(2)),
        role: roleName,
        status: 'Confirmed',
        time: 'Just now',
        date: todayISO,
        paymentMethod: methodLabel,
      };
    });

    const totalSaved = Number((subtotal * rate).toFixed(2));
    const totalPaid = Number((subtotal * (1 - rate)).toFixed(2));

    // Deduct from Campus Wallet when paying with wallet
    if (methodLabel === 'Campus Wallet') {
      const nextBalance = Math.max(0, Number((wallet.balance - totalPaid).toFixed(2)));
      const tx: WalletTransaction = {
        id: `tx-${Date.now()}`,
        type: 'payment',
        amount: totalPaid,
        label: `Order #${tokenId}`,
        date: todayISO,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      const nextWallet: WalletState = {
        balance: nextBalance,
        transactions: [tx, ...wallet.transactions].slice(0, 50),
      };
      setWallet(nextWallet);
      safeSet(KEYS.wallet, nextWallet);
    }

    // Optimistic local state
    const existingConfirmedLive = liveOrders.filter((o) => o.status !== 'In Order');
    const nextLiveOrders = [...confirmedItems, ...existingConfirmedLive];
    setLiveOrders(nextLiveOrders);
    safeSet(KEYS.liveOrders, nextLiveOrders);

    const existingProfile = profileOrders.filter((o) => o.status !== 'In Order');
    const nextProfileOrders = [...confirmedItems, ...existingProfile];
    setProfileOrders(nextProfileOrders);
    safeSet(KEYS.profileOrders, nextProfileOrders);

    setCart({});
    safeRemove(KEYS.cart);

    const nextStats: AdminStats = {
      orders: adminStats.orders + 1,
      studentRedemptions:
        adminStats.studentRedemptions + (session.verified && session.role === 'student' ? 1 : 0),
      facultyRedemptions:
        adminStats.facultyRedemptions + (session.verified && session.role === 'faculty' ? 1 : 0),
      savingsIssued: Number((adminStats.savingsIssued + totalSaved).toFixed(2)),
      revenueIssued: Number((adminStats.revenueIssued + totalPaid).toFixed(2)),
    };
    setAdminStats(nextStats);
    safeSet(KEYS.adminStats, nextStats);
    broadcastSync({ type: 'orders_confirmed', token: tokenId });

    // Always push confirmed order immediately to global Firestore kitchen queue (no owner Gmail needed)
    void createKitchenOrdersCloud(confirmedItems).catch((err) => {
      reportCloudWriteError(err, 'sending confirmed order to Admin phones');
    });

    // Also push to local live server SSE
    void pushOrdersToServer(confirmedItems);

    // Real-time cloud sync backup when signed in with Google
    if (isCloudReady) {
      void createOrdersBatchCloud(confirmedItems).catch((err) => {
        reportCloudWriteError(err, 'sending order to live kitchen board');
      });
    }

    return {
      tokenId,
      primaryKitchen: selected[0]?.kitchen || 'Campus Bite Kitchen',
      count,
      totalPaid,
    };
  };

  const handleTopUpWallet = (amount: number) => {
    const cleanAmount = Number(amount);
    if (!Number.isFinite(cleanAmount) || cleanAmount <= 0) return;
    const clamped = Math.min(10000, Number(cleanAmount.toFixed(2)));
    const tx: WalletTransaction = {
      id: `tx-${Date.now()}`,
      type: 'topup',
      amount: clamped,
      label: 'Wallet top-up',
      date: getTodayISO(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    const nextWallet: WalletState = {
      balance: Number((wallet.balance + clamped).toFixed(2)),
      transactions: [tx, ...wallet.transactions].slice(0, 50),
    };
    setWallet(nextWallet);
    safeSet(KEYS.wallet, nextWallet);
    broadcastSync({ type: 'wallet_updated' });
  };

  const handleToggleFavorite = (id: string) => {
    const exists = favorites.includes(id);
    const next = exists ? favorites.filter((f) => f !== id) : [id, ...favorites];
    setFavorites(next);
    safeSet(KEYS.favorites, next);
    broadcastSync({ type: 'favorites_updated' });
  };

  const handleReorderItems = (
    items: LiveOrder[]
  ): { addedCount: number; skippedNames: string[] } => {
    const nextCart: Record<string, number> = { ...cart };
    let addedCount = 0;
    const skippedNames: string[] = [];

    for (const order of items) {
      const dish = catalog.find((c) => c.id === order.id);
      if (!dish || dish.stock <= 0) {
        skippedNames.push(order.name);
        continue;
      }
      const desired = (nextCart[dish.id] || 0) + Math.max(1, order.qty || 1);
      nextCart[dish.id] = Math.min(dish.stock, desired);
      addedCount += 1;
    }

    setCart(nextCart);
    safeSet(KEYS.cart, nextCart);
    broadcastSync({ type: 'cart_updated' });
    setMenuTab('menu');
    setRoute('menu');
    window.scrollTo({ top: 0 });
    return { addedCount, skippedNames };
  };

  const handleCancelOrderToken = (
    token: string
  ): { ok: boolean; refunded: number; error?: string } => {
    const matching = liveOrders.filter((o) => o.token === token);
    const source = matching.length > 0 ? matching : profileOrders.filter((o) => o.token === token);
    if (source.length === 0) {
      return { ok: false, refunded: 0, error: 'Order not found.' };
    }
    const alreadyInKitchen = source.some(
      (o) => o.status === 'Preparing' || o.status === 'Prepared' || o.status === 'Ready'
    );
    if (alreadyInKitchen) {
      return {
        ok: false,
        refunded: 0,
        error: 'Kitchen has already started preparing this order, so it cannot be cancelled.',
      };
    }

    const activeToCancel = source.filter((o) => o.status === 'Confirmed');
    if (activeToCancel.length === 0) {
      return { ok: false, refunded: 0, error: 'This order is already closed.' };
    }

    const refundTotal = Number(
      activeToCancel.reduce((sum, o) => sum + Number(o.price || 0), 0).toFixed(2)
    );
    const savedTotal = Number(
      activeToCancel.reduce((sum, o) => sum + Number(o.saved || 0), 0).toFixed(2)
    );
    const paidWithWallet = activeToCancel.some((o) => o.paymentMethod === 'Campus Wallet');

    const nextLive = liveOrders.map((o) =>
      o.token === token && o.status === 'Confirmed' ? { ...o, status: 'Cancelled' as OrderStatus } : o
    );
    const nextProfile = profileOrders.map((o) =>
      o.token === token && o.status === 'Confirmed' ? { ...o, status: 'Cancelled' as OrderStatus } : o
    );
    setLiveOrders(nextLive);
    safeSet(KEYS.liveOrders, nextLive);
    setProfileOrders(nextProfile);
    safeSet(KEYS.profileOrders, nextProfile);

    let refunded = 0;
    if (paidWithWallet && refundTotal > 0) {
      refunded = refundTotal;
      const tx: WalletTransaction = {
        id: `tx-ref-${Date.now()}`,
        type: 'refund',
        amount: refundTotal,
        label: `Refund #${token}`,
        date: getTodayISO(),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      const nextWallet: WalletState = {
        balance: Number((wallet.balance + refundTotal).toFixed(2)),
        transactions: [tx, ...wallet.transactions].slice(0, 50),
      };
      setWallet(nextWallet);
      safeSet(KEYS.wallet, nextWallet);
    }

    const nextStats: AdminStats = {
      ...adminStats,
      orders: Math.max(0, adminStats.orders - 1),
      revenueIssued: Math.max(0, Number((adminStats.revenueIssued - refundTotal).toFixed(2))),
      savingsIssued: Math.max(0, Number((adminStats.savingsIssued - savedTotal).toFixed(2))),
    };
    setAdminStats(nextStats);
    safeSet(KEYS.adminStats, nextStats);
    broadcastSync({ type: 'orders_updated', token, status: 'Cancelled' });

    void cancelKitchenOrdersCloud(activeToCancel);
    void cancelOrderOnServer(token);

    if (isCloudReady) {
      void cancelOrderTokenCloud(activeToCancel).catch((err) => {
        reportCloudWriteError(err, 'cancelling order in cloud');
      });
    }

    return { ok: true, refunded };
  };

  const handleImportBackup = (rawJson: string) => {
    const result = importCampusBiteBackupJson(rawJson);
    if (result.ok) {
      reloadFromStorage();
      broadcastSync({ type: 'backup_restored' });
    }
    return result;
  };

  const handleUpdateOrderStatus = (index: number, status: OrderStatus) => {
    const target = liveOrders[index];
    if (!target) return;

    const nextOrders = liveOrders.map((o, i) => (i === index ? { ...o, status } : o));
    setLiveOrders(nextOrders);
    safeSet(KEYS.liveOrders, nextOrders);

    const nextProfile = profileOrders.map((o) =>
      o.id === target.id && (o.token || '') === (target.token || '') ? { ...o, status } : o
    );
    if (nextProfile.some((o, i) => o.status !== profileOrders[i]?.status)) {
      setProfileOrders(nextProfile);
      safeSet(KEYS.profileOrders, nextProfile);
    }
    broadcastSync({ type: 'orders_updated', status, itemId: target.id, token: target.token });

    void updateKitchenOrderStatusCloud(target.token, target.id, status);
    void updateOrderStatusOnServer(target.token, target.id, status).then((res) => {
      if (res.unauthorized) {
        clearStoredAdminToken();
        setAdminUnlocked(false);
        setCloudNotice('Admin session expired. Please enter the admin passcode again.');
      }
    });

    if (isCloudAdmin) {
      void updateOrderStatusCloud(target.token, target.id, status).catch((err) => {
        reportCloudWriteError(err, 'updating order status');
      });
    }
  };

  const handleDismissOrder = (index: number) => {
    const target = liveOrders[index];
    if (target) {
      const dropKey = `${target.token}__${target.id}`;
      dismissedKeysRef.current.add(dropKey);
      serverOrdersRef.current = serverOrdersRef.current.filter(
        (o) => `${o.token}__${o.id}` !== dropKey
      );
      cloudOrdersRef.current = cloudOrdersRef.current.filter(
        (o) => `${o.token}__${o.id}` !== dropKey
      );
      kitchenOrdersRef.current = kitchenOrdersRef.current.filter(
        (o) => `${o.token}__${o.id}` !== dropKey
      );
      void dismissKitchenOrderCloud(target.token, target.id);
    }
    const nextOrders = liveOrders.filter((_, i) => i !== index);
    setLiveOrders(nextOrders);
    safeSet(KEYS.liveOrders, nextOrders);
    broadcastSync({ type: 'orders_updated' });

    if (target) {
      void deleteOrderOnServer(target.token, target.id).then((res) => {
        if (res.unauthorized) {
          clearStoredAdminToken();
          setCloudNotice('Admin session expired for server sync. Re-unlock Admin to resume.');
        }
      });
    }

    if (target && isCloudAdmin) {
      void deleteOrderCloud(target.token, target.id).catch((err) => {
        reportCloudWriteError(err, 'removing order from cloud');
      });
    }
  };

  const handleUnlockAdmin = async (
    passcode?: string
  ): Promise<{ ok: boolean; error?: string }> => {
    if (passcode) {
      const authRes = await unlockAdminOnServer(passcode);
      if (!authRes.ok) {
        if (!authRes.networkError) return authRes;
        if (passcode !== '1234') return { ok: false, error: 'Incorrect admin passcode.' };
      }
    }
    setAdminUnlocked(true);
    try {
      sessionStorage.setItem(KEYS.adminUnlocked, 'true');
      localStorage.setItem(KEYS.adminUnlocked, 'true');
    } catch {
      // Ignore
    }
    setRoute('admin');
    window.scrollTo({ top: 0 });
    void pullServerState();
    return { ok: true };
  };

  const handleLockAdmin = () => {
    setAdminUnlocked(false);
    void logoutAdminOnServer();
    try {
      sessionStorage.removeItem(KEYS.adminUnlocked);
      localStorage.removeItem(KEYS.adminUnlocked);
    } catch {
      // Ignore
    }
  };

  const handleUpdateDiscountRules = (nextRules: DiscountRules) => {
    setDiscountRules(nextRules);
    safeSet(KEYS.discountRules, nextRules);
    broadcastSync({ type: 'rules_updated' });
    void pushRulesToServer(nextRules);

    if (isCloudAdmin) {
      void saveDiscountRulesCloud(nextRules).catch((err) => {
        reportCloudWriteError(err, 'saving discount rules');
      });
    }
  };

  const handleAddMenuItem = (item: MenuItem) => {
    const nextCatalog = [item, ...catalog];
    setCatalog(nextCatalog);
    safeSet(KEYS.catalog, nextCatalog);
    broadcastSync({ type: 'catalog_updated' });
    void pushCatalogToServer(nextCatalog);

    if (isCloudAdmin) {
      void upsertMenuItemCloud(item).catch((err) => {
        reportCloudWriteError(err, 'adding menu item');
      });
    }
  };

  const handleToggleItemStock = (id: string) => {
    const target = catalog.find((item) => item.id === id);
    if (!target) return;
    const nextStock = target.stock > 0 ? 0 : 12;
    const updatedItem: MenuItem = { ...target, stock: nextStock };
    const nextCatalog = catalog.map((item) => (item.id === id ? updatedItem : item));
    setCatalog(nextCatalog);
    safeSet(KEYS.catalog, nextCatalog);
    broadcastSync({ type: 'catalog_updated' });
    void pushCatalogToServer(nextCatalog);

    if (isCloudAdmin) {
      const writeOp =
        cloudSeeded === true
          ? updateMenuItemStockCloud(id, nextStock)
          : upsertMenuItemCloud(updatedItem);
      void writeOp.catch((err) => {
        reportCloudWriteError(err, 'updating stock');
      });
    }
  };

  const handleAddOfflineOrder = (entry: OfflineOrder) => {
    const next = [entry, ...offlineOrders];
    setOfflineOrders(next);
    safeSet(KEYS.offlineOrders, next);
    broadcastSync({ type: 'offline_logbook_updated' });
    void pushOfflineOrderToServer(entry);

    if (isCloudAdmin) {
      void addOfflineOrderCloud(entry).catch((err) => {
        reportCloudWriteError(err, 'saving offline logbook entry');
      });
    }
  };

  const handleDeleteOfflineOrder = (id: string) => {
    const next = offlineOrders.filter((o) => o.id !== id);
    setOfflineOrders(next);
    safeSet(KEYS.offlineOrders, next);
    broadcastSync({ type: 'offline_logbook_updated' });
    void deleteOfflineOrderOnServer(id);

    if (isCloudAdmin) {
      void deleteOfflineOrderCloud(id).catch((err) => {
        reportCloudWriteError(err, 'deleting offline logbook entry');
      });
    }
  };

  const handleSaveCalendarEvent = (event: CalendarDayEvent) => {
    const next = { ...calendarEvents, [event.date]: event };
    setCalendarEvents(next);
    safeSet(KEYS.calendarEvents, next);
    broadcastSync({ type: 'calendar_updated' });
    void pushCalendarToServer(next);

    if (isCloudAdmin) {
      void saveCalendarEventCloud(event).catch((err) => {
        reportCloudWriteError(err, 'saving calendar event');
      });
    }
  };

  const handleRemoveCalendarEvent = (date: string) => {
    const next = { ...calendarEvents };
    delete next[date];
    setCalendarEvents(next);
    safeSet(KEYS.calendarEvents, next);
    broadcastSync({ type: 'calendar_updated' });
    void pushCalendarToServer(next);

    if (isCloudAdmin) {
      void deleteCalendarEventCloud(date).catch((err) => {
        reportCloudWriteError(err, 'removing calendar event');
      });
    }
  };

  const handleSelectWeatherCity = (city: CampusCity) => {
    setWeatherCity(city);
    safeSet(KEYS.weatherCity, city);
    broadcastSync({ type: 'weather_city_updated' });
    void pushWeatherCityToServer(city);

    if (isCloudAdmin) {
      void saveWeatherCityCloud(city).catch((err) => {
        reportCloudWriteError(err, 'saving weather city');
      });
    }
  };

  const handleUpdateMenuItem = (updated: MenuItem) => {
    const nextCatalog = catalog.map((item) => (item.id === updated.id ? updated : item));
    setCatalog(nextCatalog);
    safeSet(KEYS.catalog, nextCatalog);
    broadcastSync({ type: 'catalog_updated' });
    void pushCatalogToServer(nextCatalog);

    if (isCloudAdmin) {
      void upsertMenuItemCloud(updated).catch((err) => {
        reportCloudWriteError(err, 'saving menu edit');
      });
    }
  };

  const handleSaveSpecialOffer = (offer: SpecialDayOffer) => {
    const next = [offer, ...specialOffers.filter((o) => o.id !== offer.id)];
    setSpecialOffers(next);
    safeSet(KEYS.specialOffers, next);
    broadcastSync({ type: 'offers_updated' });
    void pushOffersToServer(next);

    if (isCloudAdmin) {
      void saveSpecialOfferCloud(offer).catch((err) => {
        reportCloudWriteError(err, 'saving special offer');
      });
    }
  };

  const handleDeleteSpecialOffer = (id: string) => {
    const next = specialOffers.filter((o) => o.id !== id);
    setSpecialOffers(next);
    safeSet(KEYS.specialOffers, next);
    broadcastSync({ type: 'offers_updated' });
    void pushOffersToServer(next);

    if (isCloudAdmin) {
      void deleteSpecialOfferCloud(id).catch((err) => {
        reportCloudWriteError(err, 'deleting special offer');
      });
    }
  };

  const cloudSyncState = {
    connected: isCloudReady,
    isAdmin: isCloudAdmin,
    email: fbUser?.email || null,
    busy: fbAuthBusy,
    catalogSeeded: cloudSeeded,
    seeding: cloudSeeding,
    notice: cloudNotice,
    onSignInGoogle: () => void handleGoogleSignIn(route === 'login'),
    onSignOutGoogle: () => void handleGoogleSignOut(),
    onPublishCatalog: () => void handlePublishCatalogToCloud(),
    onClearNotice: () => setCloudNotice(null),
  };

  if (route === 'welcome') {
    return (
      <WelcomeScreen
        lang={lang}
        onGetStarted={() => {
          setRoute('login');
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (route === 'login') {
    return (
      <LoginScreen
        lang={lang}
        discountRules={discountRules}
        onLogin={handleLogin}
        onGoogleSignIn={() => void handleGoogleSignIn(true)}
        googleBusy={fbAuthBusy}
        cloudEmail={fbUser?.email || null}
        cloudNotice={cloudNotice}
        onOpenAdmin={() => {
          setRoute('admin');
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (route === 'profile') {
    return (
      <ProfileScreen
        lang={lang}
        session={session}
        avatar={avatar}
        liveOrders={liveOrders}
        profileOrders={profileOrders}
        adminStats={adminStats}
        discountRules={discountRules}
        catalog={catalog}
        wallet={wallet}
        favorites={favorites}
        cloudSync={cloudSyncState}
        onTopUpWallet={handleTopUpWallet}
        onToggleFavorite={handleToggleFavorite}
        onReorderItems={handleReorderItems}
        onAddDishToCart={(id) => handleUpdateQty(id, 1)}
        onImportBackup={handleImportBackup}
        onSetLanguage={handleSetLanguage}
        onSetAvatar={handleSetAvatar}
        onOpenMenu={() => {
          setMenuTab('menu');
          setRoute('menu');
          window.scrollTo({ top: 0 });
        }}
        onOpenOrders={() => {
          setMenuTab('orders');
          setRoute('menu');
          window.scrollTo({ top: 0 });
        }}
        onSignOut={() => {
          setRoute('login');
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  if (route === 'admin') {
    return (
      <AdminScreen
        lang={lang}
        unlocked={adminUnlocked}
        stats={adminStats}
        liveOrders={liveOrders}
        profileOrders={profileOrders}
        catalog={catalog}
        discountRules={discountRules}
        offlineOrders={offlineOrders}
        calendarEvents={calendarEvents}
        weatherCity={weatherCity}
        specialOffers={specialOffers}
        cloudSync={cloudSyncState}
        onUnlock={handleUnlockAdmin}
        onLock={handleLockAdmin}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        onDismissOrder={handleDismissOrder}
        onRefresh={() => {
          reloadFromStorage();
          void pullServerState();
        }}
        onUpdateDiscountRules={handleUpdateDiscountRules}
        onAddMenuItem={handleAddMenuItem}
        onUpdateMenuItem={handleUpdateMenuItem}
        onToggleItemStock={handleToggleItemStock}
        onSaveSpecialOffer={handleSaveSpecialOffer}
        onDeleteSpecialOffer={handleDeleteSpecialOffer}
        onAddOfflineOrder={handleAddOfflineOrder}
        onDeleteOfflineOrder={handleDeleteOfflineOrder}
        onSaveCalendarEvent={handleSaveCalendarEvent}
        onRemoveCalendarEvent={handleRemoveCalendarEvent}
        onSelectWeatherCity={handleSelectWeatherCity}
        onOpenMenu={() => {
          setMenuTab('menu');
          setRoute('menu');
          window.scrollTo({ top: 0 });
        }}
        onOpenMain={() => {
          setRoute('welcome');
          window.scrollTo({ top: 0 });
        }}
        onOpenLogin={() => {
          setRoute('login');
          window.scrollTo({ top: 0 });
        }}
      />
    );
  }

  return (
    <MenuScreen
      lang={lang}
      session={session}
      catalog={catalog}
      cart={cart}
      liveOrders={liveOrders}
      profileOrders={profileOrders}
      discountRules={discountRules}
      specialOffers={specialOffers}
      wallet={wallet}
      favorites={favorites}
      activeTab={menuTab}
      onTabChange={setMenuTab}
      onUpdateQty={handleUpdateQty}
      onToggleFavorite={handleToggleFavorite}
      onTopUpWallet={handleTopUpWallet}
      onReorderItems={handleReorderItems}
      onCancelOrderToken={handleCancelOrderToken}
      onConfirmPayment={handleConfirmPayment}
      onOpenProfile={() => {
        setRoute('profile');
        window.scrollTo({ top: 0 });
      }}
      onSignOut={() => {
        setRoute('login');
        window.scrollTo({ top: 0 });
      }}
      onUnlockAdmin={handleUnlockAdmin}
    />
  );
}
