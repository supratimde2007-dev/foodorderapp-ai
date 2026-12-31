import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { SmartLogbookView } from '../components/admin/SmartLogbookView';
import { AdminCalendarView } from '../components/admin/AdminCalendarView';
import { SmartToolView } from '../components/admin/SmartToolView';
import { EditMenuView } from '../components/admin/EditMenuView';
import { IMG_GRAIN_BOWL, IMG_LATTE_CROISSANT, IMG_RAMEN, IMG_TACOS } from '../data/catalog';
import { tr } from '../data/i18n';
import { fetchOpenMeteoForecast } from '../utils/forecast';
import { formatINR, getTodayISO } from '../utils/storage';
import type {
  AdminStats,
  CalendarDayEvent,
  CampusCity,
  Category,
  DailyWeather,
  DiscountRules,
  Language,
  LiveOrder,
  CloudSyncState,
  MenuItem,
  OfflineOrder,
  OrderStatus,
  SpecialDayOffer,
} from '../types';

interface AdminScreenProps {
  lang: Language;
  unlocked: boolean;
  stats: AdminStats;
  liveOrders: LiveOrder[];
  profileOrders: LiveOrder[];
  catalog: MenuItem[];
  discountRules: DiscountRules;
  offlineOrders: OfflineOrder[];
  calendarEvents: Record<string, CalendarDayEvent>;
  weatherCity: CampusCity;
  specialOffers: SpecialDayOffer[];
  cloudSync?: CloudSyncState;
  onUnlock: (passcode?: string) => Promise<{ ok: boolean; error?: string }> | void;
  onLock: () => void;
  onUpdateOrderStatus: (index: number, status: OrderStatus) => void;
  onDismissOrder: (index: number) => void;
  onRefresh: () => void;
  onUpdateDiscountRules: (next: DiscountRules) => void;
  onAddMenuItem: (item: MenuItem) => void;
  onUpdateMenuItem: (item: MenuItem) => void;
  onToggleItemStock: (id: string) => void;
  onSaveSpecialOffer: (offer: SpecialDayOffer) => void;
  onDeleteSpecialOffer: (id: string) => void;
  onAddOfflineOrder: (entry: OfflineOrder) => void;
  onDeleteOfflineOrder: (id: string) => void;
  onSaveCalendarEvent: (event: CalendarDayEvent) => void;
  onRemoveCalendarEvent: (date: string) => void;
  onSelectWeatherCity: (city: CampusCity) => void;
  onOpenMenu: () => void;
  onOpenMain: () => void;
  onOpenLogin: () => void;
}

type AdminSection =
  | 'overview'
  | 'discounts'
  | 'menu'
  | 'edit_menu'
  | 'orders'
  | 'logbook'
  | 'calendar'
  | 'smart_tool';
type OrderFilter = 'all' | 'new' | 'completed';

const CATEGORY_IMG: Record<Category, string> = {
  thali: IMG_GRAIN_BOWL,
  truck: IMG_TACOS,
  bowl: IMG_RAMEN,
  coffee: IMG_LATTE_CROISSANT,
};

const ADMIN_HERO_BANNER = '/src/assets/images/hero_thali_spread_1797702833543.jpg';

function GoldCornerFiligree({ tone = 'gold' }: { tone?: 'gold' | 'bright' }) {
  const stroke = tone === 'bright' ? '#E9C67A' : '#B8862D';
  const cls = 'pointer-events-none absolute w-5 h-5';
  return (
    <div aria-hidden="true" className="pointer-events-none">
      <svg viewBox="0 0 24 24" fill="none" className={`${cls} top-2.5 left-2.5 opacity-65`}>
        <path d="M2 14V4a2 2 0 0 1 2-2h10" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
        <circle cx="5" cy="5" r="1.1" fill={stroke} />
      </svg>
      <svg viewBox="0 0 24 24" fill="none" className={`${cls} top-2.5 right-2.5 opacity-65`}>
        <path d="M22 14V4a2 2 0 0 0-2-2H10" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
        <circle cx="19" cy="5" r="1.1" fill={stroke} />
      </svg>
      <svg viewBox="0 0 24 24" fill="none" className={`${cls} bottom-2.5 left-2.5 opacity-65`}>
        <path d="M2 10v10a2 2 0 0 0 2 2h10" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
        <circle cx="5" cy="19" r="1.1" fill={stroke} />
      </svg>
      <svg viewBox="0 0 24 24" fill="none" className={`${cls} bottom-2.5 right-2.5 opacity-65`}>
        <path d="M22 10v10a2 2 0 0 1-2 2H10" stroke={stroke} strokeWidth="1.25" strokeLinecap="round" />
        <circle cx="19" cy="19" r="1.1" fill={stroke} />
      </svg>
    </div>
  );
}

function OrnamentalGoldDivider() {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 my-1">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#C99B45]/55 to-[#C99B45]/75" />
      <svg viewBox="0 0 28 12" fill="none" className="w-7 h-3 text-[#B8862D] shrink-0">
        <path d="M14 1L19 6L14 11L9 6L14 1Z" stroke="currentColor" strokeWidth="1.1" fill="#F7ECDA" />
        <circle cx="3.5" cy="6" r="1.2" fill="currentColor" />
        <circle cx="24.5" cy="6" r="1.2" fill="currentColor" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#C99B45]/55 to-[#C99B45]/75" />
    </div>
  );
}

export function AdminScreen({
  lang,
  unlocked,
  stats,
  liveOrders,
  profileOrders,
  catalog,
  discountRules,
  offlineOrders,
  calendarEvents,
  weatherCity,
  specialOffers,
  cloudSync,
  onUnlock,
  onLock,
  onUpdateOrderStatus,
  onDismissOrder,
  onRefresh,
  onUpdateDiscountRules,
  onAddMenuItem,
  onUpdateMenuItem,
  onToggleItemStock,
  onSaveSpecialOffer,
  onDeleteSpecialOffer,
  onAddOfflineOrder,
  onDeleteOfflineOrder,
  onSaveCalendarEvent,
  onRemoveCalendarEvent,
  onSelectWeatherCity,
  onOpenMenu,
  onOpenMain,
  onOpenLogin,
}: AdminScreenProps) {
  const [password, setPassword] = useState('');
  const [passError, setPassError] = useState(false);
  const [activeNav, setActiveNav] = useState<AdminSection>('overview');
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('all');
  const [smartToolDate, setSmartToolDate] = useState<string>(getTodayISO());

  // Live Open-Meteo 16-day forecast shared by Calendar & Smart Tool
  const [forecastMap, setForecastMap] = useState<Record<string, DailyWeather>>({});
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  const loadForecast = useCallback(async (cityToLoad: CampusCity) => {
    setForecastLoading(true);
    setForecastError(null);
    try {
      const data = await fetchOpenMeteoForecast(cityToLoad);
      setForecastMap(data);
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Network error');
    } finally {
      setForecastLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!unlocked) return;
    void loadForecast(weatherCity);
  }, [unlocked, weatherCity, loadForecast]);

  // Interactive modals for Edit Rate & Add Menu Item
  const [editingRule, setEditingRule] = useState<'student' | 'faculty' | null>(null);
  const [ruleRateInput, setRuleRateInput] = useState('15');
  const [ruleActiveInput, setRuleActiveInput] = useState(true);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKitchen, setNewKitchen] = useState('Union Kitchen');
  const [newCategory, setNewCategory] = useState<Category>('thali');
  const [newPrice, setNewPrice] = useState('160');
  const [newPrep, setNewPrep] = useState('8m');
  const [newStock, setNewStock] = useState('12');

  const t = (s: string) => tr(lang, s);

  const featuredItems = useMemo(() => {
    const featured = catalog.filter((item) => item.featured);
    return featured.length > 0 ? featured : catalog.slice(0, 4);
  }, [catalog]);

  const { filteredOrders, orderCounts } = useMemo(() => {
    const indexed = liveOrders.map((order, originalIndex) => ({
      order,
      originalIndex,
      status: order.status || ('In Order' as OrderStatus),
    }));
    const newOrders = indexed.filter(
      ({ status }) => status === 'Confirmed' || status === 'Preparing' || status === 'In Order'
    );
    const completedOrders = indexed.filter(
      ({ status }) => status === 'Prepared' || status === 'Ready'
    );
    const nextFiltered =
      orderFilter === 'new'
        ? newOrders
        : orderFilter === 'completed'
          ? completedOrders
          : indexed;

    return {
      filteredOrders: nextFiltered,
      orderCounts: {
        all: indexed.length,
        new: newOrders.length,
        completed: completedOrders.length,
      },
    };
  }, [liveOrders, orderFilter]);

  const handleUnlockSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = password.trim();
    if (!cleaned) {
      setPassError(true);
      return;
    }
    const res = await onUnlock(cleaned);
    if (res && !res.ok) {
      setPassError(true);
      return;
    }
    setPassError(false);
    setPassword('');
  };

  const scrollToSection = (section: AdminSection) => {
    setActiveNav(section);
    if (
      section === 'logbook' ||
      section === 'calendar' ||
      section === 'smart_tool' ||
      section === 'edit_menu'
    ) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (section === 'overview') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    // Wait a tick if switching back from a dedicated sub-view
    window.setTimeout(() => {
      const el = document.getElementById(`admin-${section}`);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const openSmartToolForDate = (date: string) => {
    setSmartToolDate(date);
    setActiveNav('smart_tool');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditRule = (role: 'student' | 'faculty') => {
    setEditingRule(role);
    setRuleRateInput(
      String(role === 'student' ? discountRules.studentRate : discountRules.facultyRate)
    );
    setRuleActiveInput(
      role === 'student' ? discountRules.studentActive : discountRules.facultyActive
    );
  };

  const handleSaveRule = (e: FormEvent) => {
    e.preventDefault();
    if (!editingRule) return;
    const rate = Math.max(0, Math.min(80, Math.round(Number(ruleRateInput) || 0)));
    if (editingRule === 'student') {
      onUpdateDiscountRules({ ...discountRules, studentRate: rate, studentActive: ruleActiveInput });
    } else {
      onUpdateDiscountRules({ ...discountRules, facultyRate: rate, facultyActive: ruleActiveInput });
    }
    setEditingRule(null);
  };

  const handleAddItemSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) return;
    const price = Math.max(10, Number(newPrice) || 100);
    const stock = Math.max(0, Math.round(Number(newStock) || 10));
    const slug = `${trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    onAddMenuItem({
      id: slug,
      name: trimmedName,
      kitchen: newKitchen.trim() || 'Union Kitchen',
      category: newCategory,
      price,
      prep: newPrep.trim() || '8m',
      stock,
      img: CATEGORY_IMG[newCategory],
      featured: true,
    });
    setNewName('');
    setNewPrice('160');
    setNewPrep('8m');
    setNewStock('12');
    setAddModalOpen(false);
  };

  if (!unlocked) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center px-page-margin py-gutter-xl admin-parchment-pattern">
        <section className="relative w-full max-w-md rounded-[22px] admin-gold-frame overflow-hidden">
          <div
            aria-hidden="true"
            className="h-1.5 w-full bg-gradient-to-r from-[#973311] via-[#D9AD56] to-[#1F5E5B]"
          />
          <GoldCornerFiligree />
          <div className="relative z-10 p-8 sm:p-9 flex flex-col gap-6">
            <div className="flex flex-col items-center text-center gap-3">
              <span className="inline-flex items-center justify-center w-14 h-14 rounded-full admin-medallion-gold shrink-0">
                <Icon name="lock" filled className="text-[26px]" />
              </span>
              <div className="flex flex-col gap-1">
                <span className="text-[12px] font-semibold tracking-[0.04em] text-bistro-gold">
                  Oakridge University Dining
                </span>
                <h1 className="font-headline text-[26px] font-semibold text-light-on-surface leading-tight">
                  {t('Admin Access Locked')}
                </h1>
                <p className="text-body-sm text-light-on-surface-variant max-w-xs mx-auto">
                  {t('Enter the admin password to open Dining Operations.')}
                </p>
              </div>
            </div>

            <div className="bistro-gold-divider" />

            <form onSubmit={handleUnlockSubmit} className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-label-md text-light-on-surface">{t('Admin password')}</span>
                <div className="relative flex items-center">
                  <Icon
                    name="key"
                    className="absolute left-3.5 text-title-md text-bistro-gold pointer-events-none"
                  />
                  <input
                    type="password"
                    required
                    autoFocus
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passError) setPassError(false);
                    }}
                    placeholder="Enter admin password"
                    className="w-full rounded-xl bg-light-surface border border-bistro-gold-border/85 pl-10 pr-4 py-3 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-bistro-gold focus:ring-2 focus:ring-bistro-gold/25"
                  />
                </div>
                {passError && (
                  <span className="text-body-sm text-light-error">
                    {t('Incorrect password. Only authorized admin can access this page.')}
                  </span>
                )}
              </label>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-light-primary text-light-on-primary border border-bistro-gold-bright/50 font-label hover:bg-light-primary-container transition-colors duration-state-change cursor-pointer shadow-[0_8px_20px_rgba(151,51,17,0.22)]"
              >
                <Icon name="lock_open" className="text-title-md text-[#F7ECDA]" />
                <span className="text-label-lg">{t('Unlock Admin')}</span>
              </button>

              <button
                type="button"
                onClick={onOpenLogin}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-bistro-parchment/75 border border-bistro-gold-border/80 text-light-on-surface hover:border-bistro-gold text-label-md transition-colors duration-state-change cursor-pointer"
              >
                <Icon name="arrow_back" className="text-body-md text-light-primary" />
                <span>{t('Back to Student Login')}</span>
              </button>

              {cloudSync && (
                <div className="pt-2 border-t border-bistro-gold-border/50 flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={cloudSync.busy}
                    onClick={cloudSync.connected ? cloudSync.onSignOutGoogle : cloudSync.onSignInGoogle}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-bistro-espresso text-[#FAF6F0] border border-bistro-gold/55 hover:bg-bistro-walnut text-[13px] font-semibold disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Icon name={cloudSync.connected ? 'cloud_done' : 'cloud_sync'} className="text-[17px] text-[#D9AD56]" />
                    <span>
                      {cloudSync.busy
                        ? 'Connecting...'
                        : cloudSync.connected
                          ? `Synced: ${cloudSync.email}`
                          : 'Sign in with Google for Live Sync'}
                    </span>
                  </button>
                  {cloudSync.notice && (
                    <p role="status" className="text-center text-[12px] text-light-on-surface-variant">
                      {cloudSync.notice}
                    </p>
                  )}
                </div>
              )}
            </form>
          </div>
        </section>
      </div>
    );
  }

  const studentRatePct = discountRules.studentActive ? discountRules.studentRate : 0;
  const facultyRatePct = discountRules.facultyActive ? discountRules.facultyRate : 0;
  const formattedToday = new Intl.DateTimeFormat(
    lang === 'hi' ? 'hi-IN' : lang === 'bn' ? 'bn-IN' : 'en-IN',
    { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
  ).format(new Date());

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row admin-parchment-pattern">
      {/* Left Espresso Admin Sidebar with Warm Gold Active Glow */}
      <aside className="lg:sticky lg:top-0 lg:h-screen lg:w-[268px] shrink-0 admin-espresso-sidebar text-[#FAF6F0] flex flex-col justify-between p-5 lg:p-6 gap-5 overflow-y-auto">
        <div className="flex flex-col gap-6">
          <div className="flex items-center gap-3 pb-4 border-b border-[#D9AD56]/25">
            <span className="inline-flex items-center justify-center w-11 h-11 rounded-full admin-medallion-gold shrink-0">
              <Icon name="restaurant" filled className="text-[22px]" />
            </span>
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-[20px] font-semibold text-[#FAF6F0] leading-tight truncate">
                {t('Campus Bite')}
              </span>
              <span className="text-[12px] font-medium text-[#D9AD56] truncate">
                {t('Dining Admin')}
              </span>
            </div>
          </div>

          <nav aria-label="Admin navigation" className="flex flex-row lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0">
            {(
              [
                { id: 'overview', icon: 'dashboard', label: 'Overview' },
                { id: 'orders', icon: 'receipt_long', label: 'Live Orders' },
                { id: 'logbook', icon: 'menu_book', label: 'Smart Logbook' },
                { id: 'calendar', icon: 'calendar_month', label: 'Calendar' },
                { id: 'smart_tool', icon: 'auto_graph', label: 'Smart Tool' },
                { id: 'edit_menu', icon: 'edit_note', label: 'Edit Menu' },
                { id: 'discounts', icon: 'percent', label: 'Discount Rules' },
                { id: 'menu', icon: 'restaurant_menu', label: 'Campus Menus' },
              ] as const
            ).map((item) => {
              const isActive = activeNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => scrollToSection(item.id)}
                  className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer border ${
                    isActive
                      ? 'admin-nav-active-glow text-[#FAF6F0]'
                      : 'border-transparent text-[#F3E6D3]/78 hover:bg-white/8 hover:text-[#FAF6F0]'
                  }`}
                >
                  <Icon
                    name={item.icon}
                    filled={isActive}
                    className={`text-[19px] shrink-0 ${isActive ? 'text-[#D9AD56]' : 'text-[#D9AD56]/70'}`}
                  />
                  <span className="text-[14px] font-semibold">{t(item.label)}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-[#D9AD56]/25 flex flex-row lg:flex-col gap-2 flex-wrap">
          {cloudSync && (
            <div className="w-full flex flex-col gap-2 pb-2 mb-1 border-b border-[#D9AD56]/20">
              <button
                type="button"
                disabled={cloudSync.busy}
                onClick={cloudSync.connected ? cloudSync.onSignOutGoogle : cloudSync.onSignInGoogle}
                className="w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#D9AD56]/18 border border-[#D9AD56]/55 text-[#FAF6F0] hover:bg-[#D9AD56]/28 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Icon
                  name={cloudSync.connected ? 'cloud_done' : 'cloud_sync'}
                  className="text-[18px] text-[#E9C67A] shrink-0"
                />
                <span className="text-[12.5px] font-semibold truncate">
                  {cloudSync.busy
                    ? 'Connecting...'
                    : cloudSync.connected
                      ? cloudSync.isAdmin
                        ? 'Admin Sync Live'
                        : 'Sign out Google'
                      : 'Connect Google Sync'}
                </span>
              </button>
              {cloudSync.connected && cloudSync.isAdmin && cloudSync.catalogSeeded === false && (
                <button
                  type="button"
                  disabled={cloudSync.seeding}
                  onClick={cloudSync.onPublishCatalog}
                  className="w-full flex items-center gap-2.5 px-4 py-2 rounded-xl bg-light-primary/85 border border-[#D9AD56]/60 text-[#FAF6F0] hover:bg-light-primary transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  <Icon name="cloud_upload" className="text-[17px] text-[#F7ECDA] shrink-0" />
                  <span className="text-[12px] font-semibold truncate">
                    {cloudSync.seeding ? 'Publishing...' : 'Publish Menu to Cloud'}
                  </span>
                </button>
              )}
              {cloudSync.connected && !cloudSync.isAdmin && (
                <p className="text-[11px] leading-snug text-[#F3E6D3]/80 px-1">
                  Sign in with an authorized admin Google account to broadcast admin edits.
                </p>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={onOpenMenu}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white/8 border border-[#D9AD56]/30 text-[#FAF6F0] hover:bg-white/14 hover:border-[#D9AD56]/65 transition-colors duration-state-change whitespace-nowrap cursor-pointer"
          >
            <Icon name="restaurant_menu" className="text-[18px] text-[#D9AD56]" />
            <span className="text-[13px] font-semibold">{t('Back to Menu')}</span>
          </button>
          <button
            type="button"
            onClick={onOpenMain}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-white/8 border border-[#D9AD56]/30 text-[#FAF6F0] hover:bg-white/14 hover:border-[#D9AD56]/65 transition-colors duration-state-change whitespace-nowrap cursor-pointer"
          >
            <Icon name="home" className="text-[18px] text-[#D9AD56]" />
            <span className="text-[13px] font-semibold">{t('Open Main Page')}</span>
          </button>
          <button
            type="button"
            onClick={onLock}
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#93000A]/25 border border-[#FFB4AB]/30 text-[#FFDAD6] hover:bg-[#93000A]/40 hover:border-[#FFB4AB]/60 transition-colors duration-state-change whitespace-nowrap cursor-pointer"
          >
            <Icon name="lock" className="text-[18px]" />
            <span className="text-[13px] font-semibold">{t('Lock Admin')}</span>
          </button>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col gap-7 min-w-0">
        {cloudSync && (!cloudSync.connected || !cloudSync.isAdmin) && (
          <div
            role="status"
            className="rounded-2xl bg-[#2B1B15] text-[#FAF6F0] border border-[#D9AD56]/75 px-5 py-3.5 flex items-center justify-between gap-4 flex-wrap shadow-[0_8px_22px_rgba(35,22,18,0.16)]"
          >
            <div className="flex items-center gap-3 min-w-0">
              <Icon name="cloud_done" className="text-[22px] text-[#E9C67A] shrink-0" />
              <div className="flex flex-col min-w-0">
                <span className="text-[13px] font-semibold text-[#FAF6F0]">
                  {cloudSync.connected
                    ? 'Live orders active · Optional Admin Cloud Sync'
                    : 'Live orders arrive automatically · Optional Menu Sync'}
                </span>
                <span className="text-[12px] text-[#F3E6D3]/80">
                  {cloudSync.connected
                    ? `Signed in as ${cloudSync.email}. Confirmed orders arrive from every phone automatically. Use an admin Google account only to publish menu/price edits to the cloud.`
                    : 'Confirmed orders from any customer email appear here automatically on any mobile. Connect Google Sync only if you also want to publish menu/price edits globally.'}
                </span>
              </div>
            </div>
            <button
              type="button"
              disabled={cloudSync.busy}
              onClick={cloudSync.connected ? cloudSync.onSignOutGoogle : cloudSync.onSignInGoogle}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#D9AD56] text-[#231612] text-[12.5px] font-bold hover:bg-[#E9C67A] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Icon name="login" className="text-[16px]" />
              <span>
                {cloudSync.busy
                  ? 'Connecting...'
                  : cloudSync.connected
                    ? 'Switch Google'
                    : 'Connect Google Sync'}
              </span>
            </button>
          </div>
        )}
        {cloudSync?.notice && (
          <div
            role="status"
            className="rounded-xl bg-bistro-gold-soft/85 border border-bistro-gold-border px-4 py-3 flex items-center justify-between gap-3 text-[13px] text-light-on-surface"
          >
            <span className="break-words">{cloudSync.notice}</span>
            <button
              type="button"
              onClick={cloudSync.onClearNotice}
              aria-label="Dismiss notice"
              className="text-light-on-surface-variant hover:text-light-on-surface cursor-pointer shrink-0"
            >
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
        )}
        {activeNav === 'logbook' ? (
          <SmartLogbookView
            offlineOrders={offlineOrders}
            catalog={catalog}
            discountRules={discountRules}
            onAddOfflineOrder={onAddOfflineOrder}
            onDeleteOfflineOrder={onDeleteOfflineOrder}
            onOpenSmartTool={openSmartToolForDate}
          />
        ) : activeNav === 'calendar' ? (
          <AdminCalendarView
            city={weatherCity}
            forecastMap={forecastMap}
            forecastLoading={forecastLoading}
            forecastError={forecastError}
            customEvents={calendarEvents}
            offlineOrders={offlineOrders}
            liveOrders={liveOrders}
            onSelectCity={onSelectWeatherCity}
            onRefreshForecast={() => void loadForecast(weatherCity)}
            onSaveDayEvent={onSaveCalendarEvent}
            onRemoveDayEvent={onRemoveCalendarEvent}
            onOpenSmartTool={openSmartToolForDate}
          />
        ) : activeNav === 'smart_tool' ? (
          <SmartToolView
            key={smartToolDate}
            initialDate={smartToolDate}
            city={weatherCity}
            offlineOrders={offlineOrders}
            liveOrders={liveOrders}
            profileOrders={profileOrders}
            catalog={catalog}
            customEvents={calendarEvents}
            forecastMap={forecastMap}
            onOpenLogbook={() => scrollToSection('logbook')}
            onOpenCalendar={() => scrollToSection('calendar')}
          />
        ) : activeNav === 'edit_menu' ? (
          <EditMenuView
            catalog={catalog}
            discountRules={discountRules}
            specialOffers={specialOffers}
            onUpdateMenuItem={onUpdateMenuItem}
            onToggleItemStock={onToggleItemStock}
            onSaveSpecialOffer={onSaveSpecialOffer}
            onDeleteSpecialOffer={onDeleteSpecialOffer}
            onOpenAddModal={() => setAddModalOpen(true)}
          />
        ) : (
          <>
            {/* Expressive Bistro Hero Welcome Banner */}
            <header
              className="relative rounded-[22px] overflow-hidden border border-[#D9AD56]/65 text-[#FAF6F0] shadow-[0_18px_40px_rgba(35,22,18,0.16)]"
              style={{
                background: 'linear-gradient(135deg, #231612 0%, #4A2416 58%, #1C120F 100%)',
              }}
            >
              <img
                src={ADMIN_HERO_BANNER}
                alt="Campus Bite kitchen spread"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(96deg, rgba(22,14,11,0.94) 0%, rgba(35,22,18,0.82) 52%, rgba(35,22,18,0.34) 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#973311] via-[#D9AD56] to-[#1F5E5B]"
              />
              <GoldCornerFiligree tone="bright" />

              <div className="relative z-10 p-6 sm:p-8 lg:p-9 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6">
                <div className="flex flex-col gap-2.5 max-w-2xl">
                  <div className="flex items-center gap-2 text-[12px] font-semibold tracking-[0.04em] text-[#D9AD56] flex-wrap">
                    <span>Oakridge University Dining</span>
                    <span aria-hidden="true" className="opacity-60">·</span>
                    <span className="text-[#F3E6D3]/85 tabular-nums">{formattedToday}</span>
                  </div>
                  <h1
                    className="font-headline font-semibold text-[#FAF6F0] leading-[1.1] tracking-[-0.02em]"
                    style={{ fontSize: 'clamp(1.75rem, 3vw, 2.35rem)', textWrap: 'balance' }}
                  >
                    {t('Campus Dining Operations')}
                  </h1>
                  <p className="text-[14px] sm:text-[15px] text-[#F3E6D3]/85 leading-relaxed">
                    {t('Manage Student Pass and Faculty Perk discounts, kitchen menus, and live pickup orders.')}
                  </p>
                  <div className="pt-1 flex items-center gap-3 text-[12px] text-[#F7ECDA]/90 tabular-nums flex-wrap">
                    <span>
                      {liveOrders.length} {liveOrders.length === 1 ? 'live order' : 'live orders'}
                    </span>
                    <span aria-hidden="true" className="text-[#D9AD56]">·</span>
                    <span>
                      {featuredItems.length} featured {featuredItems.length === 1 ? 'dish' : 'dishes'}
                    </span>
                    <span aria-hidden="true" className="text-[#D9AD56]">·</span>
                    <span>
                      Student {studentRatePct}% / Faculty {facultyRatePct}%
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={onOpenMenu}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#FAF6F0]/12 hover:bg-[#FAF6F0]/22 border border-[#F7ECDA]/35 text-[#FAF6F0] transition-colors duration-state-change whitespace-nowrap cursor-pointer"
                  >
                    <Icon name="arrow_back" className="text-[18px] text-[#D9AD56]" />
                    <span className="text-[13px] font-semibold">{t('Back to Menu')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-light-primary hover:bg-light-primary-container border border-[#D9AD56]/65 text-[#FAF6F0] transition-colors duration-state-change whitespace-nowrap cursor-pointer shadow-[0_8px_22px_rgba(151,51,17,0.34)]"
                  >
                    <Icon name="add" className="text-[19px] text-[#F7ECDA]" />
                    <span className="text-[13px] font-semibold">{t('Add menu item')}</span>
                  </button>
                </div>
              </div>
            </header>

            {/* KPI Stat Tiles with Warm Icon Medallions */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
              <article className="admin-kpi-tile relative h-full rounded-2xl overflow-hidden p-5 flex flex-col justify-between gap-3">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#973311] to-[#D9AD56]" />
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[13px] font-semibold text-light-on-surface-variant">
                    {t("Today's Orders")}
                  </span>
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full admin-medallion-spice shrink-0">
                    <Icon name="receipt_long" filled className="text-[19px]" />
                  </span>
                </div>
                <span className="font-headline text-[32px] font-semibold text-light-on-surface tabular-nums leading-none">
                  {stats.orders}
                </span>
                <div className="w-full h-1.5 rounded-full bg-[#EFE5D7] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#973311] to-[#D9AD56] rounded-full transition-all duration-state-change"
                    style={{ width: `${Math.min(100, stats.orders * 20)}%` }}
                  />
                </div>
                <span className="text-[12px] text-light-on-surface-variant">
                  {lang === 'hi'
                    ? `आज ${stats.orders} पुष्ट`
                    : lang === 'bn'
                      ? `আজ ${stats.orders}টি নিশ্চিত`
                      : stats.orders === 1
                        ? '1 confirmed today'
                        : `${stats.orders} confirmed today`}
                </span>
              </article>

              <article className="admin-kpi-tile relative h-full rounded-2xl overflow-hidden p-5 flex flex-col justify-between gap-3">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#B8862D] to-[#E9C67A]" />
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[13px] font-semibold text-light-on-surface-variant">
                    {t('Student Redemptions')}
                  </span>
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full admin-medallion-gold shrink-0">
                    <Icon name="school" filled className="text-[19px]" />
                  </span>
                </div>
                <span className="font-headline text-[32px] font-semibold text-light-on-surface tabular-nums leading-none">
                  {stats.studentRedemptions}
                </span>
                <div className="w-full h-1.5 rounded-full bg-[#EFE5D7] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#8C6218] to-[#D9AD56] rounded-full transition-all duration-state-change"
                    style={{ width: `${Math.min(100, stats.studentRedemptions * 25)}%` }}
                  />
                </div>
                <span className="text-[12px] text-light-on-surface-variant">
                  {studentRatePct}% {t('Student Pass')}
                </span>
              </article>

              <article className="admin-kpi-tile relative h-full rounded-2xl overflow-hidden p-5 flex flex-col justify-between gap-3">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#231612] to-[#B8862D]" />
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[13px] font-semibold text-light-on-surface-variant">
                    {t('Faculty Redemptions')}
                  </span>
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-bistro-espresso text-[#D9AD56] border border-[#D9AD56]/55 shrink-0 shadow-[0_4px_12px_rgba(35,22,18,0.2)]">
                    <Icon name="badge" filled className="text-[19px]" />
                  </span>
                </div>
                <span className="font-headline text-[32px] font-semibold text-light-on-surface tabular-nums leading-none">
                  {stats.facultyRedemptions}
                </span>
                <div className="w-full h-1.5 rounded-full bg-[#EFE5D7] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#3B241C] to-[#B8862D] rounded-full transition-all duration-state-change"
                    style={{ width: `${Math.min(100, stats.facultyRedemptions * 25)}%` }}
                  />
                </div>
                <span className="text-[12px] text-light-on-surface-variant">
                  {facultyRatePct}% {t('Faculty Perk')}
                </span>
              </article>

              <article className="admin-kpi-tile relative h-full rounded-2xl overflow-hidden p-5 flex flex-col justify-between gap-3">
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-[#1F5E5B] to-[#D9AD56]" />
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[13px] font-semibold text-light-on-surface-variant">
                    {t('Campus Savings Issued')}
                  </span>
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full admin-medallion-teal shrink-0">
                    <Icon name="savings" filled className="text-[19px]" />
                  </span>
                </div>
                <span className="font-headline text-[30px] font-semibold text-light-secondary tabular-nums leading-none">
                  {formatINR(stats.savingsIssued)}
                </span>
                <div className="w-full h-1.5 rounded-full bg-[#EFE5D7] overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#1F5E5B] to-[#4CA09B] rounded-full transition-all duration-state-change"
                    style={{ width: `${Math.min(100, (stats.savingsIssued / 200) * 100)}%` }}
                  />
                </div>
                <span className="text-[12px] text-light-on-surface-variant">
                  {lang === 'hi'
                    ? `${stats.orders} ऑर्डर में`
                    : lang === 'bn'
                      ? `${stats.orders}টি অর্ডারে`
                      : stats.orders === 1
                        ? 'Across 1 order'
                        : `Across ${stats.orders} orders`}
                </span>
              </article>
            </section>

            <OrnamentalGoldDivider />

            {/* Live Orders Bar */}
            <section id="admin-orders" className="flex flex-col gap-4 scroll-mt-8">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <h2 className="font-headline text-[24px] font-semibold text-light-on-surface">
                    {t('Live Orders')}
                  </h2>
                  <span aria-hidden="true" className="text-bistro-gold">·</span>
                  <span className="text-[13px] font-semibold text-light-secondary tabular-nums">
                    {lang === 'hi'
                      ? `${liveOrders.length} लाइव`
                      : lang === 'bn'
                        ? `${liveOrders.length}টি লাইভ`
                        : liveOrders.length === 1
                          ? '1 live'
                          : `${liveOrders.length} live`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-light-surface-container-lowest border border-bistro-gold-border text-light-on-surface hover:border-bistro-gold text-[12px] font-semibold transition-colors duration-state-change cursor-pointer"
                >
                  <Icon name="refresh" className="text-[16px] text-bistro-gold" />
                  <span>{t('Refresh')}</span>
                </button>
              </div>

              <div
                role="tablist"
                aria-label={t('Live Orders')}
                className="inline-flex items-center self-start max-w-full overflow-x-auto gap-1 p-1 rounded-xl bg-bistro-parchment border border-bistro-gold-border/80"
              >
                {(
                  [
                    { id: 'all', label: 'All', count: orderCounts.all },
                    { id: 'new', label: 'New', count: orderCounts.new },
                    { id: 'completed', label: 'Completed', count: orderCounts.completed },
                  ] as const
                ).map((tab) => {
                  const isSelected = orderFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      onClick={() => setOrderFilter(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-state-change cursor-pointer ${
                        isSelected
                          ? 'bg-bistro-espresso text-[#F7ECDA] border border-[#D9AD56]/55'
                          : 'border border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                      }`}
                    >
                      <span>{t(tab.label)}</span>
                      <span className="font-mono tabular-nums opacity-85">({tab.count})</span>
                    </button>
                  );
                })}
              </div>

              <div className="relative rounded-2xl admin-gold-frame p-5 sm:p-6 flex flex-col">
                {filteredOrders.length === 0 ? (
                  <div className="py-4 flex items-center gap-4">
                    <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-bistro-gold-soft text-bistro-gold shrink-0">
                      <Icon name="receipt_long" className="text-[22px]" />
                    </span>
                    <p className="text-body-md text-light-on-surface-variant">
                      {orderFilter === 'new'
                        ? t('No new orders right now.')
                        : orderFilter === 'completed'
                          ? t('No completed orders yet. Click Ready on an order to move it here.')
                          : t('No live orders right now. Orders appear here after payment is confirmed.')}
                    </p>
                  </div>
                ) : (
                  filteredOrders.map(({ order, originalIndex, status }, pos) => {
                    let statusTextCls = 'text-light-secondary';
                    let statusIcon = 'check_circle';
                    if (status === 'Confirmed' || status === 'Preparing') {
                      statusTextCls = status === 'Preparing' ? 'text-bistro-gold' : 'text-light-primary';
                      statusIcon = status === 'Preparing' ? 'skillet' : 'schedule';
                    } else if (status === 'Rejected' || status === 'Cancelled') {
                      statusTextCls = 'text-light-error';
                      statusIcon = 'cancel';
                    }

                    return (
                      <div
                        key={`${order.id}-${order.token}-${originalIndex}`}
                        className={`flex items-center justify-between gap-4 py-3.5 flex-wrap ${
                          pos > 0 ? 'bistro-receipt-rule' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3.5 flex-wrap min-w-0">
                          {order.token && (
                            <span className="font-mono text-[13px] font-bold text-bistro-gold bg-bistro-espresso px-2.5 py-1 rounded-md tabular-nums shrink-0">
                              #{order.token}
                            </span>
                          )}
                          <div className="flex flex-col min-w-0">
                            <span className="text-[15px] font-semibold text-light-on-surface">
                              {order.name} × {order.qty}
                            </span>
                            <div className="flex items-center gap-2 text-[12px] text-light-on-surface-variant flex-wrap">
                              <span className={`inline-flex items-center gap-1 font-semibold ${statusTextCls}`}>
                                <Icon name={statusIcon} filled className="text-[14px]" />
                                {t(status)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{order.kitchen}</span>
                              <span aria-hidden="true">·</span>
                              <span>{order.role || 'Student Pass'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{order.time || 'Just now'}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="font-mono text-[14px] font-bold text-light-primary tabular-nums mr-1">
                            {formatINR(Number(order.price || 0))}
                          </span>
                          {status === 'Preparing' ? (
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(originalIndex, 'Prepared')}
                              className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container text-[12px] font-semibold transition-colors duration-state-change cursor-pointer"
                            >
                              {t('Ready')}
                            </button>
                          ) : status === 'Prepared' || status === 'Ready' || status === 'Rejected' || status === 'Cancelled' ? (
                            <button
                              type="button"
                              onClick={() => onDismissOrder(originalIndex)}
                              className="px-3.5 py-1.5 rounded-full bg-bistro-parchment border border-bistro-gold-border text-light-on-surface hover:border-light-primary text-[12px] font-semibold transition-colors duration-state-change cursor-pointer"
                            >
                              {t('Clear')}
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onUpdateOrderStatus(originalIndex, 'Preparing')}
                                className="px-3.5 py-1.5 rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container text-[12px] font-semibold transition-colors duration-state-change cursor-pointer"
                              >
                                {t('Accept')}
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateOrderStatus(originalIndex, 'Rejected')}
                                className="px-3.5 py-1.5 rounded-full bg-light-error-container text-light-on-error-container hover:opacity-90 text-[12px] font-semibold transition-colors duration-state-change cursor-pointer"
                              >
                                {t('Reject')}
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </section>

            <OrnamentalGoldDivider />

            {/* Role Discount Rules */}
            <section id="admin-discounts" className="flex flex-col gap-4 scroll-mt-8">
              <h2 className="font-headline text-[24px] font-semibold text-light-on-surface">
                {t('Role Discount Rules')}
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
                {/* Student Pass Rule */}
                <article className="relative h-full rounded-2xl admin-gold-frame p-6 flex flex-col justify-between gap-5 overflow-hidden">
                  <GoldCornerFiligree />
                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <span className="inline-flex items-center justify-center w-11 h-11 rounded-full admin-medallion-gold shrink-0">
                        <Icon name="school" filled className="text-[21px]" />
                      </span>
                      <div className="flex flex-col">
                        <h3 className="font-headline text-[20px] font-semibold text-light-on-surface">
                          {t('Student Pass')}
                        </h3>
                        <span className="text-[12px] text-light-on-surface-variant">
                          {t('Verified .edu student accounts')}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[12px] font-semibold shrink-0 ${
                        discountRules.studentActive ? 'text-light-secondary' : 'text-light-on-surface-variant'
                      }`}
                    >
                      <Icon
                        name={discountRules.studentActive ? 'verified' : 'pause_circle'}
                        filled
                        className="text-[15px]"
                      />
                      <span>{discountRules.studentActive ? t('Active') : t('Paused')}</span>
                    </span>
                  </div>
                  <div className="relative z-10 flex items-center justify-between pt-4 bistro-receipt-rule">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[13px] text-light-on-surface-variant">
                        {t('Discount rate:')}
                      </span>
                      <span className="font-headline text-[26px] font-semibold text-light-primary tabular-nums leading-none">
                        {discountRules.studentRate}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditRule('student')}
                      className="px-4 py-1.5 rounded-full bg-bistro-parchment border border-bistro-gold-border text-light-on-surface hover:border-bistro-gold hover:bg-bistro-gold-soft transition-colors duration-state-change cursor-pointer text-[12px] font-semibold"
                    >
                      {t('Edit rate')}
                    </button>
                  </div>
                </article>

                {/* Faculty Perk Rule */}
                <article className="relative h-full rounded-2xl admin-gold-frame p-6 flex flex-col justify-between gap-5 overflow-hidden">
                  <GoldCornerFiligree />
                  <div className="relative z-10 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                      <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-bistro-espresso text-[#D9AD56] border border-[#D9AD56]/60 shrink-0 shadow-[0_4px_12px_rgba(35,22,18,0.2)]">
                        <Icon name="badge" filled className="text-[21px]" />
                      </span>
                      <div className="flex flex-col">
                        <h3 className="font-headline text-[20px] font-semibold text-light-on-surface">
                          {t('Faculty Perk')}
                        </h3>
                        <span className="text-[12px] text-light-on-surface-variant">
                          {t('University faculty & staff IDs')}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[12px] font-semibold shrink-0 ${
                        discountRules.facultyActive ? 'text-light-secondary' : 'text-light-on-surface-variant'
                      }`}
                    >
                      <Icon
                        name={discountRules.facultyActive ? 'verified' : 'pause_circle'}
                        filled
                        className="text-[15px]"
                      />
                      <span>{discountRules.facultyActive ? t('Active') : t('Paused')}</span>
                    </span>
                  </div>
                  <div className="relative z-10 flex items-center justify-between pt-4 bistro-receipt-rule">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[13px] text-light-on-surface-variant">
                        {t('Discount rate:')}
                      </span>
                      <span className="font-headline text-[26px] font-semibold text-light-primary tabular-nums leading-none">
                        {discountRules.facultyRate}%
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditRule('faculty')}
                      className="px-4 py-1.5 rounded-full bg-bistro-parchment border border-bistro-gold-border text-light-on-surface hover:border-bistro-gold hover:bg-bistro-gold-soft transition-colors duration-state-change cursor-pointer text-[12px] font-semibold"
                    >
                      {t('Edit rate')}
                    </button>
                  </div>
                </article>
              </div>
            </section>

            <OrnamentalGoldDivider />

            {/* Menu & Pricing Table */}
            <section id="admin-menu" className="flex flex-col gap-4 scroll-mt-8">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <h2 className="font-headline text-[24px] font-semibold text-light-on-surface">
                    {t('Menu & Discounted Pricing')}
                  </h2>
                  <span aria-hidden="true" className="text-bistro-gold">·</span>
                  <span className="text-[13px] text-light-on-surface-variant tabular-nums">
                    Showing {featuredItems.length} featured items
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => scrollToSection('edit_menu')}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-bistro-parchment border border-bistro-gold-border text-light-on-surface hover:border-bistro-gold hover:bg-bistro-gold-soft text-[12px] font-semibold cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Icon name="edit" className="text-[15px] text-light-primary" />
                  <span>{t('Edit Menu')}</span>
                </button>
              </div>

              <div className="w-full rounded-2xl admin-gold-frame overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead className="bg-bistro-espresso text-[#F7ECDA] border-b border-[#D9AD56]/45">
                    <tr>
                      <th scope="col" className="px-5 py-3.5 text-[12px] font-semibold tracking-[0.02em]">
                        {t('Menu Item')}
                      </th>
                      <th scope="col" className="px-5 py-3.5 text-[12px] font-semibold tracking-[0.02em]">
                        {t('Kitchen')}
                      </th>
                      <th scope="col" className="px-5 py-3.5 text-[12px] font-semibold tracking-[0.02em] text-right">
                        {t('Base Price')}
                      </th>
                      <th scope="col" className="px-5 py-3.5 text-[12px] font-semibold tracking-[0.02em] text-right">
                        {t('Student')} ({studentRatePct}%)
                      </th>
                      <th scope="col" className="px-5 py-3.5 text-[12px] font-semibold tracking-[0.02em] text-right">
                        {t('Faculty')} ({facultyRatePct}%)
                      </th>
                      <th scope="col" className="px-5 py-3.5 text-[12px] font-semibold tracking-[0.02em] text-right">
                        {t('Status')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EADBC7]">
                    {featuredItems.map((item) => {
                      const available = item.stock > 0;
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-[#FAF3E6] transition-colors duration-state-change"
                        >
                          <td className="px-5 py-3.5">
                            <span className="text-[14px] font-semibold text-light-on-surface">{item.name}</span>
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="text-[13px] text-light-on-surface-variant">
                              {item.kitchen}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <span className="font-mono text-[13px] text-light-on-surface-variant tabular-nums">
                              {formatINR(item.price)}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <span className="font-mono text-[13px] font-semibold text-light-secondary tabular-nums">
                              {formatINR(item.price * (1 - studentRatePct / 100))}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <span className="font-mono text-[13px] font-semibold text-light-secondary tabular-nums">
                              {formatINR(item.price * (1 - facultyRatePct / 100))}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => onToggleItemStock(item.id)}
                              title="Click to toggle stock availability"
                              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[12px] font-semibold cursor-pointer transition-opacity hover:opacity-85 border ${
                                available
                                  ? 'bg-light-secondary-container/70 text-light-on-secondary-container border-light-secondary/25'
                                  : 'bg-light-error-container text-light-on-error-container border-light-error/25'
                              }`}
                            >
                              <Icon
                                name={available ? 'check_circle' : 'cancel'}
                                filled
                                className="text-[14px]"
                              />
                              <span>{available ? t('Available') : t('Out of stock')}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Edit Discount Rule Modal */}
      {editingRule && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-scrim/50 px-gutter-lg"
          onClick={() => setEditingRule(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl admin-gold-frame overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-[#973311] via-[#D9AD56] to-[#1F5E5B]"
            />
            <div className="p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[20px] font-semibold text-light-on-surface">
                Edit {editingRule === 'student' ? 'Student Pass' : 'Faculty Perk'} Rule
              </h2>
              <button
                type="button"
                onClick={() => setEditingRule(null)}
                aria-label="Close"
                className="p-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <Icon name="close" className="text-title-md" />
              </button>
            </div>
            <form onSubmit={handleSaveRule} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="text-label-md text-light-on-surface">Discount percentage (%)</span>
                <input
                  type="number"
                  min={0}
                  max={80}
                  required
                  value={ruleRateInput}
                  onChange={(e) => setRuleRateInput(e.target.value)}
                  className="w-full rounded-md bg-light-surface border border-bistro-gold-border px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-bistro-gold focus:ring-1 focus:ring-bistro-gold"
                />
              </label>
              <label className="flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={ruleActiveInput}
                  onChange={(e) => setRuleActiveInput(e.target.checked)}
                  className="accent-[#973311] w-4 h-4"
                />
                <span className="text-body-md text-light-on-surface">Rule is active</span>
              </label>
              <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => setEditingRule(null)}
                  className="px-gutter-lg py-gutter-sm rounded-full bg-bistro-parchment border border-bistro-gold-border text-light-on-surface text-label-md cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary text-label-md hover:bg-light-primary-container cursor-pointer"
                >
                  Save rule
                </button>
              </div>
            </form>
            </div>
          </section>
        </div>
      )}

      {/* Add Menu Item Modal */}
      {addModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-scrim/50 px-gutter-lg"
          onClick={() => setAddModalOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl admin-gold-frame overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-[#973311] via-[#D9AD56] to-[#1F5E5B]"
            />
            <div className="p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-[20px] font-semibold text-light-on-surface">
                {t('Add menu item')}
              </h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                aria-label="Close"
                className="p-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <Icon name="close" className="text-title-md" />
              </button>
            </div>
            <form onSubmit={handleAddItemSubmit} className="flex flex-col gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="text-label-md text-light-on-surface">Item name</span>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Masala Paneer Thali"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-label-md text-light-on-surface">Kitchen</span>
                  <input
                    type="text"
                    required
                    value={newKitchen}
                    onChange={(e) => setNewKitchen(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-label-md text-light-on-surface">Category</span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as Category)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  >
                    <option value="thali">Thalis</option>
                    <option value="truck">Food trucks</option>
                    <option value="bowl">Grain bowls</option>
                    <option value="coffee">Coffee & Chai</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-3 gap-gutter-sm">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-label-md text-light-on-surface">Price (₹)</span>
                  <input
                    type="number"
                    min={10}
                    required
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-label-md text-light-on-surface">Stock</span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newStock}
                    onChange={(e) => setNewStock(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-label-md text-light-on-surface">Prep time</span>
                  <input
                    type="text"
                    required
                    value={newPrep}
                    onChange={(e) => setNewPrep(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                  />
                </label>
              </div>
              <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-gutter-lg py-gutter-sm rounded-full bg-bistro-parchment border border-bistro-gold-border text-light-on-surface text-label-md cursor-pointer"
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary text-label-md hover:bg-light-primary-container cursor-pointer"
                >
                  Add item
                </button>
              </div>
            </form>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
