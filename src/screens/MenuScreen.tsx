import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { FoodImage } from '../components/FoodImage';
import { MenuChatDrawer } from '../components/MenuChatDrawer';
import { tr } from '../data/i18n';
import {
  formatINR,
  getItemOfferForDate,
  getTodayISO,
  isDishVegetarian,
  isItemVisibleOnDate,
  parsePrepMinutes,
} from '../utils/storage';
import type {
  CategoryFilter,
  DiscountRules,
  Language,
  LiveOrder,
  MenuItem,
  MenuTab,
  OrderStatus,
  PaymentMethod,
  SpecialDayOffer,
  UserSession,
  WalletState,
} from '../types';

interface MenuScreenProps {
  lang: Language;
  session: UserSession;
  catalog: MenuItem[];
  cart: Record<string, number>;
  liveOrders: LiveOrder[];
  profileOrders: LiveOrder[];
  discountRules: DiscountRules;
  specialOffers: SpecialDayOffer[];
  wallet: WalletState;
  favorites: string[];
  activeTab: MenuTab;
  onTabChange: (tab: MenuTab) => void;
  onUpdateQty: (id: string, delta: number) => void;
  onToggleFavorite: (id: string) => void;
  onTopUpWallet: (amount: number) => void;
  onReorderItems: (items: LiveOrder[]) => { addedCount: number; skippedNames: string[] };
  onCancelOrderToken: (token: string) => { ok: boolean; refunded: number; error?: string };
  onConfirmPayment: (methodLabel: string) => { tokenId: string; primaryKitchen: string; count: number; totalPaid: number };
  onOpenProfile: () => void;
  onSignOut: () => void;
  onUnlockAdmin: (passcode?: string) => Promise<{ ok: boolean; error?: string }> | void;
}

function MenuCornerOrnament({
  position,
  color = '#F2A922',
}: {
  position: 'tl' | 'tr' | 'bl' | 'br';
  color?: string;
}) {
  const posCls =
    position === 'tl'
      ? 'top-2.5 left-2.5'
      : position === 'tr'
        ? 'top-2.5 right-2.5 -scale-x-100'
        : position === 'bl'
          ? 'bottom-2.5 left-2.5 -scale-y-100'
          : 'bottom-2.5 right-2.5 -scale-x-100 -scale-y-100';
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 28"
      className={`pointer-events-none absolute ${posCls} w-6 h-6 opacity-75`}
      fill="none"
    >
      <path d="M2 20 V6 Q2 2 6 2 H20" stroke={color} strokeWidth="1.5" strokeLinecap="round" />
      <path d="M6 12 C6 8 8 6 12 6" stroke={color} strokeWidth="1.1" strokeLinecap="round" opacity="0.7" />
      <circle cx="4.5" cy="4.5" r="1.4" fill={color} />
    </svg>
  );
}

function MenuFestiveDivider() {
  return (
    <div aria-hidden="true" className="flex items-center gap-3 w-full">
      <span className="flex-1 h-[2px] bg-gradient-to-r from-transparent via-menu-indigo/45 to-menu-marigold" />
      <span className="inline-flex items-center gap-1.5">
        <span className="w-1.5 h-1.5 rounded-full bg-menu-indigo/65" />
        <span className="w-2.5 h-2.5 rotate-45 bg-menu-marigold border border-menu-coral/70" />
        <span className="w-1.5 h-1.5 rounded-full bg-menu-coral/75" />
      </span>
      <span className="flex-1 h-[2px] bg-gradient-to-l from-transparent via-menu-coral/45 to-menu-marigold" />
    </div>
  );
}

const CATEGORY_STYLE_MAP: Record<
  CategoryFilter,
  {
    activeChip: string;
    cardHover: string;
    topBar: string;
    priceTone: string;
    addBtnHover: string;
  }
> = {
  all: {
    activeChip:
      'bg-gradient-to-r from-menu-indigo-deep to-menu-indigo text-white border border-menu-marigold/70 shadow-[0_6px_16px_rgba(53,48,122,0.25)]',
    cardHover: 'menu-dish-thali',
    topBar: 'from-menu-indigo via-menu-marigold to-menu-coral',
    priceTone: 'text-menu-indigo-deep',
    addBtnHover: 'hover:bg-menu-indigo hover:text-white hover:border-menu-indigo',
  },
  thali: {
    activeChip:
      'bg-gradient-to-r from-menu-indigo-deep to-menu-indigo-bright text-white border border-menu-marigold/60 shadow-[0_6px_16px_rgba(53,48,122,0.28)]',
    cardHover: 'menu-dish-thali',
    topBar: 'from-menu-indigo-deep via-menu-indigo-bright to-menu-marigold',
    priceTone: 'text-menu-indigo-deep',
    addBtnHover: 'hover:bg-menu-indigo hover:text-white hover:border-menu-indigo',
  },
  truck: {
    activeChip:
      'bg-gradient-to-r from-menu-coral-deep to-menu-coral text-white border border-menu-marigold/65 shadow-[0_6px_16px_rgba(232,93,74,0.28)]',
    cardHover: 'menu-dish-truck',
    topBar: 'from-menu-coral-deep via-menu-coral to-menu-marigold',
    priceTone: 'text-menu-coral-deep',
    addBtnHover: 'hover:bg-menu-coral-deep hover:text-white hover:border-menu-coral-deep',
  },
  bowl: {
    activeChip:
      'bg-gradient-to-r from-[#0F5E56] to-menu-teal text-white border border-menu-marigold/55 shadow-[0_6px_16px_rgba(22,121,111,0.26)]',
    cardHover: 'menu-dish-bowl',
    topBar: 'from-[#0F5E56] via-menu-teal to-[#5AC3B8]',
    priceTone: 'text-menu-teal',
    addBtnHover: 'hover:bg-menu-teal hover:text-white hover:border-menu-teal',
  },
  coffee: {
    activeChip:
      'bg-gradient-to-r from-[#B87404] to-menu-marigold text-menu-indigo-deep border border-menu-indigo/35 shadow-[0_6px_16px_rgba(242,169,34,0.34)]',
    cardHover: 'menu-dish-coffee',
    topBar: 'from-[#B87404] via-menu-marigold to-menu-coral',
    priceTone: 'text-menu-marigold-deep',
    addBtnHover: 'hover:bg-menu-marigold hover:text-menu-indigo-deep hover:border-[#B87404]',
  },
};


export function MenuScreen({
  lang,
  session,
  catalog,
  cart,
  liveOrders,
  profileOrders,
  discountRules,
  specialOffers,
  wallet,
  favorites,
  activeTab,
  onTabChange,
  onUpdateQty,
  onToggleFavorite,
  onTopUpWallet,
  onReorderItems,
  onCancelOrderToken,
  onConfirmPayment,
  onOpenProfile,
  onSignOut,
  onUnlockAdmin,
}: MenuScreenProps) {
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'nonveg'>('all');
  const [budgetFilter, setBudgetFilter] = useState<'all' | '120' | '180'>('all');
  const [prepFilter, setPrepFilter] = useState<'all' | '6' | '10'>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sortBy, setSortBy] = useState<'default' | 'price_asc' | 'prep_asc'>('default');
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [upiId, setUpiId] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExp, setCardExp] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const [selectedTrackingToken, setSelectedTrackingToken] = useState('');
  const [confirmCancelToken, setConfirmCancelToken] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPass, setAdminPass] = useState('');
  const [adminError, setAdminError] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);

  const t = (s: string) => tr(lang, s);

  const { discountRate, roleName } = useMemo(() => {
    if (!session.verified || session.role === 'others') {
      return { discountRate: 0, roleName: 'Personal Gmail' };
    }
    if (session.role === 'faculty') {
      return {
        discountRate: discountRules.facultyActive ? discountRules.facultyRate / 100 : 0,
        roleName: 'Faculty Perk',
      };
    }
    return {
      discountRate: discountRules.studentActive ? discountRules.studentRate / 100 : 0,
      roleName: 'Student Pass',
    };
  }, [session, discountRules]);

  const pct = Math.round(discountRate * 100);
  const todayISO = getTodayISO();

  const activeDayOffers = useMemo(
    () => specialOffers.filter((o) => o.date === todayISO),
    [specialOffers, todayISO]
  );

  // Hide dishes restricted to a different special day (onlyOnDate)
  const visibleCatalog = useMemo(
    () => catalog.filter((item) => isItemVisibleOnDate(item, todayISO)),
    [catalog, todayISO]
  );

  // Chef-Specials Spotlight: prioritize today's offer items, then featured items, fallback to top in-stock
  const featuredList = useMemo(() => {
    const withOffers = visibleCatalog.filter((item) => {
      if (item.stock <= 0) return false;
      const offer = getItemOfferForDate(item, specialOffers, todayISO);
      return Boolean(offer.offerLabel);
    });
    const flagged = visibleCatalog.filter((item) => item.featured && item.stock > 0);
    const seen = new Set<string>();
    const combined: MenuItem[] = [];
    for (const item of [...withOffers, ...flagged, ...visibleCatalog.filter((i) => i.stock > 0)]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        combined.push(item);
      }
      if (combined.length >= 4) break;
    }
    return combined;
  }, [visibleCatalog, specialOffers, todayISO]);

  const activeFeatured = featuredList[featuredIndex % Math.max(1, featuredList.length)] || null;
  const activeFeaturedOffer = activeFeatured
    ? getItemOfferForDate(activeFeatured, specialOffers, todayISO)
    : null;
  const activeFeaturedQty = activeFeatured ? cart[activeFeatured.id] || 0 : 0;
  const activeFeaturedRemaining = activeFeatured ? Math.max(0, activeFeatured.stock - activeFeaturedQty) : 0;
  const activeFeaturedDiscounted = activeFeaturedOffer
    ? activeFeaturedOffer.effectiveBasePrice * (1 - discountRate)
    : 0;

  const categoryCounts = useMemo(() => {
    const counts = { all: visibleCatalog.length, thali: 0, truck: 0, bowl: 0, coffee: 0 };
    visibleCatalog.forEach((item) => {
      counts[item.category] += 1;
    });
    return counts;
  }, [visibleCatalog]);

  const hasActiveFilters =
    dietFilter !== 'all' ||
    budgetFilter !== 'all' ||
    prepFilter !== 'all' ||
    onlyFavorites ||
    sortBy !== 'default';

  const clearAllFilters = () => {
    setCategory('all');
    setSearchQuery('');
    setDietFilter('all');
    setBudgetFilter('all');
    setPrepFilter('all');
    setOnlyFavorites(false);
    setSortBy('default');
  };

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = visibleCatalog.filter((item) => {
      const matchesCat = q ? true : category === 'all' || item.category === category;
      const matchesQuery =
        !q || `${item.name} ${item.kitchen} ${item.category}`.toLowerCase().includes(q);
      if (!matchesCat || !matchesQuery) return false;

      if (dietFilter === 'veg' && !isDishVegetarian(item)) return false;
      if (dietFilter === 'nonveg' && isDishVegetarian(item)) return false;
      if (onlyFavorites && !favoriteSet.has(item.id)) return false;

      if (budgetFilter !== 'all') {
        const offer = getItemOfferForDate(item, specialOffers, todayISO);
        const effPrice = offer.effectiveBasePrice * (1 - discountRate);
        if (effPrice > Number(budgetFilter)) return false;
      }

      if (prepFilter !== 'all') {
        if (parsePrepMinutes(item.prep) > Number(prepFilter)) return false;
      }

      return true;
    });

    if (sortBy === 'price_asc') {
      return [...list].sort((a, b) => {
        const pa = getItemOfferForDate(a, specialOffers, todayISO).effectiveBasePrice * (1 - discountRate);
        const pb = getItemOfferForDate(b, specialOffers, todayISO).effectiveBasePrice * (1 - discountRate);
        return pa - pb;
      });
    }
    if (sortBy === 'prep_asc') {
      return [...list].sort((a, b) => parsePrepMinutes(a.prep) - parsePrepMinutes(b.prep));
    }
    return list;
  }, [
    visibleCatalog,
    category,
    searchQuery,
    dietFilter,
    budgetFilter,
    prepFilter,
    onlyFavorites,
    favoriteSet,
    sortBy,
    specialOffers,
    todayISO,
    discountRate,
  ]);

  const selectedItems = useMemo(
    () =>
      visibleCatalog
        .filter((item) => (cart[item.id] || 0) > 0)
        .map((item) => {
          const offer = getItemOfferForDate(item, specialOffers, todayISO);
          return {
            ...item,
            qty: cart[item.id] || 0,
            effectiveBasePrice: offer.effectiveBasePrice,
            offerLabel: offer.offerLabel,
          };
        }),
    [visibleCatalog, cart, specialOffers, todayISO]
  );

  const { totalCount, subtotal, discountAmount, totalPay, totalRemaining } = useMemo(() => {
    let count = 0;
    let sub = 0;
    let remainingSum = 0;
    visibleCatalog.forEach((item) => {
      const qty = cart[item.id] || 0;
      remainingSum += Math.max(0, item.stock - qty);
      if (qty > 0) {
        const offer = getItemOfferForDate(item, specialOffers, todayISO);
        count += qty;
        sub += qty * offer.effectiveBasePrice;
      }
    });
    const disc = sub * discountRate;
    return {
      totalCount: count,
      subtotal: sub,
      discountAmount: disc,
      totalPay: sub - disc,
      totalRemaining: remainingSum,
    };
  }, [visibleCatalog, cart, discountRate, specialOffers, todayISO]);

  // Resolve confirmed orders list (preferring liveOrders status for matching id+token)
  const confirmedOrders = useMemo(() => {
    const trackedStatuses: OrderStatus[] = [
      'Confirmed',
      'Preparing',
      'Prepared',
      'Ready',
      'Rejected',
      'Cancelled',
    ];
    const liveMap = new Map<string, LiveOrder>();
    liveOrders.forEach((o) => {
      if (trackedStatuses.includes(o.status)) {
        liveMap.set(`${o.token}::${o.id}`, o);
      }
    });
    const merged: LiveOrder[] = [];
    const seen = new Set<string>();
    liveOrders.forEach((o) => {
      if (trackedStatuses.includes(o.status)) {
        const key = `${o.token}::${o.id}`;
        seen.add(key);
        merged.push(o);
      }
    });
    profileOrders.forEach((o) => {
      if (trackedStatuses.includes(o.status)) {
        const key = `${o.token}::${o.id}`;
        if (!seen.has(key)) {
          seen.add(key);
          merged.push(liveMap.get(key) || o);
        }
      }
    });
    return merged;
  }, [liveOrders, profileOrders]);

  const tokenSummaries = useMemo(() => {
    const groupMap = new Map<string, LiveOrder[]>();
    confirmedOrders.forEach((o) => {
      const tok = o.token || 'CB-ORDER';
      const arr = groupMap.get(tok);
      if (arr) {
        arr.push(o);
      } else {
        groupMap.set(tok, [o]);
      }
    });

    return Array.from(groupMap.entries()).map(([token, sameToken]) => {
      const first = sameToken[0];
      const count = sameToken.reduce((s, o) => s + Number(o.qty || 1), 0);
      const total = Number(
        sameToken.reduce((s, o) => s + Number(o.price || 0), 0).toFixed(2)
      );
      const saved = Number(
        sameToken.reduce((s, o) => s + Number(o.saved || 0), 0).toFixed(2)
      );
      const subtotalVal = Number((total + saved).toFixed(2));
      const kitchenLabel =
        sameToken.length > 1
          ? `${first.kitchen} + ${sameToken.length - 1} more`
          : first.kitchen;

      const allCancelled = sameToken.every((o) => o.status === 'Cancelled');
      const activeItems = sameToken.filter(
        (o) => o.status !== 'Rejected' && o.status !== 'Cancelled'
      );
      const allPrepared =
        activeItems.length > 0 &&
        activeItems.every((o) => o.status === 'Prepared' || o.status === 'Ready');
      const anyPreparing = activeItems.some(
        (o) => o.status === 'Preparing' || o.status === 'Prepared' || o.status === 'Ready'
      );
      const aggregateStatus: OrderStatus = allCancelled
        ? 'Cancelled'
        : activeItems.length === 0
          ? 'Rejected'
          : allPrepared
            ? 'Prepared'
            : anyPreparing
              ? 'Preparing'
              : 'Confirmed';

      const canCancel =
        sameToken.length > 0 && sameToken.every((o) => o.status === 'Confirmed');

      return {
        token,
        status: aggregateStatus,
        preparedCount: activeItems.filter((o) => o.status === 'Prepared' || o.status === 'Ready').length,
        activeCount: activeItems.length,
        kitchenLabel,
        count,
        subtotal: subtotalVal,
        saved,
        total,
        items: sameToken,
        paymentMethod: first.paymentMethod,
        time: first.time,
        date: first.date,
        canCancel,
      };
    });
  }, [confirmedOrders]);

  const trackedSummary = useMemo(() => {
    if (tokenSummaries.length === 0) return null;
    return tokenSummaries.find((g) => g.token === selectedTrackingToken) || tokenSummaries[0];
  }, [tokenSummaries, selectedTrackingToken]);

  const currentOrderToken = trackedSummary?.token || '';

  const handleReorderClick = (items: LiveOrder[]) => {
    const res = onReorderItems(items);
    if (res.addedCount === 0) {
      setActionBanner({
        tone: 'error',
        text:
          res.skippedNames.length > 0
            ? `Currently out of stock: ${res.skippedNames.join(', ')}.`
            : 'No available dishes could be added from that order.',
      });
    } else if (res.skippedNames.length > 0) {
      setActionBanner({
        tone: 'info',
        text: `Added ${res.addedCount} item${res.addedCount === 1 ? '' : 's'} to your bill. Skipped out-of-stock: ${res.skippedNames.join(', ')}.`,
      });
    } else {
      setActionBanner({
        tone: 'success',
        text: `Added ${res.addedCount} item${res.addedCount === 1 ? '' : 's'} back to your bill.`,
      });
    }
  };

  const handleConfirmCancel = (token: string) => {
    const res = onCancelOrderToken(token);
    setConfirmCancelToken(null);
    if (!res.ok) {
      setActionBanner({
        tone: 'error',
        text: res.error || 'This order can no longer be cancelled.',
      });
      return;
    }
    setActionBanner({
      tone: 'success',
      text:
        res.refunded > 0
          ? `Order #${token} cancelled. ${formatINR(res.refunded)} refunded to your Campus Wallet.`
          : `Order #${token} cancelled before preparation started.`,
    });
  };

  const handleQuickTopUp = (amount: number) => {
    onTopUpWallet(amount);
    setPaymentError('');
    setActionBanner({
      tone: 'success',
      text: `${formatINR(amount)} added to your Campus Wallet.`,
    });
  };

  const handlePayCta = () => {
    setPaymentError('');
    if (selectedItems.length === 0) {
      onTabChange('menu');
      return;
    }
    onTabChange('payment');
  };

  const handleConfirmPay = () => {
    setPaymentError('');
    if (selectedItems.length === 0) {
      onTabChange('menu');
      return;
    }

    if (paymentMethod === 'UPI') {
      const cleaned = upiId.trim();
      if (!/^[^\s@]+@[^\s@]+$/.test(cleaned)) {
        setPaymentError('Please enter a valid UPI ID (for example: name@okaxis).');
        return;
      }
    } else if (paymentMethod === 'Card') {
      const digits = cardNumber.replace(/\D/g, '');
      const expMatch = cardExp.trim().match(/^(0[1-9]|1[0-2])\s*\/\s*(\d{2})$/);
      const cvvDigits = cardCvv.replace(/\D/g, '');
      if (digits.length < 12) {
        setPaymentError('Please enter a valid card number (at least 12 digits).');
        return;
      }
      if (!expMatch) {
        setPaymentError('Please enter card expiry in MM/YY format.');
        return;
      }
      if (cvvDigits.length < 3 || cvvDigits.length > 4) {
        setPaymentError('Please enter a valid 3 or 4 digit CVV.');
        return;
      }
    } else if (paymentMethod === 'Campus Wallet') {
      if (wallet.balance < totalPay) {
        setPaymentError(
          `Insufficient Campus Wallet balance (${formatINR(wallet.balance)} available, ${formatINR(totalPay)} required). Top up below or pick another method.`
        );
        return;
      }
    }

    const label =
      paymentMethod === 'UPI' ? `UPI (${upiId.trim()})` : paymentMethod;
    const result = onConfirmPayment(label);
    setSelectedTrackingToken(result.tokenId);
    setActionBanner(null);
    setCategory('all');
    setSearchQuery('');
    onTabChange('tracking');
  };

  const handleAdminGateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = adminPass.trim();
    if (!cleaned) {
      setAdminError(true);
      return;
    }
    const res = await onUnlockAdmin(cleaned);
    if (res && !res.ok) {
      setAdminError(true);
      return;
    }
    setAdminError(false);
    setAdminModalOpen(false);
    setAdminPass('');
  };

  const stage = trackedSummary?.status || 'Confirmed';
  const showBillPanel =
    selectedItems.length > 0 || (activeTab === 'tracking' && Boolean(trackedSummary));
  const stepActiveCls =
    'flex flex-col gap-1.5 p-4 rounded-xl bg-gradient-to-br from-menu-indigo-deep to-menu-indigo text-[#FFF9EC] border border-menu-marigold/75 shadow-[0_8px_20px_rgba(38,35,92,0.22)] transition-colors duration-state-change';
  const stepDoneCls =
    'flex flex-col gap-1.5 p-4 rounded-xl bg-menu-teal-soft text-[#0F4D47] border border-menu-teal/35 transition-colors duration-state-change';
  const stepPendingCls =
    'flex flex-col gap-1.5 p-4 rounded-xl bg-menu-indigo-soft/55 border border-menu-border text-menu-muted transition-colors duration-state-change';
  const stepErrorCls =
    'flex flex-col gap-1.5 p-4 rounded-xl bg-menu-coral-soft text-[#8C2014] border border-menu-coral/40 transition-colors duration-state-change';

  const isPrepared = stage === 'Prepared';
  const isPreparing = stage === 'Preparing';
  const isRejected = stage === 'Rejected';
  const isCancelled = stage === 'Cancelled';

  const roleDisplayName =
    lang === 'hi'
      ? roleName === 'Faculty Perk'
        ? 'फैकल्टी लाभ'
        : roleName === 'Personal Gmail'
          ? 'व्यक्तिगत जीमेल'
          : 'छात्र पास'
      : lang === 'bn'
        ? roleName === 'Faculty Perk'
          ? 'ফ্যাকাল্টি সুবিধা'
          : roleName === 'Personal Gmail'
            ? 'ব্যক্তিগত জিমেইল'
            : 'শিক্ষার্থী পাস'
        : roleName;

  const thalisLeftLabel =
    lang === 'hi'
      ? `${totalRemaining} थाली शेष`
      : lang === 'bn'
        ? `${totalRemaining}টি থালি বাকি`
        : `${totalRemaining} portions left`;

  const chipData: { id: CategoryFilter; label: string }[] = [
    {
      id: 'all',
      label:
        lang === 'hi'
          ? `सभी रसोई (${categoryCounts.all})`
          : lang === 'bn'
            ? `সব রান্নাঘর (${categoryCounts.all})`
            : `All (${categoryCounts.all})`,
    },
    {
      id: 'thali',
      label:
        lang === 'hi'
          ? `थाली (${categoryCounts.thali})`
          : lang === 'bn'
            ? `থালি (${categoryCounts.thali})`
            : `Thalis (${categoryCounts.thali})`,
    },
    {
      id: 'truck',
      label:
        lang === 'hi'
          ? `फूड ट्रक (${categoryCounts.truck})`
          : lang === 'bn'
            ? `ফুড ট্রাক (${categoryCounts.truck})`
            : `Food trucks (${categoryCounts.truck})`,
    },
    {
      id: 'bowl',
      label:
        lang === 'hi'
          ? `ग्रेन बाउल (${categoryCounts.bowl})`
          : lang === 'bn'
            ? `গ্রেইন বোল (${categoryCounts.bowl})`
            : `Grain bowls (${categoryCounts.bowl})`,
    },
    {
      id: 'coffee',
      label:
        lang === 'hi'
          ? `कॉफी और चाय (${categoryCounts.coffee})`
          : lang === 'bn'
            ? `কফি ও চা (${categoryCounts.coffee})`
            : `Coffee & Chai (${categoryCounts.coffee})`,
    },
  ];

  const optionsCountLabel =
    lang === 'hi'
      ? `${filteredItems.length} विकल्प दिखाए जा रहे हैं`
      : lang === 'bn'
        ? `${filteredItems.length}টি বিকল্প দেখানো হচ্ছে`
        : filteredItems.length === 1
          ? '1 dish'
          : `${filteredItems.length} dishes`;

  const itemCountLabel =
    lang === 'hi'
      ? `${totalCount} आइटम चुने गए`
      : lang === 'bn'
        ? `${totalCount}টি আইটেম নির্বাচিত`
        : totalCount === 1
          ? '1 item selected'
          : `${totalCount} items selected`;

  return (
    <div className="min-h-screen w-full flex flex-col menu-festive-canvas text-menu-ink">
      {/* Clean 3-Zone Top Navigation Bar with Tri-Color Hairline */}
      <header className="sticky top-0 z-20 bg-[#FBF9F6]/92 backdrop-blur-md">
        <div className="px-4 sm:px-6 lg:px-8 py-3 max-w-7xl mx-auto flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => onTabChange('menu')}
            className="font-headline text-[22px] font-bold tracking-[-0.015em] text-menu-indigo-deep whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('Campus Bite')}
          </button>

          {/* Clean single-line text navigation tabs */}
          <nav
            aria-label="Ordering sections"
            className="hidden md:flex items-center gap-6 lg:gap-7"
          >
            {(
              [
                { id: 'menu', label: 'Menu' },
                { id: 'orders', label: 'My Orders' },
                { id: 'tracking', label: 'Tracking' },
                { id: 'payment', label: 'Payment' },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`relative py-1.5 text-[14px] font-semibold whitespace-nowrap shrink-0 transition-colors duration-state-change cursor-pointer ${
                    isActive
                      ? 'text-menu-indigo-deep'
                      : 'text-menu-muted hover:text-menu-coral-deep'
                  }`}
                >
                  {t(tab.label)}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 -bottom-[1px] h-[2.5px] rounded-full transition-opacity duration-150 ${
                      isActive
                        ? 'bg-gradient-to-r from-menu-indigo via-menu-marigold to-menu-coral opacity-100'
                        : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Right action cluster (compact) */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAdminPass('');
                setAdminError(false);
                setAdminModalOpen(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-semibold text-menu-muted hover:text-menu-indigo-deep transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Icon name="admin_panel_settings" className="text-body-md text-menu-coral-deep" />
              <span>{t('Admin')}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-semibold text-menu-muted hover:text-menu-indigo-deep transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Icon name="logout" className="text-body-md" />
              <span>{t('Sign out')}</span>
            </button>
            <button
              type="button"
              onClick={onOpenProfile}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-menu-indigo-deep to-menu-indigo text-[#FFF9EC] border border-menu-marigold/70 hover:from-menu-indigo hover:to-menu-indigo-bright shadow-[0_6px_16px_rgba(38,35,92,0.22)] transition-all duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Icon name="badge" className="text-body-md text-menu-marigold" />
              <span className="text-label-md">{t('Profile')}</span>
            </button>
          </div>
        </div>

        {/* Mobile compact scrollable view tabs */}
        <nav
          aria-label="Mobile ordering sections"
          className="md:hidden px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto"
        >
          {(
            [
              { id: 'menu', label: 'Menu' },
              { id: 'orders', label: 'My Orders' },
              { id: 'tracking', label: 'Tracking' },
              { id: 'payment', label: 'Payment' },
            ] as const
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-label-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-gradient-to-r from-menu-coral-deep to-menu-coral text-white shadow-sm'
                    : 'text-menu-muted hover:text-menu-indigo-deep'
                }`}
              >
                {t(tab.label)}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setAdminPass('');
              setAdminError(false);
              setAdminModalOpen(true);
            }}
            className="sm:hidden px-3 py-1.5 text-label-md text-menu-muted whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('Admin')}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="sm:hidden px-3 py-1.5 text-label-md text-menu-muted whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('Sign out')}
          </button>
        </nav>

        {/* Vivid Indigo -> Marigold -> Coral bottom hairline */}
        <div
          aria-hidden="true"
          className="h-[2.5px] w-full bg-gradient-to-r from-menu-indigo-deep via-menu-marigold to-menu-coral"
        />
      </header>

      {/* Main Festive Ordering Workspace */}
      <main
        className={`max-w-7xl w-full mx-auto px-3.5 sm:px-4 md:px-5 lg:px-6 xl:px-8 py-5 lg:py-8 grid grid-cols-1 items-start gap-4 md:gap-6 lg:gap-7 xl:gap-8 ${
          showBillPanel
            ? 'sm:grid-cols-[minmax(0,1fr)_252px] md:grid-cols-[minmax(0,1fr)_292px] lg:grid-cols-[minmax(0,1fr)_344px] xl:grid-cols-[minmax(0,1fr)_382px]'
            : ''
        }`}
      >
        {/* Left Column */}
        <div className="flex flex-col gap-6 min-w-0">
          {/* Colorful 4-Tile Quick Summary Strip */}
          <section
            aria-label="Dining pass and quick stats"
            className={`grid gap-3.5 ${
              showBillPanel ? 'grid-cols-2 xl:grid-cols-4' : 'grid-cols-2 md:grid-cols-4'
            }`}
          >
            <button
              type="button"
              onClick={onOpenProfile}
              className="menu-stat-tile text-left rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer hover:border-menu-indigo-bright"
            >
              <span className="menu-medallion-indigo inline-flex items-center justify-center w-10 h-10 rounded-full shrink-0">
                <Icon name={pct > 0 ? 'verified' : 'badge'} filled={pct > 0} className="text-[19px]" />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-mono text-[16px] font-bold text-menu-indigo-deep tabular-nums leading-tight">
                  {pct}% off
                </span>
                <span className="text-[11px] font-semibold text-menu-muted truncate">
                  {roleDisplayName}
                </span>
              </span>
            </button>

            <div className="menu-stat-tile rounded-2xl p-3.5 flex items-center gap-3">
              <span className="menu-medallion-teal inline-flex items-center justify-center w-10 h-10 rounded-full shrink-0">
                <Icon name="restaurant" className="text-[19px]" />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-mono text-[16px] font-bold text-menu-indigo-deep tabular-nums leading-tight">
                  {totalRemaining}
                </span>
                <span className="text-[11px] font-semibold text-menu-muted truncate">
                  {lang === 'hi' ? 'थाली शेष' : lang === 'bn' ? 'থালি বাকি' : 'Portions left'}
                </span>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setOnlyFavorites((prev) => !prev);
                if (activeTab !== 'menu') onTabChange('menu');
              }}
              className="menu-stat-tile text-left rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer hover:border-menu-coral"
            >
              <span className="menu-medallion-coral inline-flex items-center justify-center w-10 h-10 rounded-full shrink-0">
                <Icon name="favorite" filled className="text-[18px]" />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-mono text-[16px] font-bold text-menu-indigo-deep tabular-nums leading-tight">
                  {favorites.length}
                </span>
                <span className="text-[11px] font-semibold text-menu-muted truncate">
                  {onlyFavorites ? 'Showing favs' : 'Favorites'}
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setPaymentMethod('Campus Wallet');
                setPaymentError('');
                onTabChange('payment');
              }}
              className="menu-stat-tile text-left rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer hover:border-menu-marigold"
            >
              <span className="menu-medallion-marigold inline-flex items-center justify-center w-10 h-10 rounded-full shrink-0">
                <Icon name="account_balance_wallet" filled className="text-[19px]" />
              </span>
              <span className="flex flex-col min-w-0">
                <span className="font-mono text-[15px] font-bold text-menu-indigo-deep tabular-nums leading-tight truncate">
                  {formatINR(wallet.balance)}
                </span>
                <span className="text-[11px] font-semibold text-menu-muted truncate">
                  Campus Wallet
                </span>
              </span>
            </button>
          </section>

          {/* Compact Utility Row keeping Ask Bhaiya & View ID always visible */}
          <div className="flex items-center justify-between gap-4 flex-wrap text-[13px] px-1">
            <span className="text-menu-muted tabular-nums">
              {thalisLeftLabel} · {pct}% {roleDisplayName}{' '}
              {lang === 'hi' ? 'सक्रिय' : lang === 'bn' ? 'সক্রিয়' : 'active'}
            </span>
            <div className="flex items-center gap-5 shrink-0">
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                className="inline-flex items-center gap-1.5 font-bold text-menu-indigo hover:text-menu-coral-deep transition-colors cursor-pointer whitespace-nowrap"
              >
                <Icon name="voice_chat" filled className="text-body-md text-menu-coral" />
                <span>Ask Bhaiya</span>
              </button>
              <button
                type="button"
                onClick={onOpenProfile}
                className="font-bold text-menu-coral-deep hover:underline cursor-pointer whitespace-nowrap"
              >
                {t('View ID')}
              </button>
            </div>
          </div>

          {/* Active Special Day Offer Notice (shimmering celebratory gradient ribbon) */}
          {activeDayOffers.length > 0 && (
            <section
              className="menu-shimmer relative rounded-2xl text-white border border-menu-marigold/75 px-5 py-4 flex items-center justify-between gap-4 flex-wrap shadow-[0_12px_28px_rgba(38,35,92,0.2)]"
              style={{
                background: 'linear-gradient(110deg, #26235C 0%, #4C46A6 42%, #C23E2D 88%, #E85D4A 100%)',
              }}
            >
              <div className="flex items-center gap-3 relative z-10">
                <span className="menu-medallion-marigold inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0">
                  <Icon name="celebration" filled className="text-title-md" />
                </span>
                <span className="text-[14px] font-bold leading-snug">
                  Today&apos;s Special Offer:{' '}
                  {activeDayOffers
                    .map(
                      (o) =>
                        `${o.label} (${o.discountPct}% off${
                          o.category === 'all' ? ' all items' : ` ${o.category}`
                        })`
                    )
                    .join(' · ')}
                </span>
              </div>
              <span className="relative z-10 text-[12px] font-bold text-menu-marigold-soft whitespace-nowrap tracking-[0.02em]">
                Today only
              </span>
            </section>
          )}

          {/* Inline Feedback Banner */}
          {actionBanner && (
            <div
              role="status"
              className={`rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-[13px] font-semibold shadow-sm ${
                actionBanner.tone === 'error'
                  ? 'bg-menu-coral-soft text-[#8C2014] border-menu-coral/40'
                  : actionBanner.tone === 'info'
                    ? 'bg-menu-marigold-soft text-[#6D4400] border-menu-marigold/65'
                    : 'bg-menu-teal-soft text-[#0F4D47] border-menu-teal/35'
              }`}
            >
              <span>{actionBanner.text}</span>
              <button
                type="button"
                onClick={() => setActionBanner(null)}
                aria-label="Dismiss notice"
                className="p-1 rounded-full hover:bg-black/5 cursor-pointer shrink-0"
              >
                <Icon name="close" className="text-body-md" />
              </button>
            </div>
          )}

          {/* SECTION: MENU */}
          {activeTab === 'menu' && (
            <div className="flex flex-col gap-7">
              {/* Vibrant Gradient-Framed Featured Chef-Specials Showcase Banner */}
              {activeFeatured && !searchQuery.trim() && !hasActiveFilters && (
                <section
                  aria-label="Featured chef specials"
                  className="relative rounded-[22px] overflow-hidden border border-menu-marigold/75 min-h-[296px] sm:min-h-[340px] flex flex-col justify-end text-white shadow-[0_20px_44px_rgba(38,35,92,0.24)]"
                  style={{
                    background: 'linear-gradient(135deg, #1E1B4B 0%, #35307A 52%, #C23E2D 100%)',
                  }}
                >
                  <FoodImage
                    key={activeFeatured.id}
                    src={activeFeatured.img}
                    alt={activeFeatured.name}
                    category={activeFeatured.category}
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700"
                  />
                  {/* Measured Royal Indigo + Coral contrast scrim for crisp readability */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(95deg, rgba(26,23,66,0.95) 0%, rgba(44,39,106,0.82) 48%, rgba(194,62,45,0.24) 100%)',
                    }}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(26,23,66,0.28) 0%, rgba(26,23,66,0.12) 42%, rgba(26,23,66,0.86) 100%)',
                    }}
                  />
                  {/* Top Tri-Color Ribbon Hairline */}
                  <div
                    aria-hidden="true"
                    className="absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-menu-marigold via-menu-coral to-menu-indigo-bright z-10"
                  />
                  <MenuCornerOrnament position="tl" color="#F2A922" />
                  <MenuCornerOrnament position="bl" color="#F2A922" />
                  <MenuCornerOrnament position="br" color="#FFB3A7" />

                  {/* Top carousel controls */}
                  {featuredList.length > 1 && (
                    <div className="absolute top-4 right-4 sm:top-5 sm:right-5 z-10 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFeaturedIndex((prev) => (prev - 1 + featuredList.length) % featuredList.length)
                        }
                        aria-label="Previous chef special"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-menu-indigo-deep/80 hover:bg-menu-indigo border border-menu-marigold/60 text-white transition-colors cursor-pointer"
                      >
                        <Icon name="chevron_left" className="text-title-md" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeaturedIndex((prev) => (prev + 1) % featuredList.length)}
                        aria-label="Next chef special"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-menu-indigo-deep/80 hover:bg-menu-indigo border border-menu-marigold/60 text-white transition-colors cursor-pointer"
                      >
                        <Icon name="chevron_right" className="text-title-md" />
                      </button>
                    </div>
                  )}

                  {/* Spotlight copy & direct add CTA */}
                  <div className="relative z-10 p-6 sm:p-8 flex flex-col gap-3 max-w-xl">
                    <div className="flex items-center gap-2 text-[12px] font-bold tracking-[0.04em] text-menu-marigold">
                      <span>
                        {activeFeaturedOffer?.offerLabel
                          ? activeFeaturedOffer.offerLabel
                          : "Chef's Spotlight"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#F1EFFF]/90">{activeFeatured.kitchen}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#F1EFFF]/90">Ready in {activeFeatured.prep}</span>
                    </div>

                    <h2
                      className="font-headline font-semibold text-white leading-[1.08] tracking-[-0.02em]"
                      style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.55rem)', textWrap: 'balance' }}
                    >
                      {activeFeatured.name}
                    </h2>

                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-[22px] font-bold text-menu-marigold-soft tabular-nums">
                        {formatINR(activeFeaturedDiscounted)}
                      </span>
                      {activeFeaturedDiscounted < activeFeatured.price && (
                        <span className="font-mono text-[14px] text-white/65 line-through tabular-nums">
                          {formatINR(activeFeatured.price)}
                        </span>
                      )}
                      <span className="text-[12px] font-semibold text-[#FFC2B8] tabular-nums">
                        {activeFeaturedRemaining} left today
                      </span>
                    </div>

                    <div className="pt-2 flex items-center gap-4 flex-wrap">
                      {activeFeaturedQty === 0 ? (
                        <button
                          type="button"
                          disabled={activeFeaturedRemaining <= 0}
                          onClick={() => onUpdateQty(activeFeatured.id, 1)}
                          className="menu-shimmer inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-menu-coral-deep to-menu-coral hover:from-[#D44634] hover:to-[#F06B58] border border-menu-marigold/75 text-white text-label-md shadow-[0_8px_20px_rgba(232,93,74,0.35)] transition-all duration-state-change disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Icon name="add" className="text-title-md text-menu-marigold-soft" />
                          <span>Add to bill</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-2 p-1 rounded-full bg-menu-indigo-deep/90 border border-menu-marigold/75">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(activeFeatured.id, -1)}
                            aria-label={`Decrease ${activeFeatured.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/12 hover:bg-white/22 text-white cursor-pointer"
                          >
                            <Icon name="remove" className="text-body-md" />
                          </button>
                          <span className="font-mono text-mono-md text-menu-marigold-soft w-6 text-center tabular-nums">
                            {activeFeaturedQty}
                          </span>
                          <button
                            type="button"
                            disabled={activeFeaturedRemaining <= 0}
                            onClick={() => onUpdateQty(activeFeatured.id, 1)}
                            aria-label={`Increase ${activeFeatured.name}`}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-menu-coral hover:bg-menu-coral-deep text-white disabled:opacity-40 cursor-pointer"
                          >
                            <Icon name="add" className="text-body-md" />
                          </button>
                        </div>
                      )}

                      {featuredList.length > 1 && (
                        <div
                          className="flex items-center gap-2"
                          role="tablist"
                          aria-label="Chef special slides"
                        >
                          {featuredList.map((f, idx) => {
                            const active = idx === featuredIndex % featuredList.length;
                            return (
                              <button
                                key={f.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                aria-label={`Show ${f.name}`}
                                onClick={() => setFeaturedIndex(idx)}
                                className={`h-[4px] rounded-full transition-all duration-200 cursor-pointer ${
                                  active
                                    ? 'w-9 bg-menu-marigold'
                                    : 'w-4 bg-white/35 hover:bg-white/65'
                                }`}
                              />
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Ornamental Tri-Color Divider */}
              {activeFeatured && !searchQuery.trim() && !hasActiveFilters && <MenuFestiveDivider />}

              {/* Heading, Search & Category Controls */}
              <section className="flex flex-col gap-5">
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <h1 className="font-headline text-[31px] leading-[1.15] font-semibold tracking-[-0.015em] text-menu-indigo-deep">
                      {t('Open on Campus')}
                    </h1>
                    <p className="text-body-sm text-menu-muted tabular-nums">
                      {optionsCountLabel} · Instant {roleDisplayName} savings applied on every dish
                    </p>
                  </div>
                  <label className="relative flex items-center w-full sm:w-80">
                    <Icon
                      name="search"
                      className="absolute left-3.5 text-title-md text-menu-indigo-bright pointer-events-none"
                    />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search any thali, bowl, dosa, coffee..."
                      aria-label="Search campus food"
                      className="w-full rounded-full bg-white border border-menu-border pl-10 pr-4 py-2.5 text-body-md text-menu-ink placeholder:text-menu-muted/75 shadow-[0_4px_14px_rgba(38,35,92,0.05)] focus:outline-none focus:border-menu-indigo focus:ring-2 focus:ring-menu-marigold/40"
                    />
                  </label>
                </div>

                {/* Category Signature Chips & Filter Bar */}
                <div className="flex flex-col gap-3">
                  <div
                    className="flex items-center gap-2 flex-wrap"
                    role="group"
                    aria-label="Kitchen categories"
                  >
                    {chipData.map((chip) => {
                      const isActive = category === chip.id && !searchQuery.trim();
                      const style = CATEGORY_STYLE_MAP[chip.id];
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          aria-pressed={isActive}
                          onClick={() => {
                            setCategory(chip.id);
                            setSearchQuery('');
                          }}
                          className={`px-4 py-2 rounded-full text-label-md transition-all duration-state-change whitespace-nowrap cursor-pointer ${
                            isActive
                              ? style.activeChip
                              : 'bg-white border border-menu-border text-menu-ink hover:border-menu-indigo-bright hover:bg-menu-indigo-soft/60'
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Diet, Budget, Prep-Time, Favorites & Sort Bar */}
                  <div className="flex items-center justify-between gap-3 flex-wrap pt-2.5 border-t border-menu-border/80">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(
                        [
                          { id: 'veg', label: 'Veg only' },
                          { id: 'nonveg', label: 'Non-veg' },
                        ] as const
                      ).map((opt) => {
                        const active = dietFilter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setDietFilter(active ? 'all' : opt.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? opt.id === 'veg'
                                  ? 'bg-menu-teal-soft border-menu-teal text-[#0F4D47]'
                                  : 'bg-menu-coral-soft border-menu-coral text-[#8C2014]'
                                : 'bg-white/80 border-menu-border text-menu-muted hover:text-menu-ink hover:border-menu-indigo-bright'
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`inline-flex items-center justify-center w-3 h-3 rounded-[2px] border ${
                                opt.id === 'veg' ? 'border-[#16796F]' : 'border-[#C23E2D]'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  opt.id === 'veg' ? 'bg-[#16796F]' : 'bg-[#C23E2D]'
                                }`}
                              />
                            </span>
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}

                      {(
                        [
                          { id: '120', label: 'Under ₹120' },
                          { id: '180', label: 'Under ₹180' },
                        ] as const
                      ).map((opt) => {
                        const active = budgetFilter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setBudgetFilter(active ? 'all' : opt.id)}
                            className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                              active
                                ? 'bg-menu-marigold-soft border-menu-marigold text-[#6D4400]'
                                : 'bg-white/80 border-menu-border text-menu-muted hover:text-menu-ink hover:border-menu-marigold'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}

                      {(
                        [
                          { id: '6', label: '≤ 6 min' },
                          { id: '10', label: '≤ 10 min' },
                        ] as const
                      ).map((opt) => {
                        const active = prepFilter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => setPrepFilter(active ? 'all' : opt.id)}
                            className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                              active
                                ? 'bg-menu-indigo-soft border-menu-indigo-bright text-menu-indigo-deep'
                                : 'bg-white/80 border-menu-border text-menu-muted hover:text-menu-ink hover:border-menu-indigo-bright'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        aria-pressed={onlyFavorites}
                        onClick={() => setOnlyFavorites((prev) => !prev)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                          onlyFavorites
                            ? 'bg-menu-coral-soft border-menu-coral text-menu-coral-deep'
                            : 'bg-white/80 border-menu-border text-menu-muted hover:text-menu-ink hover:border-menu-coral'
                        }`}
                      >
                        <Icon
                          name="favorite"
                          filled={onlyFavorites}
                          className={`text-[14px] ${onlyFavorites ? 'text-menu-coral' : ''}`}
                        />
                        <span>Favorites{favorites.length > 0 ? ` (${favorites.length})` : ''}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2.5 ml-auto">
                      {(hasActiveFilters || searchQuery.trim() || category !== 'all') && (
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className="text-[12px] font-bold text-menu-coral-deep hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Clear filters
                        </button>
                      )}
                      <select
                        aria-label="Sort dishes"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as 'default' | 'price_asc' | 'prep_asc')}
                        className="rounded-lg bg-white border border-menu-border px-2.5 py-1.5 text-[12px] font-semibold text-menu-ink focus:outline-none focus:border-menu-indigo"
                      >
                        <option value="default">Sort: Featured</option>
                        <option value="price_asc">Price: Low to High</option>
                        <option value="prep_asc">Prep Time: Fastest</option>
                      </select>
                    </div>
                  </div>
                </div>
              </section>

              {/* Colorful Photo-Forward Food Cards */}
              {filteredItems.length === 0 ? (
                <div className="menu-indigo-frame relative rounded-2xl p-8 flex items-center justify-between gap-4 flex-wrap">
                  <MenuCornerOrnament position="tl" color="#35307A" />
                  <MenuCornerOrnament position="br" color="#E85D4A" />
                  <div className="flex items-center gap-4">
                    <span className="menu-medallion-coral inline-flex items-center justify-center w-11 h-11 rounded-full shrink-0">
                      <Icon name="inventory_2" className="text-title-md" />
                    </span>
                    <div className="flex flex-col gap-1">
                      <span className="font-title text-title-md text-menu-indigo-deep">
                        {onlyFavorites && favorites.length === 0
                          ? 'No favorite dishes saved yet'
                          : searchQuery.trim()
                            ? `"${searchQuery.trim()}" has no matching dishes`
                            : 'No dishes match these filters'}
                      </span>
                      <p className="text-body-sm text-menu-muted">
                        {onlyFavorites && favorites.length === 0
                          ? 'Tap the heart on any dish card to save your go-to meals.'
                          : 'Try clearing a filter or searching for another thali, bowl, or drink.'}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-5 py-2 rounded-full bg-gradient-to-r from-menu-coral-deep to-menu-coral text-white text-label-md cursor-pointer"
                  >
                    Show all dishes
                  </button>
                </div>
              ) : (
                <section
                  className={`grid gap-5 lg:gap-6 items-stretch ${
                    showBillPanel
                      ? 'grid-cols-1 lg:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
                  }`}
                >
                  {filteredItems.map((item) => {
                    const qty = cart[item.id] || 0;
                    const remaining = item.stock - qty;
                    const isOutOfStock = remaining <= 0;
                    const itemOffer = getItemOfferForDate(item, specialOffers, todayISO);
                    const discounted = itemOffer.effectiveBasePrice * (1 - discountRate);
                    const hasAnyDiscount = discounted < item.price;
                    const stockText = isOutOfStock
                      ? t('Out of stock')
                      : lang === 'hi'
                        ? `${remaining} शेष`
                        : lang === 'bn'
                          ? `${remaining}টি বাকি`
                          : `${remaining} left`;
                    const stockTone = isOutOfStock
                      ? 'text-menu-coral-deep font-semibold'
                      : remaining <= 4
                        ? 'text-menu-marigold-deep font-semibold'
                        : 'text-menu-teal font-semibold';

                    const isVeg = isDishVegetarian(item);
                    const isFav = favoriteSet.has(item.id);
                    const catStyle = CATEGORY_STYLE_MAP[item.category];

                    return (
                      <article
                        key={item.id}
                        className={`menu-dish-card ${catStyle.cardHover} group h-full rounded-[18px] overflow-hidden flex flex-col justify-between`}
                      >
                        <div>
                          {/* Slim Category-Signature Gradient Top Bar */}
                          <div
                            aria-hidden="true"
                            className={`h-[3px] w-full bg-gradient-to-r ${catStyle.topBar}`}
                          />

                          {/* Photo-Forward 4:3 Image with Optional Offer Corner Ribbon */}
                          <div className="relative overflow-hidden bg-menu-indigo-soft/40">
                            <FoodImage
                              src={item.img}
                              alt={item.name}
                              category={item.category}
                              className={`w-full aspect-[4/3] object-cover transition-transform duration-500 ease-out group-hover:scale-[1.045] ${
                                isOutOfStock ? 'grayscale-[45%] opacity-80' : ''
                              }`}
                            />

                            {/* Decorative Ribbon ONLY when item has a real today's offer */}
                            {itemOffer.offerLabel && !isOutOfStock && (
                              <div className="menu-offer-ribbon absolute top-3 left-0 z-10 px-3 py-1 rounded-r-full text-[11px] font-bold text-white tracking-[0.02em]">
                                {itemOffer.offerDiscountPct > 0
                                  ? `${itemOffer.offerDiscountPct}% off`
                                  : 'Special'}
                              </div>
                            )}

                            <button
                              type="button"
                              aria-pressed={isFav}
                              aria-label={
                                isFav
                                  ? `Remove ${item.name} from favorites`
                                  : `Save ${item.name} to favorites`
                              }
                              onClick={() => onToggleFavorite(item.id)}
                              className={`absolute top-3 right-3 z-10 inline-flex items-center justify-center w-9 h-9 rounded-full border transition-all cursor-pointer ${
                                isFav
                                  ? 'bg-menu-coral-deep border-menu-marigold/80 text-white shadow-[0_6px_16px_rgba(232,93,74,0.4)]'
                                  : 'bg-menu-indigo-deep/70 hover:bg-menu-indigo border-white/30 text-white'
                              }`}
                            >
                              <Icon
                                name="favorite"
                                filled={isFav}
                                className="text-[18px]"
                              />
                            </button>
                            {isOutOfStock && (
                              <div className="absolute inset-0 bg-[#1E1B3A]/52 flex items-center justify-center">
                                <span className="text-[13px] font-bold tracking-[0.04em] text-white">
                                  {t('Out of stock')}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Clean Unboxed Metadata */}
                          <div className="p-5 flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2 text-[12px] text-menu-muted">
                              <span className="inline-flex items-center gap-1.5 min-w-0">
                                <span
                                  aria-label={isVeg ? 'Vegetarian' : 'Non-vegetarian'}
                                  title={isVeg ? 'Vegetarian' : 'Non-vegetarian'}
                                  className={`inline-flex items-center justify-center w-3.5 h-3.5 rounded-[2px] border shrink-0 ${
                                    isVeg ? 'border-[#16796F]' : 'border-[#C23E2D]'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      isVeg ? 'bg-[#16796F]' : 'bg-[#C23E2D]'
                                    }`}
                                  />
                                </span>
                                <span className="truncate">
                                  {item.kitchen} · {item.prep}
                                </span>
                              </span>
                              <span className={`tabular-nums shrink-0 ${stockTone}`}>
                                {stockText}
                              </span>
                            </div>

                            <h2 className="font-headline text-[19px] font-semibold leading-[1.28] text-menu-indigo-deep">
                              {item.name}
                            </h2>

                            {itemOffer.offerLabel && (
                              <p className="text-[12px] font-bold text-menu-coral-deep">
                                {itemOffer.offerLabel}
                                {itemOffer.offerDiscountPct > 0
                                  ? ` · ${itemOffer.offerDiscountPct}% off today`
                                  : ' · Today only'}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Crisp Price Baseline & Tactile Quick-Add / Stepper */}
                        <footer className="px-5 pb-5 pt-2 flex items-center justify-between gap-3">
                          <div className="flex items-baseline gap-2">
                            <span className={`font-mono text-[18px] font-bold tabular-nums ${catStyle.priceTone}`}>
                              {formatINR(discounted)}
                            </span>
                            {hasAnyDiscount && (
                              <span className="font-mono text-[12px] text-menu-muted/75 line-through tabular-nums">
                                {formatINR(item.price)}
                              </span>
                            )}
                          </div>

                          {qty === 0 ? (
                            <button
                              type="button"
                              disabled={isOutOfStock}
                              onClick={() => onUpdateQty(item.id, 1)}
                              aria-label={`Add ${item.name}`}
                              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-label-md transition-all duration-state-change whitespace-nowrap ${
                                isOutOfStock
                                  ? 'bg-menu-indigo-soft/60 text-menu-muted opacity-55 cursor-not-allowed'
                                  : `bg-menu-indigo-soft/75 text-menu-indigo-deep border border-menu-border ${catStyle.addBtnHover} cursor-pointer`
                              }`}
                            >
                              <Icon name="add" className="text-body-md" />
                              <span>Add</span>
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-1 p-1 rounded-full bg-gradient-to-r from-menu-indigo-deep to-menu-indigo text-white border border-menu-marigold/70 shadow-sm">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, -1)}
                                aria-label={`Decrease ${item.name}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded-full hover:bg-white/15 cursor-pointer"
                              >
                                <Icon name="remove" className="text-body-md" />
                              </button>
                              <span className="font-mono text-mono-md text-menu-marigold-soft w-5 text-center tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => onUpdateQty(item.id, 1)}
                                aria-label={`Increase ${item.name}`}
                                className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-menu-coral hover:bg-menu-coral-deep text-white disabled:opacity-40 cursor-pointer"
                              >
                                <Icon name="add" className="text-body-md" />
                              </button>
                            </div>
                          )}
                        </footer>
                      </article>
                    );
                  })}
                </section>
              )}
            </div>
          )}

          {/* SECTION: MY ORDERS */}
          {activeTab === 'orders' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[31px] font-semibold text-menu-indigo-deep">
                  {t('My Orders')}
                </h1>
                <p className="text-body-sm text-menu-muted">
                  Track every dish individually as each campus kitchen prepares it.
                </p>
              </div>

              {selectedItems.length === 0 && confirmedOrders.length === 0 ? (
                <article className="menu-indigo-frame relative rounded-2xl p-10 flex flex-col items-center text-center gap-3">
                  <MenuCornerOrnament position="tl" color="#35307A" />
                  <MenuCornerOrnament position="br" color="#F2A922" />
                  <span className="menu-medallion-marigold inline-flex items-center justify-center w-12 h-12 rounded-full">
                    <Icon name="receipt_long" className="text-title-lg" />
                  </span>
                  <h2 className="font-headline text-headline-sm text-menu-indigo-deep">
                    {t('No orders yet')}
                  </h2>
                  <p className="text-body-sm text-menu-muted max-w-sm">
                    {t('Add any food or thali from the menu to see it here with its price.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => onTabChange('menu')}
                    className="mt-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-menu-coral-deep to-menu-coral text-white text-label-md hover:opacity-95 shadow-sm transition-opacity cursor-pointer"
                  >
                    {t('Browse all kitchens')}
                  </button>
                </article>
              ) : (
                <div className="flex flex-col gap-5">
                  {/* Pending Draft Cart Items */}
                  {selectedItems.length > 0 && (
                    <div className="menu-indigo-frame rounded-2xl overflow-hidden divide-y divide-menu-border/75">
                      <div className="px-5 py-3.5 bg-gradient-to-r from-menu-marigold-soft via-[#FFF9EC] to-menu-coral-soft/60 flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-menu-indigo-deep">
                          In your current bill ({totalCount} {totalCount === 1 ? 'item' : 'items'})
                        </span>
                        <button
                          type="button"
                          onClick={handlePayCta}
                          className="text-[12px] font-bold text-menu-coral-deep hover:underline cursor-pointer"
                        >
                          Proceed to pay
                        </button>
                      </div>
                      {selectedItems.map((item) => {
                        const lineOriginal = item.qty * item.price;
                        const lineDiscounted = item.qty * item.effectiveBasePrice * (1 - discountRate);
                        return (
                          <article
                            key={`draft-${item.id}`}
                            className="p-5 flex items-center justify-between gap-4"
                          >
                            <div className="flex flex-col gap-1 min-w-0">
                              <span className="text-[12px] text-menu-muted">
                                {t('In your order')} · {item.kitchen} · {item.prep}
                              </span>
                              <span className="font-headline text-[18px] font-semibold text-menu-indigo-deep truncate">
                                {item.name} × {item.qty}
                              </span>
                            </div>
                            <div className="flex flex-col items-end gap-0.5 shrink-0">
                              <span className="font-mono text-mono-md font-bold text-menu-coral-deep tabular-nums">
                                {formatINR(lineDiscounted)}
                              </span>
                              {lineDiscounted < lineOriginal && (
                                <span className="text-body-sm text-menu-muted line-through tabular-nums">
                                  {formatINR(lineOriginal)}
                                </span>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}

                  {/* Orders Grouped by Token with Reorder & Track */}
                  {tokenSummaries.map((group) => {
                    const statusBadgeColor =
                      group.status === 'Prepared'
                        ? 'text-[#9DF0E7]'
                        : group.status === 'Cancelled' || group.status === 'Rejected'
                          ? 'text-[#FFC2B8]'
                          : 'text-menu-marigold';

                    return (
                      <article
                        key={group.token}
                        className="menu-indigo-frame rounded-2xl overflow-hidden"
                      >
                        <div
                          className="text-white px-5 py-4 flex items-center justify-between gap-3 flex-wrap"
                          style={{
                            background: 'linear-gradient(100deg, #26235C 0%, #35307A 68%, #4C46A6 100%)',
                          }}
                        >
                          <div className="flex items-center gap-3">
                            <span className="menu-medallion-marigold inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0">
                              <Icon name="confirmation_number" filled className="text-body-lg" />
                            </span>
                            <div className="flex flex-col">
                              <span className="font-mono text-[17px] font-bold text-menu-marigold-soft tabular-nums leading-tight">
                                #{group.token}
                              </span>
                              <span className={`text-[12px] font-semibold ${statusBadgeColor}`}>
                                {group.preparedCount > 0 && group.preparedCount < group.activeCount
                                  ? `${group.preparedCount}/${group.activeCount} ${t('Prepared')}`
                                  : t(group.status)}
                                {group.time ? ` · ${group.time}` : ''}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleReorderClick(group.items)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/12 hover:bg-white/22 border border-white/25 text-white text-[12px] font-semibold transition-colors cursor-pointer"
                            >
                              <Icon name="replay" className="text-[14px]" />
                              <span>Reorder</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTrackingToken(group.token);
                                setConfirmCancelToken(null);
                                onTabChange('tracking');
                              }}
                              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-menu-coral-deep to-menu-coral text-white text-[12px] font-bold hover:opacity-95 transition-opacity cursor-pointer"
                            >
                              <span>Track</span>
                            </button>
                          </div>
                        </div>

                        <div className="divide-y divide-menu-border/75">
                          {group.items.map((order, idx) => {
                            const catalogItem = catalog.find((c) => c.id === order.id);
                            const isItemPrepared = order.status === 'Prepared' || order.status === 'Ready';
                            const isItemPreparing = order.status === 'Preparing';
                            const isItemRejected =
                              order.status === 'Rejected' || order.status === 'Cancelled';
                            const statusColor = isItemPrepared
                              ? 'text-menu-teal font-semibold'
                              : isItemPreparing
                                ? 'text-menu-marigold-deep font-semibold'
                                : isItemRejected
                                  ? 'text-menu-coral-deep font-semibold'
                                  : 'text-menu-indigo font-semibold';
                            const statusLabel = isItemPrepared ? t('Prepared') : t(order.status);
                            const lineOriginal = Number(order.price || 0) + Number(order.saved || 0);

                            return (
                              <div
                                key={`${order.token}-${order.id}-${idx}`}
                                className="px-5 py-4 flex items-center justify-between gap-4"
                              >
                                <div className="flex flex-col gap-0.5 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap text-[12px]">
                                    <span className={`inline-flex items-center gap-1 ${statusColor}`}>
                                      {isItemPrepared && (
                                        <Icon name="check_circle" filled className="text-body-sm" />
                                      )}
                                      {statusLabel}
                                    </span>
                                    <span aria-hidden="true" className="text-menu-border">·</span>
                                    <span className="text-menu-muted">
                                      {catalogItem ? `${order.kitchen} · ${catalogItem.prep}` : order.kitchen}
                                    </span>
                                  </div>
                                  <span className="font-headline text-[17px] font-semibold text-menu-indigo-deep truncate">
                                    {order.name} × {order.qty}
                                  </span>
                                </div>
                                <div className="flex flex-col items-end gap-0.5 shrink-0">
                                  <span className="font-mono text-mono-md font-bold text-menu-coral-deep tabular-nums">
                                    {formatINR(Number(order.price || 0))}
                                  </span>
                                  {Number(order.saved || 0) > 0 && (
                                    <span className="text-body-sm text-menu-muted line-through tabular-nums">
                                      {formatINR(lineOriginal)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* SECTION: ORDER TRACKING */}
          {activeTab === 'tracking' && (
            <section className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[31px] font-semibold text-menu-indigo-deep">
                  {t('Live Order Tracking')}
                </h1>
                <p className="text-body-sm text-menu-muted">
                  Select any order token below to inspect preparation status or cancel before cooking begins.
                </p>
              </div>

              {!trackedSummary ? (
                <article className="menu-indigo-frame relative rounded-2xl p-10 flex flex-col items-center text-center gap-3">
                  <MenuCornerOrnament position="tl" color="#35307A" />
                  <MenuCornerOrnament position="br" color="#E85D4A" />
                  <span className="menu-medallion-indigo inline-flex items-center justify-center w-12 h-12 rounded-full">
                    <Icon name="local_shipping" className="text-title-lg" />
                  </span>
                  <h2 className="font-headline text-headline-sm text-menu-indigo-deep">
                    {t('No confirmed order yet')}
                  </h2>
                  <p className="text-body-sm text-menu-muted max-w-sm">
                    {t('Select any food or thali and complete payment in Your Bill to confirm and track your order.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => onTabChange('menu')}
                    className="mt-2 px-6 py-2.5 rounded-full bg-gradient-to-r from-menu-coral-deep to-menu-coral text-white text-label-md hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    {t('Browse all kitchens')}
                  </button>
                </article>
              ) : (
                <div className="flex flex-col gap-4">
                  {/* Multi-Token Selector Strip */}
                  {tokenSummaries.length > 1 && (
                    <div
                      className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3"
                      role="tablist"
                      aria-label="Active order tokens"
                    >
                      {tokenSummaries.map((grp) => {
                        const isSelected = grp.token === trackedSummary.token;
                        const statusTextColor =
                          grp.status === 'Cancelled' || grp.status === 'Rejected'
                            ? isSelected
                              ? 'text-[#FFC2B8]'
                              : 'text-menu-coral-deep'
                            : grp.status === 'Prepared'
                              ? isSelected
                                ? 'text-[#9DF0E7]'
                                : 'text-menu-teal'
                              : isSelected
                                ? 'text-menu-marigold'
                                : 'text-menu-indigo';
                        return (
                          <button
                            key={grp.token}
                            type="button"
                            role="tab"
                            aria-selected={isSelected}
                            onClick={() => {
                              setSelectedTrackingToken(grp.token);
                              setConfirmCancelToken(null);
                            }}
                            className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer ${
                              isSelected
                                ? 'bg-gradient-to-br from-menu-indigo-deep to-menu-indigo text-white border-menu-marigold/75 shadow-[0_8px_20px_rgba(38,35,92,0.2)]'
                                : 'bg-white text-menu-ink border-menu-border hover:border-menu-indigo-bright'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[13px] font-bold tabular-nums">
                                #{grp.token}
                              </span>
                              <span className={`text-[11px] font-bold ${statusTextColor}`}>
                                {t(grp.status)}
                              </span>
                            </div>
                            <p
                              className={`text-[12px] mt-1 truncate tabular-nums ${
                                isSelected ? 'text-white/80' : 'text-menu-muted'
                              }`}
                            >
                              {grp.count} {grp.count === 1 ? 'item' : 'items'} · {formatINR(grp.total)}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Selected Token Detail Card */}
                  <article className="menu-indigo-frame relative rounded-2xl overflow-hidden">
                    <div
                      aria-hidden="true"
                      className="h-1.5 w-full bg-gradient-to-r from-menu-indigo via-menu-marigold to-menu-coral"
                    />
                    <MenuCornerOrnament position="tr" color="#F2A922" />
                    <MenuCornerOrnament position="bl" color="#E85D4A" />
                    <div className="p-6 sm:p-8 flex flex-col gap-6">
                      <div className="flex items-start justify-between gap-4 flex-wrap pb-5 border-b border-dashed border-[#D7B46E]">
                        <div className="flex flex-col gap-1">
                          <span className="font-mono text-[13px] font-bold text-menu-marigold-deep tabular-nums">
                            Token #{trackedSummary.token}
                            {trackedSummary.time ? ` · ${trackedSummary.time}` : ''}
                          </span>
                          <h2 className="font-headline text-[25px] font-semibold text-menu-indigo-deep">
                            {trackedSummary.kitchenLabel}
                          </h2>
                          <p className="text-body-sm text-menu-muted tabular-nums">
                            {trackedSummary.count}{' '}
                            {trackedSummary.count === 1 ? 'item' : 'items'} ·{' '}
                            {isCancelled ? 'Was ' : 'Paid '}
                            {formatINR(trackedSummary.total)}
                            {trackedSummary.paymentMethod ? ` via ${trackedSummary.paymentMethod}` : ''}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-[14px] font-bold ${
                            isRejected || isCancelled ? 'text-menu-coral-deep' : 'text-menu-teal'
                          }`}
                        >
                          <Icon
                            name={
                              isPrepared
                                ? 'shopping_bag'
                                : isPreparing
                                  ? 'skillet'
                                  : isRejected || isCancelled
                                    ? 'cancel'
                                    : 'check_circle'
                            }
                            filled
                            className="text-title-md"
                          />
                          <span>
                            {t(
                              isPrepared
                                ? 'Prepared'
                                : isPreparing
                                  ? 'Preparing'
                                  : isCancelled
                                    ? 'Cancelled'
                                    : isRejected
                                      ? 'Rejected'
                                      : 'Confirmed'
                            )}
                          </span>
                        </span>
                      </div>

                      {/* 3-Step Preparation Rail */}
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                        <div
                          className={
                            isRejected || isCancelled
                              ? stepErrorCls
                              : isPreparing || isPrepared
                                ? stepDoneCls
                                : stepActiveCls
                          }
                        >
                          <Icon
                            name={isRejected || isCancelled ? 'cancel' : 'check_circle'}
                            filled
                            className="text-title-md"
                          />
                          <span className="text-label-lg">
                            {isCancelled ? 'Cancelled' : isRejected ? 'Rejected' : t('Confirmed')}
                          </span>
                          <span className="text-[12px] opacity-90">
                            {isCancelled
                              ? trackedSummary.paymentMethod === 'Campus Wallet'
                                ? `${formatINR(trackedSummary.total)} refunded to wallet`
                                : 'Order cancelled before cooking'
                              : isRejected
                                ? 'Kitchen could not accept order'
                                : 'Order sent to kitchen'}
                          </span>
                        </div>
                        <div
                          className={
                            isCancelled || isRejected
                              ? stepPendingCls
                              : isPrepared
                                ? stepDoneCls
                                : isPreparing
                                  ? stepActiveCls
                                  : stepPendingCls
                          }
                        >
                          <Icon name="skillet" className="text-title-md" />
                          <span className="text-label-lg">{t('Preparing')}</span>
                          <span className="text-[12px] opacity-90">
                            {isCancelled || isRejected
                              ? 'Stopped'
                              : `${trackedSummary.preparedCount}/${trackedSummary.activeCount} dishes ready`}
                          </span>
                        </div>
                        <div
                          className={
                            !isCancelled && !isRejected && isPrepared ? stepActiveCls : stepPendingCls
                          }
                        >
                          <Icon name="shopping_bag" className="text-title-md" />
                          <span className="text-label-lg">{t('Ready for pickup')}</span>
                          <span className="text-[12px] opacity-90">
                            {isCancelled || isRejected ? 'Not applicable' : `Present #${trackedSummary.token}`}
                          </span>
                        </div>
                      </div>

                      {/* Actions: Inline 2-step Cancel & Reorder */}
                      <div className="flex items-center justify-between gap-3 flex-wrap pt-2 border-t border-menu-border/75">
                        <button
                          type="button"
                          onClick={() => handleReorderClick(trackedSummary.items)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-menu-indigo-soft border border-menu-border text-menu-indigo-deep text-[13px] font-bold hover:border-menu-coral transition-colors cursor-pointer"
                        >
                          <Icon name="replay" className="text-body-md text-menu-coral-deep" />
                          <span>Reorder these items</span>
                        </button>

                        {trackedSummary.canCancel &&
                          (confirmCancelToken === trackedSummary.token ? (
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[12px] font-bold text-menu-coral-deep">
                                Cancel #{trackedSummary.token}?
                              </span>
                              <button
                                type="button"
                                onClick={() => handleConfirmCancel(trackedSummary.token)}
                                className="px-3.5 py-1.5 rounded-full bg-menu-coral-deep text-white text-[12px] font-bold hover:opacity-90 cursor-pointer"
                              >
                                Yes, cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelToken(null)}
                                className="px-3.5 py-1.5 rounded-full border border-menu-border text-menu-ink text-[12px] font-semibold hover:border-menu-indigo cursor-pointer"
                              >
                                Keep order
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelToken(trackedSummary.token)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-menu-coral/55 text-menu-coral-deep text-[13px] font-bold hover:bg-menu-coral-soft transition-colors cursor-pointer"
                            >
                              <Icon name="cancel" className="text-body-md" />
                              <span>Cancel order</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  </article>
                </div>
              )}
            </section>
          )}

          {/* SECTION: PAYMENT OPTIONS */}
          {activeTab === 'payment' && (
            <section className="flex flex-col gap-6">
              <div className="flex items-end justify-between gap-4 flex-wrap">
                <div className="flex flex-col gap-1">
                  <h1 className="font-headline text-[31px] font-semibold text-menu-indigo-deep">
                    {t('Payment Methods')}
                  </h1>
                  <p className="text-body-sm text-menu-muted">
                    Choose your preferred payment option to generate your pickup token.
                  </p>
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-[12px] text-menu-muted">{t('Total payable:')}</span>
                  <span className="font-headline text-[26px] font-semibold text-menu-coral-deep tabular-nums">
                    {formatINR(totalPay)}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-3.5">
                {/* UPI */}
                <label
                  onClick={() => {
                    setPaymentMethod('UPI');
                    setPaymentError('');
                  }}
                  className={`rounded-2xl bg-white border p-5 flex flex-col gap-4 cursor-pointer transition-all duration-state-change shadow-[0_6px_18px_rgba(38,35,92,0.05)] ${
                    paymentMethod === 'UPI'
                      ? 'border-menu-indigo ring-2 ring-menu-indigo/15 bg-menu-indigo-soft/35'
                      : 'border-menu-border hover:border-menu-indigo-bright'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <input
                        type="radio"
                        name="payment-method-tab"
                        value="UPI"
                        checked={paymentMethod === 'UPI'}
                        onChange={() => {
                          setPaymentMethod('UPI');
                          setPaymentError('');
                        }}
                        className="accent-[#35307A] w-4 h-4 shrink-0"
                      />
                      <span className="menu-medallion-indigo inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0">
                        <Icon name="qr_code_2" className="text-[18px]" />
                      </span>
                      <div className="flex flex-col">
                        <span className="text-title-sm text-menu-indigo-deep">
                          {t('UPI (GPay / PhonePe / Paytm)')}
                        </span>
                        <span className="text-body-sm text-menu-muted">
                          {t('Instant UPI collect or QR approval')}
                        </span>
                      </div>
                    </div>
                    <span className="text-[12px] font-bold text-menu-teal shrink-0">
                      {t('Fastest')}
                    </span>
                  </div>
                  {paymentMethod === 'UPI' && (
                    <div className="flex flex-col gap-1.5 pl-7">
                      <span className="text-label-md text-menu-muted">
                        {t('Enter UPI ID')}
                      </span>
                      <input
                        type="text"
                        value={upiId}
                        onChange={(e) => {
                          setUpiId(e.target.value);
                          if (paymentError) setPaymentError('');
                        }}
                        onClick={(e) => e.stopPropagation()}
                        placeholder="yourname@okaxis or 9876543210@ybl"
                        className="w-full rounded-lg bg-white border border-menu-border px-3.5 py-2.5 text-body-md text-menu-ink focus:outline-none focus:border-menu-indigo focus:ring-2 focus:ring-menu-marigold/35"
                      />
                    </div>
                  )}
                </label>

                {/* Card */}
                <label
                  onClick={() => {
                    setPaymentMethod('Card');
                    setPaymentError('');
                  }}
                  className={`rounded-2xl bg-white border p-5 flex flex-col gap-4 cursor-pointer transition-all duration-state-change shadow-[0_6px_18px_rgba(38,35,92,0.05)] ${
                    paymentMethod === 'Card'
                      ? 'border-menu-marigold ring-2 ring-menu-marigold/20 bg-menu-marigold-soft/30'
                      : 'border-menu-border hover:border-menu-marigold'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <input
                      type="radio"
                      name="payment-method-tab"
                      value="Card"
                      checked={paymentMethod === 'Card'}
                      onChange={() => {
                        setPaymentMethod('Card');
                        setPaymentError('');
                      }}
                      className="accent-[#C47B05] w-4 h-4 shrink-0"
                    />
                    <span className="menu-medallion-marigold inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0">
                      <Icon name="credit_card" className="text-[18px]" />
                    </span>
                    <div className="flex flex-col">
                      <span className="text-title-sm text-menu-indigo-deep">
                        {t('Credit / Debit Card')}
                      </span>
                      <span className="text-body-sm text-menu-muted">
                        {t('Visa, Mastercard, RuPay')}
                      </span>
                    </div>
                  </div>
                  {paymentMethod === 'Card' && (
                    <div
                      className="grid grid-cols-1 lg:grid-cols-3 gap-3 pl-7"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => {
                          setCardNumber(e.target.value);
                          if (paymentError) setPaymentError('');
                        }}
                        placeholder="Card number (4242 4242 4242 4242)"
                        className="sm:col-span-3 rounded-lg bg-white border border-menu-border px-3.5 py-2.5 text-body-md text-menu-ink focus:outline-none focus:border-menu-indigo focus:ring-2 focus:ring-menu-marigold/35"
                      />
                      <input
                        type="text"
                        value={cardExp}
                        onChange={(e) => {
                          setCardExp(e.target.value);
                          if (paymentError) setPaymentError('');
                        }}
                        placeholder="MM/YY"
                        className="sm:col-span-2 rounded-lg bg-white border border-menu-border px-3.5 py-2.5 text-body-md text-menu-ink focus:outline-none focus:border-menu-indigo focus:ring-2 focus:ring-menu-marigold/35"
                      />
                      <input
                        type="password"
                        value={cardCvv}
                        onChange={(e) => {
                          setCardCvv(e.target.value);
                          if (paymentError) setPaymentError('');
                        }}
                        placeholder="CVV"
                        className="rounded-lg bg-white border border-menu-border px-3.5 py-2.5 text-body-md text-menu-ink focus:outline-none focus:border-menu-indigo focus:ring-2 focus:ring-menu-marigold/35"
                      />
                    </div>
                  )}
                </label>

                {/* Campus Wallet */}
                <label
                  onClick={() => {
                    setPaymentMethod('Campus Wallet');
                    setPaymentError('');
                  }}
                  className={`rounded-2xl bg-white border p-5 flex flex-col gap-3 cursor-pointer transition-all duration-state-change shadow-[0_6px_18px_rgba(38,35,92,0.05)] ${
                    paymentMethod === 'Campus Wallet'
                      ? 'border-menu-teal ring-2 ring-menu-teal/15 bg-menu-teal-soft/35'
                      : 'border-menu-border hover:border-menu-teal'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3.5">
                      <input
                        type="radio"
                        name="payment-method-tab"
                        value="Campus Wallet"
                        checked={paymentMethod === 'Campus Wallet'}
                        onChange={() => {
                          setPaymentMethod('Campus Wallet');
                          setPaymentError('');
                        }}
                        className="accent-[#16796F] w-4 h-4 shrink-0"
                      />
                      <span className="menu-medallion-teal inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0">
                        <Icon name="account_balance_wallet" filled className="text-[18px]" />
                      </span>
                      <div className="flex flex-col">
                        <span className="text-title-sm text-menu-indigo-deep">{t('Campus Wallet')}</span>
                        <span className="text-body-sm text-menu-muted tabular-nums">
                          Available Balance: {formatINR(wallet.balance)}
                        </span>
                      </div>
                    </div>
                    {wallet.balance < totalPay && totalPay > 0 && (
                      <span className="text-[12px] font-bold text-menu-coral-deep tabular-nums">
                        Needs {formatINR(totalPay - wallet.balance)} more
                      </span>
                    )}
                  </div>
                  {paymentMethod === 'Campus Wallet' && (
                    <div
                      className="pl-7 flex items-center gap-2 flex-wrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[12px] text-menu-muted mr-1">
                        Quick top-up:
                      </span>
                      {[200, 500, 1000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => handleQuickTopUp(amt)}
                          className="px-3.5 py-1 rounded-full bg-white border border-menu-teal/45 text-[12px] font-bold text-menu-teal hover:bg-menu-teal hover:text-white transition-colors cursor-pointer tabular-nums"
                        >
                          +₹{amt}
                        </button>
                      ))}
                    </div>
                  )}
                </label>

                {/* Oakridge Campus Debit */}
                <label
                  onClick={() => {
                    setPaymentMethod('Campus Card');
                    setPaymentError('');
                  }}
                  className={`rounded-2xl bg-white border p-5 flex items-center gap-3.5 cursor-pointer transition-all duration-state-change shadow-[0_6px_18px_rgba(38,35,92,0.05)] ${
                    paymentMethod === 'Campus Card'
                      ? 'border-menu-coral ring-2 ring-menu-coral/15 bg-menu-coral-soft/35'
                      : 'border-menu-border hover:border-menu-coral'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment-method-tab"
                    value="Campus Card"
                    checked={paymentMethod === 'Campus Card'}
                    onChange={() => {
                      setPaymentMethod('Campus Card');
                      setPaymentError('');
                    }}
                    className="accent-[#C23E2D] w-4 h-4 shrink-0"
                  />
                  <span className="menu-medallion-coral inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0">
                    <Icon name="badge" filled className="text-[18px]" />
                  </span>
                  <div className="flex flex-col">
                    <span className="text-title-sm text-menu-indigo-deep">
                      {t('Oakridge Campus Debit')}
                    </span>
                    <span className="text-body-sm text-menu-muted font-mono">
                      ID:{' '}
                      {session.role === 'faculty'
                        ? 'FAC-1092'
                        : session.role === 'others' || !session.verified
                          ? 'GUEST-001'
                          : 'STU-20489'}
                    </span>
                  </div>
                </label>
              </div>

              {paymentError && (
                <div
                  role="alert"
                  className="rounded-xl bg-menu-coral-soft text-[#8C2014] border border-menu-coral/40 px-4 py-3 text-[13px] font-semibold flex items-center gap-2"
                >
                  <Icon name="error" className="text-title-md shrink-0" />
                  <span>{paymentError}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleConfirmPay}
                className="menu-shimmer w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-full bg-gradient-to-r from-menu-coral-deep via-menu-coral to-[#F06B58] text-white border border-menu-marigold/70 font-label shadow-[0_12px_26px_rgba(194,62,45,0.28)] hover:opacity-95 transition-opacity cursor-pointer"
              >
                <Icon name="lock" className="text-title-md text-menu-marigold-soft" />
                <span className="text-label-lg">
                  {totalPay > 0
                    ? lang === 'hi'
                      ? `पुष्टि करें और ${formatINR(totalPay)} भुगतान करें`
                      : lang === 'bn'
                        ? `নিশ্চিত করুন ও ${formatINR(totalPay)} পরিশোধ করুন`
                        : `Confirm & Pay ${formatINR(totalPay)}`
                    : t('Select items on Menu to pay')}
                </span>
              </button>
            </section>
          )}
        </div>

        {/* Right Column: Sticky Royal Indigo & Marigold Bill Receipt (only shown once food is added or viewing a tracked order) */}
        {showBillPanel && (
          <aside
            aria-label="Order bill and discount summary"
            className="sm:sticky sm:top-20 sm:max-h-[calc(100vh-6rem)] sm:overflow-y-auto menu-indigo-frame rounded-[22px] flex flex-col"
          >
          <div className="relative flex flex-col rounded-[22px] overflow-hidden">
            {/* Vibrant Tri-Color Top Trim */}
            <div
              aria-hidden="true"
              className="h-1.5 w-full bg-gradient-to-r from-menu-indigo-deep via-menu-marigold to-menu-coral shrink-0"
            />
            <MenuCornerOrnament position="tr" color="#F2A922" />
            <MenuCornerOrnament position="bl" color="#4C46A6" />

            <div className="p-4 lg:p-6 flex flex-col gap-4 lg:gap-5 relative z-10">
            {activeTab === 'tracking' && selectedItems.length === 0 && trackedSummary ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <h2 className="font-headline text-[24px] font-semibold text-menu-indigo-deep">
                      {t('Your Bill')}
                    </h2>
                    <span className="text-body-sm text-menu-muted tabular-nums">
                      {trackedSummary.count}{' '}
                      {trackedSummary.count === 1 ? 'item' : 'items'}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 text-[13px] font-bold shrink-0 ${
                      isCancelled || isRejected ? 'text-menu-coral-deep' : 'text-menu-teal'
                    }`}
                  >
                    <Icon
                      name={isCancelled || isRejected ? 'cancel' : 'check_circle'}
                      filled
                      className="text-title-md"
                    />
                    <span>
                      {isCancelled ? 'Cancelled' : isRejected ? 'Rejected' : t('Paid')}
                    </span>
                  </span>
                </div>

                {/* Unique Order Token Strip */}
                <div
                  className="rounded-xl text-white px-4 py-3 flex items-center justify-between gap-2 border border-menu-marigold/60"
                  style={{ background: 'linear-gradient(100deg, #26235C 0%, #35307A 100%)' }}
                >
                  <span className="inline-flex items-center gap-1.5 text-label-md text-white/85">
                    <Icon name="confirmation_number" className="text-title-md text-menu-marigold" />
                    <span>{t('Order Token')}</span>
                  </span>
                  <span className="font-mono text-[16px] font-bold text-menu-marigold-soft tabular-nums">
                    #{trackedSummary.token}
                  </span>
                </div>

                {/* Confirmed Paid Items */}
                <div className="flex flex-col gap-3.5 pt-1">
                  {trackedSummary.items.map((item, idx) => {
                    const lineOriginal = Number(item.price || 0) + Number(item.saved || 0);
                    return (
                      <div
                        key={`${item.token}-${item.id}-${idx}`}
                        className="flex items-start justify-between gap-3"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="text-title-sm text-menu-indigo-deep truncate">
                            {item.name}
                          </span>
                          <span className="text-body-sm text-menu-muted tabular-nums">
                            {item.qty} × {formatINR(lineOriginal / Math.max(1, item.qty))} · {item.kitchen}
                          </span>
                        </div>
                        <span className="font-mono text-mono-md text-menu-ink tabular-nums shrink-0">
                          {formatINR(lineOriginal)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Paid Totals Breakdown */}
                <div className="menu-receipt-rule pt-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-body-md text-menu-muted">{t('Subtotal')}</span>
                    <span className="font-mono text-mono-md text-menu-ink tabular-nums">
                      {formatINR(trackedSummary.subtotal)}
                    </span>
                  </div>
                  {trackedSummary.saved > 0 && (
                    <div className="flex items-center justify-between text-menu-teal font-semibold">
                      <span className="text-body-md">
                        {trackedSummary.items[0]?.role || roleDisplayName}
                      </span>
                      <span className="font-mono text-mono-md tabular-nums">
                        -{formatINR(trackedSummary.saved)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-3 menu-receipt-rule">
                    <span className="font-title text-title-md text-menu-indigo-deep">
                      {t('Total Paid')}
                    </span>
                    <span className="font-headline text-[24px] font-semibold text-menu-teal tabular-nums">
                      {formatINR(trackedSummary.total)}
                    </span>
                  </div>
                </div>

                <div
                  className={`rounded-xl px-4 py-2.5 flex items-center gap-2 text-label-md ${
                    isCancelled || isRejected
                      ? 'bg-menu-coral-soft text-[#8C2014]'
                      : 'bg-menu-teal-soft text-[#0F4D47]'
                  }`}
                >
                  <Icon
                    name={isCancelled || isRejected ? 'cancel' : 'verified'}
                    filled
                    className="text-body-md shrink-0"
                  />
                  <span className="truncate">
                    {isCancelled
                      ? trackedSummary.paymentMethod === 'Campus Wallet'
                        ? `Cancelled · Refunded to Campus Wallet`
                        : 'Cancelled before preparation'
                      : isRejected
                        ? 'Rejected by kitchen'
                        : `${t('Paid')}${trackedSummary.paymentMethod ? ` · ${trackedSummary.paymentMethod}` : ''}`}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onTabChange('menu')}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-menu-indigo-soft border border-menu-border text-menu-indigo-deep hover:border-menu-coral transition-colors duration-state-change cursor-pointer"
                >
                  <Icon name="restaurant_menu" className="text-title-md text-menu-coral-deep" />
                  <span className="text-label-lg">{t('Start New Order')}</span>
                </button>
              </>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-col gap-0.5">
                    <h2 className="font-headline text-[24px] font-semibold text-menu-indigo-deep">
                      {t('Your Bill')}
                    </h2>
                    <span className="text-body-sm text-menu-muted tabular-nums">
                      {itemCountLabel}
                    </span>
                  </div>
                  <span className="text-[13px] font-bold text-menu-teal shrink-0 tabular-nums">
                    {lang === 'hi'
                      ? `${pct}% छूट`
                      : lang === 'bn'
                        ? `${pct}% ছাড়`
                        : `${pct}% off`}
                  </span>
                </div>

                {/* Selected Items List */}
                <div className="flex flex-col gap-3.5 min-h-[60px]">
                  {selectedItems.length === 0 ? (
                    <p className="text-body-md text-menu-muted py-2">
                      {t('Select any food item on the left to calculate your bill and discount.')}
                    </p>
                  ) : (
                    selectedItems.map((item) => {
                      const remaining = Math.max(0, item.stock - item.qty);
                      return (
                        <div key={item.id} className="flex items-start justify-between gap-3">
                          <div className="flex flex-col min-w-0">
                            <span className="text-title-sm text-menu-indigo-deep truncate">
                              {item.name}
                            </span>
                            <span className="text-body-sm text-menu-muted tabular-nums">
                              {item.qty} × {formatINR(item.effectiveBasePrice)} · {remaining} left
                              {item.offerLabel ? ` · ${item.offerLabel}` : ''}
                            </span>
                          </div>
                          <span className="font-mono text-mono-md text-menu-ink tabular-nums shrink-0">
                            {formatINR(item.qty * item.effectiveBasePrice)}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Totals Breakdown */}
                <div className="menu-receipt-rule pt-4 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-body-md text-menu-muted">{t('Subtotal')}</span>
                    <span className="font-mono text-mono-md text-menu-ink tabular-nums">
                      {formatINR(subtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-menu-teal font-semibold">
                    <span className="text-body-md">
                      {roleDisplayName} ({pct}%)
                    </span>
                    <span className="font-mono text-mono-md tabular-nums">
                      -{formatINR(discountAmount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-3 menu-receipt-rule">
                    <span className="font-title text-title-md text-menu-indigo-deep">
                      {t('Total to Pay')}
                    </span>
                    <span className="font-headline text-[27px] font-semibold text-menu-coral-deep tabular-nums">
                      {formatINR(totalPay)}
                    </span>
                  </div>
                </div>

                {/* Quick Payment Option */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-label-md text-menu-muted">
                    {t('Payment method')}
                  </span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => {
                      setPaymentMethod(e.target.value as PaymentMethod);
                      setPaymentError('');
                    }}
                    className="w-full rounded-lg bg-menu-canvas border border-menu-border px-3.5 py-2.5 text-body-md text-menu-ink focus:outline-none focus:border-menu-indigo focus:ring-2 focus:ring-menu-marigold/35"
                  >
                    <option value="UPI">UPI (GPay / PhonePe / Paytm)</option>
                    <option value="Card">Credit / Debit Card</option>
                    <option value="Campus Wallet">
                      Campus Wallet ({formatINR(wallet.balance)})
                    </option>
                    <option value="Campus Card">
                      Campus Card (
                      {session.role === 'faculty'
                        ? 'FAC-1092'
                        : session.role === 'others' || !session.verified
                          ? 'GUEST-001'
                          : 'STU-20489'}
                      )
                    </option>
                  </select>
                </label>

                <button
                  type="button"
                  onClick={handlePayCta}
                  className="menu-shimmer w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full bg-gradient-to-r from-menu-coral-deep via-menu-coral to-[#F06B58] text-white border border-menu-marigold/70 font-label shadow-[0_10px_24px_rgba(194,62,45,0.26)] hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <Icon name="payments" className="text-title-md text-menu-marigold-soft" />
                  <span className="text-label-lg">
                    {totalPay > 0
                      ? lang === 'hi'
                        ? `${formatINR(totalPay)} भुगतान करें`
                        : lang === 'bn'
                          ? `${formatINR(totalPay)} পরিশোধ করুন`
                          : `Pay ${formatINR(totalPay)} · Checkout`
                      : t('Select an item to order')}
                  </span>
                </button>
              </>
            )}
            </div>
          </div>
        </aside>
        )}
      </main>

      {/* Always-visible Floating Ask Bhaiya Button with Marigold Shimmer */}
      {!chatOpen && (
        <button
          type="button"
          onClick={() => setChatOpen(true)}
          aria-label="Ask Bhaiya"
          className="menu-shimmer fixed bottom-5 right-5 z-30 inline-flex items-center gap-2 px-4.5 py-3 rounded-full text-white border border-menu-marigold/85 shadow-[0_12px_30px_rgba(38,35,92,0.34),0_0_20px_rgba(242,169,34,0.28)] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.97] cursor-pointer whitespace-nowrap"
          style={{
            background: 'linear-gradient(125deg, #26235C 0%, #35307A 58%, #C23E2D 100%)',
          }}
        >
          <Icon name="voice_chat" filled className="text-title-md text-menu-marigold" />
          <span className="text-label-md">Ask Bhaiya</span>
        </button>
      )}

      {/* Multi-turn Gemini Dining Concierge Drawer */}
      <MenuChatDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        lang={lang}
        roleLabel={roleDisplayName}
        discountRate={discountRate}
        discountPct={pct}
        visibleCatalog={visibleCatalog}
        specialOffers={specialOffers}
        cart={cart}
        onAddDish={(id) => onUpdateQty(id, 1)}
      />

      {/* Admin Password Gate Modal */}
      {adminModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1B3A]/55 backdrop-blur-xs px-gutter-lg"
          onClick={() => setAdminModalOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-gate-title"
            onClick={(e) => e.stopPropagation()}
            className="menu-indigo-frame relative w-full max-w-md rounded-2xl overflow-hidden"
          >
            <div
              aria-hidden="true"
              className="h-1.5 w-full bg-gradient-to-r from-menu-indigo-deep via-menu-marigold to-menu-coral"
            />
            <MenuCornerOrnament position="tr" color="#F2A922" />
            <div className="p-gutter-xl flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-sm">
                  <span className="menu-medallion-indigo inline-flex items-center justify-center w-10 h-10 rounded-full shrink-0">
                    <Icon name="lock" className="text-title-md" />
                  </span>
                  <div className="flex flex-col">
                    <h2 id="admin-gate-title" className="font-title text-title-md text-menu-indigo-deep">
                      {t('Admin Access Locked')}
                    </h2>
                    <p className="text-body-sm text-menu-muted">
                      {t('Enter password to open Dining Admin.')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminModalOpen(false)}
                  aria-label="Close"
                  className="p-gutter-xs rounded-full text-menu-muted hover:bg-menu-indigo-soft cursor-pointer"
                >
                  <Icon name="close" className="text-title-md" />
                </button>
              </div>

              <form onSubmit={handleAdminGateSubmit} className="flex flex-col gap-gutter-md">
                <label className="flex flex-col gap-gutter-xs">
                  <span className="text-label-md text-menu-indigo-deep">{t('Admin password')}</span>
                  <input
                    type="password"
                    required
                    autoFocus
                    value={adminPass}
                    onChange={(e) => {
                      setAdminPass(e.target.value);
                      if (adminError) setAdminError(false);
                    }}
                    placeholder="Enter password"
                    className="w-full rounded-lg bg-white border border-menu-border px-gutter-md py-gutter-sm text-body-md text-menu-ink placeholder:text-menu-muted/75 focus:outline-none focus:border-menu-indigo focus:ring-2 focus:ring-menu-marigold/40"
                  />
                  {adminError && (
                    <span className="text-body-sm text-menu-coral-deep font-semibold">
                      {t('Incorrect password. Only authorized admin can open this page.')}
                    </span>
                  )}
                </label>

                <div className="flex items-center justify-end gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setAdminModalOpen(false)}
                    className="px-gutter-lg py-gutter-sm rounded-full bg-menu-indigo-soft border border-menu-border text-menu-indigo-deep text-label-md hover:border-menu-indigo transition-colors duration-state-change cursor-pointer"
                  >
                    {t('Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-gradient-to-r from-menu-coral-deep to-menu-coral text-white text-label-md hover:opacity-95 transition-opacity cursor-pointer"
                  >
                    <Icon name="lock_open" className="text-body-md" />
                    <span>{t('Open Admin')}</span>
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
