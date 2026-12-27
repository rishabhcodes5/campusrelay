import type { CategoryId, ImageKey } from '../types/marketplace';

export const GENERATED_IMAGES: Partial<Record<ImageKey, string>> = {
  hero_campus: '/src/assets/images/hero_campus_market_1798054785188.jpg',
  clothing_crewneck: '/src/assets/images/product_clothing_crewneck_1798054785273.jpg',
  electronics_audio: '/src/assets/images/product_electronics_audio_1798054787712.jpg',
  stationery_kit: '/src/assets/images/product_stationery_kit_1798054787187.jpg',
  bicycle_commuter: '/src/assets/images/product_bicycle_commuter_1798054785902.jpg',
  books_textbooks: '/src/assets/images/product_books_textbooks_1798054787527.jpg',
};

export const CATEGORY_IMAGE_KEYS: Record<CategoryId, { key: ImageKey; label: string }[]> = {
  clothing: [
    { key: 'clothing_crewneck', label: 'Sweatshirt / Top' },
    { key: 'clothing_hoodie', label: 'Hoodie' },
    { key: 'clothing_tote', label: 'Bag / Tote' },
  ],
  electronics: [
    { key: 'electronics_audio', label: 'Audio / Headphones' },
    { key: 'electronics_keyboard', label: 'Keyboard / Gadget' },
    { key: 'electronics_stand', label: 'Laptop Stand / Accessory' },
  ],
  stationery: [
    { key: 'stationery_kit', label: 'Notebooks / Kit' },
    { key: 'stationery_pen', label: 'Pen / Drafter' },
  ],
  books: [{ key: 'books_textbooks', label: 'Textbooks' }],
  bicycles: [{ key: 'bicycle_commuter', label: 'Bicycle' }],
  dorm: [
    { key: 'dorm_lamp', label: 'Study Lamp' },
    { key: 'dorm_flask', label: 'Bottle / Kitchen' },
  ],
};

export const CAMPUS_PICKUP_SPOTS = [
  'Student Activity Centre',
  'Central Library Steps',
  'Canteen Courtyard',
  'Hostel Block B Lobby',
  'Campus Cycle Stand East',
  'Main Gate Tea Point',
];
