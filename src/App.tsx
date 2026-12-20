import { useCallback, useEffect, useState } from 'react';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MenuScreen } from './screens/MenuScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { AdminScreen } from './screens/AdminScreen';
import {
  KEYS,
  broadcastSync,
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

    // Prepend newly confirmed orders so earlier paid orders stay intact for per-item tracking
    const existingConfirmedLive = liveOrders.filter((o) => o.status !== 'In Order');
    const nextLiveOrders = [...confirmedItems, ...existingConfirmedLive];
    setLiveOrders(nextLiveOrders);
    safeSet(KEYS.liveOrders, nextLiveOrders);

    const existingProfile = profileOrders.filter((o) => o.status !== 'In Order');
    const nextProfileOrders = [...confirmedItems, ...existingProfile];
    setProfileOrders(nextProfileOrders);
    safeSet(KEYS.profileOrders, nextProfileOrders);

    // Reset the cart so returning to the Menu page starts completely fresh with all quantities at 0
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
  };

  const handleDismissOrder = (index: number) => {
    const nextOrders = liveOrders.filter((_, i) => i !== index);
    setLiveOrders(nextOrders);
    safeSet(KEYS.liveOrders, nextOrders);
    broadcastSync({ type: 'orders_updated' });
  };

  const handleUnlockAdmin = () => {
    setAdminUnlocked(true);
    try {
      sessionStorage.setItem(KEYS.adminUnlocked, 'true');
      localStorage.setItem(KEYS.adminUnlocked, 'true');
    } catch {
      // Ignore
    }
    setRoute('admin');
    window.scrollTo({ top: 0 });
  };

  const handleLockAdmin = () => {
    setAdminUnlocked(false);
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
  };

  const handleAddMenuItem = (item: MenuItem) => {
    const nextCatalog = [item, ...catalog];
    setCatalog(nextCatalog);
    safeSet(KEYS.catalog, nextCatalog);
    broadcastSync({ type: 'catalog_updated' });
  };

  const handleToggleItemStock = (id: string) => {
    const nextCatalog = catalog.map((item) =>
      item.id === id ? { ...item, stock: item.stock > 0 ? 0 : 12 } : item
    );
    setCatalog(nextCatalog);
    safeSet(KEYS.catalog, nextCatalog);
    broadcastSync({ type: 'catalog_updated' });
  };

  const handleAddOfflineOrder = (entry: OfflineOrder) => {
    const next = [entry, ...offlineOrders];
    setOfflineOrders(next);
    safeSet(KEYS.offlineOrders, next);
    broadcastSync({ type: 'offline_logbook_updated' });
  };

  const handleDeleteOfflineOrder = (id: string) => {
    const next = offlineOrders.filter((o) => o.id !== id);
    setOfflineOrders(next);
    safeSet(KEYS.offlineOrders, next);
    broadcastSync({ type: 'offline_logbook_updated' });
  };

  const handleSaveCalendarEvent = (event: CalendarDayEvent) => {
    const next = { ...calendarEvents, [event.date]: event };
    setCalendarEvents(next);
    safeSet(KEYS.calendarEvents, next);
    broadcastSync({ type: 'calendar_updated' });
  };

  const handleRemoveCalendarEvent = (date: string) => {
    const next = { ...calendarEvents };
    delete next[date];
    setCalendarEvents(next);
    safeSet(KEYS.calendarEvents, next);
    broadcastSync({ type: 'calendar_updated' });
  };

  const handleSelectWeatherCity = (city: CampusCity) => {
    setWeatherCity(city);
    safeSet(KEYS.weatherCity, city);
    broadcastSync({ type: 'weather_city_updated' });
  };

  const handleUpdateMenuItem = (updated: MenuItem) => {
    const nextCatalog = catalog.map((item) => (item.id === updated.id ? updated : item));
    setCatalog(nextCatalog);
    safeSet(KEYS.catalog, nextCatalog);
    broadcastSync({ type: 'catalog_updated' });
  };

  const handleSaveSpecialOffer = (offer: SpecialDayOffer) => {
    const next = [offer, ...specialOffers.filter((o) => o.id !== offer.id)];
    setSpecialOffers(next);
    safeSet(KEYS.specialOffers, next);
    broadcastSync({ type: 'offers_updated' });
  };

  const handleDeleteSpecialOffer = (id: string) => {
    const next = specialOffers.filter((o) => o.id !== id);
    setSpecialOffers(next);
    safeSet(KEYS.specialOffers, next);
    broadcastSync({ type: 'offers_updated' });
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
        onUnlock={handleUnlockAdmin}
        onLock={handleLockAdmin}
        onUpdateOrderStatus={handleUpdateOrderStatus}
        onDismissOrder={handleDismissOrder}
        onRefresh={reloadFromStorage}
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
