import { useMemo, useState } from 'react';
import { Icon } from '../Icon';
import {
  DAY_TYPE_META,
  WEATHER_META,
  buildSmartPrepReport,
  formatReadableDate,
} from '../../utils/forecast';
import { getTodayISO } from '../../utils/storage';
import type {
  CalendarDayEvent,
  CampusCity,
  DailyWeather,
  LiveOrder,
  MenuItem,
  OfflineOrder,
} from '../../types';

interface SmartToolViewProps {
  initialDate: string;
  city: CampusCity;
  offlineOrders: OfflineOrder[];
  liveOrders: LiveOrder[];
  profileOrders: LiveOrder[];
  catalog: MenuItem[];
  customEvents: Record<string, CalendarDayEvent>;
  forecastMap: Record<string, DailyWeather>;
  onOpenLogbook: () => void;
  onOpenCalendar: () => void;
}

const CATEGORY_ICONS: Record<string, string> = {
  thali: 'dinner_dining',
  truck: 'local_shipping',
  bowl: 'rice_bowl',
  coffee: 'local_cafe',
};

export function SmartToolView({
  initialDate,
  city,
  offlineOrders,
  liveOrders,
  profileOrders,
  catalog,
  customEvents,
  forecastMap,
  onOpenLogbook,
  onOpenCalendar,
}: SmartToolViewProps) {
  const [targetDate, setTargetDate] = useState(initialDate || getTodayISO());
  const [bufferPct, setBufferPct] = useState(8);
  const [copied, setCopied] = useState(false);

  const report = useMemo(
    () =>
      buildSmartPrepReport({
        targetDate,
        offlineOrders,
        liveOrders,
        profileOrders,
        catalog,
        customEvents,
        forecastMap,
        bufferPct,
      }),
    [targetDate, offlineOrders, liveOrders, profileOrders, catalog, customEvents, forecastMap, bufferPct]
  );

  const handleCopyPrepSheet = async () => {
    const lines = [
      `Campus Bite Kitchen Prep Sheet — ${formatReadableDate(report.targetDate)} (${report.targetDate})`,
      `Day: ${report.dayReason} | Multiplier: ${Math.round(report.dayMultiplier * 100)}%`,
      report.weather
        ? `Weather (${city.name}): ${report.weather.label}, ${report.weather.tempMinC}°–${report.weather.tempMaxC}°C, ${report.weather.precipProb}% rain`
        : `Weather (${city.name}): Not available`,
      `Safety Buffer: +${report.bufferPct}%`,
      '',
      `TOTAL RECOMMENDED: ${report.totalRecommended} items (Safe range: ${report.totalMin}–${report.totalMax})`,
      `Thalis to prepare: ${report.totalThalisRecommended}`,
      '',
      'Category Breakdown:',
      ...report.categoryBreakdown.map(
        (c) => `- ${c.label}: ${c.recommendedQty} (Range ${c.minQty}–${c.maxQty}) · ${c.advice}`
      ),
      '',
      'Dish-by-Dish Plan:',
      ...report.dishBreakdown
        .filter((d) => d.recommendedQty > 0)
        .map(
          (d) =>
            `- ${d.name} (${d.kitchen}): ${d.recommendedQty} [Off:${d.offlineQty}, On:${d.onlineQty}]`
        ),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const bufferLabel =
    bufferPct <= 3 ? 'Zero-Waste Lean' : bufferPct >= 15 ? 'Peak Safe (No Shortage)' : 'Balanced';

  return (
    <div className="flex flex-col gap-section">
      {/* Header */}
      <header className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Smart Prep Tool
          </h1>
          <p className="text-body-md text-light-on-surface-variant">
            Combines your offline logbook, live online orders, holidays/special days, and weather forecast to recommend exact prep quantities — avoiding both shortage and waste.
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm shrink-0 flex-wrap">
          <input
            type="date"
            aria-label="Target preparation date"
            value={targetDate}
            onChange={(e) => setTargetDate(e.target.value || getTodayISO())}
            className="rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-gutter-lg py-gutter-sm text-label-md text-light-on-surface focus:outline-none focus:border-light-primary"
          />
          <button
            type="button"
            onClick={handleCopyPrepSheet}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors whitespace-nowrap cursor-pointer"
          >
            <Icon name={copied ? 'check' : 'content_copy'} className="text-title-md" />
            <span className="text-label-md">{copied ? 'Prep Sheet Copied' : 'Copy Prep Sheet'}</span>
          </button>
        </div>
      </header>

      {/* Hero Recommendation Banner */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
        <div className="lg:col-span-5 flex flex-col gap-gutter-xs">
          <span className="text-label-md text-light-secondary">
            Recommended Batch · {formatReadableDate(report.targetDate)}
          </span>
          <div className="flex items-baseline gap-gutter-md flex-wrap">
            <span className="font-headline text-display-sm sm:text-display-md text-light-on-surface tabular-nums leading-none">
              {report.totalThalisRecommended}
            </span>
            <span className="text-title-md text-light-on-surface-variant">
              Thalis to prepare
            </span>
          </div>
          <span className="text-body-md text-light-on-surface-variant">
            Total across all kitchens:{' '}
            <strong className="font-mono text-light-on-surface tabular-nums">
              {report.totalRecommended}
            </strong>{' '}
            items (Safe range:{' '}
            <span className="font-mono tabular-nums">
              {report.totalMin}–{report.totalMax}
            </span>
            )
          </span>
        </div>

        {/* Buffer Slider: Waste vs Shortage */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-sm bg-light-surface-container-low rounded-lg border border-light-outline-variant p-gutter-lg">
          <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
            <span className="text-label-md text-light-on-surface">
              Waste ↔ Shortage Safety Buffer
            </span>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container text-label-md font-mono tabular-nums">
              +{bufferPct}% · {bufferLabel}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={20}
            step={1}
            value={bufferPct}
            onChange={(e) => setBufferPct(Number(e.target.value))}
            aria-label="Safety buffer percentage"
            className="w-full accent-[#973311] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[11px] text-light-on-surface-variant">
            <span>0% Zero Waste</span>
            <span>8% Balanced</span>
            <span>20% No Shortage</span>
          </div>
        </div>
      </section>

      {/* Sparse Data Banner */}
      {report.sparseData && (
        <div className="rounded-lg bg-light-tertiary-container/40 border border-light-outline-variant px-gutter-lg py-gutter-md flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm text-body-sm text-light-on-surface">
            <Icon name="info" className="text-title-md text-light-primary shrink-0" />
            <span>
              Limited order history so far ({offlineOrders.length} offline logbook entries,{' '}
              {report.onlineTotalConfirmed} confirmed online orders). Log daily walk-ins to sharpen forecasts.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenLogbook}
            className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-label-md text-light-primary hover:border-light-primary whitespace-nowrap cursor-pointer"
          >
            Open Logbook
          </button>
        </div>
      )}

      {/* 3 Signals Analyzed */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
        {/* Signal 1: Offline Logbook */}
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="text-label-md text-light-on-surface-variant">1. Offline Logbook</span>
            <Icon name="menu_book" className="text-title-md text-light-primary" />
          </div>
          <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
            {report.offlineOnTargetDate > 0
              ? `${report.offlineOnTargetDate} logged`
              : `${report.offlineDailyAvg}/day avg`}
          </span>
          <p className="text-body-sm text-light-on-surface-variant">
            {report.offlineDaysTracked > 0
              ? `Tracked across ${report.offlineDaysTracked} ${
                  report.offlineDaysTracked === 1 ? 'day' : 'days'
                } in Smart Logbook.`
              : 'No offline orders logged yet.'}
          </p>
        </article>

        {/* Signal 2: Live Online Orders */}
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="text-label-md text-light-on-surface-variant">2. Live Online Orders</span>
            <Icon name="receipt_long" className="text-title-md text-light-secondary" />
          </div>
          <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
            {report.onlineOnTargetDate > 0
              ? `${report.onlineOnTargetDate} today`
              : `${report.onlineTotalConfirmed} total`}
          </span>
          <p className="text-body-sm text-light-on-surface-variant">
            Confirmed, preparing, and prepared app orders (rejected orders excluded).
          </p>
        </article>

        {/* Signal 3: Calendar & Weather */}
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-sm">
          <div className="flex items-center justify-between">
            <span className="text-label-md text-light-on-surface-variant">3. Day &amp; Weather</span>
            <button
              type="button"
              onClick={onOpenCalendar}
              className="text-label-md text-light-primary hover:underline cursor-pointer"
            >
              Edit
            </button>
          </div>
          <div className="flex items-center gap-gutter-xs flex-wrap">
            <span
              className={`px-gutter-sm py-0.5 rounded-full text-label-md ${
                report.dayEvent
                  ? DAY_TYPE_META[report.dayEvent.type].badgeCls
                  : 'bg-light-surface-container-low text-light-on-surface-variant'
              }`}
            >
              {report.dayEvent?.title || (report.isWeekend ? 'Weekend' : 'Regular Day')}
            </span>
            {report.weather && (
              <span
                className={`inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full text-label-md ${
                  WEATHER_META[report.weather.condition].badgeCls
                }`}
              >
                <Icon name={WEATHER_META[report.weather.condition].icon} className="text-body-sm" />
                {report.weather.tempMaxC}°C
              </span>
            )}
          </div>
          <p className="text-body-sm text-light-on-surface-variant font-mono tabular-nums">
            Combined factor: {Math.round(report.combinedMultiplier * 100)}% of baseline
          </p>
        </article>
      </section>

      {/* Kitchen Guidance */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
        <h2 className="font-headline text-headline-sm text-light-on-surface flex items-center gap-gutter-xs">
          <Icon name="tips_and_updates" className="text-title-md text-light-primary" />
          Today&apos;s Kitchen Guidance
        </h2>
        <ul className="flex flex-col gap-gutter-xs">
          {report.keyGuidance.map((line, i) => (
            <li key={i} className="text-body-md text-light-on-surface-variant flex items-start gap-gutter-sm">
              <span className="w-1.5 h-1.5 rounded-full bg-light-primary mt-2 shrink-0" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Category Prep Recommendations */}
      <section className="flex flex-col gap-gutter-md">
        <h2 className="font-headline text-headline-md text-light-on-surface">
          Prep Plan by Category
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
          {report.categoryBreakdown.map((cat) => (
            <article
              key={cat.category}
              className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-title-sm text-light-on-surface">{cat.label}</span>
                <Icon
                  name={CATEGORY_ICONS[cat.category] || 'restaurant'}
                  className="text-title-md text-light-primary"
                />
              </div>
              <div className="flex items-baseline gap-gutter-xs">
                <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
                  {cat.recommendedQty}
                </span>
                <span className="text-body-sm text-light-on-surface-variant font-mono tabular-nums">
                  ({cat.minQty}–{cat.maxQty})
                </span>
              </div>
              <span
                className={`self-start px-gutter-sm py-0.5 rounded-full text-[11px] font-mono tabular-nums ${
                  cat.deltaPct <= -10
                    ? 'bg-light-error-container text-light-on-error-container'
                    : cat.deltaPct >= 10
                      ? 'bg-light-primary text-light-on-primary'
                      : 'bg-light-secondary-container text-light-on-secondary-container'
                }`}
              >
                {cat.deltaPct > 0 ? `+${cat.deltaPct}%` : `${cat.deltaPct}%`} vs base
              </span>
              <p className="text-body-sm text-light-on-surface-variant">{cat.advice}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Dish-by-Dish Prep Sheet Table */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm flex-wrap">
          <h2 className="font-headline text-headline-md text-light-on-surface">
            Dish-by-Dish Prep Sheet
          </h2>
          <span className="text-body-sm text-light-on-surface-variant tabular-nums">
            {report.dishBreakdown.length} tracked dishes
          </span>
        </div>

        <div className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Dish &amp; Kitchen
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Offline
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Online
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Adj. Factor
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Prepare Qty
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Balance Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {report.dishBreakdown.map((dish) => {
                const factorPct = Math.round(dish.factor * 100);
                return (
                  <tr
                    key={dish.id}
                    className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-lg py-gutter-md">
                      <div className="flex flex-col">
                        <span className="text-title-sm text-light-on-surface">{dish.name}</span>
                        <span className="text-body-sm text-light-on-surface-variant">
                          {dish.kitchen}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                      {dish.offlineQty}
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-mono text-mono-md text-light-on-surface-variant tabular-nums">
                      {dish.onlineQty}
                    </td>
                    <td className="px-gutter-lg py-gutter-md font-mono text-mono-md text-light-on-surface tabular-nums">
                      {factorPct}%
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="font-mono text-title-sm text-light-primary tabular-nums">
                        {dish.recommendedQty}
                      </span>{' '}
                      <span className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                        ({dish.minQty}–{dish.maxQty})
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      {dish.riskTag === 'surplus_risk' ? (
                        <span className="inline-flex px-gutter-md py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container text-label-md">
                          Waste watch
                        </span>
                      ) : dish.riskTag === 'shortage_risk' ? (
                        <span className="inline-flex px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary text-label-md">
                          High demand
                        </span>
                      ) : (
                        <span className="inline-flex px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container text-label-md">
                          Balanced
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
