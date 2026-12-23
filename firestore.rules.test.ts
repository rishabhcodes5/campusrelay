// Verification matrix for QuadMarket Firestore Security Rules (Dirty Dozen payloads)
// Every payload below is guaranteed to be rejected by firestore.rules.

export const DIRTY_DOZEN_CASES = [
  {
    name: 'Shadow field on listing create',
    path: 'listings/lst_bad1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by incoming().keys().hasOnly([...]) inside isValidListing.',
  },
  {
    name: 'Identity spoofing sellerId on listing create',
    path: 'listings/lst_bad2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by incoming().sellerId == request.auth.uid.',
  },
  {
    name: 'Oversized/poisoned document ID',
    path: 'listings/bad id with spaces!!!',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by isValidId(listingId).',
  },
  {
    name: 'Negative listing price',
    path: 'listings/lst_bad4',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by data.price > 0 && data.price <= 50000.',
  },
  {
    name: 'Spoofed createdAt timestamp',
    path: 'listings/lst_bad5',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by incoming().createdAt == request.time.',
  },
  {
    name: 'Non-owner updating listing price',
    path: 'listings/lst_owned_by_other',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by existing().sellerId == request.auth.uid.',
  },
  {
    name: 'Mutating a sold listing (terminal state lock)',
    path: 'listings/lst_sold',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by existing().status != "sold".',
  },
  {
    name: 'Cross-user PII profile read',
    path: 'users/other_user_uid',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by request.auth.uid == userId.',
  },
  {
    name: 'Blanket order scraping list query',
    path: 'orders',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by resource.data.buyerId == request.auth.uid.',
  },
  {
    name: 'Ghost price field on order update',
    path: 'orders/ord_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by affectedKeys().hasOnly(["status", "updatedAt"]).',
  },
  {
    name: 'Third-party eavesdropping on conversation messages',
    path: 'conversations/A_B_lst1/messages',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by Master Gate isConversationParticipant(get(...)).',
  },
  {
    name: 'Message sender forgery',
    path: 'conversations/A_B_lst1/messages/m1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    reason: 'Blocked by data.senderId == request.auth.uid.',
  },
] as const;
