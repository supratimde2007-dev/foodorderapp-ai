import { useMemo, useState, type FormEvent } from 'react';
import { Icon } from '../Icon';
import { formatReadableDate } from '../../utils/forecast';
import { formatINR, getTodayISO } from '../../utils/storage';
import type {
  Category,
  CategoryFilter,
  DiscountRules,
  MenuItem,
  SpecialDayOffer,
} from '../../types';

interface EditMenuViewProps {
  catalog: MenuItem[];
  discountRules: DiscountRules;
  specialOffers: SpecialDayOffer[];
  onUpdateMenuItem: (item: MenuItem) => void;
  onToggleItemStock: (id: string) => void;
  onSaveSpecialOffer: (offer: SpecialDayOffer) => void;
  onDeleteSpecialOffer: (id: string) => void;
  onOpenAddModal: () => void;
}

const CATEGORY_LABELS: Record<CategoryFilter, string> = {
  all: 'All Categories',
  thali: 'Thalis',
  truck: 'Food trucks',
  bowl: 'Grain bowls',
  coffee: 'Coffee & Chai',
};

export function EditMenuView({
  catalog,
  discountRules,
  specialOffers,
  onUpdateMenuItem,
  onToggleItemStock,
  onSaveSpecialOffer,
  onDeleteSpecialOffer,
  onOpenAddModal,
}: EditMenuViewProps) {
  const today = getTodayISO();
  const studentRatePct = discountRules.studentActive ? discountRules.studentRate : 0;
  const facultyRatePct = discountRules.facultyActive ? discountRules.facultyRate : 0;

  // Menu search & category filter
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');

  // Campus-wide Special Day Offer form
  const [offerLabel, setOfferLabel] = useState('');
  const [offerDate, setOfferDate] = useState(today);
  const [offerPct, setOfferPct] = useState('20');
  const [offerCat, setOfferCat] = useState<CategoryFilter>('all');
  const [offerNote, setOfferNote] = useState('');

  // Edit Item Modal state
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editKitchen, setEditKitchen] = useState('');
  const [editCategory, setEditCategory] = useState<Category>('thali');
  const [editPrep, setEditPrep] = useState('');
  const [editStock, setEditStock] = useState('12');
  const [editPrice, setEditPrice] = useState('120');
  const [editCost, setEditCost] = useState('');
  const [markupPct, setMarkupPct] = useState('35');

  // Per-item Special Day Offer state inside modal
  const [itemOfferEnabled, setItemOfferEnabled] = useState(false);
  const [itemOfferLabel, setItemOfferLabel] = useState('');
  const [itemOfferDate, setItemOfferDate] = useState(today);
  const [itemOfferMode, setItemOfferMode] = useState<'pct' | 'price'>('pct');
  const [itemOfferPct, setItemOfferPct] = useState('20');
  const [itemOfferPrice, setItemOfferPrice] = useState('');
  const [itemOnlyOnDate, setItemOnlyOnDate] = useState(false);

  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditKitchen(item.kitchen);
    setEditCategory(item.category);
    setEditPrep(item.prep);
    setEditStock(String(item.stock));
    setEditPrice(String(item.price));
    setEditCost(item.ingredientCost !== undefined ? String(item.ingredientCost) : '');
    setMarkupPct('35');

    if (item.specialOffer) {
      setItemOfferEnabled(true);
      setItemOfferLabel(item.specialOffer.label || '');
      setItemOfferDate(item.specialOffer.date || today);
      if (item.specialOffer.specialPrice !== undefined) {
        setItemOfferMode('price');
        setItemOfferPrice(String(item.specialOffer.specialPrice));
        setItemOfferPct('20');
      } else {
        setItemOfferMode('pct');
        setItemOfferPct(String(item.specialOffer.discountPct ?? 20));
        setItemOfferPrice('');
      }
      setItemOnlyOnDate(Boolean(item.specialOffer.onlyOnDate));
    } else {
      setItemOfferEnabled(false);
      setItemOfferLabel('');
      setItemOfferDate(today);
      setItemOfferMode('pct');
      setItemOfferPct('20');
      setItemOfferPrice('');
      setItemOnlyOnDate(false);
    }
  };

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (q) {
        const hay = `${item.name} ${item.kitchen} ${item.specialOffer?.label || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog, search, categoryFilter]);

  const sortedOffers = useMemo(() => {
    return [...specialOffers].sort((a, b) => a.date.localeCompare(b.date));
  }, [specialOffers]);

  const handleAddSpecialOffer = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = offerLabel.trim();
    if (!cleaned || !offerDate) return;
    const pct = Math.max(1, Math.min(90, Math.round(Number(offerPct) || 10)));
    onSaveSpecialOffer({
      id: `offer-${Date.now().toString(36)}`,
      label: cleaned,
      date: offerDate,
      discountPct: pct,
      category: offerCat,
      note: offerNote.trim() || undefined,
    });
    setOfferLabel('');
    setOfferPct('20');
    setOfferNote('');
  };

  // Live ingredient cost calculator inside Edit modal
  const costNum = editCost.trim() !== '' ? Number(editCost) : NaN;
  const priceNum = Number(editPrice) || 0;
  const markupNum = Math.max(0, Number(markupPct) || 0);
  const suggestedPrice =
    Number.isFinite(costNum) && costNum > 0
      ? Math.ceil(costNum * (1 + markupNum / 100))
      : null;
  const profitPerPlate =
    Number.isFinite(costNum) && costNum >= 0 ? priceNum - costNum : null;
  const marginPct =
    profitPerPlate !== null && priceNum > 0
      ? Math.round((profitPerPlate / priceNum) * 100)
      : null;

  const handleSaveEditedItem = (e: FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    const nextPrice = Math.max(1, Number(editPrice) || editingItem.price);
    const nextCost =
      editCost.trim() !== '' && Number.isFinite(Number(editCost)) && Number(editCost) >= 0
        ? Number(Number(editCost).toFixed(2))
        : undefined;

    let specialOffer: MenuItem['specialOffer'] = undefined;
    if (itemOfferEnabled && itemOfferDate) {
      const label = itemOfferLabel.trim() || 'Special Day Offer';
      if (itemOfferMode === 'price' && itemOfferPrice.trim() !== '') {
        const sp = Math.max(1, Number(itemOfferPrice) || nextPrice);
        specialOffer = {
          label,
          date: itemOfferDate,
          specialPrice: Number(sp.toFixed(2)),
          onlyOnDate: itemOnlyOnDate,
        };
      } else {
        const pct = Math.max(0, Math.min(90, Math.round(Number(itemOfferPct) || 0)));
        specialOffer = {
          label,
          date: itemOfferDate,
          discountPct: pct > 0 ? pct : undefined,
          onlyOnDate: itemOnlyOnDate,
        };
      }
    }

    onUpdateMenuItem({
      ...editingItem,
      name: editName.trim() || editingItem.name,
      kitchen: editKitchen.trim() || editingItem.kitchen,
      category: editCategory,
      prep: editPrep.trim() || editingItem.prep,
      stock: Math.max(0, Math.round(Number(editStock) || 0)),
      price: Number(nextPrice.toFixed(2)),
      ingredientCost: nextCost,
      specialOffer,
    });
    setEditingItem(null);
  };

  const getOfferStatus = (dateISO: string) => {
    if (dateISO === today) {
      return {
        label: 'Active Today',
        cls: 'bg-light-secondary-container text-light-on-secondary-container',
      };
    }
    if (dateISO > today) {
      return {
        label: 'Scheduled',
        cls: 'bg-light-tertiary-container text-light-on-tertiary-container',
      };
    }
    return {
      label: 'Past Date',
      cls: 'bg-light-surface-container-low text-light-on-surface-variant',
    };
  };

  return (
    <div className="flex flex-col gap-section">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-light-on-surface">
            Edit Menu &amp; Special Offers
          </h1>
          <p className="text-body-md text-light-on-surface-variant">
            Adjust prices of existing menu items based on ingredient cost and schedule single-day offers (like Christmas or fest specials).
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddModal}
          className="inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-md rounded-full bg-light-primary text-light-on-primary font-label hover:bg-light-primary-container transition-colors whitespace-nowrap cursor-pointer shrink-0"
        >
          <Icon name="add" className="text-title-md" />
          <span className="text-label-lg">Add menu item</span>
        </button>
      </header>

      {/* Special Day Offers Panel */}
      <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-md flex-wrap">
          <div className="flex items-center gap-gutter-sm">
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-primary-container/20 text-light-primary shrink-0">
              <Icon name="celebration" className="text-title-md" />
            </span>
            <div>
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                One-Day Special Offers
              </h2>
              <p className="text-body-sm text-light-on-surface-variant">
                Apply a festival or special day discount (e.g. Christmas, Diwali) that activates only on that exact date.
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleAddSpecialOffer} className="grid grid-cols-1 md:grid-cols-12 gap-gutter-md items-end">
          <label className="md:col-span-3 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Offer Name</span>
            <input
              type="text"
              required
              value={offerLabel}
              onChange={(e) => setOfferLabel(e.target.value)}
              placeholder="e.g. Christmas Special"
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="md:col-span-2 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Active Date</span>
            <input
              type="date"
              required
              value={offerDate}
              onChange={(e) => setOfferDate(e.target.value)}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-sm text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="md:col-span-2 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Discount (%)</span>
            <input
              type="number"
              min={1}
              max={90}
              required
              value={offerPct}
              onChange={(e) => setOfferPct(e.target.value)}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary"
            />
          </label>
          <label className="md:col-span-2 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Applies To</span>
            <select
              value={offerCat}
              onChange={(e) => setOfferCat(e.target.value as CategoryFilter)}
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-sm text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
          </label>
          <div className="md:col-span-3 flex items-end gap-gutter-sm">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary text-label-md hover:bg-light-primary-container transition-colors whitespace-nowrap cursor-pointer"
            >
              <Icon name="add_circle" className="text-body-md" />
              <span>Save Day Offer</span>
            </button>
          </div>
          <label className="md:col-span-12 flex flex-col gap-gutter-xs">
            <span className="text-label-md text-light-on-surface">Short Note (optional)</span>
            <input
              type="text"
              value={offerNote}
              onChange={(e) => setOfferNote(e.target.value)}
              placeholder="e.g. Valid only on 25 December across campus kitchens"
              className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-xs text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
            />
          </label>
        </form>

        {sortedOffers.length > 0 && (
          <div className="flex flex-col gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
            {sortedOffers.map((offer) => {
              const st = getOfferStatus(offer.date);
              return (
                <div
                  key={offer.id}
                  className="flex items-center justify-between gap-gutter-md py-gutter-sm px-gutter-md rounded-md bg-light-surface-container-low border border-light-outline-variant flex-wrap"
                >
                  <div className="flex items-center gap-gutter-sm flex-wrap">
                    <span className={`px-gutter-md py-gutter-xs rounded-full text-label-md ${st.cls}`}>
                      {st.label}
                    </span>
                    <span className="text-title-sm text-light-on-surface">{offer.label}</span>
                    <span className="font-mono text-body-sm text-light-primary tabular-nums">
                      {offer.discountPct}% off
                    </span>
                    <span className="text-body-sm text-light-on-surface-variant">
                      · {CATEGORY_LABELS[offer.category]} · {formatReadableDate(offer.date)}
                      {offer.note ? ` · ${offer.note}` : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteSpecialOffer(offer.id)}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-error hover:border-light-error text-label-md cursor-pointer"
                  >
                    <Icon name="delete" className="text-body-md" />
                    <span>Remove</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Full Menu Table with Search, Filter & Edit Action */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-md flex-wrap">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              All Menu Items
            </h2>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-label-md text-light-on-surface-variant tabular-nums">
              {filteredCatalog.length} items
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm flex-wrap">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as CategoryFilter)}
              aria-label="Filter menu by category"
              className="rounded-full bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-xs text-label-md text-light-on-surface focus:outline-none focus:border-light-primary"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {lbl}
                </option>
              ))}
            </select>
            <div className="relative flex items-center">
              <Icon
                name="search"
                className="absolute left-gutter-md text-body-md text-light-on-surface-variant pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dish or kitchen..."
                className="rounded-full bg-light-surface-container-lowest border border-light-outline-variant pl-9 pr-gutter-md py-gutter-xs text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary"
              />
            </div>
          </div>
        </div>

        <div className="w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Menu Item
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Ingr. Cost
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Base Price
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Student ({studentRatePct}%)
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Faculty ({facultyRatePct}%)
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant">
                  Status
                </th>
                <th className="px-gutter-lg py-gutter-md text-label-md text-light-on-surface-variant text-right">
                  Edit
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredCatalog.map((item) => {
                const available = item.stock > 0;
                const margin =
                  item.ingredientCost !== undefined && item.price > 0
                    ? Math.round(((item.price - item.ingredientCost) / item.price) * 100)
                    : null;
                const so = item.specialOffer;
                const soStatus = so ? getOfferStatus(so.date) : null;

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-light-surface-container-low transition-colors duration-state-change"
                  >
                    <td className="px-gutter-lg py-gutter-md">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-title-sm text-light-on-surface">{item.name}</span>
                        <div className="flex items-center gap-gutter-xs flex-wrap">
                          <span className="text-body-sm text-light-on-surface-variant">
                            {item.kitchen} · {item.prep}
                          </span>
                          {so && soStatus && (
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-label ${soStatus.cls}`}>
                              {so.label} ({formatReadableDate(so.date)}
                              {so.onlyOnDate ? ' only' : ''})
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      {item.ingredientCost !== undefined ? (
                        <div className="flex flex-col">
                          <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                            {formatINR(item.ingredientCost)}
                          </span>
                          {margin !== null && (
                            <span className="text-[11px] text-light-secondary tabular-nums">
                              {margin}% margin
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-body-sm text-light-on-surface-variant">—</span>
                      )}
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="font-mono text-mono-md text-light-on-surface tabular-nums">
                        {formatINR(item.price)}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="font-mono text-mono-md text-light-secondary tabular-nums">
                        {formatINR(item.price * (1 - studentRatePct / 100))}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <span className="font-mono text-mono-md text-light-secondary tabular-nums">
                        {formatINR(item.price * (1 - facultyRatePct / 100))}
                      </span>
                    </td>
                    <td className="px-gutter-lg py-gutter-md">
                      <button
                        type="button"
                        onClick={() => onToggleItemStock(item.id)}
                        className={`inline-flex px-gutter-md py-gutter-xs rounded-full text-label-md cursor-pointer transition-opacity hover:opacity-85 whitespace-nowrap ${
                          available
                            ? 'bg-light-secondary-container text-light-on-secondary-container'
                            : 'bg-light-error-container text-light-on-error-container'
                        }`}
                      >
                        {available ? `In stock (${item.stock})` : 'Out of stock'}
                      </button>
                    </td>
                    <td className="px-gutter-lg py-gutter-md text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary text-label-md cursor-pointer whitespace-nowrap"
                      >
                        <Icon name="edit" className="text-body-md text-light-primary" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Edit Menu Item Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-light-scrim/50 px-gutter-lg py-gutter-lg overflow-y-auto"
          onClick={() => setEditingItem(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-lg my-auto max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <div>
                <h2 className="font-title text-title-md text-light-on-surface">
                  Edit Menu Item
                </h2>
                <p className="text-body-sm text-light-on-surface-variant">
                  Adjust price by ingredient cost or set a single-day special offer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                aria-label="Close"
                className="p-gutter-xs rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low cursor-pointer"
              >
                <Icon name="close" className="text-title-md" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedItem} className="flex flex-col gap-gutter-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-label-md text-light-on-surface">Dish Name</span>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-label-md text-light-on-surface">Kitchen</span>
                  <input
                    type="text"
                    required
                    value={editKitchen}
                    onChange={(e) => setEditKitchen(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-label-md text-light-on-surface">Category</span>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value as Category)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  >
                    <option value="thali">Thalis</option>
                    <option value="truck">Food trucks</option>
                    <option value="bowl">Grain bowls</option>
                    <option value="coffee">Coffee &amp; Chai</option>
                  </select>
                </label>
              </div>

              {/* Ingredient Cost Calculator Box */}
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <span className="text-label-md text-light-on-surface flex items-center gap-gutter-xs">
                  <Icon name="calculate" className="text-body-md text-light-primary" />
                  Ingredient Cost Pricing Helper
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-light-on-surface-variant">
                      Ingredient Cost (₹)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={editCost}
                      onChange={(e) => setEditCost(e.target.value)}
                      placeholder="e.g. 90"
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] text-light-on-surface-variant">Markup %</span>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={markupPct}
                      onChange={(e) => setMarkupPct(e.target.value)}
                      className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary"
                    />
                  </label>
                  <div className="flex flex-col justify-end col-span-2 sm:col-span-1">
                    <button
                      type="button"
                      disabled={suggestedPrice === null}
                      onClick={() => {
                        if (suggestedPrice !== null) setEditPrice(String(suggestedPrice));
                      }}
                      className="w-full px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container text-label-md disabled:opacity-45 cursor-pointer"
                    >
                      {suggestedPrice !== null ? `Apply ₹${suggestedPrice}` : 'Enter cost'}
                    </button>
                  </div>
                </div>
                {profitPerPlate !== null && (
                  <p className="text-body-sm text-light-on-surface-variant font-mono tabular-nums">
                    Profit per plate: {formatINR(profitPerPlate)} ({marginPct ?? 0}% margin)
                  </p>
                )}
              </div>

              <div className="grid grid-cols-3 gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="text-label-md text-light-on-surface">Base Price (₹)</span>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-label-md text-light-on-surface">Stock</span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editStock}
                    onChange={(e) => setEditStock(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm font-mono text-mono-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-label-md text-light-on-surface">Prep Time</span>
                  <input
                    type="text"
                    required
                    value={editPrep}
                    onChange={(e) => setEditPrep(e.target.value)}
                    className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-md py-gutter-sm text-body-md text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </label>
              </div>

              {/* Single-Day Special Offer on this item */}
              <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-sm">
                <label className="flex items-center justify-between gap-gutter-sm cursor-pointer">
                  <span className="text-label-md text-light-on-surface flex items-center gap-gutter-xs">
                    <Icon name="celebration" className="text-body-md text-light-primary" />
                    Special Day Offer (one day only)
                  </span>
                  <input
                    type="checkbox"
                    checked={itemOfferEnabled}
                    onChange={(e) => setItemOfferEnabled(e.target.checked)}
                    className="accent-[#973311] w-4 h-4"
                  />
                </label>

                {itemOfferEnabled && (
                  <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-light-on-surface-variant">
                          Occasion / Offer Name
                        </span>
                        <input
                          type="text"
                          value={itemOfferLabel}
                          onChange={(e) => setItemOfferLabel(e.target.value)}
                          placeholder="e.g. Christmas Special"
                          className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-xs text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] text-light-on-surface-variant">
                          Available Date
                        </span>
                        <input
                          type="date"
                          required
                          value={itemOfferDate}
                          onChange={(e) => setItemOfferDate(e.target.value)}
                          className="w-full rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-xs text-body-sm text-light-on-surface focus:outline-none focus:border-light-primary"
                        />
                      </label>
                    </div>

                    <div className="flex items-center gap-gutter-sm flex-wrap">
                      <select
                        value={itemOfferMode}
                        onChange={(e) => setItemOfferMode(e.target.value as 'pct' | 'price')}
                        className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-xs text-body-sm text-light-on-surface"
                      >
                        <option value="pct">Discount % on that day</option>
                        <option value="price">Fixed special price (₹)</option>
                      </select>
                      {itemOfferMode === 'pct' ? (
                        <input
                          type="number"
                          min={0}
                          max={90}
                          value={itemOfferPct}
                          onChange={(e) => setItemOfferPct(e.target.value)}
                          placeholder="20"
                          className="w-28 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-body-sm text-light-on-surface"
                        />
                      ) : (
                        <input
                          type="number"
                          min={1}
                          value={itemOfferPrice}
                          onChange={(e) => setItemOfferPrice(e.target.value)}
                          placeholder="e.g. 99"
                          className="w-28 rounded-md bg-light-surface-container-lowest border border-light-outline-variant px-gutter-sm py-gutter-xs font-mono text-body-sm text-light-on-surface"
                        />
                      )}
                    </div>

                    <label className="flex items-center gap-gutter-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={itemOnlyOnDate}
                        onChange={(e) => setItemOnlyOnDate(e.target.checked)}
                        className="accent-[#973311] w-4 h-4"
                      />
                      <span className="text-body-sm text-light-on-surface">
                        Show this item on the menu <strong>only on this date</strong>
                      </span>
                    </label>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-gutter-lg py-gutter-sm rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface text-label-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-gutter-lg py-gutter-sm rounded-full bg-light-primary text-light-on-primary text-label-md hover:bg-light-primary-container cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
