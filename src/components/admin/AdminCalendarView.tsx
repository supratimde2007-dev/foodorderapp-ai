import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../Icon';
import {
  DAY_TYPE_META,
  PRESET_CITIES,
  WEATHER_META,
  formatReadableDate,
  getMergedDayEvent,
  resolveDayWeather,
  searchCityCoordinates,
} from '../../utils/forecast';
import { getTodayISO } from '../../utils/storage';
import type {
  CalendarDayEvent,
  CalendarDayType,
  CampusCity,
  DailyWeather,
  LiveOrder,
  OfflineOrder,
  WeatherCondition,
} from '../../types';

interface AdminCalendarViewProps {
  city: CampusCity;
  forecastMap: Record<string, DailyWeather>;
  forecastLoading: boolean;
  forecastError: string | null;
  customEvents: Record<string, CalendarDayEvent>;
  offlineOrders: OfflineOrder[];
  liveOrders: LiveOrder[];
  onSelectCity: (city: CampusCity) => void;
  onRefreshForecast: () => void;
  onSaveDayEvent: (event: CalendarDayEvent) => void;
  onRemoveDayEvent: (date: string) => void;
  onOpenSmartTool: (date: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatISO(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function AdminCalendarView({
  city,
  forecastMap,
  forecastLoading,
  forecastError,
  customEvents,
  offlineOrders,
  liveOrders,
  onSelectCity,
  onRefreshForecast,
  onSaveDayEvent,
  onRemoveDayEvent,
  onOpenSmartTool,
}: AdminCalendarViewProps) {
  const today = getTodayISO();
  const initialParts = today.split('-').map(Number);

  const [viewYear, setViewYear] = useState(initialParts[0]);
  const [viewMonth, setViewMonth] = useState(initialParts[1] - 1);
  const [selectedDate, setSelectedDate] = useState(today);

  // City search
  const [cityQuery, setCityQuery] = useState('');
  const [cityResults, setCityResults] = useState<CampusCity[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);

  // Selected day form state synced on date click
  const existingMerged = getMergedDayEvent(selectedDate, customEvents);
  const [dayType, setDayType] = useState<CalendarDayType>(existingMerged?.type || 'regular');
  const [dayTitle, setDayTitle] = useState(existingMerged?.title || '');
  const [dayNote, setDayNote] = useState(existingMerged?.note || '');
  const [weatherOverride, setWeatherOverride] = useState<WeatherCondition | ''>(
    existingMerged?.weatherOverride || ''
  );
  const [tempOverride, setTempOverride] = useState(
    existingMerged?.tempOverrideC !== undefined ? String(existingMerged.tempOverrideC) : ''
  );
  const [multiplierInput, setMultiplierInput] = useState(
    existingMerged?.multiplierOverride !== undefined
      ? String(Math.round(existingMerged.multiplierOverride * 100))
      : ''
  );
  const [savedToast, setSavedToast] = useState(false);

  const selectDate = (iso: string) => {
    setSelectedDate(iso);
    const ev = getMergedDayEvent(iso, customEvents);
    setDayType(ev?.type || 'regular');
    setDayTitle(ev?.title || '');
    setDayNote(ev?.note || '');
    setWeatherOverride(ev?.weatherOverride || '');
    setTempOverride(ev?.tempOverrideC !== undefined ? String(ev.tempOverrideC) : '');
    setMultiplierInput(
      ev?.multiplierOverride !== undefined ? String(Math.round(ev.multiplierOverride * 100)) : ''
    );
    setSavedToast(false);
  };

  const monthLabel = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });
  }, [viewYear, viewMonth]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ date: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < firstDay; i++) cells.push({ date: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: formatISO(viewYear, viewMonth, d), dayNum: d });
    }
    while (cells.length % 7 !== 0) cells.push({ date: null, dayNum: null });
    return cells;
  }, [viewYear, viewMonth]);

  const offlineByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of offlineOrders) {
      map.set(o.date, (map.get(o.date) || 0) + o.qty);
    }
    return map;
  }, [offlineOrders]);

  const onlineByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const o of liveOrders) {
      if (o.status === 'Rejected' || o.status === 'In Order') continue;
      const d = o.date || today;
      map.set(d, (map.get(d) || 0) + o.qty);
    }
    return map;
  }, [liveOrders, today]);

  const selectedWeather = resolveDayWeather(
    selectedDate,
    forecastMap,
    getMergedDayEvent(selectedDate, customEvents)
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const [y, m] = today.split('-').map(Number);
    setViewYear(y);
    setViewMonth(m - 1);
    selectDate(today);
  };

  const handleCitySearch = async (e: FormEvent) => {
    e.preventDefault();
    if (!cityQuery.trim()) return;
    setSearchingCity(true);
    try {
      const results = await searchCityCoordinates(cityQuery);
      setCityResults(results);
    } finally {
      setSearchingCity(false);
    }
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const cleanedTitle =
      dayTitle.trim() ||
      (dayType === 'regular' ? '' : DAY_TYPE_META[dayType].label);

    const parsedMult = multiplierInput.trim() !== '' ? Number(multiplierInput) : undefined;
    const parsedTemp = tempOverride.trim() !== '' ? Number(tempOverride) : undefined;

    onSaveDayEvent({
      date: selectedDate,
      type: dayType,
      title: cleanedTitle,
      note: dayNote.trim() || undefined,
      weatherOverride: weatherOverride || undefined,
      tempOverrideC:
        parsedTemp !== undefined && Number.isFinite(parsedTemp) ? Math.round(parsedTemp) : undefined,
      multiplierOverride:
        parsedMult !== undefined && Number.isFinite(parsedMult) && parsedMult >= 0
          ? Number((parsedMult / 100).toFixed(2))
          : undefined,
    });
    setSavedToast(true);
    window.setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <div className="flex flex-col gap-section">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Holiday &amp; Weather Calendar
          </h1>
          <p className="text-body-md text-light-on-surface-variant">
            Mark holidays, college fests, exam days, and view live 16-day weather forecasts for{' '}
            <strong className="text-light-on-surface">{city.name}</strong>.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onRefreshForecast}
            disabled={forecastLoading}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Icon
              name={forecastLoading ? 'progress_activity' : 'cloud_sync'}
              className={`text-title-md text-light-primary ${forecastLoading ? 'animate-spin' : ''}`}
            />
            <span className="text-label-md">
              {forecastLoading ? 'Updating...' : 'Refresh Weather'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSmartTool(selectedDate)}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors whitespace-nowrap cursor-pointer"
          >
            <Icon name="auto_graph" className="text-title-md" />
            <span className="text-label-md">Open Smart Tool</span>
          </button>
        </div>
      </header>

      {/* City Selector Strip */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm flex-wrap">
          <span className="text-label-md text-light-on-surface-variant flex items-center gap-gutter-xs">
            <Icon name="location_on" className="text-title-md text-light-primary" />
            Campus Location:
          </span>
          {PRESET_CITIES.map((preset) => {
            const active = preset.name === city.name;
            return (
              <button
                key={preset.name}
                type="button"
                onClick={() => {
                  onSelectCity(preset);
                  setCityResults([]);
                }}
                className={`px-gutter-md py-gutter-xs rounded-full text-label-md whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-light-primary text-light-on-primary'
                    : 'bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                {preset.name}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleCitySearch} className="flex items-center gap-gutter-xs">
          <input
            type="text"
            value={cityQuery}
            onChange={(e) => setCityQuery(e.target.value)}
            placeholder="Search any city..."
            className="rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-xs text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
          />
          <button
            type="submit"
            disabled={searchingCity}
            className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-label-md text-light-on-surface hover:border-light-primary cursor-pointer"
          >
            {searchingCity ? '...' : 'Find'}
          </button>
        </form>
      </section>

      {cityResults.length > 0 && (
        <div className="flex items-center gap-gutter-sm flex-wrap -mt-gutter-md">
          <span className="text-body-sm text-light-on-surface-variant">Select match:</span>
          {cityResults.map((c) => (
            <button
              key={`${c.name}-${c.lat}`}
              type="button"
              onClick={() => {
                onSelectCity(c);
                setCityResults([]);
                setCityQuery('');
              }}
              className="px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container text-label-md cursor-pointer"
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {forecastError && (
        <div className="rounded-lg bg-light-error-container text-light-on-error-container px-gutter-lg py-gutter-sm text-body-sm flex items-center gap-gutter-sm">
          <Icon name="cloud_off" className="text-title-md shrink-0" />
          <span>
            Live weather forecast is temporarily unavailable ({forecastError}). You can still set manual weather conditions on any date.
          </span>
        </div>
      )}

      {/* Calendar + Side Detail Editor */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-gutter-lg items-start">
        {/* Monthly Grid */}
        <section className="xl:col-span-8 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-md flex-wrap">
            <h2 className="font-headline text-headline-sm text-light-on-surface">{monthLabel}</h2>
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="p-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary cursor-pointer"
              >
                <Icon name="chevron_left" className="text-title-md" />
              </button>
              <button
                type="button"
                onClick={handleJumpToday}
                className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-label-md text-light-on-surface hover:border-light-primary cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="p-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary cursor-pointer"
              >
                <Icon name="chevron_right" className="text-title-md" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-gutter-xs text-center">
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="text-label-md text-light-on-surface-variant py-gutter-xs">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-gutter-xs">
            {calendarCells.map((cell, i) => {
              if (!cell.date || cell.dayNum === null) {
                return <div key={`empty-${i}`} className="min-h-[82px] rounded-md bg-transparent" />;
              }

              const iso = cell.date;
              const isSelected = iso === selectedDate;
              const isToday = iso === today;
              const ev = getMergedDayEvent(iso, customEvents);
              const weather = resolveDayWeather(iso, forecastMap, ev);
              const offQty = offlineByDate.get(iso) || 0;
              const onQty = onlineByDate.get(iso) || 0;

              let dayTagCls = '';
              if (ev?.type === 'holiday') dayTagCls = 'bg-light-error-container text-light-on-error-container';
              else if (ev?.type === 'special') dayTagCls = 'bg-light-primary text-light-on-primary';
              else if (ev?.type === 'exam') dayTagCls = 'bg-light-tertiary-container text-light-on-tertiary-container';
              else if (ev?.type === 'half_day') dayTagCls = 'bg-light-secondary-container text-light-on-secondary-container';

              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => selectDate(iso)}
                  className={`min-h-[82px] sm:min-h-[92px] p-1.5 sm:p-2 rounded-md border text-left flex flex-col justify-between transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-light-primary bg-light-surface-container-low ring-1 ring-light-primary'
                      : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'
                  }`}
                >
                  <div className="flex items-start justify-between w-full gap-1">
                    <span
                      className={`text-label-md font-mono tabular-nums inline-flex items-center justify-center ${
                        isToday
                          ? 'w-6 h-6 rounded-full bg-light-primary text-light-on-primary'
                          : 'text-light-on-surface'
                      }`}
                    >
                      {cell.dayNum}
                    </span>
                    {weather && (
                      <span
                        title={`${weather.label} (${weather.tempMaxC}°C)`}
                        className="inline-flex items-center gap-0.5 text-light-secondary shrink-0"
                      >
                        <Icon name={WEATHER_META[weather.condition].icon} className="text-body-md" />
                        <span className="hidden sm:inline font-mono text-[10px] text-light-on-surface-variant tabular-nums">
                          {weather.tempMaxC}°
                        </span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col gap-0.5 w-full min-w-0">
                    {ev && ev.type !== 'regular' && (
                      <span
                        className={`text-[10px] leading-tight px-1.5 py-0.5 rounded-full truncate font-label ${dayTagCls}`}
                        title={ev.title}
                      >
                        {ev.title}
                      </span>
                    )}
                    {(offQty > 0 || onQty > 0) && (
                      <span className="text-[10px] font-mono text-light-on-surface-variant truncate tabular-nums">
                        {offQty > 0 ? `Off:${offQty}` : ''}
                        {offQty > 0 && onQty > 0 ? ' ' : ''}
                        {onQty > 0 ? `On:${onQty}` : ''}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex items-center gap-gutter-md flex-wrap pt-gutter-sm border-t border-light-outline-variant text-body-sm text-light-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-light-error-container border border-light-error/30" />
              Holiday
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-light-primary" />
              Special Day / Fest
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-light-tertiary-container" />
              Exam Day
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-light-secondary-container" />
              Half Day
            </span>
            <span className="ml-auto text-[11px]">Live forecast covers next 16 days</span>
          </div>
        </section>

        {/* Selected Day Inspector / Editor */}
        <aside className="xl:col-span-4 rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-headline-sm text-light-on-surface">
                {formatReadableDate(selectedDate)}
              </h3>
              <p className="text-body-sm text-light-on-surface-variant font-mono">
                {selectedDate}
                {selectedDate === today ? ' · Today' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenSmartTool(selectedDate)}
              className="px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary text-label-md hover:bg-light-primary-container cursor-pointer whitespace-nowrap"
            >
              Prep Plan →
            </button>
          </div>

          {/* Live Weather Summary Card */}
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex items-center gap-gutter-md">
            {selectedWeather ? (
              <>
                <span className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-secondary-container text-light-on-secondary-container shrink-0">
                  <Icon name={WEATHER_META[selectedWeather.condition].icon} className="text-title-lg" />
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="text-title-sm text-light-on-surface">
                    {selectedWeather.label}
                  </span>
                  <span className="text-body-sm text-light-on-surface-variant font-mono tabular-nums">
                    {selectedWeather.tempMinC}°–{selectedWeather.tempMaxC}°C · {selectedWeather.precipProb}% rain
                  </span>
                  <span className="text-[11px] text-light-on-surface-variant">
                    {selectedWeather.source === 'manual'
                      ? 'Manual override active'
                      : `Live Open-Meteo forecast (${city.name})`}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-gutter-sm text-body-sm text-light-on-surface-variant">
                <Icon name="cloud_queue" className="text-title-lg shrink-0" />
                <span>
                  Outside the 16-day live forecast window. Set a manual weather condition below if planning ahead.
                </span>
              </div>
            )}
          </div>

          {/* Day Orders Count */}
          <div className="grid grid-cols-2 gap-gutter-sm">
            <div className="rounded-md bg-light-surface-container-low p-gutter-sm border border-light-outline-variant">
              <span className="text-[11px] text-light-on-surface-variant block">Offline Logged</span>
              <span className="font-mono text-title-md text-light-on-surface tabular-nums">
                {offlineByDate.get(selectedDate) || 0} qty
              </span>
            </div>
            <div className="rounded-md bg-light-surface-container-low p-gutter-sm border border-light-outline-variant">
              <span className="text-[11px] text-light-on-surface-variant block">Online Orders</span>
              <span className="font-mono text-title-md text-light-on-surface tabular-nums">
                {onlineByDate.get(selectedDate) || 0} qty
              </span>
            </div>
          </div>

          {/* Editor Form */}
          <form onSubmit={handleSave} className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <label className="flex flex-col gap-1">
              <span className="text-label-md text-light-on-surface">Day Classification</span>
              <select
                value={dayType}
                onChange={(e) => setDayType(e.target.value as CalendarDayType)}
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              >
                {Object.entries(DAY_TYPE_META).map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label} ({Math.round(meta.multiplier * 100)}% baseline)
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-label-md text-light-on-surface">Holiday / Special Day Title</span>
              <input
                type="text"
                value={dayTitle}
                onChange={(e) => setDayTitle(e.target.value)}
                placeholder="e.g. Annual Tech Fest, Campus Closed"
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </label>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="text-label-md text-light-on-surface">Weather Override</span>
                <select
                  value={weatherOverride}
                  onChange={(e) => setWeatherOverride(e.target.value as WeatherCondition | '')}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-sm text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                >
                  <option value="">Use live forecast</option>
                  {Object.entries(WEATHER_META).map(([k, meta]) => (
                    <option key={k} value={k}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-label-md text-light-on-surface">Temp °C (opt.)</span>
                <input
                  type="number"
                  value={tempOverride}
                  onChange={(e) => setTempOverride(e.target.value)}
                  placeholder="e.g. 32"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-sm font-mono text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-label-md text-light-on-surface">
                Expected Demand % (optional)
              </span>
              <input
                type="number"
                min={0}
                max={300}
                value={multiplierInput}
                onChange={(e) => setMultiplierInput(e.target.value)}
                placeholder={`${Math.round(DAY_TYPE_META[dayType].multiplier * 100)} (default)`}
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-label-md text-light-on-surface">Kitchen Note (optional)</span>
              <input
                type="text"
                value={dayNote}
                onChange={(e) => setDayNote(e.target.value)}
                placeholder="e.g. Guest lunch for 40 speakers"
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
              />
            </label>

            <div className="flex items-center justify-between gap-gutter-sm pt-gutter-xs">
              {customEvents[selectedDate] ? (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveDayEvent(selectedDate);
                    setDayType('regular');
                    setDayTitle('');
                    setDayNote('');
                    setWeatherOverride('');
                    setTempOverride('');
                    setMultiplierInput('');
                  }}
                  className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-error text-label-md hover:border-light-error cursor-pointer"
                >
                  Clear Custom
                </button>
              ) : (
                <span />
              )}

              <button
                type="submit"
                className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary text-label-md hover:bg-light-primary-container cursor-pointer"
              >
                <Icon name="save" className="text-body-md" />
                <span>{savedToast ? 'Saved!' : 'Save Day'}</span>
              </button>
            </div>
          </form>
        </aside>
      </div>
    </div>
  );
}
