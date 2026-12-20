import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../Icon';
import { formatINR, getTodayISO } from '../../utils/storage';
import { formatReadableDate } from '../../utils/forecast';
import type {
  Category,
  DiscountRules,
  MenuItem,
  OfflineOrder,
  OfflinePaymentMethod,
  Role,
} from '../../types';

interface SmartLogbookViewProps {
  offlineOrders: OfflineOrder[];
  catalog: MenuItem[];
  discountRules: DiscountRules;
  onAddOfflineOrder: (entry: OfflineOrder) => void;
  onDeleteOfflineOrder: (id: string) => void;
  onOpenSmartTool: (date: string) => void;
}

const CATEGORY_OPTIONS: { value: Category; label: string }[] = [
  { value: 'thali', label: 'Thalis' },
  { value: 'truck', label: 'Food trucks' },
  { value: 'bowl', label: 'Grain bowls' },
  { value: 'coffee', label: 'Coffee & Chai' },
];

const PAYMENT_OPTIONS: OfflinePaymentMethod[] = [
  'Cash',
  'Counter UPI',
  'Card',
  'Campus Coupon',
];

export function SmartLogbookView({
  offlineOrders,
  catalog,
  discountRules,
  onAddOfflineOrder,
  onDeleteOfflineOrder,
  onOpenSmartTool,
}: SmartLogbookViewProps) {
  const today = getTodayISO();

  const [date, setDate] = useState(today);
  const [useCustomItem, setUseCustomItem] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState(catalog[0]?.id || '');
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<Category>('thali');
  const [customKitchen, setCustomKitchen] = useState('Union Kitchen');
  const [unitPriceInput, setUnitPriceInput] = useState('');
  const [qty, setQty] = useState(1);
  const [customerType, setCustomerType] = useState<Role>('student');
  const [paymentMethod, setPaymentMethod] = useState<OfflinePaymentMethod>('Cash');
  const [note, setNote] = useState('');
  const [justLogged, setJustLogged] = useState<string | null>(null);

  // Filters
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | string>('all');
  const [search, setSearch] = useState('');

  const selectedCatalogItem = useMemo(
    () => catalog.find((c) => c.id === selectedItemId) || catalog[0],
    [catalog, selectedItemId]
  );

  const discountRate = useMemo(() => {
    if (customerType === 'student' && discountRules.studentActive) {
      return discountRules.studentRate / 100;
    }
    if (customerType === 'faculty' && discountRules.facultyActive) {
      return discountRules.facultyRate / 100;
    }
    return 0;
  }, [customerType, discountRules]);

  const effectiveBasePrice = useMemo(() => {
    if (unitPriceInput.trim() !== '') {
      const parsed = Number(unitPriceInput);
      return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    }
    return selectedCatalogItem?.price ?? 120;
  }, [unitPriceInput, selectedCatalogItem]);

  const effectiveUnitPrice = Number((effectiveBasePrice * (1 - discountRate)).toFixed(2));
  const computedTotal = Number((effectiveUnitPrice * Math.max(1, qty)).toFixed(2));

  const summary = useMemo(() => {
    const totalEntries = offlineOrders.length;
    const totalUnits = offlineOrders.reduce((s, o) => s + o.qty, 0);
    const totalRevenue = offlineOrders.reduce((s, o) => s + o.totalPrice, 0);
    const todayUnits = offlineOrders
      .filter((o) => o.date === today)
      .reduce((s, o) => s + o.qty, 0);
    const uniqueDays = new Set(offlineOrders.map((o) => o.date)).size;
    return { totalEntries, totalUnits, totalRevenue, todayUnits, uniqueDays };
  }, [offlineOrders, today]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return offlineOrders.filter((o) => {
      if (dateFilter === 'today' && o.date !== today) return false;
      if (dateFilter !== 'all' && dateFilter !== 'today' && o.date !== dateFilter) return false;
      if (q) {
        const hay = `${o.itemName} ${o.kitchen} ${o.note || ''} ${o.paymentMethod}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [offlineOrders, dateFilter, search, today]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanQty = Math.max(1, Math.round(Number(qty) || 1));
    const itemName = useCustomItem
      ? customName.trim()
      : selectedCatalogItem?.name || 'Custom Thali';
    if (!itemName) return;

    const itemId = useCustomItem
      ? `offline-${itemName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
      : selectedCatalogItem?.id || `offline-${Date.now()}`;
    const category = useCustomItem
      ? customCategory
      : selectedCatalogItem?.category || 'thali';
    const kitchen = useCustomItem
      ? customKitchen.trim() || 'Union Kitchen'
      : selectedCatalogItem?.kitchen || 'Union Kitchen';

    const now = new Date();
    const timeLabel = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const entry: OfflineOrder = {
      id: `log-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      date: date || today,
      time: timeLabel,
      itemId,
      itemName,
      category,
      kitchen,
      qty: cleanQty,
      unitPrice: effectiveUnitPrice,
      totalPrice: Number((effectiveUnitPrice * cleanQty).toFixed(2)),
      customerType,
      paymentMethod,
      note: note.trim() || undefined,
    };

    onAddOfflineOrder(entry);
    setQty(1);
    setNote('');
    if (useCustomItem) setCustomName('');
    setJustLogged(`${cleanQty} × ${itemName}`);
    window.setTimeout(() => setJustLogged(null), 3000);
  };

  const handleExportCSV = () => {
    if (offlineOrders.length === 0) return;
    const header = [
      'Date',
      'Time',
      'Item',
      'Category',
      'Kitchen',
      'Qty',
      'Unit Price (INR)',
      'Total (INR)',
      'Customer',
      'Payment',
      'Note',
    ];
    const rows = offlineOrders.map((o) =>
      [
        o.date,
        o.time,
        `"${o.itemName.replace(/"/g, '""')}"`,
        o.category,
        `"${o.kitchen.replace(/"/g, '""')}"`,
        o.qty,
        o.unitPrice.toFixed(2),
        o.totalPrice.toFixed(2),
        o.customerType,
        o.paymentMethod,
        `"${(o.note || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campus-bite-logbook-${today}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-section">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Smart Logbook
          </h1>
          <p className="text-body-md text-light-on-surface-variant">
            Record every offline walk-in, cash, and counter order so Smart Tool forecasts daily prep accurately.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm shrink-0 flex-wrap">
          <button
            type="button"
            onClick={handleExportCSV}
            disabled={offlineOrders.length === 0}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary disabled:opacity-45 disabled:cursor-not-allowed transition-colors duration-state-change whitespace-nowrap cursor-pointer"
          >
            <Icon name="download" className="text-title-md text-light-primary" />
            <span className="text-label-md">Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSmartTool(date || today)}
            className="inline-flex items-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap cursor-pointer"
          >
            <Icon name="auto_graph" className="text-title-md" />
            <span className="text-label-md">Analyze in Smart Tool</span>
          </button>
        </div>
      </header>

      {/* Summary KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="text-label-md text-light-on-surface-variant">Offline Entries</span>
          <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {summary.totalEntries}
          </span>
          <span className="text-body-sm text-light-on-surface-variant">
            Across {summary.uniqueDays} {summary.uniqueDays === 1 ? 'day' : 'days'} logged
          </span>
        </article>
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="text-label-md text-light-on-surface-variant">Today&apos;s Walk-in Qty</span>
          <span className="font-headline text-headline-lg text-light-primary tabular-nums">
            {summary.todayUnits}
          </span>
          <span className="text-body-sm text-light-on-surface-variant">
            Meals &amp; drinks logged today
          </span>
        </article>
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="text-label-md text-light-on-surface-variant">Total Offline Qty</span>
          <span className="font-headline text-headline-lg text-light-on-surface tabular-nums">
            {summary.totalUnits}
          </span>
          <span className="text-body-sm text-light-on-surface-variant">
            Used for demand baselines
          </span>
        </article>
        <article className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-xs">
          <span className="text-label-md text-light-on-surface-variant">Offline Revenue</span>
          <span className="font-headline text-headline-lg text-light-secondary tabular-nums">
            {formatINR(summary.totalRevenue)}
          </span>
          <span className="text-body-sm text-light-on-surface-variant">
            Cash, counter UPI &amp; card
          </span>
        </article>
      </section>

      {/* Log New Offline Order Form */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-md flex-wrap">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-primary-container/20 text-light-primary shrink-0">
              <Icon name="menu_book" className="text-title-md" />
            </span>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Add Offline Order
            </h2>
          </div>

          <div className="inline-flex items-center gap-gutter-xs p-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant">
            <button
              type="button"
              onClick={() => {
                setUseCustomItem(false);
                setUnitPriceInput('');
              }}
              className={`px-gutter-md py-gutter-xs rounded-full text-label-md whitespace-nowrap transition-colors cursor-pointer ${
                !useCustomItem
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              From Menu
            </button>
            <button
              type="button"
              onClick={() => setUseCustomItem(true)}
              className={`px-gutter-md py-gutter-xs rounded-full text-label-md whitespace-nowrap transition-colors cursor-pointer ${
                useCustomItem
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Custom Dish
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md">
          {/* Date */}
          <label className="md:col-span-3 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Order Date</span>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
          </label>

          {/* Item selector or custom */}
          {!useCustomItem ? (
            <label className="md:col-span-5 flex flex-col gap-gutter-xs">
              <span className="text-label-md text-light-on-surface">Menu Item / Thali</span>
              <select
                value={selectedItemId}
                onChange={(e) => {
                  setSelectedItemId(e.target.value);
                  setUnitPriceInput('');
                }}
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              >
                {catalog.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} — {formatINR(item.price)} ({item.kitchen})
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="md:col-span-3 flex flex-col gap-gutter-xs">
                <span className="text-label-md text-light-on-surface">Dish Name</span>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="e.g. Veg Deluxe Thali"
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                />
              </label>
              <label className="md:col-span-2 flex flex-col gap-gutter-xs">
                <span className="text-label-md text-light-on-surface">Category</span>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as Category)}
                  className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                >
                  {CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {/* Quantity */}
          <div className="md:col-span-2 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Quantity</span>
            <div className="flex items-center rounded-md border border-light-outline-variant bg-light-surface-container-lowest overflow-hidden">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                className="px-gutter-sm py-gutter-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
              >
                <Icon name="remove" className="text-body-md" />
              </button>
              <input
                type="number"
                min={1}
                required
                value={qty}
                onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-full text-center font-mono text-mono-md text-light-on-surface py-gutter-sm focus:outline-none tabular-nums"
              />
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQty((q) => q + 1)}
                className="px-gutter-sm py-gutter-sm text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
              >
                <Icon name="add" className="text-body-md" />
              </button>
            </div>
          </div>

          {/* Unit Price Override */}
          <label className="md:col-span-2 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Base Price (₹)</span>
            <input
              type="number"
              min={0}
              step="1"
              value={unitPriceInput}
              onChange={(e) => setUnitPriceInput(e.target.value)}
              placeholder={String(selectedCatalogItem?.price ?? 120)}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary tabular-nums"
            />
          </label>

          {/* Customer Type */}
          <label className="md:col-span-3 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Customer Type</span>
            <select
              value={customerType}
              onChange={(e) => setCustomerType(e.target.value as Role)}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            >
              <option value="student">
                Student ({discountRules.studentActive ? `${discountRules.studentRate}% off` : 'No disc.'})
              </option>
              <option value="faculty">
                Faculty ({discountRules.facultyActive ? `${discountRules.facultyRate}% off` : 'No disc.'})
              </option>
              <option value="others">Walk-in / Others (0%)</option>
            </select>
          </label>

          {/* Payment Method */}
          <label className="md:col-span-3 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Payment Mode</span>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as OfflinePaymentMethod)}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            >
              {PAYMENT_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>

          {useCustomItem && (
            <label className="md:col-span-3 flex flex-col gap-gutter-xs">
              <span className="text-label-md text-light-on-surface">Kitchen Counter</span>
              <input
                type="text"
                value={customKitchen}
                onChange={(e) => setCustomKitchen(e.target.value)}
                placeholder="Union Kitchen"
                className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              />
            </label>
          )}

          {/* Note */}
          <label
            className={`${useCustomItem ? 'md:col-span-3' : 'md:col-span-6'} flex flex-col gap-gutter-xs`}
          >
            <span className="text-label-md text-light-on-surface">Note (optional)</span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Dept meeting, cash counter rush"
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            />
          </label>

          {/* Submit bar */}
          <div className="md:col-span-12 flex items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant flex-wrap">
            <div className="flex items-center gap-gutter-md flex-wrap">
              <span className="text-body-md text-light-on-surface-variant">
                Logged total:{' '}
                <strong className="font-mono text-mono-md text-light-primary tabular-nums">
                  {formatINR(computedTotal)}
                </strong>
                {discountRate > 0 && (
                  <span className="text-body-sm text-light-secondary ml-gutter-xs">
                    ({Math.round(discountRate * 100)}% discount applied)
                  </span>
                )}
              </span>
              {justLogged && (
                <span className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container text-label-md">
                  <Icon name="check_circle" className="text-body-md" />
                  Added {justLogged} to logbook
                </span>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-gutter-xs px-gutter-xl py-gutter-sm rounded-full bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-state-change whitespace-nowrap cursor-pointer"
            >
              <Icon name="add_circle" className="text-title-md" />
              <span className="text-label-lg">Add to Logbook</span>
            </button>
          </div>
        </form>
      </section>

      {/* Logbook Table */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md flex-wrap">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              Logged Offline Orders
            </h2>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-label-md text-light-on-surface-variant tabular-nums">
              {filteredEntries.length} shown
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm flex-wrap">
            <div className="inline-flex items-center gap-gutter-xs p-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant">
              <button
                type="button"
                onClick={() => setDateFilter('all')}
                className={`px-gutter-md py-gutter-xs rounded-full text-label-md whitespace-nowrap cursor-pointer ${
                  dateFilter === 'all'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                All Dates
              </button>
              <button
                type="button"
                onClick={() => setDateFilter('today')}
                className={`px-gutter-md py-gutter-xs rounded-full text-label-md whitespace-nowrap cursor-pointer ${
                  dateFilter === 'today'
                    ? 'bg-light-primary text-light-on-primary'
                    : 'text-light-on-surface-variant hover:text-light-on-surface'
                }`}
              >
                Today
              </button>
            </div>
            <input
              type="date"
              aria-label="Filter by date"
              value={dateFilter !== 'all' && dateFilter !== 'today' ? dateFilter : ''}
              onChange={(e) => setDateFilter(e.target.value || 'all')}
              className="rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-xs text-label-md text-light-on-surface focus:outline-none focus:border-light-primary"
            />
            <div className="relative flex items-center">
              <Icon
                name="search"
                className="absolute left-gutter-md text-body-md text-light-on-surface-variant pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dish or note..."
                className="rounded-full bg-light-surface-container-lowest border border-light-outline-variant pl-9 pr-gutter-md py-gutter-xs text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary"
              />
            </div>
          </div>
        </div>

        <div className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-x-auto">
          {filteredEntries.length === 0 ? (
            <div className="p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
              <Icon name="menu_book" className="text-headline-md text-light-on-surface-variant" />
              <p className="text-body-md text-light-on-surface-variant">
                {offlineOrders.length === 0
                  ? 'No offline orders logged yet. Add every walk-in or counter order above to start building your kitchen logbook.'
                  : 'No offline orders match the selected date or search filter.'}
              </p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[720px]">
              <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                <tr>
                  <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                    Date &amp; Time
                  </th>
                  <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                    Item / Kitchen
                  </th>
                  <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                    Qty
                  </th>
                  <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                    Customer / Mode
                  </th>
                  <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                    Total
                  </th>
                  <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-light-outline-variant">
                {filteredEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-lg py-gutter-md whitespace-nowrap">
                      <div className="flex flex-col">
                        <span className="text-title-sm text-light-on-surface">
                          {formatReadableDate(entry.date)}
                        </span>
                        <span className="font-mono text-body-sm text-light-on-surface-variant">
                          {entry.time}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <div className="flex flex-col">
                        <span className="text-title-sm text-light-on-surface">{entry.itemName}</span>
                        <span className="text-body-sm text-light-on-surface-variant">
                          {entry.kitchen}
                          {entry.note ? ` · ${entry.note}` : ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-md text-light-on-surface tabular-nums">
                        ×{entry.qty}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <div className="flex flex-col">
                        <span className="text-body-md text-light-on-surface capitalize">
                          {entry.customerType === 'others' ? 'Walk-in' : entry.customerType}
                        </span>
                        <span className="text-body-sm text-light-on-surface-variant">
                          {entry.paymentMethod}
                        </span>
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="font-mono text-mono-md text-light-primary tabular-nums">
                        {formatINR(entry.totalPrice)}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md text-right">
                      <button
                        type="button"
                        onClick={() => onDeleteOfflineOrder(entry.id)}
                        aria-label={`Delete ${entry.itemName}`}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-error hover:border-light-error text-label-md transition-colors cursor-pointer"
                      >
                        <Icon name="delete" className="text-body-md" />
                        <span>Remove</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
