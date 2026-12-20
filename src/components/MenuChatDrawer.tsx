import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Icon } from './Icon';
import { formatINR, getItemOfferForDate, getTodayISO, safeGet, safeSet } from '../utils/storage';
import type { Language, MenuItem, SpecialDayOffer } from '../types';

type ChatMode = 'general' | 'fast';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  mode?: ChatMode;
  createdAt: number;
}

interface MenuChatDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  roleLabel: string;
  discountRate: number;
  discountPct: number;
  visibleCatalog: MenuItem[];
  specialOffers: SpecialDayOffer[];
  cart: Record<string, number>;
  onAddDish: (id: string) => void;
}

const CHAT_STORAGE_KEY = 'campus_bite_chat_history';

function renderInlineBold(line: string): ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-light-on-surface">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

function renderFormattedText(text: string, isUser: boolean): ReactNode {
  if (isUser) {
    return <p className="whitespace-pre-wrap leading-relaxed">{text}</p>;
  }
  const lines = text.split('\n');
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = (keyPrefix: string) => {
    if (bullets.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1">
        {bullets.map((b, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineBold(b)}
          </li>
        ))}
      </ul>
    );
    bullets = [];
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushBullets(`l${idx}`);
      return;
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ') || trimmed.startsWith('• ')) {
      bullets.push(trimmed.slice(2).trim());
      return;
    }
    flushBullets(`l${idx}`);
    blocks.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInlineBold(trimmed)}
      </p>
    );
  });
  flushBullets('end');

  return <div className="space-y-2">{blocks}</div>;
}

export function MenuChatDrawer({
  open,
  onClose,
  lang,
  roleLabel,
  discountRate,
  discountPct,
  visibleCatalog,
  specialOffers,
  cart,
  onAddDish,
}: MenuChatDrawerProps) {
  const [mode, setMode] = useState<ChatMode>('general');
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const saved = safeGet<ChatMessage[]>(CHAT_STORAGE_KEY, []);
    return Array.isArray(saved) ? saved.slice(-30) : [];
  });
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const todayISO = getTodayISO();

  useEffect(() => {
    safeSet(CHAT_STORAGE_KEY, messages.slice(-30));
  }, [messages]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, loading, errorMsg, open]);

  const menuPayload = useMemo(() => {
    return visibleCatalog.map((item) => {
      const offer = getItemOfferForDate(item, specialOffers, todayISO);
      const qtyInCart = cart[item.id] || 0;
      const remaining = Math.max(0, item.stock - qtyInCart);
      return {
        name: item.name,
        kitchen: item.kitchen,
        category: item.category,
        prep: item.prep,
        basePrice: item.price,
        finalPrice: Number((offer.effectiveBasePrice * (1 - discountRate)).toFixed(2)),
        stock: remaining,
        offerLabel: offer.offerLabel || null,
      };
    });
  }, [visibleCatalog, specialOffers, todayISO, cart, discountRate]);

  const todayOfferLabels = useMemo(
    () =>
      specialOffers
        .filter((o) => o.date === todayISO)
        .map(
          (o) =>
            `${o.label}: ${o.discountPct}% off ${
              o.category === 'all' ? 'all items' : o.category
            }`
        ),
    [specialOffers, todayISO]
  );

  const starterPrompts =
    lang === 'hi'
      ? [
          '₹150 के अंदर सबसे अच्छी थाली?',
          'कम समय में तैयार नाश्ता बताएं',
          'आज का खास ऑफर क्या है?',
          'अच्छा शाकाहारी कॉम्बो सुझाएं',
        ]
      : lang === 'bn'
        ? [
            '₹১৫০-এর মধ্যে সেরা থালি কোনটি?',
            'কম সময়ে তৈরি খাবার কী আছে?',
            'আজকের বিশেষ অফার কী?',
            'ভালো নিরামিষ কম্বো বলুন',
          ]
        : [
            'Best thali under ₹150?',
            'Quick bite ready in under 6 min',
            "What's on special today?",
            'Balanced vegetarian meal combo',
          ];

  const getSuggestedDishes = (assistantText: string): MenuItem[] => {
    const lower = assistantText.toLowerCase();
    const matches: MenuItem[] = [];
    for (const item of visibleCatalog) {
      const remaining = item.stock - (cart[item.id] || 0);
      if (remaining <= 0) continue;
      if (lower.includes(item.name.toLowerCase())) {
        matches.push(item);
      }
      if (matches.length >= 3) break;
    }
    return matches;
  };

  const sendMessage = async (textToSend: string, reuseExistingUserMsg = false) => {
    const cleaned = textToSend.trim();
    if (!cleaned || loading) return;

    setErrorMsg(null);
    setLastFailedPrompt(null);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: cleaned,
      createdAt: Date.now(),
    };

    const nextHistory = reuseExistingUserMsg ? messages : [...messages, userMsg];
    if (!reuseExistingUserMsg) {
      setMessages(nextHistory);
      setDraft('');
    }

    setLoading(true);
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          language: lang,
          roleLabel,
          discountPct,
          todayOffers: todayOfferLabels,
          menu: menuPayload,
          messages: nextHistory.slice(-20).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        setErrorMsg(data.error || 'Unable to get a response right now. Please try again.');
        setLastFailedPrompt(cleaned);
        return;
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: data.reply,
        mode,
        createdAt: Date.now(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch {
      setErrorMsg('Network error while contacting Bhaiya. Please try again.');
      setLastFailedPrompt(cleaned);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(draft);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(draft);
    }
  };

  const clearConversation = () => {
    setMessages([]);
    setErrorMsg(null);
    setLastFailedPrompt(null);
    inputRef.current?.focus();
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-bistro-espresso/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="dining-chat-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-light-surface border-l border-bistro-gold-border flex flex-col shadow-[0_0_48px_rgba(22,14,11,0.28)]"
      >
        {/* Gold hairline top accent */}
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#973311] via-[#D9AD56] to-[#1F5E5B] shrink-0"
        />

        {/* Header */}
        <header className="px-5 py-4 bg-bistro-espresso text-[#FAF6F0] flex flex-col gap-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-primary border border-bistro-gold-bright/70 text-[#F7ECDA] shrink-0">
                <Icon name="voice_chat" filled className="text-title-md" />
              </span>
              <div className="flex flex-col min-w-0">
                <h2
                  id="dining-chat-title"
                  className="font-headline text-[19px] font-semibold leading-tight truncate"
                >
                  Bhaiya
                </h2>
                <span className="text-[12px] text-[#F3E6D3]/75 truncate">
                  {roleLabel} · {discountPct}% savings applied
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={clearConversation}
                  title="New conversation"
                  aria-label="Clear chat history"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[#F3E6D3]/80 hover:text-[#FAF6F0] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Icon name="delete_sweep" className="text-title-md" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Bhaiya"
                className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[#F3E6D3]/80 hover:text-[#FAF6F0] hover:bg-white/10 transition-colors cursor-pointer"
              >
                <Icon name="close" className="text-title-md" />
              </button>
            </div>
          </div>

          {/* Model Speed/Depth Switch */}
          <div
            role="tablist"
            aria-label="Assistant mode"
            className="grid grid-cols-2 gap-1 p-1 rounded-full bg-white/10 border border-[#D9AD56]/30"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'general'}
              onClick={() => setMode('general')}
              className={`py-1.5 px-3 rounded-full text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'general'
                  ? 'bg-[#D9AD56] text-[#231612]'
                  : 'text-[#F3E6D3]/85 hover:text-[#FAF6F0]'
              }`}
            >
              General · Helium
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'fast'}
              onClick={() => setMode('fast')}
              className={`py-1.5 px-3 rounded-full text-[12px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'fast'
                  ? 'bg-[#D9AD56] text-[#231612]'
                  : 'text-[#F3E6D3]/85 hover:text-[#FAF6F0]'
              }`}
            >
              Quick · Flash Lite
            </button>
          </div>
        </header>

        {/* Scrollable Thread */}
        <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col gap-4">
          {messages.length === 0 ? (
            <div className="flex flex-col gap-5 my-auto py-4">
              <div className="flex flex-col gap-1.5">
                <span className="text-label-md text-bistro-gold">Live menu aware</span>
                <h3 className="font-headline text-[24px] font-semibold leading-snug text-light-on-surface">
                  What are you craving today?
                </h3>
                <p className="text-body-sm text-light-on-surface-variant leading-relaxed">
                  Ask for meal pairings, dishes within your budget, prep times, or today&apos;s special offers—every suggestion uses live prices and stock.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="text-left px-4 py-3 rounded-xl bg-light-surface-container-lowest border border-light-outline-variant hover:border-bistro-gold hover:bg-bistro-gold-soft/35 text-[14px] text-light-on-surface transition-colors flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <span>{prompt}</span>
                    <Icon name="arrow_forward" className="text-body-md text-bistro-gold shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              const suggested = isUser ? [] : getSuggestedDishes(msg.text);
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-2 ${isUser ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-[14px] ${
                      isUser
                        ? 'bg-light-primary text-light-on-primary rounded-br-sm'
                        : 'bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface rounded-bl-sm'
                    }`}
                  >
                    {renderFormattedText(msg.text, isUser)}
                  </div>

                  {/* Actionable quick-add dish buttons matched to the live catalog */}
                  {suggested.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 max-w-[92%]">
                      {suggested.map((item) => {
                        const offer = getItemOfferForDate(item, specialOffers, todayISO);
                        const finalPrice = offer.effectiveBasePrice * (1 - discountRate);
                        const inCart = cart[item.id] || 0;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onAddDish(item.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-bistro-parchment border border-bistro-gold-border text-[12px] font-semibold text-light-on-surface hover:bg-light-primary hover:text-light-on-primary hover:border-light-primary transition-colors cursor-pointer"
                          >
                            <Icon name="add" className="text-body-sm" />
                            <span className="truncate max-w-[160px]">{item.name}</span>
                            <span className="font-mono tabular-nums opacity-85">
                              {formatINR(finalPrice)}
                            </span>
                            {inCart > 0 && (
                              <span className="font-mono tabular-nums">({inCart})</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {loading && (
            <div className="flex items-start">
              <div className="rounded-2xl rounded-bl-sm bg-light-surface-container-lowest border border-light-outline-variant px-4 py-3 text-[13px] text-light-on-surface-variant inline-flex items-center gap-2">
                <Icon name="skillet" className="text-title-md text-bistro-gold" />
                <span>{mode === 'fast' ? 'Bhaiya is checking...' : 'Bhaiya is thinking...'}</span>
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl bg-light-error-container text-light-on-error-container px-4 py-3 text-[13px] flex flex-col gap-2"
            >
              <div className="flex items-start gap-2">
                <Icon name="error" filled className="text-title-md shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              {lastFailedPrompt && (
                <button
                  type="button"
                  onClick={() => void sendMessage(lastFailedPrompt, true)}
                  className="self-start underline font-semibold cursor-pointer"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          <div ref={threadEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="px-4 py-3.5 bg-light-surface-container-lowest border-t border-light-outline-variant shrink-0 flex items-end gap-2.5"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask Bhaiya about dishes, budgets, or specials..."
            aria-label="Message Bhaiya"
            className="flex-1 resize-none max-h-28 rounded-2xl bg-light-surface border border-light-outline-variant px-4 py-2.5 text-[14px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-bistro-gold focus:ring-1 focus:ring-bistro-gold"
          />
          <button
            type="submit"
            disabled={loading || !draft.trim()}
            aria-label="Send message"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-primary text-light-on-primary border border-bistro-gold/55 hover:bg-light-primary-container disabled:opacity-45 disabled:cursor-not-allowed transition-colors shrink-0 cursor-pointer"
          >
            <Icon name="send" className="text-title-md text-[#F7ECDA]" />
          </button>
        </form>
      </section>
    </div>
  );
}
