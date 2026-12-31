export type Role = 'student' | 'faculty' | 'others';

export type Language = 'en' | 'hi' | 'bn';

export type Category = 'thali' | 'truck' | 'bowl' | 'coffee';

export type CategoryFilter = 'all' | Category;

export type ScreenRoute = 'welcome' | 'login' | 'menu' | 'profile' | 'admin';

export type MenuTab = 'menu' | 'orders' | 'tracking' | 'payment';

export type PaymentMethod = 'UPI' | 'Card' | 'Campus Wallet' | 'Campus Card';

export type OrderStatus =
  | 'In Order'
  | 'Confirmed'
  | 'Preparing'
  | 'Prepared'
  | 'Ready'
  | 'Rejected'
  | 'Cancelled';

export interface ItemSpecialOffer {
  label: string; // e.g. "Christmas Special"
  date: string; // YYYY-MM-DD (active only on this day)
  specialPrice?: number; // fixed price on that day (optional)
  discountPct?: number; // extra/offer discount % on that day (optional)
  onlyOnDate?: boolean; // when true, item itself only appears on this date
}

export interface SpecialDayOffer {
  id: string;
  label: string; // e.g. "Christmas Day Feast"
  date: string; // YYYY-MM-DD
  discountPct: number; // % off on that particular day
  category: CategoryFilter; // 'all' or specific category
  note?: string;
}

export interface MenuItem {
  id: string;
  category: Category;
  name: string;
  kitchen: string;
  prep: string;
  price: number;
  ingredientCost?: number;
  stock: number;
  img: string;
  featured?: boolean;
  specialOffer?: ItemSpecialOffer;
  isVeg?: boolean;
}

export interface WalletTransaction {
  id: string;
  type: 'topup' | 'payment' | 'refund';
  amount: number;
  label: string;
  date: string;
  time: string;
}

export interface WalletState {
  balance: number;
  transactions: WalletTransaction[];
}

export interface LiveOrder {
  id: string;
  token: string;
  name: string;
  kitchen: string;
  qty: number;
  price: number;
  saved: number;
  role: string;
  status: OrderStatus;
  time: string;
  date?: string;
  paymentMethod?: string;
}

export type OfflinePaymentMethod = 'Cash' | 'Counter UPI' | 'Card' | 'Campus Coupon';

export interface OfflineOrder {
  id: string;
  date: string; // YYYY-MM-DD
  time: string;
  itemId: string;
  itemName: string;
  category: Category;
  kitchen: string;
  qty: number;
  unitPrice: number;
  totalPrice: number;
  customerType: Role;
  paymentMethod: OfflinePaymentMethod;
  note?: string;
}

export type CalendarDayType = 'regular' | 'holiday' | 'special' | 'exam' | 'half_day';

export type WeatherCondition =
  | 'sunny'
  | 'cloudy'
  | 'rainy'
  | 'storm'
  | 'hot'
  | 'cold'
  | 'humid';

export interface CalendarDayEvent {
  date: string; // YYYY-MM-DD
  type: CalendarDayType;
  title: string;
  note?: string;
  weatherOverride?: WeatherCondition;
  tempOverrideC?: number;
  multiplierOverride?: number;
}

export interface DailyWeather {
  date: string; // YYYY-MM-DD
  condition: WeatherCondition;
  label: string;
  tempMaxC: number;
  tempMinC: number;
  precipProb: number;
  source: 'forecast' | 'manual' | 'estimated';
}

export interface CampusCity {
  name: string;
  lat: number;
  lon: number;
}

export interface AdminStats {
  orders: number;
  studentRedemptions: number;
  facultyRedemptions: number;
  savingsIssued: number;
  revenueIssued: number;
}

export interface DiscountRules {
  studentRate: number;
  facultyRate: number;
  studentActive: boolean;
  facultyActive: boolean;
}

export interface UserSession {
  role: Role;
  name: string;
  email: string;
  verified: boolean;
}

export interface EmailEvalResult {
  valid: boolean;
  verified: boolean;
  effectiveRole: Role;
  reason: 'invalid' | 'personal' | 'unverified_domain' | 'others_role' | 'verified';
}

export interface CloudSyncState {
  connected: boolean;
  isAdmin: boolean;
  email: string | null;
  busy: boolean;
  catalogSeeded: boolean | null;
  seeding: boolean;
  notice: string | null;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onPublishCatalog: () => void;
  onClearNotice: () => void;
}

