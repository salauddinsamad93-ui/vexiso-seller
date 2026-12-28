export type Language = 'en' | 'bn';

export type PlanTier = 'starter' | 'business' | 'pro' | 'vip_free';

export type StoreThemeId =
  | 'vexiso_commerce_v1'
  | 'minimal_fashion_v2'
  | 'dark_gadget_v3';

export type OrderStatus =
  | 'pending_12h'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'delivered'
  | 'return_requested'
  | 'cancelled'
  | 'returned'
  | 'refunded';

export type AdvancePaymentMode = 'manual_mfs' | 'personal_auto' | 'official_gateway';

export type DiscountType = 'none' | 'fixed' | 'percentage';

export interface CustomDeliveryArea {
  area: string;
  charge: number;
}

export type CourierProviderId = 'steadfast' | 'pathao' | 'redx' | 'paperfly' | 'ecourier';

export interface CourierCredentialConfig {
  enabled: boolean;
  api_key: string;
  secret_key: string;
}

export type StoreCourierConfig = Record<CourierProviderId, CourierCredentialConfig>;

export const DEFAULT_COURIER_CONFIG: StoreCourierConfig = {
  steadfast: { enabled: false, api_key: '', secret_key: '' },
  pathao: { enabled: false, api_key: '', secret_key: '' },
  redx: { enabled: false, api_key: '', secret_key: '' },
  paperfly: { enabled: false, api_key: '', secret_key: '' },
  ecourier: { enabled: false, api_key: '', secret_key: '' },
};

export interface SupportLinksConfig {
  support_phone: string;
  whatsapp: string;
  facebook: string;
  messenger: string;
  support_email: string;
  telegram: string;
}

export const DEFAULT_SUPPORT_LINKS: SupportLinksConfig = {
  support_phone: '',
  whatsapp: '',
  facebook: '',
  messenger: '',
  support_email: '',
  telegram: '',
};

export type AnnouncementDirection = 'rtl' | 'ltr' | 'static';

export type HeroBannerLinkType = 'none' | 'section' | 'product' | 'url';

export interface HeroBannerItem {
  id: string;
  image_url: string;
  title?: string;
  subtitle?: string;
  link_type: HeroBannerLinkType;
  link_value: string;
}

export interface CustomStorefrontSection {
  id: string;
  title: string;
  subtitle?: string;
  active: boolean;
  product_ids: string[];
}

export type MobileBankingProvider = 'bkash' | 'nagad' | 'rocket' | 'upay';
export type MobileBankingAccountType = 'personal' | 'merchant' | 'agent';

export interface MobileBankingAccount {
  id: string;
  provider: MobileBankingProvider;
  number: string;
  type: MobileBankingAccountType;
  instruction?: string;
}

export interface BankAccountEntry {
  id: string;
  bank_name: string;
  account_name: string;
  account_number: string;
  branch?: string;
  routing_number?: string;
  instruction?: string;
}

export type HomepageSectionId =
  | 'hero_banner'
  | 'flash_sale'
  | 'categories'
  | 'top_selling'
  | 'just_for_you'
  | string;

export interface HomepageSectionItem {
  id: HomepageSectionId;
  visible: boolean;
}

export const DEFAULT_SECTION_ORDER: HomepageSectionItem[] = [
  { id: 'hero_banner', visible: true },
  { id: 'flash_sale', visible: true },
  { id: 'categories', visible: true },
  { id: 'top_selling', visible: true },
  { id: 'just_for_you', visible: true },
];

export interface PlatformSettingsRecord {
  id: string;
  seller_notice: string;
  bkash_number: string;
  nagad_number: string;
  rocket_number: string;
  payment_instructions?: string;
  platform_name?: string;
  platform_logo_url?: string | null;
  platform_brand_color?: string | null;
  support_whatsapp?: string | null;
  support_phone?: string | null;
  support_messenger?: string | null;
  support_facebook?: string | null;
  support_email?: string | null;
  support_hours?: string | null;
  ai_logo_url?: string | null;
}

export interface SubscriptionPlanRecord {
  id: string;
  name: string;
  code?: string | null;
  badge?: string | null;
  price: number;
  duration_days: number;
  description?: string | null;
  features: string[];
  is_active: boolean;
}

export interface SubscriptionRequestRecord {
  id: string;
  store_id: string;
  plan_id?: string | null;
  plan_name: string;
  amount: number;
  payment_method: string;
  sender_number: string;
  trx_id: string;
  status: string;
  created_at: string;
}

export interface StorefrontSettings {
  announcement_enabled: boolean;
  announcement_text: string;
  announcement_direction?: AnnouncementDirection;
  whatsapp_number: string;
  delivery_inside_dhaka: number;
  delivery_outside_dhaka: number;
  delivery_time_inside?: string;
  delivery_time_outside?: string;
  delivery_inside_days?: string;
  delivery_outside_days?: string;
  free_cancel_enabled?: boolean;
  free_cancel_hours?: number;
  hero_banners?: HeroBannerItem[];
  hero_banner_interval_sec?: number;
  custom_sections?: CustomStorefrontSection[];
  custom_delivery_areas?: CustomDeliveryArea[];
  section_order?: HomepageSectionItem[];
  auto_welcome_message?: string;
}

export type ProductStatus = 'active' | 'draft';

export interface StorePromoCodeEntry {
  id?: string;
  code: string;
  discount_type: 'fixed' | 'percentage';
  discount_value: number;
  min_order: number;
  active: boolean;
  expires_at?: string | null;
  usage_count?: number;
}

export interface PromoCoupon {
  id: string;
  code: string;
  discount_type: 'fixed' | 'percentage';
  discount_value: number;
  min_order?: number;
  active: boolean;
  expires_at?: string | null;
  usage_count?: number;
  created_at: string;
}

export interface BlockedPhoneEntry {
  phone: string;
  reason?: string;
  blocked_at: string;
}

export interface StoreMarketingConfig {
  fb_pixel_id: string;
  tiktok_pixel_id?: string;
  ga4_measurement_id?: string;
  gtm_container_id?: string;
  custom_pixel_code?: string;
  google_tag_id: string;
  facebook_url: string;
  instagram_url: string;
  youtube_url: string;
  return_policy: string;
}

export interface StorePoliciesConfig {
  terms_conditions: string;
  privacy_policy: string;
  return_policy_enabled?: boolean;
  custom_return_policy?: string;
  custom_refund_policy?: string;
  return_refund_policy?: string;
  shipping_delivery_policy?: string;
}

export const DEFAULT_MARKETING_CONFIG: StoreMarketingConfig = {
  fb_pixel_id: '',
  tiktok_pixel_id: '',
  ga4_measurement_id: '',
  gtm_container_id: '',
  custom_pixel_code: '',
  google_tag_id: '',
  facebook_url: '',
  instagram_url: '',
  youtube_url: '',
  return_policy: '',
};

export interface PaymentConfig {
  cod_enabled: boolean;
  mobile_banking_enabled?: boolean;
  mobile_banking_accounts?: MobileBankingAccount[];
  bank_payment_enabled?: boolean;
  bank_accounts?: BankAccountEntry[];
  advance_payment_enabled?: boolean;
  advance_discount_type?: 'fixed' | 'percentage';
  advance_discount_amount?: number;
  advance_enabled: boolean;
  advance_mode: AdvancePaymentMode;
  manual_mfs: {
    bkash_number: string;
    nagad_number: string;
    account_type: 'personal' | 'merchant' | 'agent';
    instructions: string;
  };
  personal_auto: {
    provider: 'uddoktapay' | 'sms_app';
    api_key: string;
    webhook_url: string;
  };
  official_gateway: {
    provider: 'sslcommerz' | 'aamarpay' | 'bkash_api';
    store_id: string;
    api_key: string;
  };
  discount_type: DiscountType;
  discount_value: number;
  storefront?: Partial<StorefrontSettings>;
  coupons?: PromoCoupon[];
  blocked_phones?: BlockedPhoneEntry[];
  marketing?: Partial<StoreMarketingConfig>;
  store_policies?: Partial<StorePoliciesConfig>;
  courier_config?: Partial<StoreCourierConfig>;
  support_links?: Partial<SupportLinksConfig>;
}

export interface StoreRecord {
  id: string;
  owner_id?: string;
  user_id?: string;
  name: string;
  subdomain: string;
  tagline?: string | null;
  category: string;
  custom_categories?: string[] | string | null;
  plan: PlanTier;
  account_tier?: string | null;
  plan_name?: string | null;
  subscription_expires_at?: string | null;
  trial_ends_at?: string | null;
  terms_accepted?: boolean;
  logo_url?: string | null;
  banner_url?: string | null;
  hero_banners?: HeroBannerItem[] | null;
  hero_banner_interval_sec?: number | null;
  custom_sections?: CustomStorefrontSection[] | null;
  primary_color?: string | null;
  custom_domain?: string | null;
  theme?: StoreThemeId | null;
  theme_id?: StoreThemeId | null;
  announcement_text?: string | null;
  announcement_bar?: string | null;
  announcement_direction?: AnnouncementDirection | null;
  whatsapp_number?: string | null;
  telegram_number?: string | null;
  support_email?: string | null;
  address?: string | null;
  delivery_inside_dhaka?: number | null;
  delivery_outside_dhaka?: number | null;
  delivery_time_inside?: string | null;
  delivery_time_outside?: string | null;
  delivery_inside_days?: string | null;
  delivery_outside_days?: string | null;
  free_cancel_enabled?: boolean | null;
  free_cancel_hours?: number | null;
  cod_enabled?: boolean | null;
  mobile_banking_enabled?: boolean | null;
  mobile_banking_accounts?: MobileBankingAccount[] | null;
  bank_payment_enabled?: boolean | null;
  bank_accounts?: BankAccountEntry[] | null;
  advance_payment_enabled?: boolean | null;
  advance_discount_type?: 'fixed' | 'percentage' | null;
  advance_discount_amount?: number | null;
  custom_delivery_areas?: CustomDeliveryArea[] | null;
  courier_config?: Partial<StoreCourierConfig> | null;
  support_links?: Partial<SupportLinksConfig> | null;
  return_policy_enabled?: boolean | null;
  custom_return_policy?: string | null;
  custom_refund_policy?: string | null;
  section_order?: HomepageSectionItem[] | string[] | null;
  auto_welcome_message?: string | null;
  store_pixel_id?: string | null;
  tiktok_pixel_id?: string | null;
  ga4_measurement_id?: string | null;
  gtm_container_id?: string | null;
  custom_pixel_code?: string | null;
  payment_config?: Partial<PaymentConfig> | null;
  store_policies?: Partial<StorePoliciesConfig> | null;
  promo_codes?: StorePromoCodeEntry[] | null;
  owner_avatar_url?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  owner_phone?: string | null;
  owner_alt_phone?: string | null;
  owner_division?: string | null;
  owner_district?: string | null;
  owner_address?: string | null;
  created_at?: string;
}

export function isVipStore(
  store?: Pick<StoreRecord, 'account_tier' | 'plan'> | null
): boolean {
  if (!store) return false;
  return String(store.account_tier || '').trim().toLowerCase() === 'vip';
}

export interface ProductSpec {
  key: string;
  value: string;
}

export interface ProductExtraDetail {
  label: string;
  value: string;
}

export interface ProductVariantLevel3Option {
  id: string;
  name: string;
  price?: number | null;
  stock?: number | null;
  image?: string | null;
}

export interface ProductVariantLevel2Option {
  id: string;
  name: string;
  price?: number | null;
  stock?: number | null;
  image?: string | null;
  sub_group_name?: string | null;
  sub_options?: ProductVariantLevel3Option[];
}

export interface ProductVariantOption {
  id: string;
  name: string;
  image?: string | null;
  price?: number | null;
  stock?: number | null;
  sub_group_name?: string | null;
  sub_options?: ProductVariantLevel2Option[];
}

export interface ProductVariantsTree {
  group_name: string;
  options: ProductVariantOption[];
}

export interface ProductVariants {
  colors: string[];
  sizes: string[];
  _gallery?: string[];
  _status?: ProductStatus;
  _sku?: string;
  _warranty?: string;
  _sold_count?: number;
  _video_url?: string;
  _is_flash_sale?: boolean;
  _cost_price?: number;
  _min_price?: number;
  _extra_details?: ProductExtraDetail[];
  _variants_tree?: ProductVariantsTree | null;
}

export interface ProductRecord {
  id: string;
  store_id: string;
  title: string;
  category: string;
  price?: number | null;
  selling_price: number;
  original_price?: number | null;
  stock: number;
  status?: ProductStatus | null;
  sku?: string | null;
  warranty?: string | null;
  sold_count?: number | null;
  image_url?: string | null;
  image?: string | null;
  images?: string[] | null;
  video_url?: string | null;
  fb_video_url?: string | null;
  is_flash_sale?: boolean;
  variants?: ProductVariants | null;
  variants_tree?: ProductVariantsTree | null;
  specs?: ProductSpec[] | Record<string, string> | null;
  extra_details?: ProductExtraDetail[] | Record<string, string> | null;
  buying_price?: number | null;
  cost_price?: number | null;
  purchase_price?: number | null;
  cost?: number | null;
  min_price?: number | null;
  description?: string | null;
  created_at?: string;
}

export interface OrderItem {
  product_id?: string;
  title: string;
  thumbnail_url?: string | null;
  image?: string | null;
  image_url?: string | null;
  hero_image?: string | null;
  quantity: number;
  price: number;
  unit_price?: number | null;
  real_unit_price?: number | null;
  original_unit_price?: number | null;
  landing_package_qty?: number | null;
  package_qty?: number | null;
  package_name?: string | null;
  package_price?: number | null;
  variant?: string | null;
}

export type OrderChannel = 'online' | 'in_shop';
export type PaymentStatusType = 'fully_paid' | 'partially_paid' | 'unpaid';
export type PaymentCategoryType = 'cash' | 'mobile_banking' | 'card_bank';

export interface OrderRecord {
  id: string;
  store_id: string;
  order_number?: string | null;
  order_code?: string | null;
  order_source?: string | null;
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  division?: string | null;
  district?: string | null;
  upazila?: string | null;
  delivery_division?: string | null;
  delivery_district?: string | null;
  delivery_upazila?: string | null;
  delivery_zone_label?: string | null;
  address_detail?: string | null;
  delivery_address?: string | Record<string, unknown> | null;
  items?: OrderItem[] | null;
  subtotal?: number | null;
  total_amount: number;
  grand_total?: number | null;
  delivery_charge?: number | null;
  discount_amount?: number | null;
  discount_percent?: number | null;
  tax_amount?: number | null;
  vat_percent?: number | null;
  vat_amount?: number | null;
  paid_amount?: number | null;
  due_amount?: number | null;
  payment_status?: string | null;
  payment_category?: string | null;
  payment_provider?: string | null;
  payment_method: string;
  trx_id?: string | null;
  sender_phone?: string | null;
  notes?: string | null;
  seller_notes?: string | null;
  landing_page_id?: string | null;
  landing_package_qty?: number | null;
  landing_package_name?: string | null;
  landing_page_hero_image?: string | null;
  package_qty?: number | null;
  package_name?: string | null;
  package_discount?: number | null;
  real_unit_price?: number | null;
  status: OrderStatus;
  created_at: string;
}

export function getOrderChannel(
  order: Pick<OrderRecord, 'order_source' | 'order_number' | 'order_code' | 'division'>
): OrderChannel {
  const src = String(order.order_source || '')
    .trim()
    .toLowerCase();
  if (
    src === 'in_shop' ||
    src === 'in-shop' ||
    src === 'walk_in' ||
    src === 'relative_special' ||
    src === 'pos' ||
    src === 'shop' ||
    src === 'offline'
  ) {
    return 'in_shop';
  }
  if (src === 'online' || src === 'website' || src === 'storefront' || src === 'phone_inbox') {
    return 'online';
  }
  const code = String(order.order_number || order.order_code || '')
    .trim()
    .toUpperCase();
  if (code.startsWith('POS-')) return 'in_shop';
  if (
    String(order.division || '')
      .trim()
      .toLowerCase() === 'in-shop pickup'
  ) {
    return 'in_shop';
  }
  return 'online';
}

export interface ReviewRecord {
  id: string;
  store_id: string;
  product_id?: string | null;
  product_title?: string | null;
  product_name?: string | null;
  product_image?: string | null;
  customer_id?: string | null;
  customer_phone?: string | null;
  customer_name: string;
  rating: number;
  comment: string;
  seller_reply?: string | null;
  seller_reply_date?: string | null;
  replied_at?: string | null;
  hidden_from_seller?: boolean | null;
  created_at: string;
}

export interface StoreMessageRecord {
  id: string;
  store_id: string;
  customer_id?: string | null;
  customer_name: string;
  customer_phone?: string | null;
  customer_email?: string | null;
  subject?: string | null;
  message: string;
  sender_type: 'customer' | 'seller';
  seller_reply?: string | null;
  seller_reply_at?: string | null;
  is_read: boolean;
  product_id?: string | null;
  product_title?: string | null;
  order_id?: string | null;
  created_at: string;
  has_seller_reply_col?: boolean;
  has_sender_type_col?: boolean;
}

export interface PlatformSupportMessageRecord {
  id: string;
  store_id: string;
  store_name?: string | null;
  sender_role: 'seller' | 'admin';
  sender_name?: string | null;
  message: string;
  attachment_url?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface StoreCustomerAddress {
  label?: string;
  name?: string;
  phone?: string;
  division?: string;
  district?: string;
  upazila?: string;
  address_detail?: string;
  address?: string;
}

/**
 * Privacy-safe customer profile shape (never stores passwords, OTPs, verification codes, or tokens).
 */
export interface StoreCustomerRecord {
  id: string;
  store_id: string;
  full_name: string;
  phone: string;
  email?: string | null;
  district?: string | null;
  address?: string | null;
  saved_addresses: Array<string | StoreCustomerAddress>;
  created_at: string;
}

export interface NotificationRecord {
  id: string;
  store_id: string;
  title: string;
  message: string;
  type?: string | null;
  is_read: boolean;
  created_at: string;
}

export type ReturnRequestStatus =
  | 'pending'
  | 'need_info'
  | 'approved'
  | 'refunded'
  | 'rejected';

export type ReturnRequestType = 'return' | 'refund' | 'return_refund';

export interface ReturnRequestRecord {
  id: string;
  store_id: string;
  order_id?: string | null;
  order_number?: string | null;
  customer_name: string;
  customer_phone?: string | null;
  request_type?: ReturnRequestType;
  reason: string;
  photos: string[];
  status: ReturnRequestStatus;
  seller_note?: string | null;
  refund_method?: string | null;
  refund_account?: string | null;
  refund_amount?: number | null;
  refund_trx_id?: string | null;
  reviewed_at?: string | null;
  created_at: string;
}

export type NotificationCategory =
  | 'new_orders'
  | 'cancellations_returns'
  | 'low_stock'
  | 'new_reviews'
  | 'new_messages'
  | 'daily_summary';

export interface NotificationPreferences {
  sound_enabled: boolean;
  categories: Record<NotificationCategory, boolean>;
}

export interface LiveToastAlert {
  id: string;
  category: NotificationCategory;
  title: string;
  message: string;
  createdAt: string;
  variant?: 'info' | 'error';
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  sound_enabled: true,
  categories: {
    new_orders: true,
    cancellations_returns: true,
    low_stock: true,
    new_reviews: true,
    new_messages: true,
    daily_summary: true,
  },
};

export interface LandingPackageCustomZone {
  id: string;
  name: string;
  fee: number;
}

export interface LandingPagePackage {
  id: string;
  name: string;
  quantity: number;
  price: number;
  badge?: string;
  free_delivery?: boolean;
  inside_dhaka_fee?: number | null;
  outside_dhaka_fee?: number | null;
  custom_zones?: LandingPackageCustomZone[];
  product_id?: string | null;
  image_url?: string | null;
  real_unit_price?: number | null;
  buying_cost?: number | null;
}

export interface LandingPageFaq {
  id: string;
  question: string;
  answer: string;
}

export type LandingCountdownMode = 'date' | 'duration';

export interface LandingPageRecord {
  id: string;
  store_id: string;
  product_id?: string | null;
  slug: string;
  title: string;
  headline: string;
  subheadline: string;
  hero_image?: string | null;
  video_url?: string | null;
  accent_color: string;
  cta_text: string;
  countdown_mode?: LandingCountdownMode;
  countdown_end_at?: string | null;
  countdown_days?: number;
  countdown_hours?: number;
  countdown_minutes: number;
  show_countdown: boolean;
  benefits: string[];
  packages: LandingPagePackage[];
  faqs: LandingPageFaq[];
  fb_pixel_id?: string | null;
  tiktok_pixel_id?: string | null;
  ga4_measurement_id?: string | null;
  gtm_container_id?: string | null;
  custom_pixel_code?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export type AdminSection =
  | 'dashboard'
  | 'products'
  | 'landing_pages'
  | 'orders'
  | 'reviews'
  | 'messages'
  | 'design'
  | 'payments'
  | 'notifications'
  | 'coupons'
  | 'customers'
  | 'blocklist'
  | 'marketing'
  | 'account'
  | 'support';

export type KpiReportType =
  | 'todays_orders'
  | 'pending_12h'
  | 'revenue'
  | 'profit'
  | 'fulfillment'
  | 'inventory';

export const DEFAULT_STOREFRONT_SETTINGS: StorefrontSettings = {
  announcement_enabled: true,
  announcement_text: 'Cash on Delivery available across Bangladesh — Fast Home Delivery',
  whatsapp_number: '',
  delivery_inside_dhaka: 60,
  delivery_outside_dhaka: 120,
};

export const DEFAULT_PAYMENT_CONFIG: PaymentConfig = {
  cod_enabled: true,
  advance_enabled: false,
  advance_mode: 'manual_mfs',
  manual_mfs: {
    bkash_number: '',
    nagad_number: '',
    account_type: 'personal',
    instructions: '',
  },
  personal_auto: {
    provider: 'uddoktapay',
    api_key: '',
    webhook_url: '',
  },
  official_gateway: {
    provider: 'sslcommerz',
    store_id: '',
    api_key: '',
  },
  discount_type: 'none',
  discount_value: 0,
  storefront: DEFAULT_STOREFRONT_SETTINGS,
};

export function normalizeCustomDeliveryAreas(raw: unknown): CustomDeliveryArea[] {
  if (!raw) return [];
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        return [];
      }
    }
  }
  const seen = new Set<string>();
  const result: CustomDeliveryArea[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const area = String(obj.area ?? obj.name ?? '').trim();
    const charge = Math.max(0, Math.round(Number(obj.charge ?? obj.fee ?? 0) || 0));
    if (!area) continue;
    const key = area.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ area, charge });
  }
  return result;
}

export function normalizeCourierConfig(
  raw?: Partial<StoreCourierConfig> | null
): StoreCourierConfig {
  const providers: CourierProviderId[] = [
    'steadfast',
    'pathao',
    'redx',
    'paperfly',
    'ecourier',
  ];
  const out = { ...DEFAULT_COURIER_CONFIG };
  for (const p of providers) {
    const entry = raw?.[p];
    out[p] = {
      enabled: Boolean(entry?.enabled),
      api_key: String(entry?.api_key ?? '').trim(),
      secret_key: String(entry?.secret_key ?? '').trim(),
    };
  }
  return out;
}

export function normalizeSupportLinks(
  store: Pick<
    StoreRecord,
    'support_links' | 'whatsapp_number' | 'telegram_number' | 'support_email' | 'payment_config'
  >
): SupportLinksConfig {
  const rawLinks = store.support_links || store.payment_config?.support_links || {};
  const fbLegacy = store.payment_config?.marketing?.facebook_url || '';
  return {
    support_phone: String(rawLinks.support_phone ?? store.whatsapp_number ?? '').trim(),
    whatsapp: String(rawLinks.whatsapp ?? store.whatsapp_number ?? '').trim(),
    facebook: String(rawLinks.facebook ?? fbLegacy ?? '').trim(),
    messenger: String(rawLinks.messenger ?? '').trim(),
    support_email: String(rawLinks.support_email ?? store.support_email ?? '').trim(),
    telegram: String(store.telegram_number ?? rawLinks.telegram ?? '').trim(),
  };
}

export function normalizeAnnouncementDirection(raw: unknown): AnnouncementDirection {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'ltr' || val === 'static' || val === 'rtl') return val;
  return 'rtl';
}

export function normalizeBannerIntervalSec(raw: unknown): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n < 2) return 5;
  return Math.min(10, n);
}

export function normalizeHeroBanners(raw: unknown): HeroBannerItem[] {
  const parsed = parseJsonObjectOrArray(raw);
  if (!Array.isArray(parsed)) return [];
  const out: HeroBannerItem[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const imageUrl = String(obj.image_url ?? obj.image ?? obj.url ?? '').trim();
    const rawLinkType = String(obj.link_type ?? 'none').trim().toLowerCase();
    const link_type: HeroBannerLinkType =
      rawLinkType === 'section' || rawLinkType === 'product' || rawLinkType === 'url'
        ? rawLinkType
        : 'none';
    out.push({
      id: String(obj.id || `banner-${i}-${Date.now()}`),
      image_url: imageUrl,
      title: typeof obj.title === 'string' ? obj.title : '',
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : '',
      link_type,
      link_value: typeof obj.link_value === 'string' ? obj.link_value : '',
    });
  }
  return out;
}

export function normalizeCustomSections(raw: unknown): CustomStorefrontSection[] {
  const parsed = parseJsonObjectOrArray(raw);
  if (!Array.isArray(parsed)) return [];
  const out: CustomStorefrontSection[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const title = String(obj.title ?? '').trim();
    const rawIds = Array.isArray(obj.product_ids) ? obj.product_ids : [];
    const product_ids = rawIds
      .map((id) => String(id || '').trim())
      .filter((id, idx, arr) => Boolean(id) && arr.indexOf(id) === idx);
    out.push({
      id: String(obj.id || `sec-${i}-${Date.now()}`),
      title: title || `Section ${i + 1}`,
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : '',
      active: obj.active !== false,
      product_ids,
    });
  }
  return out;
}

export function normalizeMobileBankingAccounts(raw: unknown): MobileBankingAccount[] {
  const parsed = parseJsonObjectOrArray(raw);
  if (!Array.isArray(parsed)) return [];
  const out: MobileBankingAccount[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const provRaw = String(obj.provider ?? 'bkash').trim().toLowerCase();
    const provider: MobileBankingProvider =
      provRaw === 'nagad' || provRaw === 'rocket' || provRaw === 'upay' ? provRaw : 'bkash';
    const typeRaw = String(obj.type ?? obj.account_type ?? 'personal').trim().toLowerCase();
    const type: MobileBankingAccountType =
      typeRaw === 'merchant' || typeRaw === 'agent' ? typeRaw : 'personal';
    out.push({
      id: String(obj.id || `mfs-${i}-${Date.now()}`),
      provider,
      number: String(obj.number ?? '').trim(),
      type,
      instruction: typeof obj.instruction === 'string' ? obj.instruction : '',
    });
  }
  return out;
}

export function normalizeBankAccounts(raw: unknown): BankAccountEntry[] {
  const parsed = parseJsonObjectOrArray(raw);
  if (!Array.isArray(parsed)) return [];
  const out: BankAccountEntry[] = [];
  for (let i = 0; i < parsed.length; i++) {
    const entry = parsed[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    out.push({
      id: String(obj.id || `bank-${i}-${Date.now()}`),
      bank_name: String(obj.bank_name ?? '').trim(),
      account_name: String(obj.account_name ?? '').trim(),
      account_number: String(obj.account_number ?? '').trim(),
      branch: typeof obj.branch === 'string' ? obj.branch : '',
      routing_number: typeof obj.routing_number === 'string' ? obj.routing_number : '',
      instruction: typeof obj.instruction === 'string' ? obj.instruction : '',
    });
  }
  return out;
}

function parseJsonObjectOrArray(raw: unknown): unknown {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return null;
      }
    }
  }
  return raw;
}

export function normalizeExtraDetails(
  rawExtra: unknown,
  fallbackSpecs?: unknown,
  fallbackFromVariants?: unknown
): ProductExtraDetail[] {
  const sources = [rawExtra, fallbackSpecs, fallbackFromVariants];
  for (const src of sources) {
    const parsed = parseJsonObjectOrArray(src);
    if (!parsed) continue;
    if (Array.isArray(parsed)) {
      const rows = parsed
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          label: String(item.label ?? item.key ?? item.name ?? '').trim(),
          value: String(item.value ?? item.val ?? '').trim(),
        }))
        .filter((r) => r.label.length > 0 || r.value.length > 0);
      if (rows.length > 0) return rows;
    } else if (typeof parsed === 'object') {
      const entries = Object.entries(parsed as Record<string, unknown>)
        .map(([k, v]) => ({
          label: k.trim(),
          value: String(v ?? '').trim(),
        }))
        .filter((r) => r.label.length > 0 || r.value.length > 0);
      if (entries.length > 0) return entries;
    }
  }
  return [];
}

function parseOptionalNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function normalizeVariantsTree(
  rawTree: unknown,
  fallbackVariants?: ProductVariants | null
): ProductVariantsTree | null {
  const candidate = parseJsonObjectOrArray(rawTree ?? fallbackVariants?._variants_tree);
  if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
    const rec = candidate as Record<string, unknown>;
    const rawOpts = Array.isArray(rec.options) ? rec.options : [];
    const options: ProductVariantOption[] = rawOpts
      .filter((o): o is Record<string, unknown> => Boolean(o && typeof o === 'object'))
      .map((o, idx): ProductVariantOption => {
        const rawL2 = Array.isArray(o.sub_options) ? o.sub_options : [];
        const subOptions: ProductVariantLevel2Option[] = rawL2
          .filter((l2): l2 is Record<string, unknown> => Boolean(l2 && typeof l2 === 'object'))
          .map((l2, j): ProductVariantLevel2Option => {
            const rawL3 = Array.isArray(l2.sub_options) ? l2.sub_options : [];
            const l3Options: ProductVariantLevel3Option[] = rawL3
              .filter((l3): l3 is Record<string, unknown> => Boolean(l3 && typeof l3 === 'object'))
              .map((l3, k) => ({
                id: String(l3.id || `v3-${idx}-${j}-${k}`),
                name: String(l3.name ?? l3.label ?? '').trim(),
                price: parseOptionalNumber(l3.price),
                stock: parseOptionalNumber(l3.stock),
                image: l3.image ? String(l3.image).trim() : null,
              }))
              .filter((l3) => l3.name.length > 0);

            return {
              id: String(l2.id || `v2-${idx}-${j}`),
              name: String(l2.name ?? l2.label ?? '').trim(),
              price: parseOptionalNumber(l2.price),
              stock: parseOptionalNumber(l2.stock),
              image: l2.image ? String(l2.image).trim() : null,
              sub_group_name: l2.sub_group_name ? String(l2.sub_group_name).trim() : null,
              sub_options: l3Options,
            };
          })
          .filter((l2) => l2.name.length > 0);

        return {
          id: String(o.id || `v1-${idx}`),
          name: String(o.name ?? o.label ?? '').trim(),
          image: o.image ? String(o.image).trim() : null,
          price: parseOptionalNumber(o.price),
          stock: parseOptionalNumber(o.stock),
          sub_group_name: o.sub_group_name ? String(o.sub_group_name).trim() : null,
          sub_options: subOptions,
        };
      })
      .filter((o) => o.name.length > 0);

    const groupName = String(rec.group_name ?? '').trim();
    if (options.length > 0 || groupName.length > 0) {
      return {
        group_name: groupName || 'Variant',
        options,
      };
    }
  }

  // Graceful migration for legacy products that only stored colors/sizes
  const legacyColors = Array.isArray(fallbackVariants?.colors)
    ? fallbackVariants.colors.map((c) => String(c).trim()).filter(Boolean)
    : [];
  const legacySizes = Array.isArray(fallbackVariants?.sizes)
    ? fallbackVariants.sizes.map((s) => String(s).trim()).filter(Boolean)
    : [];

  if (legacyColors.length > 0) {
    return {
      group_name: 'Color',
      options: legacyColors.map((colorName, idx) => ({
        id: `legacy-c-${idx}`,
        name: colorName,
        image: null,
        price: null,
        stock: null,
        sub_group_name: legacySizes.length > 0 ? 'Size' : null,
        sub_options: legacySizes.map((sizeName, j) => ({
          id: `legacy-s-${idx}-${j}`,
          name: sizeName,
          price: null,
          stock: null,
          image: null,
          sub_group_name: null,
          sub_options: [],
        })),
      })),
    };
  }

  if (legacySizes.length > 0) {
    return {
      group_name: 'Size',
      options: legacySizes.map((sizeName, idx) => ({
        id: `legacy-s-${idx}`,
        name: sizeName,
        image: null,
        price: null,
        stock: null,
        sub_group_name: null,
        sub_options: [],
      })),
    };
  }

  return null;
}

const KNOWN_SECTION_IDS = new Set<HomepageSectionId>([
  'hero_banner',
  'flash_sale',
  'categories',
  'top_selling',
  'just_for_you',
]);

function normalizeSectionId(rawId: unknown): HomepageSectionId | null {
  const trimmed = String(rawId || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('custom:')) return trimmed;
  const s = trimmed.toLowerCase().replace(/[\s-]+/g, '_');
  if (KNOWN_SECTION_IDS.has(s as HomepageSectionId)) return s as HomepageSectionId;
  if (s === 'hero' || s === 'banner') return 'hero_banner';
  if (s === 'flash_deals' || s === 'flashsale') return 'flash_sale';
  if (s === 'category') return 'categories';
  if (s === 'top_products' || s === 'bestsellers') return 'top_selling';
  if (s === 'for_you' || s === 'recommended' || s === 'all_products') return 'just_for_you';
  return null;
}

export function normalizeSectionOrder(raw: unknown): HomepageSectionItem[] {
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }
    }
  }

  if (list.length === 0) {
    return DEFAULT_SECTION_ORDER.map((item) => ({ ...item }));
  }

  const seen = new Set<HomepageSectionId>();
  const result: HomepageSectionItem[] = [];

  for (const entry of list) {
    if (typeof entry === 'string') {
      const id = normalizeSectionId(entry);
      if (id && !seen.has(id)) {
        seen.add(id);
        result.push({ id, visible: true });
      }
    } else if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      const id = normalizeSectionId(rec.id ?? rec.key ?? rec.section ?? rec.type);
      if (id && !seen.has(id)) {
        seen.add(id);
        const visible = rec.visible !== false && rec.enabled !== false && rec.hidden !== true;
        result.push({ id, visible });
      }
    }
  }

  for (const def of DEFAULT_SECTION_ORDER) {
    if (!seen.has(def.id)) {
      result.push({ id: def.id, visible: list.every((e) => typeof e === 'string') ? false : true });
    }
  }

  return result;
}

export function normalizePaymentConfig(raw?: Partial<PaymentConfig> | null): PaymentConfig {
  const mfsAccounts = normalizeMobileBankingAccounts(raw?.mobile_banking_accounts);
  const bankAccounts = normalizeBankAccounts(raw?.bank_accounts);
  const rawAdvType = raw?.advance_discount_type ?? raw?.discount_type;
  const advType: 'fixed' | 'percentage' =
    rawAdvType === 'percentage' ? 'percentage' : 'fixed';
  const advAmount = Math.max(
    0,
    Number(raw?.advance_discount_amount ?? raw?.discount_value ?? 0) || 0
  );
  const advMasterEnabled = raw?.advance_payment_enabled === true;

  return {
    cod_enabled: raw?.cod_enabled ?? true,
    mobile_banking_enabled: Boolean(raw?.mobile_banking_enabled ?? false),
    mobile_banking_accounts: mfsAccounts,
    bank_payment_enabled: Boolean(raw?.bank_payment_enabled ?? false),
    bank_accounts: bankAccounts,
    advance_payment_enabled: advMasterEnabled,
    advance_discount_type: advType,
    advance_discount_amount: advAmount,
    advance_enabled: raw?.advance_enabled ?? false,
    advance_mode: raw?.advance_mode ?? 'manual_mfs',
    manual_mfs: {
      bkash_number: raw?.manual_mfs?.bkash_number ?? '',
      nagad_number: raw?.manual_mfs?.nagad_number ?? '',
      account_type: raw?.manual_mfs?.account_type ?? 'personal',
      instructions: raw?.manual_mfs?.instructions ?? '',
    },
    personal_auto: {
      provider: raw?.personal_auto?.provider ?? 'uddoktapay',
      api_key: raw?.personal_auto?.api_key ?? '',
      webhook_url: raw?.personal_auto?.webhook_url ?? '',
    },
    official_gateway: {
      provider: raw?.official_gateway?.provider ?? 'sslcommerz',
      store_id: raw?.official_gateway?.store_id ?? '',
      api_key: raw?.official_gateway?.api_key ?? '',
    },
    discount_type: raw?.discount_type ?? 'none',
    discount_value: Number(raw?.discount_value ?? 0),
    storefront: {
      announcement_enabled:
        raw?.storefront?.announcement_enabled ?? DEFAULT_STOREFRONT_SETTINGS.announcement_enabled,
      announcement_text:
        raw?.storefront?.announcement_text ?? DEFAULT_STOREFRONT_SETTINGS.announcement_text,
      announcement_direction: normalizeAnnouncementDirection(
        raw?.storefront?.announcement_direction
      ),
      whatsapp_number:
        raw?.storefront?.whatsapp_number ?? DEFAULT_STOREFRONT_SETTINGS.whatsapp_number,
      delivery_inside_dhaka: Number(
        raw?.storefront?.delivery_inside_dhaka ?? DEFAULT_STOREFRONT_SETTINGS.delivery_inside_dhaka
      ),
      delivery_outside_dhaka: Number(
        raw?.storefront?.delivery_outside_dhaka ??
          DEFAULT_STOREFRONT_SETTINGS.delivery_outside_dhaka
      ),
      delivery_time_inside: String(raw?.storefront?.delivery_time_inside ?? '').trim(),
      delivery_time_outside: String(raw?.storefront?.delivery_time_outside ?? '').trim(),
      delivery_inside_days: String(raw?.storefront?.delivery_inside_days ?? '').trim(),
      delivery_outside_days: String(raw?.storefront?.delivery_outside_days ?? '').trim(),
      free_cancel_enabled: raw?.storefront?.free_cancel_enabled ?? true,
      free_cancel_hours:
        Number.isFinite(Number(raw?.storefront?.free_cancel_hours)) &&
        Number(raw?.storefront?.free_cancel_hours) > 0
          ? Math.round(Number(raw?.storefront?.free_cancel_hours))
          : 12,
      hero_banners: normalizeHeroBanners(raw?.storefront?.hero_banners),
      hero_banner_interval_sec: normalizeBannerIntervalSec(
        raw?.storefront?.hero_banner_interval_sec
      ),
      custom_sections: normalizeCustomSections(raw?.storefront?.custom_sections),
      custom_delivery_areas: normalizeCustomDeliveryAreas(raw?.storefront?.custom_delivery_areas),
      section_order: raw?.storefront?.section_order
        ? normalizeSectionOrder(raw.storefront.section_order)
        : undefined,
      auto_welcome_message: String(raw?.storefront?.auto_welcome_message ?? ''),
    },
    coupons: Array.isArray(raw?.coupons) ? raw.coupons : [],
    blocked_phones: Array.isArray(raw?.blocked_phones) ? raw.blocked_phones : [],
    marketing: {
      fb_pixel_id: raw?.marketing?.fb_pixel_id ?? '',
      tiktok_pixel_id: raw?.marketing?.tiktok_pixel_id ?? '',
      ga4_measurement_id: raw?.marketing?.ga4_measurement_id ?? '',
      gtm_container_id: raw?.marketing?.gtm_container_id ?? '',
      custom_pixel_code: raw?.marketing?.custom_pixel_code ?? '',
      google_tag_id: raw?.marketing?.google_tag_id ?? '',
      facebook_url: raw?.marketing?.facebook_url ?? '',
      instagram_url: raw?.marketing?.instagram_url ?? '',
      youtube_url: raw?.marketing?.youtube_url ?? '',
      return_policy: raw?.marketing?.return_policy ?? '',
    },
    store_policies: raw?.store_policies ?? undefined,
    courier_config: raw?.courier_config ? normalizeCourierConfig(raw.courier_config) : undefined,
    support_links: raw?.support_links ?? undefined,
  };
}

export function getStorefrontSettings(store: StoreRecord): StorefrontSettings {
  const cfg = normalizePaymentConfig(store.payment_config);
  const sf = cfg.storefront ?? DEFAULT_STOREFRONT_SETTINGS;
  const resolvedAnnouncement =
    store.announcement_text ??
    store.announcement_bar ??
    sf.announcement_text ??
    DEFAULT_STOREFRONT_SETTINGS.announcement_text;
  const topLevelAreas = normalizeCustomDeliveryAreas(store.custom_delivery_areas);
  const nestedAreas = normalizeCustomDeliveryAreas(sf.custom_delivery_areas);
  const resolvedInsideDays = String(
    store.delivery_inside_days ??
      sf.delivery_inside_days ??
      store.delivery_time_inside ??
      sf.delivery_time_inside ??
      ''
  ).trim();
  const resolvedOutsideDays = String(
    store.delivery_outside_days ??
      sf.delivery_outside_days ??
      store.delivery_time_outside ??
      sf.delivery_time_outside ??
      ''
  ).trim();
  const topLevelBanners = normalizeHeroBanners(store.hero_banners);
  const nestedBanners = normalizeHeroBanners(sf.hero_banners);
  const topLevelSections = normalizeCustomSections(store.custom_sections);
  const nestedSections = normalizeCustomSections(sf.custom_sections);

  return {
    announcement_enabled:
      sf.announcement_enabled ?? DEFAULT_STOREFRONT_SETTINGS.announcement_enabled,
    announcement_text: resolvedAnnouncement,
    announcement_direction: normalizeAnnouncementDirection(
      store.announcement_direction ?? sf.announcement_direction
    ),
    whatsapp_number: store.whatsapp_number ?? sf.whatsapp_number ?? '',
    delivery_inside_dhaka: Number(
      store.delivery_inside_dhaka ??
        sf.delivery_inside_dhaka ??
        DEFAULT_STOREFRONT_SETTINGS.delivery_inside_dhaka
    ),
    delivery_outside_dhaka: Number(
      store.delivery_outside_dhaka ??
        sf.delivery_outside_dhaka ??
        DEFAULT_STOREFRONT_SETTINGS.delivery_outside_dhaka
    ),
    delivery_time_inside: resolvedInsideDays,
    delivery_time_outside: resolvedOutsideDays,
    delivery_inside_days: resolvedInsideDays,
    delivery_outside_days: resolvedOutsideDays,
    free_cancel_enabled: store.free_cancel_enabled ?? sf.free_cancel_enabled ?? true,
    free_cancel_hours:
      Number.isFinite(Number(store.free_cancel_hours ?? sf.free_cancel_hours)) &&
      Number(store.free_cancel_hours ?? sf.free_cancel_hours) > 0
        ? Math.round(Number(store.free_cancel_hours ?? sf.free_cancel_hours))
        : 12,
    hero_banners: topLevelBanners.length > 0 ? topLevelBanners : nestedBanners,
    hero_banner_interval_sec: normalizeBannerIntervalSec(
      store.hero_banner_interval_sec ?? sf.hero_banner_interval_sec
    ),
    custom_sections: topLevelSections.length > 0 ? topLevelSections : nestedSections,
    custom_delivery_areas: topLevelAreas.length > 0 ? topLevelAreas : nestedAreas,
  };
}

/**
 * Safely reads `store.custom_categories` whether stored as a JSONB array,
 * text array, or JSON-encoded string.
 */
export function parseCustomCategoriesField(
  raw: StoreRecord['custom_categories']
): string[] {
  if (!raw) return [];
  let list: unknown[] = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = trimmed.split(',');
      }
    } else if (trimmed) {
      list = trimmed.split(',');
    }
  }

  const unique: string[] = [];
  for (const item of list) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (clean && !unique.some((u) => u.toLowerCase() === clean.toLowerCase())) {
      unique.push(clean);
    }
  }
  return unique;
}

export function getPrimaryProductImage(product?: ProductRecord | null): string {
  if (!product) return '';
  const direct = (product.image_url || product.image || '').trim();
  if (direct) return direct;
  if (Array.isArray(product.images)) {
    const first = product.images.find((u) => typeof u === 'string' && u.trim().length > 0);
    if (first) return first.trim();
  }
  if (Array.isArray(product.variants?._gallery)) {
    const first = product.variants._gallery.find((u) => typeof u === 'string' && u.trim().length > 0);
    if (first) return first.trim();
  }
  return '';
}

export function getProductImages(product: ProductRecord): string[] {
  const collected: string[] = [];
  const pushUnique = (u: unknown) => {
    if (typeof u !== 'string') return;
    const clean = u.trim();
    if (clean && !collected.includes(clean)) collected.push(clean);
  };

  pushUnique(product.image_url);
  pushUnique(product.image);

  if (Array.isArray(product.images)) {
    for (const u of product.images) pushUnique(u);
  }
  if (Array.isArray(product.variants?._gallery)) {
    for (const u of product.variants._gallery) pushUnique(u);
  }
  return collected;
}

export function getProductVideoUrl(product: ProductRecord): string {
  return (product.video_url || product.fb_video_url || '').trim();
}

export function isValidBdPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s-]/g, '');
  return /^01[3-9]\d{8}$/.test(cleaned);
}

export function validateAdvancePaymentMode(config: PaymentConfig): {
  valid: boolean;
  reasonEn: string;
  reasonBn: string;
} {
  if (config.advance_mode === 'manual_mfs') {
    const bkashOk = isValidBdPhone(config.manual_mfs.bkash_number);
    const nagadOk = isValidBdPhone(config.manual_mfs.nagad_number);
    if (!bkashOk && !nagadOk) {
      return {
        valid: false,
        reasonEn: 'Enter at least one valid 11-digit Bangladeshi bKash or Nagad number (01XXXXXXXXX).',
        reasonBn: 'অন্তত একটি সঠিক ১১-সংখ্যার বাংলাদেশি বিকাশ বা নগদ নম্বর (01XXXXXXXXX) দিন।',
      };
    }
    return { valid: true, reasonEn: '', reasonBn: '' };
  }

  if (config.advance_mode === 'personal_auto') {
    const keyOk = config.personal_auto.api_key.trim().length >= 6;
    const webhookRaw = config.personal_auto.webhook_url.trim();
    const webhookOk = /^https?:\/\/.+/i.test(webhookRaw);
    if (!keyOk || !webhookOk) {
      return {
        valid: false,
        reasonEn: 'Both API Key (min 6 chars) and a valid Webhook URL (https://...) are required.',
        reasonBn: 'সঠিক API Key (কমপক্ষে ৬ অক্ষর) এবং একটি বৈধ Webhook URL (https://...) আবশ্যক।',
      };
    }
    return { valid: true, reasonEn: '', reasonBn: '' };
  }

  const storeOk = config.official_gateway.store_id.trim().length >= 3;
  const apiKeyOk = config.official_gateway.api_key.trim().length >= 6;
  if (!storeOk || !apiKeyOk) {
    return {
      valid: false,
      reasonEn: 'Both Gateway Store ID and API Key are required for Official Gateway mode.',
      reasonBn: 'অফিশিয়াল গেটওয়ে চালুর জন্য Store ID এবং API Key উভয়ই আবশ্যক।',
    };
  }
  return { valid: true, reasonEn: '', reasonBn: '' };
}

/**
 * Normalizes order status values coming from storefront or legacy rows so
 * 'pending', 'Pending (12h)', 'pending_12h' -> 'pending_12h',
 * 'cancelled', 'Cancelled', 'canceled' -> 'cancelled', etc.
 */
export function normalizeOrderStatus(rawStatus: unknown): OrderStatus {
  const s = String(rawStatus ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (!s || s === 'pending' || s === 'pending_12h' || s === 'pending_(12h)' || s === 'pending12h' || s === 'awaiting_confirmation' || s === 'new') {
    return 'pending_12h';
  }
  if (s.includes('pending')) return 'pending_12h';
  if (s === 'confirmed' || s === 'accepted' || s === 'processing') return 'confirmed';
  if (s === 'packed' || s === 'packaging' || s === 'ready_to_ship') return 'packed';
  if (s === 'shipped' || s === 'dispatched' || s === 'in_transit' || s === 'on_the_way') return 'shipped';
  if (s === 'delivered' || s === 'completed') return 'delivered';
  if (
    s === 'return_requested' ||
    s === 'return_req' ||
    s === 'refund_requested' ||
    s === 'return_/_refund_req' ||
    s === 'return_refund_requested'
  ) {
    return 'return_requested';
  }
  if (s === 'cancelled' || s === 'canceled') return 'cancelled';
  if (s === 'returned') return 'returned';
  if (s === 'refunded') return 'refunded';
  return 'pending_12h';
}

export function normalizePhoneDigits(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  // Normalize Bangladeshi +8801XXXXXXXXX / 8801XXXXXXXXX -> 01XXXXXXXXX
  if (digits.length === 13 && digits.startsWith('880')) {
    return digits.slice(2);
  }
  if (digits.length === 10 && digits.startsWith('1')) {
    return `0${digits}`;
  }
  return digits;
}

export function phonesMatch(a?: string | null, b?: string | null): boolean {
  const na = normalizePhoneDigits(a);
  const nb = normalizePhoneDigits(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 10 && nb.length >= 10) {
    return na.slice(-10) === nb.slice(-10);
  }
  return false;
}

export function normalizeStorePromoCodes(
  store: Pick<StoreRecord, 'promo_codes' | 'payment_config'>
): PromoCoupon[] {
  const cfg = normalizePaymentConfig(store.payment_config);
  const fromConfig = Array.isArray(cfg.coupons) ? cfg.coupons : [];
  const fromColumn = Array.isArray(store.promo_codes) ? store.promo_codes : [];

  const byCode = new Map<string, PromoCoupon>();
  for (const item of fromConfig) {
    const code = String(item?.code || '').trim().toUpperCase();
    if (!code) continue;
    byCode.set(code, {
      id: item.id || `cpn-${code}`,
      code,
      discount_type: item.discount_type === 'percentage' ? 'percentage' : 'fixed',
      discount_value: Number(item.discount_value || 0),
      min_order: Number(item.min_order ?? 0),
      active: item.active !== false,
      expires_at: item.expires_at ? String(item.expires_at) : null,
      usage_count: Math.max(0, Math.floor(Number(item.usage_count ?? 0) || 0)),
      created_at: item.created_at || new Date().toISOString(),
    });
  }

  for (const entry of fromColumn) {
    const code = String(entry?.code || '').trim().toUpperCase();
    if (!code) continue;
    if (!byCode.has(code)) {
      byCode.set(code, {
        id: entry.id || `cpn-${code}`,
        code,
        discount_type: entry.discount_type === 'percentage' ? 'percentage' : 'fixed',
        discount_value: Number(entry.discount_value || 0),
        min_order: Number(entry.min_order ?? 0),
        active: entry.active !== false,
        expires_at: entry.expires_at ? String(entry.expires_at) : null,
        usage_count: Math.max(0, Math.floor(Number(entry.usage_count ?? 0) || 0)),
        created_at: new Date().toISOString(),
      });
    }
  }

  return Array.from(byCode.values());
}

export function toStorePromoCodeEntries(coupons: PromoCoupon[]): StorePromoCodeEntry[] {
  return coupons.map((c) => ({
    id: c.id,
    code: c.code.trim().toUpperCase(),
    discount_type: c.discount_type === 'percentage' ? 'percentage' : 'fixed',
    discount_value: Number(c.discount_value || 0),
    min_order: Math.max(0, Number(c.min_order ?? 0)),
    active: Boolean(c.active),
    expires_at: c.expires_at || null,
    usage_count: Math.max(0, Math.floor(Number(c.usage_count ?? 0) || 0)),
  }));
}

