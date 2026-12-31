import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Icon } from '../components/Icon';
import { LANGUAGE_LABELS, tr } from '../data/i18n';
import { buildCampusBiteBackupJson, formatINR, getTodayISO } from '../utils/storage';
import {
  checkBiometricSupport,
  disableBiometricLogin,
  enableBiometricLogin,
  getStoredBiometricCredential,
  type StoredBiometricCredential,
} from '../utils/biometric';
import type {
  AdminStats,
  CloudSyncState,
  DiscountRules,
  Language,
  LiveOrder,
  MenuItem,
  UserSession,
  WalletState,
} from '../types';

interface ProfileScreenProps {
  lang: Language;
  session: UserSession;
  avatar: string;
  catalog: MenuItem[];
  wallet: WalletState;
  favorites: string[];
  liveOrders: LiveOrder[];
  profileOrders: LiveOrder[];
  adminStats: AdminStats;
  discountRules: DiscountRules;
  cloudSync?: CloudSyncState;
  onSetLanguage: (lang: Language) => void;
  onSetAvatar: (dataUrl: string) => void;
  onTopUpWallet: (amount: number) => void;
  onToggleFavorite: (id: string) => void;
  onReorderItems: (items: LiveOrder[]) => { addedCount: number; skippedNames: string[] };
  onAddDishToCart: (id: string) => void;
  onImportBackup: (rawJson: string) => { ok: true; restoredCount: number } | { ok: false; error: string };
  onOpenMenu: () => void;
  onOpenOrders: () => void;
  onSignOut: () => void;
}

export function ProfileScreen({
  lang,
  session,
  avatar,
  catalog,
  wallet,
  favorites,
  liveOrders,
  profileOrders,
  adminStats,
  discountRules,
  cloudSync,
  onSetLanguage,
  onSetAvatar,
  onTopUpWallet,
  onToggleFavorite,
  onReorderItems,
  onAddDishToCart,
  onImportBackup,
  onOpenMenu,
  onOpenOrders,
  onSignOut,
}: ProfileScreenProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [langExpanded, setLangExpanded] = useState(true);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [customTopUp, setCustomTopUp] = useState('');
  const [walletNotice, setWalletNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [orderNotice, setOrderNotice] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [biometricCred, setBiometricCred] = useState<StoredBiometricCredential | null>(() =>
    getStoredBiometricCredential()
  );
  const [biometricSupported, setBiometricSupported] = useState<boolean>(true);
  const [biometricBusy, setBiometricBusy] = useState(false);
  const [biometricNotice, setBiometricNotice] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  const t = (s: string) => tr(lang, s);

  useEffect(() => {
    let active = true;
    void checkBiometricSupport().then((status) => {
      if (active) setBiometricSupported(status.supported);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleBiometric = async () => {
    if (biometricBusy) return;
    setBiometricNotice(null);

    if (biometricCred) {
      disableBiometricLogin();
      setBiometricCred(null);
      setBiometricNotice({
        tone: 'success',
        text: 'Biometric login turned off on this device.',
      });
      return;
    }

    setBiometricBusy(true);
    try {
      const res = await enableBiometricLogin(session);
      if (!res.ok) {
        setBiometricNotice({ tone: 'error', text: res.error });
        return;
      }
      setBiometricCred(res.credential);
      setBiometricNotice({
        tone: 'success',
        text: `Biometric login enabled for ${res.credential.email}. Use it next time you sign in on this device.`,
      });
    } finally {
      setBiometricBusy(false);
    }
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const orders = liveOrders.length > 0 ? liveOrders : profileOrders;

  const groupedOrders = useMemo(() => {
    const map = new Map<string, LiveOrder[]>();
    orders.forEach((o) => {
      const tok = o.token || 'ORDER';
      const existing = map.get(tok);
      if (existing) existing.push(o);
      else map.set(tok, [o]);
    });
    return Array.from(map.entries()).map(([token, items]) => ({
      token,
      items,
      total: Number(items.reduce((s, o) => s + Number(o.price || 0), 0).toFixed(2)),
      saved: Number(items.reduce((s, o) => s + Number(o.saved || 0), 0).toFixed(2)),
      status: items.every((i) => i.status === 'Cancelled')
        ? 'Cancelled'
        : items.every((i) => i.status === 'Rejected')
          ? 'Rejected'
          : items[0]?.status || 'Confirmed',
      time: items[0]?.time || '',
      date: items[0]?.date || '',
    }));
  }, [orders]);

  const favoriteDishes = useMemo(() => {
    const byId = new Map(catalog.map((c) => [c.id, c]));
    return favorites.map((id) => byId.get(id)).filter((d): d is MenuItem => Boolean(d));
  }, [catalog, favorites]);

  const { totalSpend, totalSaved, totalQty, hasFallbackStats } = useMemo(() => {
    if (orders.length === 0) {
      const hasStats = adminStats.orders > 0;
      return {
        totalSpend: hasStats ? adminStats.revenueIssued : 0,
        totalSaved: hasStats ? adminStats.savingsIssued : 0,
        totalQty: hasStats ? adminStats.orders : 0,
        hasFallbackStats: hasStats,
      };
    }
    const activeOrders = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Rejected');
    return {
      totalSpend: activeOrders.reduce((s, o) => s + Number(o.price || 0), 0),
      totalSaved: activeOrders.reduce((s, o) => s + Number(o.saved || 0), 0),
      totalQty: activeOrders.reduce((s, o) => s + Number(o.qty || 1), 0),
      hasFallbackStats: false,
    };
  }, [orders, adminStats]);

  const handleQuickTopUp = (amount: number) => {
    onTopUpWallet(amount);
    setWalletNotice({ tone: 'success', text: `Added ${formatINR(amount)} to your Campus Wallet.` });
  };

  const handleCustomTopUp = () => {
    const amt = Number(customTopUp);
    if (!Number.isFinite(amt) || amt <= 0) {
      setWalletNotice({ tone: 'error', text: 'Enter a valid amount greater than ₹0.' });
      return;
    }
    if (amt > 10000) {
      setWalletNotice({ tone: 'error', text: 'Maximum single top-up is ₹10,000.' });
      return;
    }
    onTopUpWallet(Number(amt.toFixed(2)));
    setCustomTopUp('');
    setWalletNotice({ tone: 'success', text: `Added ${formatINR(amt)} to your Campus Wallet.` });
  };

  const handleReorder = (items: LiveOrder[]) => {
    const res = onReorderItems(items);
    if (res.addedCount === 0) {
      setOrderNotice(
        res.skippedNames.length > 0
          ? `Out of stock: ${res.skippedNames.join(', ')}.`
          : 'Could not reorder these items right now.'
      );
    } else if (res.skippedNames.length > 0) {
      setOrderNotice(
        `Added ${res.addedCount} item${res.addedCount === 1 ? '' : 's'}. Skipped out-of-stock: ${res.skippedNames.join(', ')}.`
      );
    } else {
      setOrderNotice(null);
    }
  };

  const handleExportBackup = () => {
    try {
      const json = buildCampusBiteBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `campus-bite-backup-${getTodayISO()}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setBackupNotice({
        tone: 'success',
        text: `Downloaded campus-bite-backup-${getTodayISO()}.json to your device.`,
      });
    } catch {
      setBackupNotice({ tone: 'error', text: 'Could not export backup file.' });
    }
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setBackupNotice({ tone: 'error', text: 'Backup file exceeds the 2 MB size limit.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = typeof ev.target?.result === 'string' ? ev.target.result : '';
      const result = onImportBackup(text);
      if (result.ok) {
        setBackupNotice({
          tone: 'success',
          text: `Backup restored (${result.restoredCount} saved section${result.restoredCount === 1 ? '' : 's'}).`,
        });
      } else {
        setBackupNotice({ tone: 'error', text: result.error });
      }
    };
    reader.onerror = () => {
      setBackupNotice({ tone: 'error', text: 'Failed to read the selected backup file.' });
    };
    reader.readAsText(file);
  };

  const studentRate = discountRules.studentActive ? discountRules.studentRate : 0;
  const facultyRate = discountRules.facultyActive ? discountRules.facultyRate : 0;

  const roleDetails = useMemo(() => {
    if (session.role === 'others' || !session.verified) {
      return {
        isGuest: true,
        passClass: 'bistro-pass-guest text-light-on-surface',
        accentText: 'text-light-primary',
        mutedText: 'text-light-on-surface-variant',
        chipRate: '0%',
        tierLabel: 'Guest Dining Pass',
        badgeIcon: 'info',
        badgeText:
          lang === 'hi'
            ? 'व्यक्तिगत ईमेल · कोई छूट नहीं'
            : lang === 'bn'
              ? 'ব্যক্তিগত ইমেল · কোনো ছাড় নেই'
              : 'Standard Rate · Personal Gmail',
        meta:
          lang === 'hi'
            ? `व्यक्तिगत ईमेल · ${session.email}`
            : lang === 'bn'
              ? `ব্যক্তিগত ইমেল · ${session.email}`
              : `Personal Account · ${session.email}`,
        idText: 'GUEST-001',
        perks:
          lang === 'hi'
            ? 'व्यक्तिगत ईमेल खातों पर कैंपस छूट नहीं मिलती। 15–20% छूट के लिए सत्यापित छात्र या फैकल्टी ईमेल से लॉग इन करें।'
            : lang === 'bn'
              ? 'ব্যক্তিগত ইমেল অ্যাকাউন্টে ক্যাম্পাস ছাড় পাওয়া যায় না। ১৫–২০% ছাড়ের জন্য যাচাইকৃত শিক্ষার্থী বা ফ্যাকাল্টি ইমেল দিয়ে লগ ইন করুন।'
              : 'Sign in with a verified Student or Faculty email to unlock 15%–20% off every kitchen.',
      };
    }
    if (session.role === 'faculty') {
      return {
        isGuest: false,
        passClass: 'bistro-pass-faculty text-[#FAF6F0]',
        accentText: 'text-[#D9AD56]',
        mutedText: 'text-[#F3E6D3]/80',
        chipRate: `${facultyRate}%`,
        tierLabel: 'Faculty Reserve Pass',
        badgeIcon: 'verified',
        badgeText:
          lang === 'hi'
            ? `${facultyRate}% फैकल्टी लाभ · सत्यापित`
            : lang === 'bn'
              ? `${facultyRate}% ফ্যাকাল্টি সুবিধা · যাচাইকৃত`
              : `Verified Faculty · ${facultyRate}% Off`,
        meta:
          lang === 'hi'
            ? `सत्यापित फैकल्टी · ${session.email}`
            : lang === 'bn'
              ? `যাচাইকৃত ফ্যাকাল্টি · ${session.email}`
              : `Verified Faculty · ${session.email}`,
        idText: 'FAC-1092',
        perks:
          lang === 'hi'
            ? `${facultyRate}% स्वतः बचाने के लिए काउंटर पर स्कैन करें या पहले ऑर्डर करें।`
            : lang === 'bn'
              ? `স্বয়ংক্রিয়ভাবে ${facultyRate}% সাশ্রয় করতে কাউন্টারে স্ক্যান করুন বা আগে অর্ডার করুন।`
              : `Includes ${facultyRate}% off all six kitchens plus priority faculty counter pickup.`,
      };
    }
    return {
      isGuest: false,
      passClass: 'bistro-pass-student text-[#FAF6F0]',
      accentText: 'text-[#FCE2A6]',
      mutedText: 'text-[#FFECE7]/85',
      chipRate: `${studentRate}%`,
      tierLabel: 'Student Gold Pass',
      badgeIcon: 'verified',
      badgeText:
        lang === 'hi'
          ? `${studentRate}% छात्र पास · सत्यापित`
          : lang === 'bn'
            ? `${studentRate}% শিক্ষার্থী পাস · যাচাইকৃত`
            : `Verified Student · ${studentRate}% Off`,
      meta:
        lang === 'hi'
          ? `सत्यापित छात्र · ${session.email}`
          : lang === 'bn'
            ? `যাচাইকৃত শিক্ষার্থী · ${session.email}`
            : `Verified Student · ${session.email}`,
      idText: 'STU-20489',
      perks:
        lang === 'hi'
          ? `${studentRate}% स्वतः बचाने के लिए काउंटर पर स्कैन करें या पहले ऑर्डर करें।`
          : lang === 'bn'
            ? `স্বয়ংক্রিয়ভাবে ${studentRate}% সাশ্রয় করতে কাউন্টারে স্ক্যান করুন বা আগে অর্ডার করুন।`
            : `Scan at any counter or order ahead to save ${studentRate}% automatically.`,
    };
  }, [session, lang, studentRate, facultyRate]);

  const handleAvatarFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawUrl = ev.target?.result;
      if (typeof rawUrl !== 'string') return;
      const tempImg = new Image();
      tempImg.onload = () => {
        try {
          const maxDim = 256;
          const scale = Math.min(1, maxDim / Math.max(tempImg.width || 1, tempImg.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(tempImg.width * scale));
          canvas.height = Math.max(1, Math.round(tempImg.height * scale));
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(tempImg, 0, 0, canvas.width, canvas.height);
            onSetAvatar(canvas.toDataURL('image/jpeg', 0.82));
          } else {
            onSetAvatar(rawUrl);
          }
        } catch {
          onSetAvatar(rawUrl);
        }
        setAvatarModalOpen(false);
      };
      tempImg.onerror = () => {
        onSetAvatar(rawUrl);
        setAvatarModalOpen(false);
      };
      tempImg.src = rawUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const spendSubLabel =
    orders.length === 0
      ? hasFallbackStats
        ? lang === 'hi'
          ? `${totalQty} ऑर्डर पुष्ट`
          : lang === 'bn'
            ? `${totalQty}টি অর্ডার নিশ্চিত`
            : `${totalQty} ${totalQty === 1 ? 'order' : 'orders'} confirmed`
        : t('0 items added')
      : lang === 'hi'
        ? `${totalQty} आइटम जोड़े गए`
        : lang === 'bn'
          ? `${totalQty}টি আইটেম যোগ করা হয়েছে`
          : totalQty === 1
            ? '1 item added'
            : `${totalQty} items added`;

  const savedSubLabel =
    orders.length === 0
      ? lang === 'hi'
        ? `${totalQty} ऑर्डर में`
        : lang === 'bn'
          ? `${totalQty}টি অর্ডারে`
          : `Across ${totalQty} ${totalQty === 1 ? 'order' : 'orders'}`
      : lang === 'hi'
        ? `${orders.length} ऑर्डर आइटम में`
        : lang === 'bn'
          ? `${orders.length}টি অর্ডার আইটেমে`
          : orders.length === 1
            ? 'Across 1 order item'
            : `Across ${orders.length} order items`;

  return (
    <div className="min-h-screen w-full bg-light-surface text-light-on-surface flex flex-col pb-24 md:pb-12">
      {/* Clean 3-Zone Top Header */}
      <header className="sticky top-0 z-20 bg-light-surface/95 backdrop-blur-sm border-b border-light-outline-variant/85 px-4 sm:px-6 lg:px-8 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-6 sm:gap-8">
          <button
            type="button"
            onClick={onOpenMenu}
            className="font-headline text-[21px] font-semibold tracking-[-0.01em] text-light-on-surface whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('Campus Bite')}
          </button>

          <nav aria-label="Primary sections" className="hidden md:flex items-center gap-7">
            <button
              type="button"
              onClick={onOpenMenu}
              className="py-1.5 text-[14px] font-semibold text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap cursor-pointer"
            >
              {t('Menu')}
            </button>
            <button
              type="button"
              onClick={onOpenOrders}
              className="py-1.5 text-[14px] font-semibold text-light-on-surface-variant hover:text-light-on-surface whitespace-nowrap cursor-pointer"
            >
              {t('Orders')}
            </button>
            <button
              type="button"
              aria-current="page"
              className="relative py-1.5 text-[14px] font-semibold text-light-primary whitespace-nowrap cursor-pointer"
            >
              {t('Profile')}
              <span
                aria-hidden="true"
                className="absolute left-0 right-0 -bottom-[1px] h-[2px] rounded-full bg-bistro-gold"
              />
            </button>
          </nav>

          <div ref={dropdownRef} className="relative flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-haspopup="true"
              aria-expanded={menuOpen}
              aria-label="Profile options"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-light-surface-container-low border border-bistro-gold-border/70 text-light-on-surface hover:border-bistro-gold transition-colors duration-state-change cursor-pointer"
            >
              <Icon name="tune" className="text-body-md text-light-primary" />
              <span className="text-label-md hidden sm:inline">{t('Settings')}</span>
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Profile menu"
                className="absolute right-0 top-12 w-60 rounded-2xl bg-light-surface-container-lowest border border-bistro-gold-border/75 p-2 flex flex-col gap-1 z-40 shadow-[0_14px_34px_rgba(36,25,22,0.12)]"
              >
                <button
                  type="button"
                  role="menuitem"
                  aria-expanded={langExpanded}
                  onClick={() => setLangExpanded((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-light-on-surface hover:bg-bistro-parchment transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Icon name="translate" className="text-title-md text-light-on-surface-variant" />
                    <span className="text-label-lg">{t('Language')}</span>
                  </span>
                  <span className="text-label-md text-light-secondary">
                    {LANGUAGE_LABELS[lang]}
                  </span>
                </button>

                {langExpanded && (
                  <div className="pl-6 pr-1 pb-1 flex flex-col gap-1">
                    {(
                      [
                        { code: 'en', label: 'English' },
                        { code: 'hi', label: 'हिन्दी (Hindi)' },
                        { code: 'bn', label: 'বাংলা (Bengali)' },
                      ] as const
                    ).map((item) => {
                      const active = lang === item.code;
                      return (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => onSetLanguage(item.code)}
                          className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg cursor-pointer ${
                            active
                              ? 'bg-bistro-gold-soft text-light-on-surface'
                              : 'text-light-on-surface-variant hover:bg-light-surface-container-low'
                          }`}
                        >
                          <span className="text-label-md">{item.label}</span>
                          {active && <Icon name="check" className="text-body-md text-bistro-gold" />}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="h-px bg-light-outline-variant my-1" />

                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={Boolean(biometricCred)}
                  disabled={biometricBusy}
                  onClick={() => void handleToggleBiometric()}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-light-on-surface hover:bg-bistro-parchment disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      name="fingerprint"
                      className={`text-title-md shrink-0 ${
                        biometricCred ? 'text-light-secondary' : 'text-light-on-surface-variant'
                      }`}
                    />
                    <span className="flex flex-col text-left min-w-0">
                      <span className="text-label-lg leading-tight truncate">
                        {biometricBusy ? 'Verifying...' : 'Biometric login'}
                      </span>
                      <span className="text-[11px] text-light-on-surface-variant truncate">
                        {biometricCred ? 'Enabled on device' : biometricSupported ? 'Tap to enable' : 'Unavailable here'}
                      </span>
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-150 ${
                      biometricCred ? 'bg-light-secondary' : 'bg-light-outline-variant'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform duration-150 mt-0.5 ${
                        biometricCred ? 'translate-x-4.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
                {biometricNotice && (
                  <p
                    role="status"
                    className={`px-3 pb-1 text-[11px] leading-snug ${
                      biometricNotice.tone === 'error' ? 'text-light-error' : 'text-light-secondary'
                    }`}
                  >
                    {biometricNotice.text}
                  </p>
                )}

                <div className="h-px bg-light-outline-variant my-1" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-light-error hover:bg-light-error-container transition-colors cursor-pointer"
                >
                  <Icon name="logout" className="text-title-md" />
                  <span className="text-label-lg">{t('Sign out')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Editorial Layout */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-7 sm:pt-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Metallic Digital Campus Pass Card + Metrics */}
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="flex items-end justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-label-md text-bistro-gold tracking-[0.04em]">
                Oakridge University Dining
              </span>
              <h1 className="font-headline text-[30px] sm:text-[34px] font-semibold leading-[1.12] tracking-[-0.015em] text-light-on-surface">
                {t('Your Campus Pass')}
              </h1>
            </div>
          </div>

          {/* Signature Metallic Digital Campus Pass Card with Foil Shine */}
          <section
            aria-label="Digital campus pass card"
            className={`bistro-pass-sheen rounded-[22px] p-6 sm:p-8 flex flex-col justify-between gap-7 shadow-[0_20px_44px_rgba(36,25,22,0.18)] ${roleDetails.passClass}`}
          >
            {/* Subtle foil corner ornament */}
            <svg
              aria-hidden="true"
              viewBox="0 0 180 180"
              fill="none"
              className="pointer-events-none absolute -right-6 -top-6 w-48 h-48 opacity-18"
            >
              <circle cx="90" cy="90" r="78" stroke="currentColor" strokeWidth="1" />
              <circle cx="90" cy="90" r="56" stroke="currentColor" strokeWidth="0.9" strokeDasharray="5 6" />
              <circle cx="90" cy="90" r="34" stroke="currentColor" strokeWidth="0.8" />
            </svg>

            {/* Card Top Row */}
            <div className="relative z-10 flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className={`text-[12px] font-semibold tracking-[0.05em] ${roleDetails.accentText}`}>
                  {roleDetails.tierLabel}
                </span>
                <span className="font-headline text-[22px] sm:text-[24px] font-semibold leading-tight">
                  Campus Bite
                </span>
              </div>
              <div className="text-right">
                <span className={`block text-[11px] tracking-[0.04em] ${roleDetails.mutedText}`}>
                  Member Savings
                </span>
                <span
                  className={`font-headline text-[34px] sm:text-[40px] font-semibold leading-none tabular-nums ${roleDetails.accentText}`}
                >
                  {roleDetails.chipRate}
                </span>
              </div>
            </div>

            {/* Card Identity Row */}
            <div className="relative z-10 flex items-center gap-4 sm:gap-5">
              <button
                type="button"
                onClick={() => setAvatarModalOpen(true)}
                aria-label="Add or change profile picture"
                className="relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-full bg-black/20 border-2 border-[#D9AD56]/75 hover:border-[#F7ECDA] flex items-center justify-center shrink-0 overflow-hidden transition-colors cursor-pointer group"
              >
                {avatar ? (
                  <img
                    src={avatar}
                    alt="Profile picture"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Icon
                    name="add_a_photo"
                    className={`text-title-lg transition-transform group-hover:scale-110 ${
                      roleDetails.isGuest ? 'text-light-on-surface-variant' : 'text-[#F7ECDA]'
                    }`}
                  />
                )}
              </button>

              <div className="flex flex-col gap-1 min-w-0">
                <h2 className="font-headline text-[24px] sm:text-[28px] font-semibold leading-tight truncate">
                  {session.name}
                </h2>
                <p className={`text-[13px] truncate ${roleDetails.mutedText}`}>
                  {roleDetails.meta}
                </p>
                <div className="flex items-center gap-3 pt-0.5 text-[12px]">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Icon name={roleDetails.badgeIcon} filled className={`text-body-sm ${roleDetails.accentText}`} />
                    <span>{roleDetails.badgeText}</span>
                  </span>
                  <span aria-hidden="true" className="opacity-45">·</span>
                  <button
                    type="button"
                    onClick={() => setAvatarModalOpen(true)}
                    className="underline opacity-90 hover:opacity-100 cursor-pointer"
                  >
                    {avatar ? t('Change photo') : t('Add photo')}
                  </button>
                </div>
              </div>
            </div>

            {/* Card Footer: ID + Pickup QR */}
            <div className="relative z-10 pt-5 border-t border-current/15 flex items-center justify-between gap-4">
              <div className="flex flex-col gap-1 min-w-0">
                <span className={`font-mono text-[15px] font-semibold tracking-[0.06em] tabular-nums ${roleDetails.accentText}`}>
                  ID · {roleDetails.idText}
                </span>
                <p className={`text-[12px] leading-snug max-w-md ${roleDetails.mutedText}`}>
                  {roleDetails.perks}
                </p>
              </div>
              <div className="w-16 h-16 rounded-xl bg-[#FAF6F0] text-[#241916] border border-[#D9AD56]/70 flex items-center justify-center shrink-0">
                <Icon name="qr_code_2" className="text-[42px]" />
              </div>
            </div>
          </section>

          {/* Metrics Pair */}
          <section className="grid grid-cols-2 gap-4 items-stretch">
            <article className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant p-5 sm:p-6 flex flex-col justify-between gap-2">
              <span className="text-label-md text-light-on-surface-variant">
                {t('Order Spend')}
              </span>
              <span className="font-headline text-[28px] sm:text-[32px] font-semibold text-light-on-surface tabular-nums leading-tight">
                {formatINR(totalSpend)}
              </span>
              <span className="text-body-sm text-light-on-surface-variant">
                {spendSubLabel}
              </span>
            </article>
            <article className="rounded-2xl bg-bistro-gold-soft/55 border border-bistro-gold-border/70 p-5 sm:p-6 flex flex-col justify-between gap-2">
              <span className="text-label-md text-light-on-surface-variant">
                {t('Saved This Time')}
              </span>
              <span className="font-headline text-[28px] sm:text-[32px] font-semibold text-light-secondary tabular-nums leading-tight">
                {formatINR(totalSaved)}
              </span>
              <span className="text-body-sm text-light-on-surface-variant">
                {savedSubLabel}
              </span>
            </article>
          </section>

          {/* Campus Wallet Top-Up & Recent Ledger */}
          <section className="rounded-2xl bg-light-surface-container-lowest border border-bistro-gold-border/75 p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex flex-col gap-0.5">
                <span className="text-label-md text-bistro-gold">Campus Wallet</span>
                <span className="font-headline text-[30px] font-semibold text-light-on-surface tabular-nums leading-tight">
                  {formatINR(wallet.balance)}
                </span>
                <span className="text-body-sm text-light-on-surface-variant">
                  Pay instantly at checkout · Cancelled orders refund automatically
                </span>
              </div>
              <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-bistro-gold-soft text-bistro-gold shrink-0">
                <Icon name="account_balance_wallet" filled className="text-title-md" />
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {[200, 500, 1000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handleQuickTopUp(amt)}
                  className="px-4 py-2 rounded-full bg-bistro-parchment border border-bistro-gold-border text-[13px] font-semibold text-light-on-surface hover:bg-bistro-gold-soft transition-colors cursor-pointer tabular-nums"
                >
                  +₹{amt}
                </button>
              ))}
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={customTopUp}
                  onChange={(e) => setCustomTopUp(e.target.value)}
                  placeholder="Custom ₹"
                  aria-label="Custom wallet top-up amount"
                  className="w-full rounded-full bg-light-surface border border-light-outline-variant px-3.5 py-2 text-[13px] text-light-on-surface focus:outline-none focus:border-bistro-gold"
                />
                <button
                  type="button"
                  onClick={handleCustomTopUp}
                  className="px-4 py-2 rounded-full bg-bistro-espresso text-[#F7ECDA] text-[13px] font-semibold hover:bg-bistro-walnut transition-colors whitespace-nowrap cursor-pointer"
                >
                  Add funds
                </button>
              </div>
            </div>

            {walletNotice && (
              <p
                role="status"
                className={`text-[13px] font-medium ${
                  walletNotice.tone === 'error' ? 'text-light-error' : 'text-light-secondary'
                }`}
              >
                {walletNotice.text}
              </p>
            )}

            <div className="bistro-gold-divider" />

            <div className="flex flex-col gap-2">
              <span className="text-label-md text-light-on-surface-variant">
                Recent wallet activity
              </span>
              {wallet.transactions.length === 0 ? (
                <p className="text-body-sm text-light-on-surface-variant">
                  No wallet transactions yet. Top up above to start paying with Campus Wallet.
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto divide-y divide-light-outline-variant/65 pr-1">
                  {wallet.transactions.slice(0, 10).map((tx) => {
                    const isCredit = tx.type === 'topup' || tx.type === 'refund';
                    return (
                      <div
                        key={tx.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-[13px]"
                      >
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-light-on-surface truncate">
                            {tx.label}
                          </span>
                          <span className="text-[11px] text-light-on-surface-variant">
                            {tx.date} · {tx.time}
                          </span>
                        </div>
                        <span
                          className={`font-mono font-bold tabular-nums shrink-0 ${
                            isCredit ? 'text-light-secondary' : 'text-light-primary'
                          }`}
                        >
                          {isCredit ? '+' : '-'}
                          {formatINR(tx.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Primary Action */}
          <button
            type="button"
            onClick={onOpenMenu}
            className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-full bg-light-primary text-light-on-primary border border-bistro-gold/50 font-label hover:bg-light-primary-container transition-colors duration-state-change cursor-pointer"
          >
            <Icon name="local_dining" className="text-title-md text-[#F7ECDA]" />
            <span className="text-label-lg">{t('Browse discounted menu')}</span>
          </button>
        </div>

        {/* Right Column: Favorites, Order Ledger with Reorder, Backup & Preferences */}
        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Saved Favorites */}
          <section className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-light-outline-variant/80 flex items-center justify-between gap-3">
              <h2 className="font-headline text-[21px] font-semibold text-light-on-surface inline-flex items-center gap-2">
                <Icon name="favorite" filled className="text-title-md text-light-primary" />
                <span>Saved Favorites</span>
              </h2>
              <span className="text-[12px] text-light-on-surface-variant tabular-nums">
                {favoriteDishes.length}
              </span>
            </div>

            {favoriteDishes.length === 0 ? (
              <div className="p-6 flex items-center justify-between gap-3">
                <p className="text-body-sm text-light-on-surface-variant">
                  Tap the heart icon on any dish in the Menu to save it here for quick reordering.
                </p>
                <button
                  type="button"
                  onClick={onOpenMenu}
                  className="text-label-md text-light-primary hover:underline whitespace-nowrap cursor-pointer"
                >
                  Open menu
                </button>
              </div>
            ) : (
              <div className="divide-y divide-light-outline-variant/70">
                {favoriteDishes.map((dish) => {
                  const outOfStock = dish.stock <= 0;
                  return (
                    <div
                      key={dish.id}
                      className="px-6 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="text-title-sm text-light-on-surface truncate">
                          {dish.name}
                        </span>
                        <span className="text-[12px] text-light-on-surface-variant tabular-nums">
                          {dish.kitchen} · {formatINR(dish.price)}
                          {outOfStock ? ' · Out of stock' : ''}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={outOfStock}
                          onClick={() => onAddDishToCart(dish.id)}
                          className="px-3 py-1.5 rounded-full bg-bistro-parchment border border-bistro-gold-border text-[12px] font-semibold text-light-on-surface hover:bg-light-primary hover:text-light-on-primary transition-colors disabled:opacity-45 cursor-pointer"
                        >
                          Add
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(dish.id)}
                          aria-label={`Remove ${dish.name} from favorites`}
                          className="p-1.5 rounded-full text-light-primary hover:bg-light-error-container/50 cursor-pointer"
                        >
                          <Icon name="favorite" filled className="text-[18px]" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Past & Active Orders Grouped by Token with Reorder */}
          <section className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-light-outline-variant/80 flex items-center justify-between gap-3">
              <h2 className="font-headline text-[21px] font-semibold text-light-on-surface">
                {t('Your Added Items')}
              </h2>
              <button
                type="button"
                onClick={onOpenOrders}
                className="text-label-md text-light-primary hover:underline cursor-pointer whitespace-nowrap"
              >
                Track orders
              </button>
            </div>

            {orderNotice && (
              <div className="px-6 py-2.5 bg-light-error-container/60 text-light-on-error-container text-[12px] font-medium">
                {orderNotice}
              </div>
            )}

            <div className="divide-y divide-light-outline-variant/70">
              {groupedOrders.length === 0 ? (
                <div className="p-6 flex items-center justify-between gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-title-sm text-light-on-surface">
                      {hasFallbackStats ? t('Order confirmed') : t('No items added yet')}
                    </span>
                    <span className="text-body-sm text-light-on-surface-variant">
                      {hasFallbackStats
                        ? t('Your confirmed order spend and savings are recorded above.')
                        : t('Add food or thalis from the menu to see them here.')}
                    </span>
                  </div>
                  <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums shrink-0">
                    {formatINR(totalSpend)}
                  </span>
                </div>
              ) : (
                groupedOrders.map((grp) => (
                  <div key={grp.token} className="px-6 py-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-[12px]">
                        <span className="font-mono font-bold text-light-primary tabular-nums">
                          #{grp.token}
                        </span>
                        <span
                          className={`font-semibold ${
                            grp.status === 'Cancelled' || grp.status === 'Rejected'
                              ? 'text-light-error'
                              : 'text-light-secondary'
                          }`}
                        >
                          {t(grp.status)}
                        </span>
                        {grp.time && (
                          <span className="text-light-on-surface-variant">· {grp.time}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleReorder(grp.items)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-bistro-parchment border border-bistro-gold-border text-[11px] font-semibold text-light-on-surface hover:border-light-primary cursor-pointer"
                      >
                        <Icon name="replay" className="text-[13px] text-light-primary" />
                        <span>Reorder</span>
                      </button>
                    </div>
                    <div className="flex flex-col gap-1">
                      {grp.items.map((o, idx) => (
                        <div
                          key={`${o.id}-${idx}`}
                          className="flex items-center justify-between gap-3 text-[13px]"
                        >
                          <span className="text-light-on-surface truncate">
                            {o.name} × {o.qty}
                          </span>
                          <span className="font-mono font-semibold text-light-on-surface tabular-nums shrink-0">
                            {formatINR(Number(o.price || 0))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Biometric Quick Login Security Card */}
          <section className="rounded-2xl bg-light-surface-container-lowest border border-bistro-gold-border/80 p-6 flex flex-col gap-3.5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                <span
                  className={`inline-flex items-center justify-center w-10 h-10 rounded-full shrink-0 ${
                    biometricCred
                      ? 'bg-light-secondary-container text-light-secondary'
                      : 'bg-bistro-parchment text-light-primary'
                  }`}
                >
                  <Icon name="fingerprint" className="text-[22px]" />
                </span>
                <div className="flex flex-col gap-1 min-w-0">
                  <h2 className="font-headline text-[20px] font-semibold text-light-on-surface leading-tight">
                    Biometric Login
                  </h2>
                  <p className="text-body-sm text-light-on-surface-variant">
                    {biometricCred
                      ? `Enabled for ${biometricCred.email} on this device. Sign in instantly next time with Face ID, Touch ID, Fingerprint, or Windows Hello.`
                      : biometricSupported
                        ? 'Use your device fingerprint, Face ID, or screen lock to sign in quickly without typing your password.'
                        : 'Biometric login requires a device with fingerprint/Face ID/Windows Hello on a secure HTTPS tab.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(biometricCred)}
                aria-label="Enable biometric login"
                disabled={biometricBusy}
                onClick={() => void handleToggleBiometric()}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-150 cursor-pointer disabled:opacity-60 mt-1 ${
                  biometricCred ? 'bg-light-secondary' : 'bg-light-outline-variant'
                }`}
              >
                <span
                  className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform duration-150 mt-0.5 ${
                    biometricCred ? 'translate-x-5.5' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                disabled={biometricBusy}
                onClick={() => void handleToggleBiometric()}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold disabled:opacity-60 transition-colors cursor-pointer ${
                  biometricCred
                    ? 'bg-bistro-parchment border border-bistro-gold-border text-light-on-surface hover:border-light-error hover:text-light-error'
                    : 'bg-light-primary text-light-on-primary hover:bg-light-primary-container'
                }`}
              >
                <Icon
                  name={biometricCred ? 'fingerprint_off' : 'fingerprint'}
                  className="text-body-md"
                />
                <span>
                  {biometricBusy
                    ? 'Waiting for device...'
                    : biometricCred
                      ? 'Disable Biometric'
                      : 'Enable Biometric'}
                </span>
              </button>
            </div>
            {biometricNotice && (
              <p
                role="status"
                className={`text-[12px] font-medium ${
                  biometricNotice.tone === 'error' ? 'text-light-error' : 'text-light-secondary'
                }`}
              >
                {biometricNotice.text}
              </p>
            )}
          </section>

          {/* Cross-Device Cloud Sync */}
          {cloudSync && (
            <section className="rounded-2xl bg-light-surface-container-lowest border border-bistro-gold-border/80 p-6 flex flex-col gap-3.5">
              <div className="flex items-start justify-between gap-3 flex-wrap">
                <div className="flex flex-col gap-1">
                  <h2 className="font-headline text-[20px] font-semibold text-light-on-surface">
                    Cross-Device Cloud Sync
                  </h2>
                  <p className="text-body-sm text-light-on-surface-variant">
                    {cloudSync.connected
                      ? `Synced with Google (${cloudSync.email}). Orders and menu changes update live across your devices.`
                      : 'Sign in with Google so orders, order tracking, and menu updates stay synced across phones and laptops.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  disabled={cloudSync.busy}
                  onClick={cloudSync.connected ? cloudSync.onSignOutGoogle : cloudSync.onSignInGoogle}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-bistro-espresso text-[#F7ECDA] text-[13px] font-semibold hover:bg-bistro-walnut disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Icon
                    name={cloudSync.connected ? 'cloud_done' : 'cloud_sync'}
                    className="text-body-md text-bistro-gold-bright"
                  />
                  <span>
                    {cloudSync.busy
                      ? 'Connecting...'
                      : cloudSync.connected
                        ? 'Disconnect Google Sync'
                        : 'Sign in with Google'}
                  </span>
                </button>
              </div>
              {cloudSync.notice && (
                <p role="status" className="text-[12px] font-medium text-light-on-surface-variant">
                  {cloudSync.notice}
                </p>
              )}
            </section>
          )}

          {/* Device Data & JSON Backup Export/Import */}
          <section className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-3.5">
            <div className="flex flex-col gap-1">
              <h2 className="font-headline text-[20px] font-semibold text-light-on-surface">
                Device Data &amp; Backup
              </h2>
              <p className="text-body-sm text-light-on-surface-variant">
                Your accounts, wallet, favorites, and orders stay on this device. Export a JSON backup anytime or restore one here.
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-bistro-espresso text-[#F7ECDA] text-[13px] font-semibold hover:bg-bistro-walnut transition-colors cursor-pointer"
              >
                <Icon name="download" className="text-body-md text-bistro-gold-bright" />
                <span>Export backup</span>
              </button>
              <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-bistro-parchment border border-bistro-gold-border text-light-on-surface text-[13px] font-semibold hover:border-light-primary transition-colors cursor-pointer">
                <Icon name="upload" className="text-body-md text-light-primary" />
                <span>Import backup</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  className="sr-only"
                />
              </label>
            </div>
            {backupNotice && (
              <p
                role="status"
                className={`text-[12px] font-medium ${
                  backupNotice.tone === 'error' ? 'text-light-error' : 'text-light-secondary'
                }`}
              >
                {backupNotice.text}
              </p>
            )}
          </section>

          {/* Dietary Preferences (Clean unboxed editorial row) */}
          <section className="rounded-2xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-3">
            <h2 className="font-headline text-[20px] font-semibold text-light-on-surface">
              {t('Dietary Preferences')}
            </h2>
            <p className="text-body-md text-light-on-surface-variant">
              {(['Vegetarian', 'Oat Milk', 'No Peanuts'] as const)
                .map((pref) => t(pref))
                .join(' · ')}
            </p>
            <div className="bistro-gold-divider my-1" />
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-body-sm text-light-on-surface-variant">
                {t('Language')}: <strong className="text-light-on-surface">{LANGUAGE_LABELS[lang]}</strong>
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="text-label-md text-light-error hover:underline cursor-pointer"
              >
                {t('Sign out')}
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Mobile-Only Bottom Navigation */}
      <nav
        aria-label="Primary"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-light-surface-container-lowest/95 backdrop-blur-md border-t border-light-outline-variant px-6 py-2 grid grid-cols-3"
      >
        <button
          type="button"
          onClick={onOpenMenu}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
        >
          <Icon name="restaurant_menu" className="text-title-lg" />
          <span className="text-[11px] font-semibold">{t('Menu')}</span>
        </button>
        <button
          type="button"
          onClick={onOpenOrders}
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
        >
          <Icon name="receipt_long" className="text-title-lg" />
          <span className="text-[11px] font-semibold">{t('Orders')}</span>
        </button>
        <button
          type="button"
          aria-current="page"
          className="flex flex-col items-center justify-center gap-0.5 py-1 text-light-primary cursor-pointer"
        >
          <Icon name="person" filled className="text-title-lg" />
          <span className="text-[11px] font-semibold">{t('Profile')}</span>
        </button>
      </nav>

      {/* Add Profile Photo Modal */}
      {avatarModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-scrim/50 px-gutter-lg"
          onClick={() => setAvatarModalOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="avatar-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-light-surface-container-lowest border border-bistro-gold-border/75 p-gutter-xl flex flex-col gap-gutter-lg"
          >
            <div className="flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <h2 id="avatar-modal-title" className="font-headline text-[20px] font-semibold text-light-on-surface">
                  {t('Add Profile Photo')}
                </h2>
                <p className="text-body-sm text-light-on-surface-variant">
                  {t('Choose from gallery or take a new photo.')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAvatarModalOpen(false)}
                aria-label="Close"
                className="p-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <Icon name="close" className="text-title-md" />
              </button>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <label className="w-full flex items-center gap-gutter-md px-gutter-lg py-gutter-md rounded-xl bg-light-surface-container-low border border-light-outline-variant hover:border-bistro-gold cursor-pointer transition-colors">
                <Icon name="photo_library" className="text-title-md text-light-primary" />
                <span className="text-label-lg text-light-on-surface">
                  {t('Choose from Gallery')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarFile}
                  className="sr-only"
                />
              </label>

              <label className="w-full flex items-center gap-gutter-md px-gutter-lg py-gutter-md rounded-xl bg-light-surface-container-low border border-light-outline-variant hover:border-bistro-gold cursor-pointer transition-colors">
                <Icon name="photo_camera" className="text-title-md text-light-primary" />
                <span className="text-label-lg text-light-on-surface">
                  {t('Take Photo (Camera)')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="user"
                  onChange={handleAvatarFile}
                  className="sr-only"
                />
              </label>

              {avatar && (
                <button
                  type="button"
                  onClick={() => {
                    onSetAvatar('');
                    setAvatarModalOpen(false);
                  }}
                  className="w-full flex items-center gap-gutter-md px-gutter-lg py-gutter-md rounded-xl bg-light-error-container text-light-on-error-container transition-colors cursor-pointer"
                >
                  <Icon name="delete" className="text-title-md" />
                  <span className="text-label-lg">{t('Remove Photo')}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAvatarModalOpen(false)}
              className="w-full px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface text-label-md hover:border-bistro-gold transition-colors cursor-pointer"
            >
              {t('Cancel')}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
