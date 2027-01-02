import type {
  ChatMessageRecord,
  ConversationRecord,
  NotificationRecord,
  OrderLineItem,
  OrderRecord,
  StudentListing,
  UserProfile,
} from '../types/marketplace';

export const DEMO_USER_ID = 'demo-student-aarav';

export interface DemoSaleRecord {
  id: string;
  orderId: string;
  listingId: string;
  listingTitle: string;
  listingImageKey: StudentListing['imageKey'];
  buyerId: string;
  buyerName: string;
  amount: number;
  paymentMethod: 'upi' | 'card' | 'cod';
  paymentStatus: 'paid' | 'pay_at_meetup';
  meetupSpot: string;
  dateLabel: string;
  status: 'pending_meetup' | 'completed';
}

export interface DemoOrderWithItems {
  order: OrderRecord & { dateLabel: string };
  items: OrderLineItem[];
}

export const DEFAULT_DEMO_PROFILE: UserProfile = {
  uid: DEMO_USER_ID,
  displayName: 'Aarav Sharma',
  campusEmail: 'aarav.sharma@campus.edu',
  major: 'B.Tech Computer Science',
  campusYear: '3rd Year',
  phone: '+91 98765 43210',
  dormAddress: 'Hostel Block A, Room 214',
};

// 12 sample student listings — 2 rich items for every single category, with Q&A details filled in
export const SAMPLE_STUDENT_LISTINGS: StudentListing[] = [
  // Clothing (2)
  {
    id: 'sample-cloth-crewneck',
    sellerId: 'seller-ananya',
    sellerName: 'Ananya Verma',
    title: 'Navy Varsity Cotton Crewneck',
    description:
      'Bought this last winter before heading home for break. Super warm 420gsm cotton, washed twice, and zero shrinkage or pilling around the cuffs. Great for early 8 AM classes.',
    category: 'clothing',
    condition: 'Like New',
    price: 850,
    originalPrice: 1799,
    campusLocation: 'Student Activity Centre',
    imageKey: 'clothing_crewneck',
    status: 'available',
    negotiable: true,
    details: {
      brand: 'Westside NUON',
      size: 'M',
      fabric: '420gsm combed cotton',
      timesWorn: 'Worn 1–2 times',
      defects: 'None — no stains, fading, or loose threads.',
    },
  },
  {
    id: 'sample-cloth-hoodie',
    sellerId: 'seller-kabir',
    sellerName: 'Kabir Nair',
    title: 'Heather Grey Fleece Hoodie',
    description:
      'Cozy everyday pullover hoodie with a thick double-lined hood and roomy front pocket. Selling because I got a very similar one as a gift.',
    category: 'clothing',
    condition: 'Good',
    price: 700,
    originalPrice: 1599,
    campusLocation: 'Canteen Courtyard',
    imageKey: 'clothing_hoodie',
    status: 'available',
    negotiable: true,
    details: {
      brand: 'Roadster',
      size: 'L',
      fabric: '80% cotton fleece blend',
      timesWorn: 'Gently worn',
      defects: 'Very faint lint inside pocket, outer fabric looks clean.',
    },
  },

  // Electronics (2)
  {
    id: 'sample-elec-headphones',
    sellerId: 'seller-siddharth',
    sellerName: 'Siddharth Joshi',
    title: 'Noise-Cancelling Study Headphones',
    description:
      'Used mostly in the central library for coding and lectures. Ear cushions are soft and clean, sound balance is crisp, and ANC cuts out hostel corridor noise nicely.',
    category: 'electronics',
    condition: 'Like New',
    price: 2900,
    originalPrice: 4999,
    campusLocation: 'Central Library Steps',
    imageKey: 'electronics_audio',
    status: 'available',
    negotiable: true,
    details: {
      brandModel: 'Sony WH-CH720N',
      purchaseAge: '7 months old',
      warranty: '3–6 months',
      workingStatus: 'Works perfectly',
      accessories: 'USB-C charging cable, 3.5mm aux wire, original box & bill',
      batteryHealth: 'Around 32 hours backup on one charge',
    },
  },
  {
    id: 'sample-elec-keyboard',
    sellerId: 'demo-student-aarav',
    sellerName: 'Aarav Sharma',
    title: 'Compact Wireless Mechanical Keyboard',
    description:
      'Quiet tactile 75% Bluetooth keyboard that fits small hostel desks effortlessly. Switches between laptop, tablet, and phone with one key combo. Upgrading to a split board.',
    category: 'electronics',
    condition: 'Good',
    price: 1850,
    originalPrice: 3499,
    campusLocation: 'Hostel Block B Lobby',
    imageKey: 'electronics_keyboard',
    status: 'available',
    negotiable: true,
    details: {
      brandModel: 'Keychron K2 (Brown Tactile)',
      purchaseAge: '1 year old',
      warranty: 'No warranty',
      workingStatus: 'Works perfectly',
      accessories: 'Original braided cable, Mac/Windows keycaps, puller',
      batteryHealth: 'About 2 weeks with backlight off',
    },
  },

  // Stationery (2)
  {
    id: 'sample-stat-kit',
    sellerId: 'seller-meera',
    sellerName: 'Meera Iyer',
    title: 'Dot-Grid Notebooks & Drafting Set',
    description:
      'Leftover brand-new stationery from architecture studio prep: two unopened 120gsm dot-grid notebooks, a brass mechanical pencil, ruler, and fine-liners.',
    category: 'stationery',
    condition: 'New',
    price: 480,
    originalPrice: 950,
    campusLocation: 'Student Activity Centre',
    imageKey: 'stationery_kit',
    status: 'available',
    negotiable: false,
    details: {
      brand: 'Staedtler & Classmate Pulse',
      quantity: '2 notebooks + 1 pencil + 3 fine-liners + steel ruler',
      usageLevel: 'Brand new / sealed',
      missingParts: 'Everything sealed and complete.',
    },
  },
  {
    id: 'sample-stat-pen',
    sellerId: 'seller-rohan',
    sellerName: 'Rohan Kulkarni',
    title: 'Matte Black Fountain Pen & Ink',
    description:
      'Smooth steel fine-nib fountain pen that writes without skipping on regular college register sheets. Comes with six spare black ink cartridges in the tin box.',
    category: 'stationery',
    condition: 'Like New',
    price: 380,
    originalPrice: 799,
    campusLocation: 'Central Library Steps',
    imageKey: 'stationery_pen',
    status: 'available',
    negotiable: true,
    details: {
      brand: 'Lamy Safari (Matte Black)',
      quantity: '1 pen + 6 unused ink cartridges',
      usageLevel: 'Slightly used',
      missingParts: 'Clean nib, zero scratches, box included.',
    },
  },

  // Books (2)
  {
    id: 'sample-book-bundle',
    sellerId: 'demo-student-aarav',
    sellerName: 'Aarav Sharma',
    title: 'First-Year Engineering Textbook Set',
    description:
      'Complete 5-book hardcover bundle from semesters 1 and 2. Kept in plastic covers the whole year and very clean inside — only a few light pencil formula checks in margins.',
    category: 'books',
    condition: 'Good',
    price: 1200,
    originalPrice: 2800,
    campusLocation: 'Central Library Steps',
    imageKey: 'books_textbooks',
    status: 'available',
    negotiable: true,
    details: {
      authorEdition: 'H.C. Verma, B.S. Grewal & 3 core titles (latest editions)',
      subjectCourse: 'First-Year B.Tech (Sem 1 & 2)',
      markings: 'Light pencil notes',
      coverCondition: 'Intact & tight',
    },
  },
  {
    id: 'sample-book-economics',
    sellerId: 'seller-diya',
    sellerName: 'Diya Kapoor',
    title: 'Principles of Microeconomics (Hardcover)',
    description:
      'Used for one elective semester. Spine is firm, all pages crisp and unmarked. Ideal if you prefer reading a real book over PDFs during exam prep.',
    category: 'books',
    condition: 'Like New',
    price: 520,
    originalPrice: 1150,
    campusLocation: 'Canteen Courtyard',
    imageKey: 'books_textbooks',
    status: 'available',
    negotiable: true,
    details: {
      authorEdition: 'N. Gregory Mankiw, 8th Edition',
      subjectCourse: 'Economics Elective (Sem 3)',
      markings: 'Clean pages (no marks)',
      coverCondition: 'Intact & tight',
    },
  },

  // Bicycles (2)
  {
    id: 'sample-bike-commuter',
    sellerId: 'seller-vikram',
    sellerName: 'Vikram Rao',
    title: '8-Speed Steel Campus Commuter Cycle',
    description:
      'Reliable matte-green steel frame cycle used to ride between hostel blocks and the lab wing. Just got brake pads tightened and chain oiled at the campus repair shop.',
    category: 'bicycles',
    condition: 'Good',
    price: 5200,
    originalPrice: 11500,
    campusLocation: 'Campus Cycle Stand East',
    imageKey: 'bicycle_commuter',
    status: 'available',
    negotiable: true,
    details: {
      brandModel: 'Firefox Road Runner Pro D',
      purchaseAge: 'Used for 3 semesters',
      gears: '6–7 speed',
      tyresBrakes: 'Both tyres hold full pressure; front disc & rear brake tuned last week.',
      accessories: 'Combination cable lock, bell, front utility rack, mudguards',
    },
  },
  {
    id: 'sample-bike-hero',
    sellerId: 'seller-neha',
    sellerName: 'Neha Singh',
    title: 'Hero Single-Speed Hostel Cycle',
    description:
      'Simple, low-maintenance bike perfect for quick trips to the canteen and main gate. Graduating next month so passing it on at a fair student price.',
    category: 'bicycles',
    condition: 'Fair',
    price: 2400,
    originalPrice: 5400,
    campusLocation: 'Main Gate Tea Point',
    imageKey: 'bicycle_commuter',
    status: 'sold',
    negotiable: false,
    details: {
      brandModel: 'Hero Sprint Single-Speed',
      purchaseAge: '2 years old',
      gears: 'Single-speed',
      tyresBrakes: 'New rear tube installed; minor surface scuffs on mudguard.',
      accessories: 'Rear carrier, bell, sturdy side stand',
    },
  },

  // Dorm & More (2)
  {
    id: 'sample-dorm-lamp',
    sellerId: 'seller-ishaan',
    sellerName: 'Ishaan Gupta',
    title: 'Swing-Arm LED Study Lamp',
    description:
      'Warm, neutral, and white brightness modes so you can revise late at night without waking up your roommate. Heavy weighted base sits steady on tight hostel shelves.',
    category: 'dorm',
    condition: 'Like New',
    price: 680,
    originalPrice: 1499,
    campusLocation: 'Hostel Block B Lobby',
    imageKey: 'dorm_lamp',
    status: 'available',
    negotiable: true,
    details: {
      brandType: 'Philips Air Desk Lamp',
      dimensions: 'Compact 14cm base, 42cm adjustable arm',
      purchaseAge: '1 semester',
      workingStatus: 'All 3 light tones and touch dimmer work smoothly.',
    },
  },
  {
    id: 'sample-dorm-flask',
    sellerId: 'demo-student-aarav',
    sellerName: 'Aarav Sharma',
    title: 'Steel Insulated Bottle (750ml)',
    description:
      'Leakproof stainless steel flask that kept ice water cold through summer labs. Selling as an extra — clean inside with no dents on the cap.',
    category: 'dorm',
    condition: 'Good',
    price: 350,
    originalPrice: 850,
    campusLocation: 'Student Activity Centre',
    imageKey: 'dorm_flask',
    status: 'sold',
    negotiable: false,
    details: {
      brandType: 'Milton Thermosteel 750ml',
      dimensions: 'Fits standard bicycle bottle cages',
      purchaseAge: '6 months',
      workingStatus: 'No leaks, tiny scuff near base.',
    },
  },
];

// Demo Account Purchase History
export const DEMO_PURCHASES: DemoOrderWithItems[] = [
  {
    order: {
      id: 'ord_demo_1042',
      buyerId: DEMO_USER_ID,
      buyerName: 'Aarav Sharma',
      fulfillmentMethod: 'pickup',
      campusAddress: 'Central Library Steps',
      phone: '+91 98765 43210',
      paymentMethod: 'cod',
      paymentStatus: 'pending_pickup',
      paymentReference: 'COD-QM91A2B4',
      promoCode: 'CAMPUS10',
      subtotal: 520,
      discount: 52,
      deliveryFee: 0,
      total: 468,
      itemCount: 1,
      status: 'completed',
      dateLabel: '18 Dec 2026',
    },
    items: [
      {
        id: 'line_1',
        productId: 'sample-book-economics',
        source: 'resale',
        title: 'Principles of Microeconomics (Hardcover)',
        category: 'books',
        price: 520,
        quantity: 1,
        variant: '',
        imageKey: 'books_textbooks',
        sellerId: 'seller-diya',
        sellerName: 'Diya Kapoor',
      },
    ],
  },
  {
    order: {
      id: 'ord_demo_1089',
      buyerId: DEMO_USER_ID,
      buyerName: 'Aarav Sharma',
      fulfillmentMethod: 'pickup',
      campusAddress: 'Canteen Courtyard',
      phone: '+91 98765 43210',
      paymentMethod: 'cod',
      paymentStatus: 'pending_pickup',
      paymentReference: 'COD-QM74E9C1',
      promoCode: '',
      subtotal: 850,
      discount: 0,
      deliveryFee: 0,
      total: 850,
      itemCount: 1,
      status: 'confirmed',
      dateLabel: '26 Dec 2026',
    },
    items: [
      {
        id: 'line_2',
        productId: 'sample-cloth-crewneck',
        source: 'resale',
        title: 'Navy Varsity Cotton Crewneck',
        category: 'clothing',
        price: 850,
        quantity: 1,
        variant: 'M',
        imageKey: 'clothing_crewneck',
        sellerId: 'seller-ananya',
        sellerName: 'Ananya Verma',
      },
    ],
  },
];

// Demo Account Sales History
export const DEMO_SALES: DemoSaleRecord[] = [
  {
    id: 'sale_demo_201',
    orderId: 'ord_sale_8812',
    listingId: 'sample-dorm-flask',
    listingTitle: 'Steel Insulated Bottle (750ml)',
    listingImageKey: 'dorm_flask',
    buyerId: 'buyer-riya',
    buyerName: 'Riya Mehta',
    amount: 350,
    paymentMethod: 'cod',
    paymentStatus: 'paid',
    meetupSpot: 'Student Activity Centre',
    dateLabel: '20 Dec 2026',
    status: 'completed',
  },
  {
    id: 'sale_demo_202',
    orderId: 'ord_sale_8845',
    listingId: 'sample-elec-keyboard',
    listingTitle: 'Compact Wireless Mechanical Keyboard',
    listingImageKey: 'electronics_keyboard',
    buyerId: 'buyer-pranav',
    buyerName: 'Pranav Menon',
    amount: 1850,
    paymentMethod: 'cod',
    paymentStatus: 'pay_at_meetup',
    meetupSpot: 'Hostel Block B Lobby',
    dateLabel: 'Today',
    status: 'pending_meetup',
  },
];

export const DEMO_NOTIFICATIONS: NotificationRecord[] = [
  {
    id: 'ntf_demo_1',
    recipientId: DEMO_USER_ID,
    senderId: 'buyer-pranav',
    senderName: 'Pranav Menon',
    type: 'new_order',
    orderId: 'ord_sale_8845',
    listingId: 'sample-elec-keyboard',
    listingTitle: 'Compact Wireless Mechanical Keyboard',
    listingImageKey: 'electronics_keyboard',
    amount: 1850,
    message: 'Pranav Menon ordered your Compact Wireless Mechanical Keyboard (₹1,850). Open chat to decide where to meet on campus.',
    read: false,
  },
  {
    id: 'ntf_demo_2',
    recipientId: DEMO_USER_ID,
    senderId: 'buyer-riya',
    senderName: 'Riya Mehta',
    type: 'new_order',
    orderId: 'ord_sale_8812',
    listingId: 'sample-dorm-flask',
    listingTitle: 'Steel Insulated Bottle (750ml)',
    listingImageKey: 'dorm_flask',
    amount: 350,
    message: 'Riya Mehta picked up your Steel Insulated Bottle (750ml) for ₹350. Marked complete.',
    read: true,
  },
];

export const DEMO_CONVERSATIONS: ConversationRecord[] = [
  {
    id: 'demo_conv_keyboard',
    listingId: 'sample-elec-keyboard',
    listingTitle: 'Compact Wireless Mechanical Keyboard',
    listingPrice: 1850,
    listingImageKey: 'electronics_keyboard',
    buyerId: 'buyer-pranav',
    buyerName: 'Pranav Menon',
    sellerId: DEMO_USER_ID,
    sellerName: 'Aarav Sharma',
    lastMessageText: 'Hi Aarav! I just placed an order for the keyboard. Free near Block B around 5 PM?',
    lastMessageSenderId: 'buyer-pranav',
    lastOfferAmount: 0,
    unreadFor: DEMO_USER_ID,
  },
  {
    id: 'demo_conv_crewneck',
    listingId: 'sample-cloth-crewneck',
    listingTitle: 'Navy Varsity Cotton Crewneck',
    listingPrice: 850,
    listingImageKey: 'clothing_crewneck',
    buyerId: DEMO_USER_ID,
    buyerName: 'Aarav Sharma',
    sellerId: 'seller-ananya',
    sellerName: 'Ananya Verma',
    lastMessageText: 'Sure, Canteen Courtyard at 6 PM works well!',
    lastMessageSenderId: 'seller-ananya',
    lastOfferAmount: 0,
    unreadFor: '',
  },
];

export const DEMO_MESSAGES: Record<string, ChatMessageRecord[]> = {
  demo_conv_keyboard: [
    {
      id: 'dmsg_1',
      senderId: 'buyer-pranav',
      senderName: 'Pranav Menon',
      text: 'Hi! Does the keyboard pair cleanly with iPad too?',
      kind: 'text',
      offerAmount: 0,
    },
    {
      id: 'dmsg_2',
      senderId: DEMO_USER_ID,
      senderName: 'Aarav Sharma',
      text: 'Yes, it connects to 3 Bluetooth devices and switches with Fn + 1/2/3.',
      kind: 'text',
      offerAmount: 0,
    },
    {
      id: 'dmsg_3',
      senderId: 'buyer-pranav',
      senderName: 'Pranav Menon',
      text: 'Hi Aarav! I just placed an order for the keyboard. Free near Hostel Block B around 5 PM to exchange it?',
      kind: 'order',
      offerAmount: 0,
    },
  ],
  demo_conv_crewneck: [
    {
      id: 'dmsg_4',
      senderId: DEMO_USER_ID,
      senderName: 'Aarav Sharma',
      text: 'Hi Ananya! I ordered the Navy Varsity Crewneck. When can we meet near the Canteen Courtyard?',
      kind: 'order',
      offerAmount: 0,
    },
    {
      id: 'dmsg_5',
      senderId: 'seller-ananya',
      senderName: 'Ananya Verma',
      text: 'Sure, Canteen Courtyard at 6 PM works well!',
      kind: 'meetup',
      offerAmount: 0,
    },
  ],
};
