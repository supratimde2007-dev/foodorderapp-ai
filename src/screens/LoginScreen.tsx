import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../components/Icon';
import { tr } from '../data/i18n';
import {
  evaluatePasswordStrength,
  getLockoutRemainingSeconds,
  hasRegisteredAccounts,
  registerAccount,
  verifyAndSignIn,
} from '../utils/auth';
import { evaluateEmail } from '../utils/storage';
import {
  getStoredBiometricCredential,
  verifyBiometricLogin,
  type StoredBiometricCredential,
} from '../utils/biometric';
import type { DiscountRules, Language, Role, UserSession } from '../types';

interface LoginScreenProps {
  lang: Language;
  discountRules: DiscountRules;
  onLogin: (session: UserSession) => void;
  onGoogleSignIn?: () => void;
  googleBusy?: boolean;
  cloudEmail?: string | null;
  cloudNotice?: string | null;
  onOpenAdmin: () => void;
}

type AuthMode = 'signin' | 'signup';

const LOGIN_HERO_IMAGE = '/src/assets/images/hero_thali_spread_1797702833543.jpg';

export function LoginScreen({
  lang,
  discountRules,
  onLogin,
  onGoogleSignIn,
  googleBusy = false,
  cloudEmail = null,
  cloudNotice = null,
  onOpenAdmin,
}: LoginScreenProps) {
  const [mode, setMode] = useState<AuthMode>(() =>
    hasRegisteredAccounts() ? 'signin' : 'signup'
  );
  const [role, setRole] = useState<Role>('student');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [lockSeconds, setLockSeconds] = useState(0);
  const [heroBroken, setHeroBroken] = useState(false);
  const [biometricCred, setBiometricCred] = useState<StoredBiometricCredential | null>(() =>
    getStoredBiometricCredential()
  );
  const [biometricBusy, setBiometricBusy] = useState(false);

  const evalResult = useMemo(() => evaluateEmail(email, role), [email, role]);
  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const studentRate = discountRules.studentActive ? discountRules.studentRate : 0;
  const facultyRate = discountRules.facultyActive ? discountRules.facultyRate : 0;

  const t = (s: string) => tr(lang, s);

  // Sync live lockout countdown timer when an email is temporarily locked
  useEffect(() => {
    if (lockSeconds <= 0) return;
    const timer = window.setInterval(() => {
      const remaining = getLockoutRemainingSeconds(email);
      setLockSeconds(remaining);
      if (remaining === 0) {
        setAuthError(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockSeconds, email]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setAuthError(null);
    setPassword('');
    setConfirmPassword('');
    setForgotOpen(false);
    setBiometricCred(getStoredBiometricCredential());
    setLockSeconds(nextMode === 'signin' ? getLockoutRemainingSeconds(email) : 0);
  };

  const handleBiometricSignIn = async () => {
    if (biometricBusy || submitting) return;
    setAuthError(null);
    setBiometricBusy(true);
    try {
      const res = await verifyBiometricLogin();
      if (!res.ok) {
        setAuthError(res.error);
        return;
      }
      onLogin(res.session);
    } finally {
      setBiometricBusy(false);
    }
  };

  const handleEmailChange = (nextEmail: string) => {
    setEmail(nextEmail);
    setAuthError(null);
    if (mode === 'signin') {
      setLockSeconds(getLockoutRemainingSeconds(nextEmail));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setAuthError(null);

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const res = await registerAccount({
          name,
          email,
          password,
          confirmPassword,
          selectedRole: role,
        });
        if (!res.ok) {
          setAuthError(res.error);
          return;
        }
        setPassword('');
        setConfirmPassword('');
        onLogin(res.session);
      } else {
        const res = await verifyAndSignIn({ email, password });
        if (!res.ok) {
          setAuthError(res.error);
          if (res.lockedSeconds) setLockSeconds(res.lockedSeconds);
          return;
        }
        setPassword('');
        onLogin(res.session);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const previewInfo = useMemo(() => {
    if (!email.trim()) {
      return {
        isDiscount: role !== 'others' && (role === 'faculty' ? facultyRate > 0 : studentRate > 0),
        title:
          role === 'faculty'
            ? `${facultyRate}% Faculty Members Perk`
            : role === 'student'
              ? `${studentRate}% Student Pass`
              : t('Standard Guest & Others Pass'),
        sub:
          role === 'others'
            ? t('Regular campus menu prices at all kitchens')
            : 'Verify with your university email to activate discount',
        badge:
          role === 'faculty'
            ? `-${facultyRate}%`
            : role === 'student'
              ? `-${studentRate}%`
              : '0%',
      };
    }
    if (evalResult.reason === 'personal') {
      return {
        isDiscount: false,
        title: t('Personal Gmail · No Discount'),
        sub: t('Use a verified Student or Faculty email for 15%–20% off'),
        badge: '0%',
      };
    }
    if (evalResult.reason === 'unverified_domain') {
      return {
        isDiscount: false,
        title: t('Unverified Email · No Discount'),
        sub: t('Verify a Student or Faculty email for campus discounts'),
        badge: '0%',
      };
    }
    if (evalResult.effectiveRole === 'faculty' && evalResult.valid) {
      return {
        isDiscount: facultyRate > 0,
        title:
          lang === 'hi'
            ? `${facultyRate}% फैकल्टी लाभ`
            : lang === 'bn'
              ? `${facultyRate}% ফ্যাকাল্টি সুবিধা`
              : `${facultyRate}% Faculty Members Perk`,
        sub: t('Includes priority pickup & coffee refills'),
        badge: facultyRate > 0 ? `-${facultyRate}%` : '0%',
      };
    }
    if (evalResult.effectiveRole === 'student' && evalResult.valid) {
      return {
        isDiscount: studentRate > 0,
        title:
          lang === 'hi'
            ? `${studentRate}% छात्र पास`
            : lang === 'bn'
              ? `${studentRate}% শিক্ষার্থী পাস`
              : `${studentRate}% Student Pass`,
        sub: t('Applied at all campus trucks & cafés'),
        badge: studentRate > 0 ? `-${studentRate}%` : '0%',
      };
    }
    return {
      isDiscount: false,
      title: t('Standard Guest & Others Pass'),
      sub: t('Regular campus menu prices at all kitchens'),
      badge: '0%',
    };
  }, [email, role, evalResult, facultyRate, studentRate, lang]);

  const verifyMessage = useMemo(() => {
    if (!email.trim()) return null;
    if (!evalResult.valid) {
      return {
        text:
          lang === 'hi'
            ? 'जारी रखने के लिए मान्य ईमेल पता दर्ज करें।'
            : lang === 'bn'
              ? 'চালিয়ে যেতে একটি বৈধ ইমেল ঠিকানা লিখুন।'
              : 'Enter a valid email address to continue.',
        tone: 'text-light-error',
      };
    }
    if (mode === 'signin') return null;
    if (evalResult.reason === 'personal') {
      return {
        text:
          lang === 'hi'
            ? 'व्यक्तिगत जीमेल मिला — छात्र या फैकल्टी छूट के लिए पात्र नहीं (0% छूट)।'
            : lang === 'bn'
              ? 'ব্যক্তিগত জিমেইল শনাক্ত হয়েছে — শিক্ষার্থী বা ফ্যাকাল্টি ছাড়ের জন্য যোগ্য নয় (০% ছাড়)।'
              : 'Personal Gmail detected — Not eligible for Student or Faculty discount (0% off).',
        tone: 'text-light-error',
      };
    }
    if (evalResult.reason === 'unverified_domain') {
      return {
        text:
          lang === 'hi'
            ? 'असत्यापित ईमेल डोमेन — मानक मेनू मूल्य लागू (0% छूट)।'
            : lang === 'bn'
              ? 'অযাচাইকৃত ইমেল ডোমেন — সাধারণ মেনু মূল্য প্রযোজ্য (০% ছাড়)।'
              : 'Unverified email domain — Standard menu prices apply (0% discount).',
        tone: 'text-light-error',
      };
    }
    if (evalResult.effectiveRole === 'faculty') {
      return {
        text:
          lang === 'hi'
            ? `सत्यापित फैकल्टी ईमेल · ${facultyRate}% छूट के लिए पात्र`
            : lang === 'bn'
              ? `যাচাইকৃত ফ্যাকাল্টি ইমেল · ${facultyRate}% ছাড়ের জন্য যোগ্য`
              : `Verified Faculty email · Eligible for ${facultyRate}% discount`,
        tone: 'text-light-secondary',
      };
    }
    if (evalResult.effectiveRole === 'student') {
      return {
        text:
          lang === 'hi'
            ? `सत्यापित छात्र ईमेल · ${studentRate}% छूट के लिए पात्र`
            : lang === 'bn'
              ? `যাচাইকৃত শিক্ষার্থী ইমেল · ${studentRate}% ছাড়ের জন্য যোগ্য`
              : `Verified Student email · Eligible for ${studentRate}% discount`,
        tone: 'text-light-secondary',
      };
    }
    return {
      text:
        lang === 'hi'
          ? 'अतिथि / अन्य खाता · सामान्य मेनू मूल्य (0% छूट)'
          : lang === 'bn'
            ? 'অতিথি / অন্যান্য অ্যাকাউন্ট · সাধারণ মেনু মূল্য (০% ছাড়)'
            : 'Guest / Others account · Regular menu prices (0% discount)',
      tone: 'text-light-on-surface-variant',
    };
  }, [email, mode, evalResult, facultyRate, studentRate, lang]);

  return (
    <div className="min-h-screen w-full bg-light-surface text-light-on-surface flex flex-col">
      {/* Compact 3-Zone Top Header */}
      <header className="w-full border-b border-light-outline-variant/80 bg-light-surface/95 px-6 md:px-10 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-6">
          <span className="font-headline text-[21px] font-semibold tracking-[-0.01em] text-light-on-surface whitespace-nowrap shrink-0">
            {t('Campus Bite')}
          </span>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-light-surface-container-low border border-bistro-gold-border/70 text-light-on-surface hover:border-bistro-gold transition-colors duration-state-change whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Icon name="admin_panel_settings" className="text-body-md text-light-primary" />
            <span className="text-label-md">{t('Admin')}</span>
          </button>
        </div>
      </header>

      {/* Editorial Split Auth Stage */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 md:px-10 py-8 md:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
        {/* Left Atmospheric Bistro Showcase (Desktop dominant editorial panel, subtle banner on mobile) */}
        <section
          aria-label="Oakridge University Dining showcase"
          className="lg:col-span-6 relative rounded-[20px] overflow-hidden border border-bistro-gold-border/70 min-h-[240px] lg:min-h-[620px] flex flex-col justify-between p-7 md:p-10 text-[#FAF6F0]"
          style={{
            background: 'linear-gradient(145deg, #241612 0%, #4E2213 55%, #1D120F 100%)',
          }}
        >
          {!heroBroken && (
            <img
              src={LOGIN_HERO_IMAGE}
              alt="Warm brass thali spread prepared fresh at Oakridge University kitchens"
              referrerPolicy="no-referrer"
              onError={() => setHeroBroken(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(24,14,11,0.48) 0%, rgba(24,14,11,0.45) 40%, rgba(24,14,11,0.88) 88%, rgba(24,14,11,0.95) 100%)',
            }}
          />

          <div className="relative z-10 flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-primary/90 border border-bistro-gold-bright/70 text-[#F7ECDA] shrink-0">
              <Icon name="restaurant" filled className="text-title-md" />
            </span>
            <span className="text-label-md tracking-[0.06em] text-[#F3E6D3]">
              {t('Oakridge University Dining')}
            </span>
          </div>

          <div className="relative z-10 flex flex-col gap-5 pt-12">
            <h2
              className="font-headline font-semibold text-[#FAF6F0] leading-[1.08] tracking-[-0.02em]"
              style={{ fontSize: 'clamp(1.9rem, 3.2vw, 2.85rem)', textWrap: 'balance' }}
            >
              {t('Warm meals, campus prices.')}
            </h2>
            <div
              aria-hidden="true"
              className="w-24 h-px bg-gradient-to-r from-[#D9AD56] to-transparent"
            />
            <p className="text-[15px] text-[#F2E6DA]/90 max-w-md leading-relaxed">
              Fresh regional thalis, roasted grain bowls, street favorites, and steaming kulhad chai—prepared across six campus kitchens with automatic verified savings.
            </p>

            {/* Unboxed Editorial Value Strip */}
            <div className="pt-3 border-t border-[#FAF6F0]/20 grid grid-cols-3 gap-4 max-w-md">
              <div className="flex flex-col gap-0.5">
                <span className="font-headline text-[24px] font-semibold text-[#D9AD56] tabular-nums leading-tight">
                  {studentRate}%
                </span>
                <span className="text-[12px] text-[#F2E6DA]/80">Student pass</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-headline text-[24px] font-semibold text-[#D9AD56] tabular-nums leading-tight">
                  {facultyRate}%
                </span>
                <span className="text-[12px] text-[#F2E6DA]/80">Faculty perk</span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="font-headline text-[24px] font-semibold text-[#FAF6F0] tabular-nums leading-tight">
                  6
                </span>
                <span className="text-[12px] text-[#F2E6DA]/80">Campus kitchens</span>
              </div>
            </div>
          </div>
        </section>

        {/* Right Editorial Sign-In / Create Account Card */}
        <section className="lg:col-span-6 rounded-[20px] bg-light-surface-container-lowest border border-bistro-gold-border/65 p-6 sm:p-8 md:p-10 flex flex-col justify-between gap-7">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <span className="text-label-md text-bistro-gold tracking-[0.04em]">
                {mode === 'signup' ? 'New Dining Pass' : 'Member Access'}
              </span>
              <h1
                className="font-headline text-[28px] sm:text-[32px] font-semibold leading-[1.15] tracking-[-0.015em] text-light-on-surface"
                style={{ textWrap: 'balance' }}
              >
                {mode === 'signup'
                  ? 'Create your dining account.'
                  : 'Welcome back to the table.'}
              </h1>
              <p className="text-body-md text-light-on-surface-variant">
                {mode === 'signup'
                  ? 'Register with your email and a strong password to protect your campus pass and orders.'
                  : t('Sign in with your university email to activate your dining discount and digital campus pass.')}
              </p>
            </div>

            {/* Sign In / Create Account Switcher */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-full bg-bistro-parchment border border-light-outline-variant"
            >
              {(
                [
                  { id: 'signin', label: 'Sign In' },
                  { id: 'signup', label: 'Create Account' },
                ] as const
              ).map((tab) => {
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => switchMode(tab.id)}
                    className={`py-2.5 px-4 rounded-full text-label-md whitespace-nowrap transition-colors duration-state-change cursor-pointer ${
                      active
                        ? 'bg-light-primary text-light-on-primary'
                        : 'text-light-on-surface-variant hover:text-light-on-surface'
                    }`}
                  >
                    {t(tab.label)}
                  </button>
                );
              })}
            </div>

            {/* Role Toggle & Discount Preview (only during Create Account) */}
            {mode === 'signup' && (
              <div className="flex flex-col gap-3">
                <div
                  className="grid grid-cols-3 gap-1 p-1 rounded-full bg-bistro-parchment border border-light-outline-variant"
                  role="tablist"
                  aria-label="Campus role"
                >
                  {(
                    [
                      { id: 'student', icon: 'school', label: 'Student' },
                      { id: 'faculty', icon: 'badge', label: 'Faculty' },
                      { id: 'others', icon: 'person', label: 'Others' },
                    ] as const
                  ).map((item) => {
                    const isActive = role === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setRole(item.id)}
                        className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-full transition-colors duration-state-change whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-bistro-espresso text-[#F7ECDA]'
                            : 'text-light-on-surface-variant hover:text-light-on-surface'
                        }`}
                      >
                        <Icon name={item.icon} className="text-body-md" />
                        <span className="text-label-md">{t(item.label)}</span>
                      </button>
                    );
                  })}
                </div>

                <div
                  className={`flex items-center justify-between gap-3 px-4 py-3 rounded-md border ${
                    previewInfo.isDiscount
                      ? 'bg-bistro-gold-soft/75 border-bistro-gold-border text-light-on-surface'
                      : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      name={previewInfo.isDiscount ? 'verified' : 'info'}
                      filled={previewInfo.isDiscount}
                      className={`text-title-md shrink-0 ${
                        previewInfo.isDiscount ? 'text-bistro-gold' : 'text-light-on-surface-variant'
                      }`}
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="text-title-sm truncate">{previewInfo.title}</span>
                      <span className="text-body-sm text-light-on-surface-variant">
                        {previewInfo.sub}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-mono-md font-bold tabular-nums text-light-primary shrink-0">
                    {previewInfo.badge}
                  </span>
                </div>
              </div>
            )}

            {/* Auth Form */}
            <form className="flex flex-col gap-5" onSubmit={handleSubmit}>
              {mode === 'signup' && (
                <label className="flex flex-col gap-1.5 w-full">
                  <span className="text-label-md text-light-on-surface">{t('Full name')}</span>
                  <div className="relative flex items-center">
                    <Icon
                      name="person"
                      className="absolute left-3.5 text-title-md text-light-on-surface-variant pointer-events-none"
                    />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Enter your full name"
                      autoComplete="name"
                      className="w-full rounded-md bg-light-surface border border-light-outline-variant pl-10 pr-4 py-2.5 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-bistro-gold focus:ring-1 focus:ring-bistro-gold"
                    />
                  </div>
                </label>
              )}

              <label className="flex flex-col gap-1.5 w-full">
                <span className="text-label-md text-light-on-surface">{t('Email / Gmail')}</span>
                <div className="relative flex items-center">
                  <Icon
                    name="mail"
                    className="absolute left-3.5 text-title-md text-light-on-surface-variant pointer-events-none"
                  />
                  <input
                    type="email"
                    required
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="name@oakridge.edu or name@gmail.com"
                    className="w-full rounded-md bg-light-surface border border-light-outline-variant pl-10 pr-4 py-2.5 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-bistro-gold focus:ring-1 focus:ring-bistro-gold"
                  />
                </div>
                {verifyMessage && (
                  <span className={`text-body-sm ${verifyMessage.tone}`}>{verifyMessage.text}</span>
                )}
              </label>

              <div className="flex flex-col gap-1.5 w-full">
                <div className="flex items-center justify-between">
                  <label htmlFor="password-input" className="text-label-md text-light-on-surface">
                    {t('Password')}
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => setForgotOpen((prev) => !prev)}
                      className="text-label-md text-light-primary hover:underline cursor-pointer"
                    >
                      {t('Forgot password?')}
                    </button>
                  )}
                </div>
                <div className="relative flex items-center">
                  <Icon
                    name="lock"
                    className="absolute left-3.5 text-title-md text-light-on-surface-variant pointer-events-none"
                  />
                  <input
                    id="password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (authError) setAuthError(null);
                    }}
                    placeholder={
                      mode === 'signup'
                        ? 'Min. 8 chars with letter & number'
                        : 'Enter your password'
                    }
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-md bg-light-surface border border-light-outline-variant pl-10 pr-10 py-2.5 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-bistro-gold focus:ring-1 focus:ring-bistro-gold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3.5 text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                  >
                    <Icon
                      name={showPassword ? 'visibility_off' : 'visibility'}
                      className="text-title-md"
                    />
                  </button>
                </div>

                {/* Password Strength Meter during Create Account */}
                {mode === 'signup' && password.length > 0 && (
                  <div className="flex flex-col gap-1 pt-1">
                    <div className="grid grid-cols-4 gap-1">
                      {[1, 2, 3, 4].map((step) => (
                        <span
                          key={step}
                          className={`h-1 rounded-full transition-colors ${
                            strength.score >= step
                              ? strength.score >= 3
                                ? 'bg-light-secondary'
                                : 'bg-bistro-gold'
                              : 'bg-light-outline-variant'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant">
                      <span>
                        {strength.minLength ? '✓' : '·'} 8+ chars ·{' '}
                        {strength.hasLetter ? '✓' : '·'} letter ·{' '}
                        {strength.hasNumber ? '✓' : '·'} number
                      </span>
                      <span
                        className={
                          strength.score >= 3
                            ? 'text-light-secondary font-semibold'
                            : 'text-light-error'
                        }
                      >
                        {strength.label}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {mode === 'signup' && (
                <label className="flex flex-col gap-1.5 w-full">
                  <span className="text-label-md text-light-on-surface">Confirm password</span>
                  <div className="relative flex items-center">
                    <Icon
                      name="verified_user"
                      className="absolute left-3.5 text-title-md text-light-on-surface-variant pointer-events-none"
                    />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (authError) setAuthError(null);
                      }}
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      className="w-full rounded-md bg-light-surface border border-light-outline-variant pl-10 pr-4 py-2.5 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-bistro-gold focus:ring-1 focus:ring-bistro-gold"
                    />
                  </div>
                </label>
              )}

              {forgotOpen && mode === 'signin' && (
                <div className="rounded-md bg-bistro-parchment border border-bistro-gold-border/60 p-4 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-title-sm text-light-on-surface">
                      Password recovery
                    </span>
                    <button
                      type="button"
                      onClick={() => setForgotOpen(false)}
                      aria-label="Close password reset"
                      className="text-light-on-surface-variant hover:text-light-on-surface cursor-pointer"
                    >
                      <Icon name="close" className="text-body-lg" />
                    </button>
                  </div>
                  <p className="text-body-sm text-light-on-surface-variant">
                    Email reset links require a connected mail service. For security, existing accounts cannot be overwritten without verification—please contact the Dining Desk (ext. 4410) or register a different email under Create Account.
                  </p>
                </div>
              )}

              {/* Clear Error Banner */}
              {authError && (
                <div
                  role="alert"
                  className="rounded-md bg-light-error-container text-light-on-error-container px-4 py-3 flex items-start gap-2.5 text-body-sm"
                >
                  <Icon name="error" filled className="text-title-md shrink-0 mt-0.5" />
                  <div className="flex flex-col gap-1">
                    <span>{authError}</span>
                    {mode === 'signin' && lockSeconds === 0 && (
                      <button
                        type="button"
                        onClick={() => switchMode('signup')}
                        className="self-start underline font-semibold cursor-pointer"
                      >
                        New here? Create an account
                      </button>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || (mode === 'signin' && lockSeconds > 0)}
                className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-full bg-light-primary text-light-on-primary border border-bistro-gold/45 font-label hover:bg-light-primary-container active:scale-[0.99] disabled:opacity-55 disabled:cursor-not-allowed transition-all duration-state-change focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bistro-gold cursor-pointer"
              >
                <span className="text-label-lg">
                  {submitting
                    ? mode === 'signup'
                      ? 'Creating account...'
                      : 'Verifying...'
                    : mode === 'signin' && lockSeconds > 0
                      ? `Try again in ${lockSeconds}s`
                      : mode === 'signup'
                        ? t('Create Account')
                        : t('Log in')}
                </span>
                <Icon
                  name={mode === 'signup' ? 'person_add' : 'arrow_forward'}
                  className="text-title-md text-[#F7ECDA]"
                />
              </button>

              {mode === 'signin' && biometricCred && (
                <button
                  type="button"
                  onClick={() => void handleBiometricSignIn()}
                  disabled={biometricBusy || submitting}
                  className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-full bg-bistro-espresso text-[#FAF6F0] border border-bistro-gold/70 hover:bg-bistro-walnut disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Icon name="fingerprint" className="text-[20px] text-[#E9C67A] shrink-0" />
                  <span className="text-label-md font-semibold truncate">
                    {biometricBusy
                      ? 'Verifying biometrics...'
                      : `Sign in with Biometrics (${biometricCred.email})`}
                  </span>
                </button>
              )}

              {onGoogleSignIn && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center gap-3 text-[11px] uppercase tracking-[0.06em] text-light-on-surface-variant">
                    <span className="h-px flex-1 bg-light-outline-variant" />
                    <span>Sync across devices</span>
                    <span className="h-px flex-1 bg-light-outline-variant" />
                  </div>
                  <button
                    type="button"
                    onClick={onGoogleSignIn}
                    disabled={googleBusy}
                    className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-full bg-bistro-parchment border border-bistro-gold-border text-light-on-surface hover:border-bistro-gold hover:bg-bistro-gold-soft/45 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <Icon name="cloud_sync" className="text-title-md text-bistro-gold" />
                    <span className="text-label-md font-semibold">
                      {googleBusy
                        ? 'Connecting Google...'
                        : cloudEmail
                          ? `Continue as ${cloudEmail}`
                          : 'Continue with Google (Live Sync)'}
                    </span>
                  </button>
                  {cloudNotice && (
                    <p role="status" className="text-center text-[12px] text-light-on-surface-variant">
                      {cloudNotice}
                    </p>
                  )}
                </div>
              )}

              <p className="text-center text-body-sm text-light-on-surface-variant">
                {mode === 'signin' ? (
                  <>
                    Don&apos;t have an account yet?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signup')}
                      className="text-light-primary font-semibold hover:underline cursor-pointer"
                    >
                      {t('Create Account')}
                    </button>
                  </>
                ) : (
                  <>
                    Already registered?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('signin')}
                      className="text-light-primary font-semibold hover:underline cursor-pointer"
                    >
                      {t('Sign In')}
                    </button>
                  </>
                )}
              </p>
            </form>
          </div>

          <div className="pt-4 border-t border-light-outline-variant/70 text-center flex flex-col gap-1">
            <p className="text-[11px] text-light-on-surface-variant">
              Passwords are protected with salted PBKDF2-SHA256 hashing on this device.
            </p>
            <p className="text-body-sm text-light-on-surface-variant">
              {t('Need help? Visit the Student Union Dining Desk or call ext. 4410.')}
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
