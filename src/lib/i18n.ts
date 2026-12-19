import { Language, OrderStatus, PlanTier } from '../types/vexiso';

export const BUSINESS_CATEGORIES = [
  { value: 'Electronics & Gadgets', en: 'Electronics & Gadgets', bn: 'ইলেকট্রনিক্স ও গ্যাজেট' },
  { value: 'Mobile & Accessories', en: 'Mobile & Accessories', bn: 'মোবাইল ও এক্সেসরিজ' },
  { value: 'Computer & Gaming Gear', en: 'Computer & Gaming Gear', bn: 'কম্পিউটার ও গেমিং গিয়ার' },
  { value: 'Fashion & Apparel', en: 'Fashion & Apparel', bn: 'ফ্যাশন ও পোশাক' },
  {
    value: 'Traditional & Ethnic Wear (Saree, Panjabi)',
    en: 'Traditional & Ethnic Wear (Saree, Panjabi)',
    bn: 'ঐতিহ্যবাহী ও এথনিক পোশাক (শাড়ি, পাঞ্জাবি)',
  },
  {
    value: 'Cosmetics, Skincare & Beauty',
    en: 'Cosmetics, Skincare & Beauty',
    bn: 'কসমেটিক্স, স্কিনকেয়ার ও বিউটি',
  },
  { value: 'Watches & Eyewear', en: 'Watches & Eyewear', bn: 'ঘড়ি ও চশমা' },
  { value: 'Jewelry & Ornaments', en: 'Jewelry & Ornaments', bn: 'জুয়েলারি ও গহনা' },
  { value: 'Shoes & Footwear', en: 'Shoes & Footwear', bn: 'জুতা ও ফুটওয়্যার' },
  { value: 'Bags & Luggage', en: 'Bags & Luggage', bn: 'ব্যাগ ও লাগেজ' },
  {
    value: 'Home & Kitchen Appliances',
    en: 'Home & Kitchen Appliances',
    bn: 'হোম ও কিচেন অ্যাপ্লায়েন্স',
  },
  {
    value: 'Furniture & Home Decor',
    en: 'Furniture & Home Decor',
    bn: 'ফার্নিচার ও হোম ডেকোর',
  },
  {
    value: 'Organic Food & Groceries',
    en: 'Organic Food & Groceries',
    bn: 'অর্গানিক ফুড ও গ্রোসারি',
  },
  { value: 'Baby, Kids & Toys', en: 'Baby, Kids & Toys', bn: 'শিশু, কিডস ও খেলনা' },
  { value: 'Sports, Gym & Fitness', en: 'Sports, Gym & Fitness', bn: 'খেলাধুলা, জিম ও ফিটনেস' },
  { value: 'Health & Wellness', en: 'Health & Wellness', bn: 'হেলথ ও ওয়েলনেস' },
  { value: 'Books & Stationery', en: 'Books & Stationery', bn: 'বই ও স্টেশনারি' },
  {
    value: 'Automotive & Bike Accessories',
    en: 'Automotive & Bike Accessories',
    bn: 'অটোমোটিভ ও বাইক এক্সেসরিজ',
  },
  { value: 'Pet Food & Supplies', en: 'Pet Food & Supplies', bn: 'পোষা প্রাণীর খাবার ও সামগ্রী' },
  {
    value: 'Gifts, Crafts & Islamic Items',
    en: 'Gifts, Crafts & Islamic Items',
    bn: 'গিফট, ক্র্যাফট ও ইসলামিক পণ্য',
  },
  {
    value: 'Agro, Plants & Gardening',
    en: 'Agro, Plants & Gardening',
    bn: 'এগ্রো, গাছ ও গার্ডেনিং',
  },
  {
    value: 'General / Multi-Category Store',
    en: 'General / Multi-Category Store',
    bn: 'জেনারেল / মাল্টি-ক্যাটাগরি স্টোর',
  },
] as const;

const LEGACY_CATEGORY_MAP: Record<string, string> = {
  electronics: 'Electronics & Gadgets',
  fashion: 'Fashion & Apparel',
  'home appliances': 'Home & Kitchen Appliances',
  cosmetics: 'Cosmetics, Skincare & Beauty',
  groceries: 'Organic Food & Groceries',
  'watches & accessories': 'Watches & Eyewear',
  'baby & kids': 'Baby, Kids & Toys',
  'sports & fitness': 'Sports, Gym & Fitness',
};

const CANONICAL_SORTED_BY_LEN = [...BUSINESS_CATEGORIES]
  .map((c) => c.value)
  .sort((a, b) => b.length - a.length);

export interface SubCategoryItem {
  value: string;
  en: string;
  bn: string;
}

export const CATEGORY_SUBCATEGORIES: Record<string, SubCategoryItem[]> = {
  'Electronics & Gadgets': [
    { value: 'Earbuds & Headphones', en: 'Earbuds & Headphones', bn: 'ইয়ারবাড ও হেডফোন' },
    { value: 'Smartwatches & Bands', en: 'Smartwatches & Bands', bn: 'স্মার্টওয়াচ ও ব্যান্ড' },
    { value: 'Power Banks', en: 'Power Banks', bn: 'পাওয়ার ব্যাংক' },
    { value: 'Chargers & Cables', en: 'Chargers & Cables', bn: 'চার্জার ও কেবল' },
    { value: 'Bluetooth Speakers', en: 'Bluetooth Speakers', bn: 'ব্লুটুথ স্পিকার' },
    { value: 'Smart Home & Cameras', en: 'Smart Home & Cameras', bn: 'স্মার্ট হোম ও ক্যামেরা' },
    { value: 'Mini Fans & Lights', en: 'Mini Fans & Lights', bn: 'মিনি ফ্যান ও লাইট' },
  ],
  'Mobile & Accessories': [
    { value: 'Smartphones', en: 'Smartphones', bn: 'স্মার্টফোন' },
    { value: 'Phone Covers & Cases', en: 'Phone Covers & Cases', bn: 'ফোন কভার ও কেস' },
    { value: 'Screen Protectors', en: 'Screen Protectors', bn: 'স্ক্রিন প্রোটেক্টর' },
    { value: 'Fast Chargers & Adapters', en: 'Fast Chargers & Adapters', bn: 'ফাস্ট চার্জার ও অ্যাডাপ্টার' },
    { value: 'Phone Holders & Stands', en: 'Phone Holders & Stands', bn: 'ফোন হোল্ডার ও স্ট্যান্ড' },
    { value: 'Memory Cards & OTG', en: 'Memory Cards & OTG', bn: 'মেমোরি কার্ড ও OTG' },
  ],
  'Computer & Gaming Gear': [
    { value: 'Laptops & Desktops', en: 'Laptops & Desktops', bn: 'ল্যাপটপ ও ডেস্কটপ' },
    { value: 'Keyboards & Mice', en: 'Keyboards & Mice', bn: 'কিবোর্ড ও মাউস' },
    { value: 'Gaming Headsets', en: 'Gaming Headsets', bn: 'গেমিং হেডসেট' },
    { value: 'Monitors & Stands', en: 'Monitors & Stands', bn: 'মনিটর ও স্ট্যান্ড' },
    { value: 'Routers & Networking', en: 'Routers & Networking', bn: 'রাউটার ও নেটওয়ার্কিং' },
    { value: 'SSD, RAM & Drives', en: 'SSD, RAM & Drives', bn: 'এসএসডি, র‍্যাম ও ড্রাইভ' },
  ],
  'Fashion & Apparel': [
    { value: 'T-Shirts & Polo Shirts', en: 'T-Shirts & Polo Shirts', bn: 'টি-শার্ট ও পোলো শার্ট' },
    { value: 'Casual & Formal Shirts', en: 'Casual & Formal Shirts', bn: 'ক্যাজুয়াল ও ফরমাল শার্ট' },
    { value: 'Jeans & Trousers', en: 'Jeans & Trousers', bn: 'জিন্স ও ট্রাউজার' },
    { value: 'Women Tops & Kurtis', en: 'Women Tops & Kurtis', bn: 'টপস ও কুর্তি' },
    { value: 'Hoodies & Jackets', en: 'Hoodies & Jackets', bn: 'হুডি ও জ্যাকেট' },
    { value: 'Modest Wear & Abaya', en: 'Modest Wear & Abaya', bn: 'বোরকা, আবায়া ও হিজাব' },
  ],
  'Traditional & Ethnic Wear (Saree, Panjabi)': [
    { value: 'Jamdani & Silk Sarees', en: 'Jamdani & Silk Sarees', bn: 'জামদানি ও সিল্ক শাড়ি' },
    { value: 'Cotton & Tant Sarees', en: 'Cotton & Tant Sarees', bn: 'সুতি ও তাঁত শাড়ি' },
    { value: 'Panjabi & Pajama', en: 'Panjabi & Pajama', bn: 'পাঞ্জাবি ও পায়জামা' },
    { value: 'Three-Piece & Salwar Kameez', en: 'Three-Piece & Salwar Kameez', bn: 'থ্রি-পিস ও সালোয়ার কামিজ' },
    { value: 'Lehenga & Party Wear', en: 'Lehenga & Party Wear', bn: 'লেহেঙ্গা ও পার্টি ড্রেস' },
    { value: 'Lungi & Fatua', en: 'Lungi & Fatua', bn: 'লুঙ্গি ও ফতুয়া' },
  ],
  'Cosmetics, Skincare & Beauty': [
    { value: 'Face Wash & Cleansers', en: 'Face Wash & Cleansers', bn: 'ফেসওয়াশ ও ক্লিনজার' },
    { value: 'Serums & Moisturizers', en: 'Serums & Moisturizers', bn: 'সিরাম ও ময়েশ্চারাইজার' },
    { value: 'Sunscreen & Cream', en: 'Sunscreen & Cream', bn: 'সানস্ক্রিন ও ক্রিম' },
    { value: 'Makeup & Lipsticks', en: 'Makeup & Lipsticks', bn: 'মেকআপ ও লিপস্টিক' },
    { value: 'Hair Oil & Shampoo', en: 'Hair Oil & Shampoo', bn: 'হেয়ার অয়েল ও শ্যাম্পু' },
    { value: 'Perfumes & Body Mist', en: 'Perfumes & Body Mist', bn: 'পারফিউম ও বডি মিস্ট' },
  ],
  'Watches & Eyewear': [
    { value: "Men's Analog & Digital Watches", en: "Men's Analog & Digital Watches", bn: 'ছেলেদের ঘড়ি' },
    { value: "Women's Fashion Watches", en: "Women's Fashion Watches", bn: 'মেয়েদের ঘড়ি' },
    { value: 'Couple Watch Sets', en: 'Couple Watch Sets', bn: 'কাপল ওয়াচ সেট' },
    { value: 'Sunglasses', en: 'Sunglasses', bn: 'সানগ্লাস' },
    { value: 'Blue-Cut & Power Frames', en: 'Blue-Cut & Power Frames', bn: 'ব্লু-কাট ও চশমার ফ্রেম' },
    { value: 'Watch Straps & Boxes', en: 'Watch Straps & Boxes', bn: 'ঘড়ির বেল্ট ও বক্স' },
  ],
  'Jewelry & Ornaments': [
    { value: 'Necklaces & Pendants', en: 'Necklaces & Pendants', bn: 'নেকলেস ও লকেট' },
    { value: 'Earrings & Jhumka', en: 'Earrings & Jhumka', bn: 'কানের দুল ও ঝুমকা' },
    { value: 'Bangles & Bracelets', en: 'Bangles & Bracelets', bn: 'চুড়ি ও ব্রেসলেট' },
    { value: 'Rings & Nose Pins', en: 'Rings & Nose Pins', bn: 'আংটি ও নাকফুল' },
    { value: 'Bridal Jewelry Sets', en: 'Bridal Jewelry Sets', bn: 'ব্রাইডাল জুয়েলারি সেট' },
    { value: 'Payel & Anklets', en: 'Payel & Anklets', bn: 'পায়েল ও নূপুর' },
  ],
  'Shoes & Footwear': [
    { value: 'Sneakers & Running Shoes', en: 'Sneakers & Running Shoes', bn: 'স্নিকার্স ও রানিং সু' },
    { value: 'Formal Leather Shoes', en: 'Formal Leather Shoes', bn: 'ফরমাল লেদার সু' },
    { value: 'Loafers & Casual Shoes', en: 'Loafers & Casual Shoes', bn: 'লোফার ও ক্যাজুয়াল সু' },
    { value: 'Sandals & Slides', en: 'Sandals & Slides', bn: 'স্যান্ডেল ও স্লাইড' },
    { value: 'Women Heels & Flats', en: 'Women Heels & Flats', bn: 'মেয়েদের হিল ও ফ্ল্যাট জুতা' },
    { value: 'Kids Footwear', en: 'Kids Footwear', bn: 'বাচ্চাদের জুতা' },
  ],
  'Bags & Luggage': [
    { value: 'Backpacks & Laptop Bags', en: 'Backpacks & Laptop Bags', bn: 'ব্যাকপ্যাক ও ল্যাপটপ ব্যাগ' },
    { value: 'Handbags & Tote Bags', en: 'Handbags & Tote Bags', bn: 'হ্যান্ডব্যাগ ও টোট ব্যাগ' },
    { value: 'Crossbody & Shoulder Bags', en: 'Crossbody & Shoulder Bags', bn: 'ক্রসবডি ও শোল্ডার ব্যাগ' },
    { value: 'Wallets & Card Holders', en: 'Wallets & Card Holders', bn: 'ওয়ালেট ও মানিব্যাগ' },
    { value: 'Travel Bags & Trolleys', en: 'Travel Bags & Trolleys', bn: 'ট্রাভেল ব্যাগ ও ট্রলি' },
    { value: 'School Bags', en: 'School Bags', bn: 'স্কুল ব্যাগ' },
  ],
  'Home & Kitchen Appliances': [
    { value: 'Blenders & Grinders', en: 'Blenders & Grinders', bn: 'ব্লেন্ডার ও গ্রাইন্ডার' },
    { value: 'Rice Cookers & Induction', en: 'Rice Cookers & Induction', bn: 'রাইস কুকার ও ইনডাকশন' },
    { value: 'Electric Kettles & Flasks', en: 'Electric Kettles & Flasks', bn: 'ইলেকট্রিক কেটলি ও ফ্লাস্ক' },
    { value: 'Cookware & Kitchen Tools', en: 'Cookware & Kitchen Tools', bn: 'কুকওয়্যার ও কিচেন টুলস' },
    { value: 'Irons & Room Heaters', en: 'Irons & Room Heaters', bn: 'আয়রন ও রুম হিটার' },
    { value: 'Water Purifiers & Filters', en: 'Water Purifiers & Filters', bn: 'ওয়াটার ফিল্টার' },
  ],
  'Furniture & Home Decor': [
    { value: 'Bedsheets & Pillow Covers', en: 'Bedsheets & Pillow Covers', bn: 'বিছানার চাদর ও বালিশের কভার' },
    { value: 'Curtains & Carpets', en: 'Curtains & Carpets', bn: 'পর্দা ও কার্পেট' },
    { value: 'Wall Art, Clocks & Mirrors', en: 'Wall Art, Clocks & Mirrors', bn: 'ওয়াল ডেকোর, ঘড়ি ও আয়না' },
    { value: 'Study Tables & Chairs', en: 'Study Tables & Chairs', bn: 'পড়ার টেবিল ও চেয়ার' },
    { value: 'Storage Racks & Organizers', en: 'Storage Racks & Organizers', bn: 'স্টোরেজ র‍্যাক ও অর্গানাইজার' },
    { value: 'Lamps & Decorative Lights', en: 'Lamps & Decorative Lights', bn: 'ল্যাম্প ও ডেকোরেটিভ লাইট' },
  ],
  'Organic Food & Groceries': [
    { value: 'Pure Honey & Ghee', en: 'Pure Honey & Ghee', bn: 'খাঁটি মধু ও ঘি' },
    { value: 'Mustard & Organic Oils', en: 'Mustard & Organic Oils', bn: 'সরিষার তেল ও অর্গানিক তেল' },
    { value: 'Dates, Nuts & Dry Fruits', en: 'Dates, Nuts & Dry Fruits', bn: 'খেজুর, বাদাম ও ড্রাই ফ্রুটস' },
    { value: 'Spices & Homemade Masala', en: 'Spices & Homemade Masala', bn: 'খাঁটি মশলা' },
    { value: 'Tea, Coffee & Gur', en: 'Tea, Coffee & Gur', bn: 'চা, কফি ও খেজুরের গুড়' },
    { value: 'Organic Rice & Pulses', en: 'Organic Rice & Pulses', bn: 'অর্গানিক চাল ও ডাল' },
  ],
  'Baby, Kids & Toys': [
    { value: 'Baby Clothing & Rompers', en: 'Baby Clothing & Rompers', bn: 'বেবি পোশাক ও রম্পার' },
    { value: 'Diapers & Baby Care', en: 'Diapers & Baby Care', bn: 'ডায়াপার ও বেবি কেয়ার' },
    { value: 'Educational & Learning Toys', en: 'Educational & Learning Toys', bn: 'শিক্ষামূলক খেলনা' },
    { value: 'RC Cars & Action Toys', en: 'RC Cars & Action Toys', bn: 'রিমোট কার ও খেলনা' },
    { value: 'Strollers & Baby Gear', en: 'Strollers & Baby Gear', bn: 'বেবি স্ট্রলার ও গিয়ার' },
    { value: 'Feeding Bottles & Accessories', en: 'Feeding Bottles & Accessories', bn: 'ফিডিং বোতল ও সামগ্রী' },
  ],
  'Sports, Gym & Fitness': [
    { value: 'Dumbbells & Home Gym', en: 'Dumbbells & Home Gym', bn: 'ডাম্বেল ও হোম জিম' },
    { value: 'Jerseys & Sportswear', en: 'Jerseys & Sportswear', bn: 'জার্সি ও স্পোর্টসওয়্যার' },
    { value: 'Cricket & Football Gear', en: 'Cricket & Football Gear', bn: 'ক্রিকেট ও ফুটবল সামগ্রী' },
    { value: 'Badminton & Indoor Games', en: 'Badminton & Indoor Games', bn: 'ব্যাডমিন্টন ও ইনডোর গেমস' },
    { value: 'Yoga Mats & Resistance Bands', en: 'Yoga Mats & Resistance Bands', bn: 'ইয়োগা ম্যাট ও ব্যান্ড' },
    { value: 'Water Bottles & Shakers', en: 'Water Bottles & Shakers', bn: 'পানির বোতল ও শেকার' },
  ],
  'Health & Wellness': [
    { value: 'Vitamins & Supplements', en: 'Vitamins & Supplements', bn: 'ভিটামিন ও সাপ্লিমেন্ট' },
    { value: 'BP & Sugar Monitors', en: 'BP & Sugar Monitors', bn: 'প্রেসার ও ডায়াবেটিস মেশিন' },
    { value: 'Herbal & Natural Remedies', en: 'Herbal & Natural Remedies', bn: 'ভেষজ ও প্রাকৃতিক পণ্য' },
    { value: 'Massagers & Pain Relief', en: 'Massagers & Pain Relief', bn: 'ম্যাসাজার ও ব্যথা উপশম' },
    { value: 'Personal Hygiene & Care', en: 'Personal Hygiene & Care', bn: 'পার্সোনাল কেয়ার ও হাইজিন' },
    { value: 'First Aid & Masks', en: 'First Aid & Masks', bn: 'ফার্স্ট এইড ও মাস্ক' },
  ],
  'Books & Stationery': [
    { value: 'Novels & Story Books', en: 'Novels & Story Books', bn: 'উপন্যাস ও গল্পের বই' },
    { value: 'Islamic & Self-Help Books', en: 'Islamic & Self-Help Books', bn: 'ইসলামিক ও আত্ম-উন্নয়ন বই' },
    { value: 'Academic & Exam Guides', en: 'Academic & Exam Guides', bn: 'একাডেমিক ও পরীক্ষার গাইড' },
    { value: 'Notebooks & Diaries', en: 'Notebooks & Diaries', bn: 'খাতা ও ডায়েরি' },
    { value: 'Pens, Art & Drawing Supplies', en: 'Pens, Art & Drawing Supplies', bn: 'কলম ও আর্ট সামগ্রী' },
    { value: 'Office Desk Supplies', en: 'Office Desk Supplies', bn: 'অফিস স্টেশনারি' },
  ],
  'Automotive & Bike Accessories': [
    { value: 'Helmets & Visors', en: 'Helmets & Visors', bn: 'হেলমেট ও ভাইজর' },
    { value: 'Bike Gloves & Riding Gear', en: 'Bike Gloves & Riding Gear', bn: 'রাইডিং গ্লাভস ও গিয়ার' },
    { value: 'Bike Locks & Covers', en: 'Bike Locks & Covers', bn: 'বাইক লক ও কভার' },
    { value: 'LED Headlights & Fog Lights', en: 'LED Headlights & Fog Lights', bn: 'হেডলাইট ও ফগ লাইট' },
    { value: 'Car Interior & Cleaning', en: 'Car Interior & Cleaning', bn: 'কার ইন্টেরিয়র ও ক্লিনিং' },
    { value: 'Engine Oil & Spare Parts', en: 'Engine Oil & Spare Parts', bn: 'ইঞ্জিন অয়েল ও পার্টস' },
  ],
  'Pet Food & Supplies': [
    { value: 'Cat Food & Treats', en: 'Cat Food & Treats', bn: 'বিড়ালের খাবার' },
    { value: 'Dog Food & Treats', en: 'Dog Food & Treats', bn: 'কুকুরের খাবার' },
    { value: 'Cat Litter & Boxes', en: 'Cat Litter & Boxes', bn: 'ক্যাট লিটার ও বক্স' },
    { value: 'Pet Grooming & Shampoo', en: 'Pet Grooming & Shampoo', bn: 'পেট গ্রুমিং ও শ্যাম্পু' },
    { value: 'Bird & Fish Food', en: 'Bird & Fish Food', bn: 'পাখি ও মাছের খাবার' },
    { value: 'Pet Beds, Toys & Collars', en: 'Pet Beds, Toys & Collars', bn: 'বেড, খেলনা ও কলার' },
  ],
  'Gifts, Crafts & Islamic Items': [
    { value: 'Attar & Non-Alcoholic Perfumes', en: 'Attar & Non-Alcoholic Perfumes', bn: 'আতর ও সুগন্ধি' },
    { value: 'Prayer Mats (Jaynamaz) & Tasbih', en: 'Prayer Mats (Jaynamaz) & Tasbih', bn: 'জায়নামাজ ও তসবিহ' },
    { value: 'Tupi & Islamic Caps', en: 'Tupi & Islamic Caps', bn: 'টুপি ও ইসলামিক ক্যাপ' },
    { value: 'Gift Boxes & Combo Packs', en: 'Gift Boxes & Combo Packs', bn: 'গিফট বক্স ও কম্বো প্যাক' },
    { value: 'Handmade & Nakshi Crafts', en: 'Handmade & Nakshi Crafts', bn: 'হস্তশিল্প ও নকশী পণ্য' },
    { value: 'Personalized Mugs & Frames', en: 'Personalized Mugs & Frames', bn: 'কাস্টম মগ ও ফটো ফ্রেম' },
  ],
  'Agro, Plants & Gardening': [
    { value: 'Indoor & Rooftop Plants', en: 'Indoor & Rooftop Plants', bn: 'ইনডোর ও ছাদবাগানের গাছ' },
    { value: 'Flower & Vegetable Seeds', en: 'Flower & Vegetable Seeds', bn: 'ফুল ও সবজির বীজ' },
    { value: 'Planters, Pots & Grow Bags', en: 'Planters, Pots & Grow Bags', bn: 'টব ও গ্রো ব্যাগ' },
    { value: 'Organic Fertilizer & Soil', en: 'Organic Fertilizer & Soil', bn: 'জৈব সার ও মাটি' },
    { value: 'Gardening Tools & Sprayers', en: 'Gardening Tools & Sprayers', bn: 'গার্ডেনিং টুলস ও স্প্রেয়ার' },
    { value: 'Seasonal Fruits & Mangoes', en: 'Seasonal Fruits & Mangoes', bn: 'মৌসুমি ফল ও আম' },
  ],
  'General / Multi-Category Store': [
    { value: 'Daily Essentials', en: 'Daily Essentials', bn: 'নিত্যপ্রয়োজনীয় পণ্য' },
    { value: 'Combo & Value Packs', en: 'Combo & Value Packs', bn: 'কম্বো ও ভ্যালু প্যাক' },
    { value: 'Best Sellers', en: 'Best Sellers', bn: 'বেস্ট সেলার পণ্য' },
    { value: 'New Arrivals', en: 'New Arrivals', bn: 'নতুন পণ্য' },
    { value: 'Gift Ideas', en: 'Gift Ideas', bn: 'গিফট আইটেম' },
    { value: 'General Merchandise', en: 'General Merchandise', bn: 'অন্যান্য পণ্য' },
  ],
};

export interface GroupedSubCategories {
  mainCategory: string;
  mainEn: string;
  mainBn: string;
  subCategories: SubCategoryItem[];
}

export function getSubCategoriesForMainCategories(
  mainCategories: string[]
): GroupedSubCategories[] {
  const effectiveMains =
    mainCategories.length > 0 ? mainCategories : ['General / Multi-Category Store'];

  const groups: GroupedSubCategories[] = [];
  const seen = new Set<string>();

  for (const main of effectiveMains) {
    const meta = BUSINESS_CATEGORIES.find(
      (c) => c.value.toLowerCase() === main.trim().toLowerCase()
    );
    const key = meta?.value ?? main;
    if (seen.has(key)) continue;
    seen.add(key);

    const builtinSubs = CATEGORY_SUBCATEGORIES[key];
    const subs: SubCategoryItem[] = builtinSubs
      ? builtinSubs
      : [{ value: key, en: key, bn: key }];
    groups.push({
      mainCategory: key,
      mainEn: meta?.en ?? key,
      mainBn: meta?.bn ?? key,
      subCategories: subs,
    });
  }

  return groups;
}

export function serializeStoreCategories(selected: string[]): string {
  const unique: string[] = [];
  for (const raw of selected) {
    const clean = raw.trim();
    if (clean && !unique.some((u) => u.toLowerCase() === clean.toLowerCase())) {
      unique.push(clean);
    }
  }
  return unique.join(', ');
}

/**
 * Safely parses `stores.category` comma-separated string back into selected categories (unlimited),
 * even when individual category names contain internal commas (e.g. "Cosmetics, Skincare & Beauty").
 */
export function parseStoreCategories(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return [];

  let remaining = raw.trim();
  const matched: Array<{ value: string; index: number }> = [];

  for (const canonical of CANONICAL_SORTED_BY_LEN) {
    const idx = remaining.toLowerCase().indexOf(canonical.toLowerCase());
    if (idx !== -1) {
      matched.push({ value: canonical, index: raw.toLowerCase().indexOf(canonical.toLowerCase()) });
      // Replace matched span with spaces so shorter names don't double-match
      remaining =
        remaining.slice(0, idx) +
        ' '.repeat(canonical.length) +
        remaining.slice(idx + canonical.length);
    }
  }

  // Handle any legacy/custom comma-separated values left over
  const leftovers = remaining
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of leftovers) {
    const mapped = LEGACY_CATEGORY_MAP[part.toLowerCase()] ?? part;
    if (!matched.some((m) => m.value.toLowerCase() === mapped.toLowerCase())) {
      matched.push({
        value: mapped,
        index: raw.toLowerCase().indexOf(part.toLowerCase()),
      });
    }
  }

  return matched.sort((a, b) => a.index - b.index).map((m) => m.value);
}

export function getCategoryLabel(value: string, lang: Language): string {
  const clean = value.trim().toLowerCase();
  const foundMain = BUSINESS_CATEGORIES.find((c) => c.value.toLowerCase() === clean);
  if (foundMain) return lang === 'bn' ? foundMain.bn : foundMain.en;

  for (const list of Object.values(CATEGORY_SUBCATEGORIES)) {
    const foundSub = list.find((s) => s.value.toLowerCase() === clean);
    if (foundSub) return lang === 'bn' ? foundSub.bn : foundSub.en;
  }

  return value;
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { en: string; bn: string; colorClass: string; dotColor: string }
> = {
  pending_12h: {
    en: 'Pending (12h)',
    bn: 'পেন্ডিং (১২ ঘন্টা)',
    colorClass: 'text-amber-700 bg-amber-50 border-amber-200',
    dotColor: 'bg-amber-600',
  },
  confirmed: {
    en: 'Confirmed',
    bn: 'কনফার্মড',
    colorClass: 'text-sky-700 bg-sky-50 border-sky-200',
    dotColor: 'bg-sky-600',
  },
  packed: {
    en: 'Packed',
    bn: 'প্যাক করা হয়েছে',
    colorClass: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    dotColor: 'bg-indigo-600',
  },
  shipped: {
    en: 'Shipped',
    bn: 'কুরিয়ারে পাঠানো হয়েছে',
    colorClass: 'text-teal-700 bg-teal-50 border-teal-200',
    dotColor: 'bg-teal-600',
  },
  delivered: {
    en: 'Delivered',
    bn: 'ডেলিভারি সম্পন্ন',
    colorClass: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    dotColor: 'bg-emerald-600',
  },
  return_requested: {
    en: 'Return Requested',
    bn: 'রিটার্ন/রিফান্ড আবেদন',
    colorClass: 'text-amber-800 bg-amber-50 border-amber-200',
    dotColor: 'bg-amber-500',
  },
  cancelled: {
    en: 'Cancelled',
    bn: 'বাতিল',
    colorClass: 'text-rose-700 bg-rose-50 border-rose-200',
    dotColor: 'bg-rose-600',
  },
  returned: {
    en: 'Returned',
    bn: 'রিটার্ন হয়েছে',
    colorClass: 'text-slate-700 bg-slate-100 border-slate-200',
    dotColor: 'bg-slate-500',
  },
  refunded: {
    en: 'Refunded',
    bn: 'রিফান্ড সম্পন্ন',
    colorClass: 'text-teal-700 bg-teal-50 border-teal-200',
    dotColor: 'bg-teal-600',
  },
};

export const PLAN_META: Record<PlanTier, { en: string; bn: string; style: string }> = {
  starter: {
    en: 'Starter',
    bn: 'স্টার্টার',
    style: 'text-slate-700 bg-slate-100 border-slate-200',
  },
  business: {
    en: 'Business',
    bn: 'বিজনেস',
    style: 'text-teal-800 bg-teal-50 border-teal-200',
  },
  pro: {
    en: 'Pro',
    bn: 'প্রো',
    style: 'text-slate-900 bg-amber-50 border-amber-300',
  },
  vip_free: {
    en: 'VIP Free',
    bn: 'ভিআইপি ফ্রি',
    style: 'text-emerald-800 bg-emerald-50 border-emerald-200',
  },
};

export function formatTaka(amount: number | null | undefined, lang: Language = 'en'): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const formatted = new Intl.NumberFormat(lang === 'bn' ? 'bn-BD' : 'en-BD', {
    maximumFractionDigits: 0,
  }).format(Math.round(safe));
  return `৳${formatted}`;
}

export function formatDateTime(iso: string | null | undefined, lang: Language = 'en'): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function getPending12hRemaining(
  createdAt: string,
  lang: Language,
  nowMs: number = Date.now()
): {
  label: string;
  compactLabel: string;
  isUrgent: boolean;
  isExpired: boolean;
} {
  const createdMs = new Date(createdAt).getTime();
  const deadlineMs = createdMs + 12 * 60 * 60 * 1000;
  const diffMs = deadlineMs - nowMs;

  if (!Number.isFinite(createdMs) || diffMs <= 0) {
    return {
      label:
        lang === 'bn'
          ? '১২ ঘণ্টা পূর্ণ — অটো-কনফার্ম হচ্ছে...'
          : '12h complete — auto-confirming...',
      compactLabel: lang === 'bn' ? 'অটো-কনফার্ম হচ্ছে' : 'Auto-confirming',
      isUrgent: true,
      isExpired: true,
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const hStr = pad2(hours);
  const mStr = pad2(mins);
  const sStr = pad2(secs);

  return {
    label:
      lang === 'bn'
        ? `অটো-কনফার্ম হতে ${hStr}ঘ ${mStr}মি ${sStr}সে বাকি`
        : `${hStr}h ${mStr}m ${sStr}s left to auto-confirm`,
    compactLabel: `${hStr}h ${mStr}m ${sStr}s`,
    isUrgent: hours < 3,
    isExpired: false,
  };
}

export function buildStoreUrl(subdomain: string, customDomain?: string | null): string {
  if (customDomain && customDomain.trim()) {
    const clean = customDomain.trim().replace(/^https?:\/\//i, '');
    return `https://${clean}`;
  }
  const cleanSub = subdomain.trim().replace(/^https?:\/\//i, '');
  if (cleanSub.includes('.')) {
    return `https://${cleanSub}`;
  }
  return `https://${cleanSub}.vexiso.com`;
}

export const COPY = {
  en: {
    brand: 'Vexiso',
    sellerPanel: 'Seller Admin',
    nav: {
      dashboard: 'Dashboard',
      products: 'Products',
      orders: 'Orders',
      reviews: 'Reviews',
      design: 'Store Design',
      payments: 'Payments',
      more: 'More',
      signOut: 'Sign Out',
    },
    header: {
      viewStore: 'View My Store',
      viewStoreSub: 'আমার দোকান দেখুন',
      notifications: 'Notifications',
      noNotifications: 'No new alerts yet.',
      markRead: 'Mark read',
    },
    auth: {
      heading: 'Manage your Bangladeshi online store in one place',
      subheading:
        'Connect orders, inventory, bKash/Nagad payments, and your live storefront with zero technical overhead.',
      loginTab: 'Sign In',
      signupTab: 'Create Seller Account',
      email: 'Email Address',
      password: 'Password',
      confirmPassword: 'Confirm Password',
      loginBtn: 'Sign In to Vexiso',
      signupBtn: 'Create Seller Account',
      passwordMismatch: 'Passwords do not match.',
      passwordTooShort: 'Password must be at least 6 characters.',
      signupSuccess:
        'Account created. Check your inbox if email verification is enabled, or sign in now.',
      keyNoticeTitle: 'Supabase Connection Ready',
      keyNoticeBody:
        'Connected to smraebfwyjbptihvnnum.supabase.co. Paste your publishable anon key into src/lib/supabase.ts to authenticate live accounts.',
    },
    onboarding: {
      title: 'Launch your Vexiso store',
      subtitle: 'Set up your storefront details to start your 7-day free Starter trial.',
      storeName: 'Store Name',
      storeNamePlaceholder: 'e.g., Dhaka Gadget House',
      subdomain: 'Store Subdomain',
      subdomainPlaceholder: 'myshop',
      subdomainSuffix: '.vexiso.com',
      category: 'Business Category',
      termsLabel:
        'I confirm that I am 100% responsible for product authenticity, quality, warranty, and timely customer delivery for all orders placed on my Vexiso store.',
      termsRequired: 'You must accept the Seller Responsibility Terms to continue.',
      createBtn: 'Create My Store (7-Day Free Trial)',
      creating: 'Setting up your store...',
    },
    dashboard: {
      title: 'Dashboard Overview',
      subtitle: 'Live metrics synced with your store',
      todaysOrders: "Today's Orders",
      pending12h: 'Pending (12h)',
      totalRevenue: 'Total Revenue',
      totalProducts: 'Total Products',
      currentPlan: 'Current Plan',
      trialActive: '7-day free trial',
      pushTitle: 'Browser Push Alerts for New Orders',
      pushDesc:
        'Receive instant sound chimes and desktop/mobile notification banners whenever a customer places an order.',
      pushEnabled: 'Alerts Active',
      pushEnableBtn: 'Enable Browser Push Alerts',
      pushDisableBtn: 'Disable Alerts',
      pushTestBtn: 'Send Test Alert',
      pushUnsupported: 'Browser notifications are not supported on this device.',
      pushDenied:
        'Notification permission is blocked in your browser settings. Please allow notifications for this site.',
      recentOrders: 'Recent Orders',
      viewAllOrders: 'View all orders',
      noOrdersYet: 'No orders received yet',
      noOrdersHint: 'Share your store link with customers on Facebook or WhatsApp to start receiving orders.',
      quickActions: 'Quick Store Setup',
      addFirstProduct: 'Add New Product',
      configurePayments: 'Configure Payments',
      customizeTheme: 'Customize Storefront',
    },
    products: {
      title: 'Products',
      subtitle: 'Add and manage products for your online store',
      addProduct: 'Add Product',
      editProduct: 'Edit Product',
      searchPlaceholder: 'Search products by name or sub-category...',
      emptyTitle: 'No products in your store yet',
      emptyDesc: 'Add your first product — photos are compressed automatically for fast loading.',
      photoLabel: 'Product Photos (Auto-Compressed)',
      uploadPhoto: 'Upload Photos',
      compressing: 'Optimizing...',
      compressedStats: 'Optimized WebP',
      titleLabel: 'Product Name',
      categoryLabel: 'Sub-Category',
      sellingPrice: 'Selling Price (৳)',
      originalPrice: 'Regular / Previous Price (৳)',
      stockLabel: 'Stock Available',
      fbVideoLabel: 'Facebook or YouTube Video Link (Optional)',
      flashSaleLabel: 'Show in Flash Sale',
      flashSaleHint: 'Highlight this item in the Flash Sale section on your storefront.',
      variantsTitle: 'Colors & Sizes',
      colorsLabel: 'Colors (e.g. Black, White, Navy)',
      sizesLabel: 'Sizes (e.g. M, L, XL)',
      specsTitle: 'Extra Product Details (Optional)',
      addSpec: 'Add Detail Row',
      specKey: 'Detail Name (e.g. Battery)',
      specVal: 'Detail Value (e.g. 5000 mAh)',
      secretAiTitle: 'My Cost & Minimum Price (Private)',
      secretAiNote:
        'Only visible to you — never shown to buyers. Used to calculate your profit automatically.',
      buyingPrice: 'My Cost Price (৳)',
      minPrice: 'Lowest Price I Can Accept (৳)',
      saveProduct: 'Publish Product',
      updateProduct: 'Save Changes',
      cancel: 'Cancel',
      deleteConfirm: 'Delete this product permanently?',
      inStock: 'in stock',
      outOfStock: 'Out of stock',
      flashSaleTag: 'Flash Sale',
    },
    orders: {
      title: 'Orders',
      subtitle: 'Verify 12-hour pending orders, TrxID payments, and dispatch status',
      all: 'All',
      searchPlaceholder: 'Search customer, phone, order ID, or TrxID...',
      emptyTitle: 'No orders match this filter',
      emptyDesc: 'Orders placed on your storefront will appear here in real time.',
      deliveryAddress: 'Delivery Address',
      paymentInfo: 'Payment',
      cod: 'Cash on Delivery (COD)',
      advance: 'Advance Payment',
      trxId: 'TrxID',
      senderPhone: 'Sender',
      updateStatus: 'Order Status',
      itemsCount: 'items',
      total: 'Total',
    },
    reviews: {
      title: 'Customer Reviews',
      subtitle: 'Build buyer trust by replying directly to customer feedback',
      emptyTitle: 'No customer reviews yet',
      emptyDesc: 'Verified reviews from delivered orders will appear here.',
      yourReply: 'Seller Reply',
      writeReply: 'Write a reply',
      editReply: 'Edit reply',
      replyPlaceholder: 'Thank the customer or address their feedback professionally...',
      saveReply: 'Save Reply',
      repliedOn: 'Replied',
    },
    design: {
      title: 'Store Design & Branding',
      subtitle: 'Customize your white-label storefront identity, colors, and theme',
      storeName: 'Store Name',
      logoLabel: 'Store Logo (Auto WebP)',
      bannerLabel: 'Hero Banner Image (Auto WebP)',
      uploadLogo: 'Upload Logo',
      uploadBanner: 'Upload Banner',
      brandColor: 'Primary Brand Color',
      customDomain: 'Custom Domain',
      customDomainPlaceholder: 'shop.yourbrand.com',
      upgradeBadge: 'Business / Pro Plan',
      domainLockedHint:
        'Upgrade from Starter to Business or Pro to connect your own .com or .com.bd domain.',
      themeTitle: 'Storefront Theme',
      activeTheme: 'Active',
      selectTheme: 'Select Theme',
      upgradeRequired: 'Business / Pro Upgrade',
      saveDesign: 'Save Store Design',
      savedSuccess: 'Store design updated successfully.',
    },
    payments: {
      title: 'Payment Settings',
      subtitle: 'Configure Cash on Delivery and verified Advance Payment rules',
      codTitle: 'Cash on Delivery (COD)',
      codDesc: 'Customers pay in cash upon delivery. Enabled by default for Bangladeshi buyers.',
      advanceTitle: 'Advance Payment',
      advanceDesc: 'Collect full or partial advance via bKash, Nagad, or an automated gateway.',
      lockBannerTitle: 'Strict Validation Lock Active',
      lockBannerBody:
        'Advance Payment cannot be enabled until valid credentials or an 11-digit BD mobile number are filled for the selected mode below.',
      mode1Title: 'Manual bKash / Nagad (TrxID)',
      mode1Desc: 'Customers send money and enter their TrxID + sender number at checkout.',
      mode2Title: 'Personal Auto-Verify (UddoktaPay / SMS App)',
      mode2Desc: 'Automatically match incoming MFS SMS payments via API & Webhook.',
      mode3Title: 'Official Gateway (SSLCommerz / aamarPay / bKash API)',
      mode3Desc: 'Instant card, MFS, and bank checkout with official merchant credentials.',
      bkashNumber: 'bKash Number (11 digits)',
      nagadNumber: 'Nagad Number (11 digits)',
      accountType: 'Account Type',
      instructions: 'Checkout Instructions (Optional)',
      provider: 'Provider',
      apiKey: 'API Key',
      webhookUrl: 'Webhook URL',
      gatewayStoreId: 'Merchant Store ID',
      discountTitle: 'Advance Payment Discount Control',
      discountDesc: 'Incentivize advance payments with an optional automatic checkout discount.',
      discountNone: 'None (0)',
      discountFixed: 'Fixed Amount (৳)',
      discountPercent: 'Percentage (%)',
      discountValue: 'Discount Value',
      savePayments: 'Save Payment Settings',
      savedSuccess: 'Payment configuration saved to your store.',
    },
    preview: {
      title: 'Live Storefront Preview',
      mobile: 'Mobile',
      desktop: 'Desktop',
      openLive: 'Open Live Store',
      close: 'Close',
      searchProducts: 'Search in store...',
      shopNow: 'Shop Now',
      allProducts: 'Featured Products',
      emptyStore: 'Add products in your Seller Admin to see them live here.',
      codAvailable: 'Cash on Delivery Available',
      advanceDiscountPrefix: 'Extra',
      advanceDiscountSuffix: 'off on Advance Payment',
    },
  },
  bn: {
    brand: 'Vexiso',
    sellerPanel: 'সেলার অ্যাডমিন',
    nav: {
      dashboard: 'ড্যাশবোর্ড',
      products: 'পণ্যসমূহ',
      orders: 'অর্ডারসমূহ',
      reviews: 'রিভিউ',
      design: 'দোকান ডিজাইন',
      payments: 'পেমেন্ট সেটিংস',
      more: 'আরও',
      signOut: 'লগ আউট',
    },
    header: {
      viewStore: 'আমার দোকান দেখুন',
      viewStoreSub: 'View My Store',
      notifications: 'নোটিফিকেশন',
      noNotifications: 'কোনো নতুন নোটিফিকেশন নেই।',
      markRead: 'পড়া হয়েছে',
    },
    auth: {
      heading: 'একই প্ল্যাটফর্মে আপনার অনলাইন দোকান পরিচালনা করুন',
      subheading:
        'অর্ডার, প্রোডাক্ট, বিকাশ/নগদ পেমেন্ট এবং লাইভ স্টোরফ্রন্ট সহজেই কন্ট্রোল করুন কোনো ঝামেলা ছাড়াই।',
      loginTab: 'লগ ইন',
      signupTab: 'নতুন সেলার অ্যাকাউন্ট',
      email: 'ইমেইল অ্যাড্রেস',
      password: 'পাসওয়ার্ড',
      confirmPassword: 'পাসওয়ার্ড নিশ্চিত করুন',
      loginBtn: 'Vexiso-তে লগ ইন করুন',
      signupBtn: 'সেলার অ্যাকাউন্ট তৈরি করুন',
      passwordMismatch: 'পাসওয়ার্ড দুটি মেলেনি।',
      passwordTooShort: 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
      signupSuccess:
        'অ্যাকাউন্ট তৈরি হয়েছে। ইমেইল ভেরিফিকেশন চালু থাকলে ইনবক্স চেক করুন অথবা এখনই লগ ইন করুন।',
      keyNoticeTitle: 'Supabase কানেকশন প্রস্তুত',
      keyNoticeBody:
        'smraebfwyjbptihvnnum.supabase.co এর সাথে যুক্ত। লাইভ লগইনের জন্য src/lib/supabase.ts ফাইলে আপনার Publishable Key পেস্ট করুন।',
    },
    onboarding: {
      title: 'আপনার Vexiso দোকান চালু করুন',
      subtitle: '৭ দিনের ফ্রি স্টার্টার ট্রায়াল শুরু করতে দোকানের তথ্য দিন।',
      storeName: 'দোকানের নাম',
      storeNamePlaceholder: 'যেমন: ঢাকা গ্যাজেট হাউস',
      subdomain: 'দোকানের সাবডোমেইন',
      subdomainPlaceholder: 'myshop',
      subdomainSuffix: '.vexiso.com',
      category: 'ব্যবসার ক্যাটাগরি',
      termsLabel:
        'আমি নিশ্চিত করছি যে আমার Vexiso দোকানে আসা সকল অর্ডারের পণ্যের মান, আসল পণ্য এবং সময়মতো ডেলিভারির ১০০% দায়িত্ব আমার।',
      termsRequired: 'এগিয়ে যেতে সেলারের দায়বদ্ধতার শর্তাবলী মেনে নিতে হবে।',
      createBtn: 'আমার দোকান তৈরি করুন (৭ দিন ফ্রি ট্রায়াল)',
      creating: 'আপনার দোকান তৈরি হচ্ছে...',
    },
    dashboard: {
      title: 'ড্যাশবোর্ড ওভারভিউ',
      subtitle: 'আপনার দোকানের লাইভ হিসাব-নিকাশ',
      todaysOrders: 'আজকের অর্ডার',
      pending12h: 'পেন্ডিং (১২ ঘন্টা)',
      totalRevenue: 'মোট আয়',
      totalProducts: 'মোট পণ্য',
      currentPlan: 'বর্তমান প্ল্যান',
      trialActive: '৭ দিনের ফ্রি ট্রায়াল',
      pushTitle: 'নতুন অর্ডারের ব্রাউজার পুশ অ্যালার্ট',
      pushDesc:
        'কাস্টমার অর্ডার করলেই সাথে সাথে আপনার ফোন বা কম্পিউটারে সাউন্ড ও নোটিফিকেশন ব্যানার পান।',
      pushEnabled: 'অ্যালার্ট চালু আছে',
      pushEnableBtn: 'ব্রাউজার পুশ অ্যালার্ট চালু করুন',
      pushDisableBtn: 'অ্যালার্ট বন্ধ করুন',
      pushTestBtn: 'টেস্ট অ্যালার্ট পাঠান',
      pushUnsupported: 'এই ব্রাউজারে নোটিফিকেশন সাপোর্ট করে না।',
      pushDenied:
        'ব্রাউজার সেটিংস থেকে নোটিফিকেশন ব্লক করা আছে। অনুগ্রহ করে এই সাইটের জন্য অনুমতি দিন।',
      recentOrders: 'সাম্প্রতিক অর্ডার',
      viewAllOrders: 'সব অর্ডার দেখুন',
      noOrdersYet: 'এখনো কোনো অর্ডার আসেনি',
      noOrdersHint: 'অর্ডার পেতে আপনার দোকানের লিংক ফেসবুক বা হোয়াটসঅ্যাপে শেয়ার করুন।',
      quickActions: 'দ্রুত সেটআপ',
      addFirstProduct: 'নতুন পণ্য যোগ করুন',
      configurePayments: 'পেমেন্ট সেটআপ',
      customizeTheme: 'দোকান ডিজাইন করুন',
    },
    products: {
      title: 'পণ্য তালিকা',
      subtitle: 'আপনার অনলাইন দোকানের পণ্য সহজেই যোগ ও পরিচালনা করুন',
      addProduct: 'পণ্য যোগ করুন',
      editProduct: 'পণ্য এডিট করুন',
      searchPlaceholder: 'পণ্যের নাম বা সাব-ক্যাটাগরি দিয়ে খুঁজুন...',
      emptyTitle: 'এখনো কোনো পণ্য যোগ করা হয়নি',
      emptyDesc: 'আপনার প্রথম পণ্য যোগ করুন — ছবিগুলো দ্রুত লোডের জন্য অটো অপ্টিমাইজ হবে।',
      photoLabel: 'পণ্যের ছবি (অটো অপ্টিমাইজড)',
      uploadPhoto: 'ছবি আপলোড করুন',
      compressing: 'অপ্টিমাইজ হচ্ছে...',
      compressedStats: 'অপ্টিমাইজড WebP',
      titleLabel: 'পণ্যের নাম',
      categoryLabel: 'সাব-ক্যাটাগরি',
      sellingPrice: 'বিক্রয় মূল্য (৳)',
      originalPrice: 'আগের / রেগুলার দাম (৳)',
      stockLabel: 'স্টক সংখ্যা',
      fbVideoLabel: 'ফেসবুক বা ইউটিউব ভিডিও লিংক (ঐচ্ছিক)',
      flashSaleLabel: 'ফ্ল্যাশ সেলে দেখান',
      flashSaleHint: 'দোকানের সামনে ফ্ল্যাশ সেল সেকশনে এই পণ্যটি হাইলাইট হবে।',
      variantsTitle: 'রং ও সাইজ',
      colorsLabel: 'রং (যেমন: কালো, সাদা, নেভি)',
      sizesLabel: 'সাইজ (যেমন: M, L, XL)',
      specsTitle: 'পণ্যের অতিরিক্ত তথ্য (ঐচ্ছিক)',
      addSpec: 'তথ্য যোগ করুন',
      specKey: 'তথ্যের নাম (যেমন: ব্যাটারি)',
      specVal: 'বিবরণ (যেমন: ৫০০০ mAh)',
      secretAiTitle: 'আমার কেনা ও সর্বনিম্ন দাম (গোপন)',
      secretAiNote:
        'এটি শুধুমাত্র আপনি দেখতে পারবেন — কাস্টমারদের দেখানো হবে না। আপনার লাভ হিসাব করতে এটি কাজে লাগে।',
      buyingPrice: 'আমার কেনা দাম (৳)',
      minPrice: 'সর্বনিম্ন যে দামে বিক্রি করতে পারি (৳)',
      saveProduct: 'পণ্য পাবলিশ করুন',
      updateProduct: 'পরিবর্তন সেভ করুন',
      cancel: 'বাতিল',
      deleteConfirm: 'আপনি কি এই পণ্যটি স্থায়ীভাবে মুছে ফেলতে চান?',
      inStock: 'স্টকে আছে',
      outOfStock: 'স্টক শেষ',
      flashSaleTag: 'ফ্ল্যাশ সেল',
    },
    orders: {
      title: 'অর্ডার ম্যানেজমেন্ট',
      subtitle: '১২-ঘন্টার পেন্ডিং অর্ডার, TrxID যাচাই এবং ডেলিভারি স্ট্যাটাস আপডেট করুন',
      all: 'সবগুলো',
      searchPlaceholder: 'কাস্টমার, ফোন, অর্ডার আইডি বা TrxID খুঁজুন...',
      emptyTitle: 'এই ফিল্টারে কোনো অর্ডার নেই',
      emptyDesc: 'আপনার দোকানে আসা অর্ডারগুলো এখানে রিয়েল-টাইমে দেখা যাবে।',
      deliveryAddress: 'ডেলিভারি ঠিকানা',
      paymentInfo: 'পেমেন্ট তথ্য',
      cod: 'ক্যাশ অন ডেলিভারি (COD)',
      advance: 'অ্যাডভান্স পেমেন্ট',
      trxId: 'TrxID',
      senderPhone: 'প্রেরক নম্বর',
      updateStatus: 'অর্ডার স্ট্যাটাস',
      itemsCount: 'টি পণ্য',
      total: 'মোট',
    },
    reviews: {
      title: 'কাস্টমার রিভিউ',
      subtitle: 'কাস্টমারদের মতামতের উত্তর দিয়ে দোকানের বিশ্বাসযোগ্যতা বাড়ান',
      emptyTitle: 'এখনো কোনো রিভিউ আসেনি',
      emptyDesc: 'ডেলিভারি সম্পন্ন অর্ডারের রিভিউগুলো এখানে দেখা যাবে।',
      yourReply: 'সেলারের উত্তর',
      writeReply: 'উত্তর লিখুন',
      editReply: 'উত্তর এডিট করুন',
      replyPlaceholder: 'কাস্টমারকে ধন্যবাদ জানান অথবা মতামতের উত্তর লিখুন...',
      saveReply: 'উত্তর সেভ করুন',
      repliedOn: 'উত্তর দেওয়া হয়েছে',
    },
    design: {
      title: 'দোকান ডিজাইন ও ব্র্যান্ডিং',
      subtitle: 'আপনার হোয়াইট-লেবেল দোকানের লোগো, ব্যানার, কালার ও থিম কাস্টমাইজ করুন',
      storeName: 'দোকানের নাম',
      logoLabel: 'দোকানের লোগো (অটো WebP)',
      bannerLabel: 'হিরো ব্যানার ছবি (অটো WebP)',
      uploadLogo: 'লোগো আপলোড',
      uploadBanner: 'ব্যানার আপলোড',
      brandColor: 'প্রাইমারি ব্র্যান্ড কালার',
      customDomain: 'কাস্টম ডোমেইন',
      customDomainPlaceholder: 'shop.yourbrand.com',
      upgradeBadge: 'বিজনেস / প্রো প্ল্যান',
      domainLockedHint:
        'নিজস্ব .com বা .com.bd ডোমেইন যুক্ত করতে স্টার্টার থেকে বিজনেস বা প্রো প্ল্যানে আপগ্রেড করুন।',
      themeTitle: 'স্টোরফ্রন্ট থিম',
      activeTheme: 'চালু আছে',
      selectTheme: 'থিম বাছাই করুন',
      upgradeRequired: 'বিজনেস / প্রো আপগ্রেড',
      saveDesign: 'ডিজাইন সেভ করুন',
      savedSuccess: 'দোকানের ডিজাইন সফলভাবে আপডেট হয়েছে।',
    },
    payments: {
      title: 'পেমেন্ট সেটিংস',
      subtitle: 'ক্যাশ অন ডেলিভারি এবং যাচাইকৃত অ্যাডভান্স পেমেন্ট নিয়ন্ত্রণ করুন',
      codTitle: 'ক্যাশ অন ডেলিভারি (COD)',
      codDesc: 'কাস্টমার পণ্য হাতে পেয়ে টাকা পরিশোধ করবেন। ডিফল্টভাবে চালু থাকে।',
      advanceTitle: 'অ্যাডভান্স পেমেন্ট',
      advanceDesc: 'বিকাশ, নগদ অথবা অটোমেটেড গেটওয়ের মাধ্যমে অগ্রিম পেমেন্ট গ্রহণ করুন।',
      lockBannerTitle: 'কঠোর ভ্যালিডেশন লক চালু',
      lockBannerBody:
        'নির্বাচিত মোডের সঠিক নম্বর বা API তথ্য পূরণ না করা পর্যন্ত অ্যাডভান্স পেমেন্ট চালু করা যাবে না।',
      mode1Title: 'ম্যানুয়াল বিকাশ / নগদ (TrxID)',
      mode1Desc: 'কাস্টমার টাকা পাঠিয়ে চেকআউটে TrxID ও প্রেরকের নম্বর দেবেন।',
      mode2Title: 'পার্সোনাল অটো-ভেরিফাই (UddoktaPay / SMS App)',
      mode2Desc: 'API ও Webhook দিয়ে অটোমেটিক MFS পেমেন্ট যাচাই করুন।',
      mode3Title: 'অফিশিয়াল গেটওয়ে (SSLCommerz / aamarPay / bKash API)',
      mode3Desc: 'অফিশিয়াল মার্চেন্ট অ্যাকাউন্ট দিয়ে কার্ড ও মোবাইল ব্যাংকিং পেমেন্ট।',
      bkashNumber: 'বিকাশ নম্বর (১১ সংখ্যা)',
      nagadNumber: 'নগদ নম্বর (১১ সংখ্যা)',
      accountType: 'অ্যাকাউন্টের ধরন',
      instructions: 'চেকআউট নির্দেশনা (ঐচ্ছিক)',
      provider: 'প্রোভাইডার',
      apiKey: 'API Key',
      webhookUrl: 'Webhook URL',
      gatewayStoreId: 'মার্চেন্ট Store ID',
      discountTitle: 'অ্যাডভান্স পেমেন্ট ডিসকাউন্ট কন্ট্রোল',
      discountDesc: 'অগ্রিম পেমেন্টে উৎসাহিত করতে অটোমেটিক ডিসকাউন্ট সেট করুন।',
      discountNone: 'নেই (০)',
      discountFixed: 'নির্দিষ্ট টাকা (৳)',
      discountPercent: 'শতাংশ (%)',
      discountValue: 'ডিসকাউন্ট পরিমাণ',
      savePayments: 'পেমেন্ট সেটিংস সেভ করুন',
      savedSuccess: 'পেমেন্ট কনফিগারেশন সফলভাবে সেভ হয়েছে।',
    },
    preview: {
      title: 'লাইভ স্টোরফ্রন্ট প্রিভিউ',
      mobile: 'মোবাইল',
      desktop: 'ডেস্কটপ',
      openLive: 'লাইভ দোকান খুলুন',
      close: 'বন্ধ করুন',
      searchProducts: 'দোকানে পণ্য খুঁজুন...',
      shopNow: 'এখনই কিনুন',
      allProducts: 'দোকানের পণ্যসমূহ',
      emptyStore: 'এখানে দেখতে সেলার অ্যাডমিন থেকে পণ্য যোগ করুন।',
      codAvailable: 'ক্যাশ অন ডেলিভারি সুবিধা আছে',
      advanceDiscountPrefix: 'অ্যাডভান্স পেমেন্টে অতিরিক্ত',
      advanceDiscountSuffix: 'ছাড়',
    },
  },
} as const;
