import demoEarbudsImg from '../assets/images/demo_anc_earbuds_1796462624069.jpg';
import demoWatchImg from '../assets/images/demo_amoled_smartwatch_1796462625679.jpg';
import demoSareeImg from '../assets/images/demo_jamdani_saree_1796462626260.jpg';
import demoPanjabiImg from '../assets/images/demo_embroidered_panjabi_1796462626747.jpg';
import demoHoneyImg from '../assets/images/demo_organic_honey_1796462627353.jpg';
import demoSneakersImg from '../assets/images/demo_leather_sneakers_1796462627254.jpg';
import {
  createStoreOrder,
  createStoreReview,
  deleteStoreOrder,
  deleteStoreProduct,
  deleteStoreReview,
  upsertStoreProduct,
} from './supabase';
import { OrderRecord, OrderStatus, ProductRecord, ReviewRecord } from '../types/vexiso';

// Crisp local inline SVG studio illustrations for items #7 and #8 (zero external URLs)
const POWERBANK_SVG_DATA = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="#F1F5F9"/><rect x="195" y="105" width="210" height="390" rx="28" fill="#0F172A"/><rect x="215" y="135" width="170" height="58" rx="12" fill="#1E293B"/><text x="300" y="174" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="26" fill="#2DD4BF">100%</text><text x="300" y="255" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="22" fill="#E2E8F0">20,000 mAh</text><text x="300" y="285" text-anchor="middle" font-family="sans-serif" font-size="15" fill="#94A3B8">65W PD FAST CHARGE</text><rect x="250" y="438" width="100" height="12" rx="6" fill="#334155"/></svg>`
)}`;

const SERUM_SVG_DATA = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="#FFFBEB"/><rect x="268" y="108" width="64" height="54" rx="10" fill="#1E293B"/><rect x="256" y="156" width="88" height="24" rx="6" fill="#D97706"/><rect x="215" y="180" width="170" height="300" rx="34" fill="#F59E0B"/><rect x="235" y="245" width="130" height="150" rx="12" fill="#FFFDF7"/><text x="300" y="298" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="22" fill="#0F172A">VITAMIN C</text><text x="300" y="328" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#B45309">20% GLOW SERUM</text><text x="300" y="362" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#64748B">30 ml · Daily Radiance</text></svg>`
)}`;

interface DemoRegistry {
  productIds: string[];
  orderIds: string[];
  reviewIds: string[];
}

const DEMO_PRODUCT_TITLES = [
  'Pro ANC Wireless Earbuds (40h Playtime)',
  'Titanium AMOLED Calling Smartwatch',
  'Dhakai Handloom Jamdani Saree — Emerald Gold',
  'Premium Cotton Embroidered Eid Panjabi',
  'Sundarbans Pure Raw Forest Honey (500g)',
  'Minimalist Everyday Leather Sneakers',
  '20,000mAh 65W PD Fast Power Bank',
  'Vitamin C 20% Brightening Glow Serum (30ml)',
];

function demoStorageKey(storeId: string): string {
  return `vexiso_demo_registry_${storeId}`;
}

export function loadDemoRegistry(storeId: string): DemoRegistry {
  try {
    const raw = localStorage.getItem(demoStorageKey(storeId));
    if (!raw) return { productIds: [], orderIds: [], reviewIds: [] };
    const parsed = JSON.parse(raw) as Partial<DemoRegistry>;
    return {
      productIds: Array.isArray(parsed.productIds) ? parsed.productIds : [],
      orderIds: Array.isArray(parsed.orderIds) ? parsed.orderIds : [],
      reviewIds: Array.isArray(parsed.reviewIds) ? parsed.reviewIds : [],
    };
  } catch {
    return { productIds: [], orderIds: [], reviewIds: [] };
  }
}

function saveDemoRegistry(storeId: string, reg: DemoRegistry): void {
  try {
    localStorage.setItem(demoStorageKey(storeId), JSON.stringify(reg));
  } catch {
    // ignore storage errors
  }
}

export function hasAnyDemoRecords(
  storeId: string,
  products: ProductRecord[],
  orders: OrderRecord[],
  reviews: ReviewRecord[]
): boolean {
  const reg = loadDemoRegistry(storeId);
  const prodIdSet = new Set(reg.productIds);
  const orderIdSet = new Set(reg.orderIds);
  const revIdSet = new Set(reg.reviewIds);

  return (
    products.some((p) => prodIdSet.has(p.id) || DEMO_PRODUCT_TITLES.includes(p.title)) ||
    orders.some(
      (o) =>
        orderIdSet.has(o.id) ||
        (o.order_code || o.order_number || '').startsWith('DEMO-')
    ) ||
    reviews.some((r) => revIdSet.has(r.id))
  );
}

function daysAgoIso(daysAgo: number, hourOffset = 14): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hourOffset, Math.floor((daysAgo * 17) % 55), 0, 0);
  return d.toISOString();
}

export async function seedStoreDemoData(storeId: string): Promise<{
  products: ProductRecord[];
  orders: OrderRecord[];
  reviews: ReviewRecord[];
}> {
  const productSeeds = [
    {
      title: DEMO_PRODUCT_TITLES[0],
      category: 'Earbuds & Headphones',
      selling_price: 1690,
      original_price: 2250,
      buying_price: 1120,
      min_price: 1450,
      stock: 24,
      image_url: demoEarbudsImg,
      images: [demoEarbudsImg],
      is_flash_sale: true,
      variants: { colors: ['Matte Black', 'Pearl White'], sizes: [], _gallery: [demoEarbudsImg] },
      specs: [
        { key: 'Battery Backup', value: '40 Hours with Case' },
        { key: 'Noise Cancellation', value: 'Active ANC (35dB)' },
        { key: 'Warranty', value: '6 Months Replacement' },
      ],
      description:
        'Crystal clear bass, dual-mic ENC calling, and Type-C fast charging. Ideal for commuting, online classes, and daily calls across Bangladesh.',
    },
    {
      title: DEMO_PRODUCT_TITLES[1],
      category: 'Smartwatches & Bands',
      selling_price: 3250,
      original_price: 4100,
      buying_price: 2350,
      min_price: 2900,
      stock: 4, // Low stock alert trigger!
      image_url: demoWatchImg,
      images: [demoWatchImg],
      is_flash_sale: true,
      variants: { colors: ['Titanium Gray', 'Midnight Black'], sizes: ['44mm'], _gallery: [demoWatchImg] },
      specs: [
        { key: 'Display', value: '1.43" Always-On AMOLED' },
        { key: 'Water Resistance', value: 'IP68 Waterproof' },
        { key: 'Battery', value: '7 Days Typical Use' },
      ],
      description:
        'Bluetooth calling smartwatch with crisp AMOLED display, heart-rate monitor, SpO2 tracking, and Bangla notification support.',
    },
    {
      title: DEMO_PRODUCT_TITLES[2],
      category: 'Jamdani & Silk Sarees',
      selling_price: 4850,
      original_price: 5800,
      buying_price: 3400,
      min_price: 4400,
      stock: 9,
      image_url: demoSareeImg,
      images: [demoSareeImg],
      is_flash_sale: false,
      variants: { colors: ['Emerald Teal', 'Royal Maroon'], sizes: ['12 Haat + Blouse Piece'], _gallery: [demoSareeImg] },
      specs: [
        { key: 'Fabric', value: '84-Count Half-Silk Muslin' },
        { key: 'Origin', value: 'Narayanganj Handloom' },
      ],
      description:
        'Authentic handwoven Dhakai Jamdani with antique golden zari motifs. Lightweight, breathable, and crafted for weddings & festive evenings.',
    },
    {
      title: DEMO_PRODUCT_TITLES[3],
      category: 'Panjabi & Pajama',
      selling_price: 1850,
      original_price: 2300,
      buying_price: 1180,
      min_price: 1600,
      stock: 18,
      image_url: demoPanjabiImg,
      images: [demoPanjabiImg],
      is_flash_sale: false,
      variants: { colors: ['Ivory Cream', 'Olive Green'], sizes: ['M (40)', 'L (42)', 'XL (44)'], _gallery: [demoPanjabiImg] },
      specs: [
        { key: 'Material', value: '100% Egyptian Soft Cotton' },
        { key: 'Stitching', value: 'Fine Collar Embroidery' },
      ],
      description:
        'Breathable all-season cotton Panjabi with subtle embroidery along the collar and placket. Regular tailored fit.',
    },
    {
      title: DEMO_PRODUCT_TITLES[4],
      category: 'Pure Honey & Ghee',
      selling_price: 780,
      original_price: 920,
      buying_price: 520,
      min_price: 700,
      stock: 32,
      image_url: demoHoneyImg,
      images: [demoHoneyImg],
      is_flash_sale: false,
      variants: { colors: [], sizes: ['500g Jar', '1kg Jar'], _gallery: [demoHoneyImg] },
      specs: [
        { key: 'Source', value: 'Sundarbans Khalisha Flower' },
        { key: 'Purity', value: '100% Raw & Unheated' },
      ],
      description:
        'Direct-from-beekeepers raw Sundarbans honey packed in hygienic glass jars with zero added sugar or preservatives.',
    },
    {
      title: DEMO_PRODUCT_TITLES[5],
      category: 'Sneakers & Running Shoes',
      selling_price: 2490,
      original_price: 3150,
      buying_price: 1650,
      min_price: 2200,
      stock: 14,
      image_url: demoSneakersImg,
      images: [demoSneakersImg],
      is_flash_sale: false,
      variants: { colors: ['Crisp White', 'Slate Gray'], sizes: ['40', '41', '42', '43', '44'], _gallery: [demoSneakersImg] },
      specs: [
        { key: 'Upper', value: 'Soft Matte Synthetic Leather' },
        { key: 'Sole', value: 'Anti-Slip Cushioned Rubber' },
      ],
      description:
        'Clean minimalist sneakers engineered for all-day walking comfort. Pairs effortlessly with jeans, chinos, or casual wear.',
    },
    {
      title: DEMO_PRODUCT_TITLES[6],
      category: 'Power Banks',
      selling_price: 2150,
      original_price: 2650,
      buying_price: 1490,
      min_price: 1900,
      stock: 3, // Low stock alert trigger!
      image_url: POWERBANK_SVG_DATA,
      images: [POWERBANK_SVG_DATA],
      is_flash_sale: true,
      variants: { colors: ['Carbon Black'], sizes: [], _gallery: [POWERBANK_SVG_DATA] },
      specs: [
        { key: 'Capacity', value: '20,000 mAh Li-Polymer' },
        { key: 'Output', value: '65W USB-C PD + Dual USB-A' },
      ],
      description:
        'Fast-charge smartphones, tablets, and even laptops during load-shedding or travel with LED percentage display.',
    },
    {
      title: DEMO_PRODUCT_TITLES[7],
      category: 'Serums & Moisturizers',
      selling_price: 950,
      original_price: 1200,
      buying_price: 600,
      min_price: 850,
      stock: 16,
      image_url: SERUM_SVG_DATA,
      images: [SERUM_SVG_DATA],
      is_flash_sale: false,
      variants: { colors: [], sizes: ['30ml Dropper'], _gallery: [SERUM_SVG_DATA] },
      specs: [
        { key: 'Key Ingredients', value: '20% Vitamin C + Hyaluronic Acid' },
        { key: 'Skin Type', value: 'All Skin Types' },
      ],
      description:
        'Lightweight non-sticky daily serum that helps fade dark spots, boost radiance, and hydrate skin in humid weather.',
    },
  ];

  const createdProducts: ProductRecord[] = [];
  for (const seed of productSeeds) {
    const saved = await upsertStoreProduct(storeId, {
      ...seed,
      price: seed.selling_price,
    });
    createdProducts.push(saved);
  }

  const p = (idx: number) => createdProducts[idx] ?? createdProducts[0];

  const orderSeeds: Array<{
    order_number: string;
    customer_name: string;
    customer_phone: string;
    division: string;
    district: string;
    upazila: string;
    address_detail: string;
    productIdx: number;
    qty: number;
    delivery: number;
    discount: number;
    payment_method: string;
    trx_id?: string;
    sender_phone?: string;
    status: OrderStatus;
    created_at: string;
  }> = [
    {
      order_number: 'DEMO-1001',
      customer_name: 'Tanvir Ahmed',
      customer_phone: '01712345601',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Dhanmondi',
      address_detail: 'House 24, Road 9/A, Dhanmondi, Dhaka',
      productIdx: 0,
      qty: 1,
      delivery: 60,
      discount: 0,
      payment_method: 'cod',
      status: 'pending_12h',
      created_at: daysAgoIso(0, 11),
    },
    {
      order_number: 'DEMO-1002',
      customer_name: 'Nusrat Jahan',
      customer_phone: '01819223344',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Uttara',
      address_detail: 'Sector 7, Road 12, Flat 4B, Uttara',
      productIdx: 2,
      qty: 1,
      delivery: 60,
      discount: 100,
      payment_method: 'bKash',
      trx_id: 'BKS9A72KD1',
      sender_phone: '01819223344',
      status: 'pending_12h',
      created_at: daysAgoIso(0, 15),
    },
    {
      order_number: 'DEMO-1003',
      customer_name: 'Mahmudul Hasan',
      customer_phone: '01911445566',
      division: 'Chattogram',
      district: 'Chattogram',
      upazila: 'Agrabad',
      address_detail: 'CDA R/A Road 3, Agrabad, Chattogram',
      productIdx: 1,
      qty: 1,
      delivery: 120,
      discount: 50,
      payment_method: 'Nagad',
      trx_id: 'NGD72819KL',
      sender_phone: '01911445566',
      status: 'confirmed',
      created_at: daysAgoIso(1, 13),
    },
    {
      order_number: 'DEMO-1004',
      customer_name: 'Farhana Akter',
      customer_phone: '01675889900',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Mirpur',
      address_detail: 'Mirpur 10, Block C, Lane 4, House 18',
      productIdx: 4,
      qty: 2,
      delivery: 60,
      discount: 0,
      payment_method: 'cod',
      status: 'shipped',
      created_at: daysAgoIso(2, 16),
    },
    {
      order_number: 'DEMO-1005',
      customer_name: 'Rafiqul Islam',
      customer_phone: '01755667788',
      division: 'Sylhet',
      district: 'Sylhet',
      upazila: 'Zindabazar',
      address_detail: 'Amberkhana Point, Near Central Mosque',
      productIdx: 3,
      qty: 2,
      delivery: 120,
      discount: 0,
      payment_method: 'cod',
      status: 'delivered',
      created_at: daysAgoIso(4, 12),
    },
    {
      order_number: 'DEMO-1006',
      customer_name: 'Sadia Afrin',
      customer_phone: '01844112233',
      division: 'Dhaka',
      district: 'Gazipur',
      upazila: 'Tongi',
      address_detail: 'College Gate, Station Road, Tongi',
      productIdx: 7,
      qty: 2,
      delivery: 120,
      discount: 50,
      payment_method: 'bKash',
      trx_id: 'BKS5M90PQ2',
      sender_phone: '01844112233',
      status: 'delivered',
      created_at: daysAgoIso(6, 17),
    },
    {
      order_number: 'DEMO-1007',
      customer_name: 'Kamrul Hasan',
      customer_phone: '01733998877',
      division: 'Rajshahi',
      district: 'Rajshahi',
      upazila: 'Boalia',
      address_detail: 'Shaheb Bazar Zero Point, Rajshahi',
      productIdx: 5,
      qty: 1,
      delivery: 120,
      discount: 0,
      payment_method: 'cod',
      status: 'delivered',
      created_at: daysAgoIso(10, 14),
    },
    {
      order_number: 'DEMO-1008',
      customer_name: 'Jannatul Ferdous',
      customer_phone: '01922334455',
      division: 'Khulna',
      district: 'Khulna',
      upazila: 'Sonadanga',
      address_detail: 'Sonadanga R/A Phase 2, Road 6',
      productIdx: 6,
      qty: 1,
      delivery: 120,
      discount: 0,
      payment_method: 'cod',
      status: 'cancelled',
      created_at: daysAgoIso(13, 10),
    },
    {
      order_number: 'DEMO-1009',
      customer_name: 'Ashraful Alam',
      customer_phone: '01788112299',
      division: 'Dhaka',
      district: 'Dhaka',
      upazila: 'Banani',
      address_detail: 'Road 11, Block F, Banani, Dhaka',
      productIdx: 1,
      qty: 1,
      delivery: 60,
      discount: 100,
      payment_method: 'bKash',
      trx_id: 'BKS3K41XZ9',
      sender_phone: '01788112299',
      status: 'delivered',
      created_at: daysAgoIso(18, 15),
    },
    {
      order_number: 'DEMO-1010',
      customer_name: 'Mehedi Hasan',
      customer_phone: '01611778899',
      division: 'Rangpur',
      district: 'Rangpur',
      upazila: 'Rangpur Sadar',
      address_detail: 'Jahaj Company More, Rangpur',
      productIdx: 0,
      qty: 1,
      delivery: 120,
      discount: 0,
      payment_method: 'cod',
      status: 'returned',
      created_at: daysAgoIso(22, 18),
    },
  ];

  const runTag = String(Date.now()).slice(-3);
  const createdOrders: OrderRecord[] = [];
  for (let i = 0; i < orderSeeds.length; i++) {
    const seed = orderSeeds[i];
    const prod = p(seed.productIdx);
    const unitPrice = Number(prod.price ?? prod.selling_price ?? 0);
    const subtotal = unitPrice * seed.qty;
    const grandTotal = Math.max(0, subtotal + seed.delivery - seed.discount);
    const orderCode = `DEMO-${runTag}${String(i + 1).padStart(2, '0')}`;
    const deliveryAddress = [
      seed.address_detail,
      seed.upazila,
      seed.district,
      seed.division,
    ]
      .filter(Boolean)
      .join(', ');

    const saved = await createStoreOrder(storeId, {
      order_code: orderCode,
      order_number: orderCode,
      customer_name: seed.customer_name,
      customer_phone: seed.customer_phone,
      division: seed.division,
      district: seed.district,
      upazila: seed.upazila,
      address_detail: seed.address_detail,
      delivery_address: deliveryAddress,
      items: [
        {
          product_id: prod.id,
          title: prod.title,
          thumbnail_url: prod.image_url,
          quantity: seed.qty,
          price: unitPrice,
        },
      ],
      subtotal,
      delivery_charge: seed.delivery,
      discount_amount: seed.discount,
      grand_total: grandTotal,
      total_amount: grandTotal,
      payment_method: seed.payment_method,
      trx_id: seed.trx_id || null,
      sender_phone: seed.sender_phone || null,
      status: seed.status,
      created_at: seed.created_at,
    });
    createdOrders.push(saved);
  }

  const reviewSeeds = [
    {
      product: p(0),
      customer_name: 'Tanvir Ahmed',
      rating: 5,
      comment:
        'Sound quality is super crisp and ANC works great even in Dhaka traffic. Fast 24-hour delivery!',
      seller_reply: 'Thank you so much Tanvir bhai! Enjoy your earbuds and stay with us.',
      seller_reply_date: daysAgoIso(1, 18),
      created_at: daysAgoIso(2, 12),
    },
    {
      product: p(2),
      customer_name: 'Nusrat Jahan',
      rating: 5,
      comment:
        'শাড়িটির রং আর কাজ ছবির থেকেও সুন্দর! গিফট দেয়ার জন্য একদম পারফেক্ট ছিল।',
      seller_reply: null,
      seller_reply_date: null,
      created_at: daysAgoIso(3, 15),
    },
    {
      product: p(4),
      customer_name: 'Farhana Akter',
      rating: 5,
      comment:
        '100% pure Sundarbans honey — thick natural aroma and super secure bubble-wrapped jar.',
      seller_reply: 'Glad you loved the purity apu! Looking forward to serving you again.',
      seller_reply_date: daysAgoIso(5, 11),
      created_at: daysAgoIso(6, 10),
    },
    {
      product: p(5),
      customer_name: 'Kamrul Hasan',
      rating: 4,
      comment:
        'Very comfortable sole and clean stitching. Size 42 fits true to size. Packaging could be slightly sturdier.',
      seller_reply: null,
      seller_reply_date: null,
      created_at: daysAgoIso(9, 19),
    },
    {
      product: p(1),
      customer_name: 'Ashraful Alam',
      rating: 5,
      comment:
        'AMOLED display is super bright outdoors and battery easily lasts 6–7 days on a single charge.',
      seller_reply: null,
      seller_reply_date: null,
      created_at: daysAgoIso(15, 16),
    },
  ];

  const createdReviews: ReviewRecord[] = [];
  for (const seed of reviewSeeds) {
    const saved = await createStoreReview(storeId, {
      product_id: seed.product.id,
      product_title: seed.product.title,
      customer_name: seed.customer_name,
      rating: seed.rating,
      comment: seed.comment,
      seller_reply: seed.seller_reply,
      seller_reply_date: seed.seller_reply_date,
      created_at: seed.created_at,
    });
    createdReviews.push(saved);
  }

  const prev = loadDemoRegistry(storeId);
  saveDemoRegistry(storeId, {
    productIds: Array.from(new Set([...prev.productIds, ...createdProducts.map((x) => x.id)])),
    orderIds: Array.from(new Set([...prev.orderIds, ...createdOrders.map((x) => x.id)])),
    reviewIds: Array.from(new Set([...prev.reviewIds, ...createdReviews.map((x) => x.id)])),
  });

  return {
    products: createdProducts,
    orders: createdOrders,
    reviews: createdReviews,
  };
}

export async function clearStoreDemoData(
  storeId: string,
  currentProducts: ProductRecord[],
  currentOrders: OrderRecord[],
  currentReviews: ReviewRecord[]
): Promise<{
  deletedProductIds: Set<string>;
  deletedOrderIds: Set<string>;
  deletedReviewIds: Set<string>;
}> {
  const reg = loadDemoRegistry(storeId);
  const regProdSet = new Set(reg.productIds);
  const regOrderSet = new Set(reg.orderIds);
  const regReviewSet = new Set(reg.reviewIds);

  const demoProducts = currentProducts.filter(
    (p) => regProdSet.has(p.id) || DEMO_PRODUCT_TITLES.includes(p.title)
  );
  const demoOrders = currentOrders.filter(
    (o) =>
      regOrderSet.has(o.id) ||
      (o.order_code || o.order_number || '').startsWith('DEMO-')
  );
  const demoProductIdsForReviews = new Set(demoProducts.map((p) => p.id));
  const demoReviews = currentReviews.filter(
    (r) =>
      regReviewSet.has(r.id) ||
      (r.product_id && demoProductIdsForReviews.has(r.product_id)) ||
      (r.product_title && DEMO_PRODUCT_TITLES.includes(r.product_title))
  );

  const deletedReviewIds = new Set<string>();
  const deletedOrderIds = new Set<string>();
  const deletedProductIds = new Set<string>();

  for (const r of demoReviews) {
    try {
      await deleteStoreReview(storeId, r.id);
      deletedReviewIds.add(r.id);
    } catch {
      // continue wiping remaining demo items
    }
  }

  for (const o of demoOrders) {
    try {
      await deleteStoreOrder(storeId, o.id);
      deletedOrderIds.add(o.id);
    } catch {
      // continue
    }
  }

  for (const p of demoProducts) {
    try {
      await deleteStoreProduct(storeId, p.id);
      deletedProductIds.add(p.id);
    } catch {
      // continue
    }
  }

  saveDemoRegistry(storeId, { productIds: [], orderIds: [], reviewIds: [] });

  return { deletedProductIds, deletedOrderIds, deletedReviewIds };
}
