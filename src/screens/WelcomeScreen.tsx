import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import type { Language } from '../types';

interface WelcomeScreenProps {
  lang: Language;
  onGetStarted: () => void;
}

interface HeroScene {
  id: string;
  label: string;
  alt: string;
  src: string;
  fallbackBg: string;
}

const HERO_SCENES: HeroScene[] = [
  {
    id: 'thali',
    label: 'Brass Thalis',
    alt: 'Traditional Indian brass thali spread with dal, paneer curry, saffron rice, and warm butter rotis',
    src: '/src/assets/images/hero_thali_spread_1797702833543.jpg',
    fallbackBg: 'linear-gradient(135deg, #2C1810 0%, #5B2412 52%, #1C120E 100%)',
  },
  {
    id: 'bowls',
    label: 'Bowls & Street',
    alt: 'Warm roasted grain bowls with charred vegetables and crispy spiced paneer street tacos',
    src: '/src/assets/images/hero_bowls_street_1797702836881.jpg',
    fallbackBg: 'linear-gradient(135deg, #1E241E 0%, #3E2A19 52%, #1A120E 100%)',
  },
  {
    id: 'chai',
    label: 'Chai & Café',
    alt: 'Steaming terracotta kulhad masala chai cups alongside latte art and flaky golden croissants',
    src: '/src/assets/images/hero_chai_bakery_1797702835597.jpg',
    fallbackBg: 'linear-gradient(135deg, #2A1914 0%, #6A341C 52%, #19100C 100%)',
  },
];

export function WelcomeScreen({ lang, onGetStarted }: WelcomeScreenProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});
  const [leaving, setLeaving] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    if (reducedMotion || leaving) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HERO_SCENES.length);
    }, 6200);
    return () => window.clearInterval(timer);
  }, [reducedMotion, leaving, activeIndex]);

  const handleEnter = () => {
    if (leaving) return;
    if (reducedMotion) {
      onGetStarted();
      return;
    }
    setLeaving(true);
    window.setTimeout(() => {
      onGetStarted();
    }, 240);
  };

  const headline =
    lang === 'hi'
      ? 'कैंपस के लिए बने, गरमा-गरम व्यंजन।'
      : lang === 'bn'
        ? 'ক্যাম্পাসের জন্য তৈরি, উষ্ণ খাবার।'
        : 'Warm meals, crafted for campus.';

  const subtitle =
    lang === 'hi'
      ? 'ताज़ी थालियाँ, ग्रेन बाउल और मसाला चाय — हर दिन।'
      : lang === 'bn'
        ? 'তাজা থালি, গ্রেইন বোল ও মসলা চা — প্রতিদিন।'
        : 'Fresh thalis, roasted bowls, and steaming masala chai.';

  const ctaLabel =
    lang === 'hi' ? 'शुरू करें' : lang === 'bn' ? 'শুরু করুন' : 'Get Started';

  return (
    <main
      className={`relative min-h-[100dvh] w-full overflow-hidden bg-[#160F0D] text-[#FAF6F0] flex flex-col justify-between transition-opacity duration-200 ${
        leaving ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Full-bleed crossfading food photography backdrop */}
      <div className="absolute inset-0 z-0" aria-hidden="true">
        {HERO_SCENES.map((scene, idx) => {
          const isActive = idx === activeIndex;
          const isBroken = Boolean(brokenIds[scene.id]);
          return (
            <div
              key={scene.id}
              className={`absolute inset-0 transition-opacity duration-1000 ease-out ${
                isActive ? 'opacity-100' : 'opacity-0'
              }`}
              style={{ background: scene.fallbackBg }}
            >
              {!isBroken && (
                <img
                  key={`${scene.id}-${isActive ? 'active' : 'idle'}`}
                  src={scene.src}
                  alt={scene.alt}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenIds((prev) => ({ ...prev, [scene.id]: true }))
                  }
                  className={`w-full h-full object-cover object-center ${
                    isActive && !reducedMotion ? 'welcome-ken-burns' : ''
                  }`}
                />
              )}
            </div>
          );
        })}

        {/* Measured cinematic contrast scrim ensuring WCAG AA readability */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(22,15,13,0.48) 0%, rgba(22,15,13,0.42) 38%, rgba(22,15,13,0.78) 76%, rgba(22,15,13,0.92) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at center, transparent 32%, rgba(22,15,13,0.52) 100%)',
          }}
        />
      </div>

      {/* Delicate floating animated food line art (desktop margins, non-intrusive) */}
      <div
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        aria-hidden="true"
      >
        {/* Top-left subtle botanical leaf sprig */}
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="hidden md:block absolute top-20 left-10 lg:left-16 w-24 h-24 text-[#FAF6F0]/22 welcome-float-a"
        >
          <path
            d="M22 98C36 68 62 42 96 22"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M42 72C26 68 20 56 22 44C36 46 46 54 48 66"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          <path
            d="M64 49C62 32 72 22 86 20C84 34 76 44 64 49Z"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
          <path
            d="M52 62C68 60 80 68 82 82C68 80 58 72 52 62Z"
            stroke="currentColor"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </svg>

        {/* Top-right subtle star anise & cardamom line art */}
        <svg
          viewBox="0 0 120 120"
          fill="none"
          className="hidden md:block absolute top-24 right-12 lg:right-20 w-24 h-24 text-[#F3D9C4]/22 welcome-float-b"
        >
          <g className="origin-center welcome-orbit">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <path
                key={deg}
                d="M60 60 C55 44, 56 30, 60 20 C64 30, 65 44, 60 60 Z"
                stroke="currentColor"
                strokeWidth="1.1"
                strokeLinejoin="round"
                transform={`rotate(${deg} 60 60)`}
              />
            ))}
            <circle cx="60" cy="60" r="6" stroke="currentColor" strokeWidth="1.1" />
          </g>
        </svg>
      </div>

      {/* Minimal Top Brand Wordmark */}
      <header className="relative z-20 w-full px-6 md:px-12 pt-7 md:pt-9 flex items-center justify-center sm:justify-start welcome-enter-1">
        <span className="font-headline text-headline-sm md:text-[23px] font-semibold tracking-[-0.01em] text-[#FAF6F0] whitespace-nowrap shrink-0">
          Campus Bite
        </span>
      </header>

      {/* Dominant Center-Lower Focal Anchor */}
      <section className="relative z-20 w-full max-w-4xl mx-auto px-6 md:px-10 py-10 flex flex-col items-center text-center">
        {/* Minimal Brand Crest with Animated Rising Steam & Rotating Culinary Ring */}
        <div className="relative mb-6 md:mb-8 flex items-center justify-center welcome-enter-1">
          {/* Rising steam curls above emblem */}
          <svg
            viewBox="0 0 96 44"
            fill="none"
            aria-hidden="true"
            className="absolute -top-11 w-24 h-11 text-[#FAF6F0]"
          >
            <path
              d="M28 40 C22 28, 34 18, 28 6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              className="welcome-steam-1"
            />
            <path
              d="M48 40 C42 26, 54 16, 48 4"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              className="welcome-steam-2"
            />
            <path
              d="M68 40 C62 28, 74 18, 68 6"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              className="welcome-steam-3"
            />
          </svg>

          {/* Softly rotating outer burnished-gold ring */}
          <svg
            viewBox="0 0 112 112"
            fill="none"
            aria-hidden="true"
            className="w-24 h-24 md:w-30 md:h-30 text-[#D9AD56]/70 welcome-orbit"
          >
            <circle
              cx="56"
              cy="56"
              r="51"
              stroke="currentColor"
              strokeWidth="1.1"
              strokeDasharray="6 7"
            />
            <circle cx="56" cy="5" r="2.6" fill="#D9AD56" />
            <circle cx="56" cy="107" r="2.6" fill="#D9AD56" />
          </svg>

          {/* Center spice & gold crest */}
          <div className="absolute inline-flex items-center justify-center w-16 h-16 md:w-[74px] md:h-[74px] rounded-full bg-gradient-to-br from-[#B84A27] via-[#973311] to-[#6E2810] text-[#FAF6F0] border border-[#D9AD56]/65 shadow-[0_14px_34px_rgba(0,0,0,0.42)]">
            <Icon name="restaurant" filled className="text-[28px] md:text-[32px] text-[#F7ECDA]" />
          </div>
        </div>

        {/* Expressive Fraunces Tagline */}
        <h1
          className="font-headline font-semibold text-[#FAF6F0] tracking-[-0.022em] leading-[1.06] max-w-3xl welcome-enter-2 drop-shadow-[0_4px_24px_rgba(22,15,13,0.45)]"
          style={{
            fontSize: 'clamp(2.55rem, 5.8vw, 4.75rem)',
            textWrap: 'balance',
          }}
        >
          {headline}
        </h1>

        <div
          aria-hidden="true"
          className="mt-5 md:mt-6 w-28 h-px bg-gradient-to-r from-transparent via-[#D9AD56]/80 to-transparent welcome-enter-3"
        />

        <p className="mt-4 md:mt-5 text-[16px] md:text-[18px] text-[#F3E6D3]/92 max-w-xl leading-relaxed font-normal tracking-[0.005em] welcome-enter-3">
          {subtitle}
        </p>

        {/* Single Primary CTA */}
        <div className="mt-8 md:mt-10 welcome-enter-4">
          <button
            type="button"
            onClick={handleEnter}
            className="group inline-flex items-center justify-center gap-3 px-10 py-4 rounded-full bg-[#973311] hover:bg-[#B84A27] text-[#FAF6F0] border border-[#D9AD56]/55 font-label text-[15px] font-bold tracking-[0.015em] shadow-[0_12px_30px_rgba(22,15,13,0.45)] transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D9AD56] focus-visible:ring-offset-2 focus-visible:ring-offset-[#160F0D] active:scale-[0.98] whitespace-nowrap"
          >
            <span>{ctaLabel}</span>
            <Icon
              name="arrow_forward"
              className="text-[20px] text-[#F7ECDA] transition-transform duration-150 group-hover:translate-x-1"
            />
          </button>
        </div>
      </section>

      {/* Quiet Bottom Scene Switcher */}
      <footer className="relative z-20 w-full px-6 md:px-12 pb-7 md:pb-9 flex items-center justify-center welcome-enter-4">
        <div
          className="flex items-center gap-6 md:gap-8"
          role="tablist"
          aria-label="Showcase scenes"
        >
          {HERO_SCENES.map((scene, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={scene.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveIndex(idx)}
                className="group flex flex-col items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#FAF6F0]/70 rounded-sm px-1 py-1"
              >
                <span
                  className={`text-[12px] tracking-[0.04em] transition-colors duration-150 ${
                    isActive
                      ? 'text-[#FAF6F0] font-semibold'
                      : 'text-[#FAF6F0]/60 group-hover:text-[#FAF6F0]/90'
                  }`}
                >
                  {scene.label}
                </span>
                <span
                  className={`h-[2px] rounded-full transition-all duration-300 ${
                    isActive ? 'w-14 bg-[#D9AD56]' : 'w-6 bg-[#FAF6F0]/28 group-hover:bg-[#FAF6F0]/60'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </footer>
    </main>
  );
}
