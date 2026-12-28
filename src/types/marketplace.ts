import type { ListingDetailKey } from '../data/categoryQuestions';

export type CategoryId =
  | 'clothing'
  | 'electronics'
  | 'stationery'
  | 'books'
  | 'bicycles'
  | 'dorm';

export type ItemCondition = 'New' | 'Like New' | 'Good' | 'Fair';

export type ListingStatus = 'available' | 'reserved' | 'sold';

export type FulfillmentMethod = 'pickup' | 'delivery';

export type PaymentMethod = 'card' | 'upi' | 'cod';

export type PaymentStatus = 'verified_test' | 'verified_stripe' | 'pending_pickup';

export type OrderStatus = 'confirmed' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export type AppView = 'home' | 'shop' | 'sell' | 'messages' | 'account' | 'product';

export type ImageKey =
  | 'hero_campus'
  | 'clothing_crewneck'
  | 'clothing_hoodie'
  | 'clothing_tote'
  | 'electronics_audio'
  | 'electronics_keyboard'
  | 'electronics_stand'
  | 'stationery_kit'
  | 'stationery_pen'
  | 'books_textbooks'
  | 'bicycle_commuter'
  | 'dorm_lamp'
  | 'dorm_flask';

export type ListingDetails = Partial<Record<ListingDetailKey, string>>;

export const BLUEPRINT_LIMITS = {
  idPattern: /^[a-zA-Z0-9_-]+$/,
  maxId: 128,
  maxDisplayName: 80,
  maxCollegeName: 120,
  maxTitle: 90,
  minTitle: 3,
  maxDescription: 1200,
  minDescription: 10,
  maxDetailValue: 160,
  maxLocation: 100,
  minLocation: 2,
  maxPrice: 500000,
  maxAddress: 200,
  maxPhone: 25,
  maxMessageText: 1000,
  maxLastMessage: 300,
  maxVariant: 40,
  maxQuantity: 20,
} as const;

export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: 'clothing', label: 'Clothing' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'stationery', label: 'Stationery' },
  { id: 'books', label: 'Books' },
  { id: 'bicycles', label: 'Bicycles' },
  { id: 'dorm', label: 'Dorm & More' },
];

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  clothing: 'Clothing',
  electronics: 'Electronics',
  stationery: 'Stationery',
  books: 'Books',
  bicycles: 'Bicycles',
  dorm: 'Dorm & More',
};

export interface CatalogItem {
  id: string;
  source: 'store' | 'resale';
  title: string;
  description: string;
  category: CategoryId;
  condition: ItemCondition;
  price: number;
  originalPrice: number;
  imageKey: ImageKey;
  imageUrls?: string[];
  campusLocation: string;
  sellerId: string;
  sellerName: string;
  variants?: string[];
  negotiable: boolean;
  status: ListingStatus;
  details?: ListingDetails;
  specLines?: string[];
}

export interface StudentListing {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  category: CategoryId;
  condition: ItemCondition;
  price: number;
  originalPrice: number;
  campusLocation: string;
  imageKey: ImageKey;
  imageUrls?: string[];
  status: ListingStatus;
  negotiable: boolean;
  details?: ListingDetails;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartEntry {
  id: string;
  productId: string;
  source: 'store' | 'resale';
  title: string;
  category: CategoryId;
  price: number;
  quantity: number;
  variant: string;
  imageKey: ImageKey;
  imageUrl?: string;
  sellerId: string;
  sellerName: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  campusEmail: string;
  major: string;
  campusYear: string;
  collegeName?: string;
  phone: string;
  dormAddress: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderRecord {
  id: string;
  buyerId: string;
  buyerName: string;
  fulfillmentMethod: FulfillmentMethod;
  campusAddress: string;
  phone: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string;
  promoCode: string;
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  itemCount: number;
  status: OrderStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderLineItem {
  id: string;
  productId: string;
  source: 'store' | 'resale';
  title: string;
  category: CategoryId;
  price: number;
  quantity: number;
  variant: string;
  imageKey: ImageKey;
  sellerId?: string;
  sellerName?: string;
}

export interface NotificationRecord {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  type: 'new_order';
  orderId: string;
  listingId: string;
  listingTitle: string;
  listingImageKey: ImageKey;
  amount: number;
  message: string;
  read: boolean;
  createdAt?: unknown;
}

export interface ConversationRecord {
  id: string;
  listingId: string;
  listingTitle: string;
  listingPrice: number;
  listingImageKey: ImageKey;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  lastMessageText: string;
  lastMessageSenderId: string;
  lastOfferAmount: number;
  unreadFor: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessageRecord {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  kind: 'text' | 'offer' | 'meetup' | 'order';
  offerAmount: number;
  createdAt?: unknown;
}

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

export function formatPrice(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return INR_FORMATTER.format(rounded).replace(/\.00$/, '');
}

export function sanitizeIdSegment(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'item';
}

export function buildConversationId(buyerId: string, sellerId: string, listingId: string): string {
  const pair = [sanitizeIdSegment(buyerId), sanitizeIdSegment(sellerId)].sort().join('_');
  const listing = sanitizeIdSegment(listingId).slice(0, 28);
  return `${pair}_${listing}`.slice(0, 120);
}
