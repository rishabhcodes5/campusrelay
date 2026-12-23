# QuadMarket Security Specification

## 1. Data Invariants
- `/users/{userId}` stores private PII (`campusEmail`, `phone`, `dormAddress`). Only the matching authenticated user (`request.auth.uid == userId`) can read or write it.
- `/users/{userId}/cartItems/{itemId}` belongs exclusively to `userId` and `item.userId == userId`.
- `/listings/{listingId}` contains zero private PII (only `sellerName`, `campusLocation`, item metadata). Only the verified creator (`sellerId == request.auth.uid`) can create, update, or delete their own listing. Listings marked `sold` cannot be reopened or mutated (terminal state lock).
- `/orders/{orderId}` can only be created, read, and listed by the buyer (`buyerId == request.auth.uid`). Terminal statuses (`completed`, `cancelled`) are locked.
- `/orders/{orderId}/items/{itemId}` derives ownership from the parent order via `get()`.
- `/conversations/{conversationId}` is strictly two-party (`buyerId`, `sellerId`). Non-participants can never read, list, create, or update a conversation.
- `/conversations/{conversationId}/messages/{messageId}` derives access from the parent conversation via `get()`. Messages are immutable once sent (no update/delete) and `senderId` must equal `request.auth.uid`.

## 2. The Dirty Dozen Malicious Payloads
1. **Shadow Field on Listing Create**: `{ ..., isFeaturedAdmin: true }` -> DENIED (`hasOnly`).
2. **Identity Spoofing on Listing Create**: `{ ..., sellerId: "other-user-uid" }` -> DENIED (`sellerId == request.auth.uid`).
3. **Oversized ID Poisoning**: Document ID of length 200 or containing spaces/symbols -> DENIED (`isValidId`).
4. **Negative or Zero Price**: `{ ..., price: -15 }` -> DENIED (`price > 0 && price <= 50000`).
5. **Client-Spoofed Timestamp**: `{ ..., createdAt: "2020-01-01T00:00:00Z" }` -> DENIED (`createdAt == request.time`).
6. **Unauthorized Listing Edit**: Non-owner attempting to update `price` or `status` -> DENIED (`existing().sellerId == request.auth.uid`).
7. **Mutating Sold Listing**: Owner attempting to change `price` when `existing().status == 'sold'` -> DENIED (terminal state lock).
8. **Cross-User PII Read**: Signed-in user A reading `/users/userB` -> DENIED (`request.auth.uid == userId`).
9. **Blanket Order List Scraping**: Signed-in user querying all `/orders` without `where('buyerId', '==', uid)` -> DENIED (`resource.data.buyerId == request.auth.uid`).
10. **Ghost Field in Order Update**: Updating order with `{ total: 0.01 }` -> DENIED (`affectedKeys().hasOnly(['status', 'updatedAt'])`).
11. **Conversation Eavesdropping**: User C reading `/conversations/A_B_listing1` or listing its `messages` -> DENIED (Master Gate checks `buyerId` or `sellerId`).
12. **Message Sender Forgery**: Buyer sending message with `senderId: sellerId` -> DENIED (`senderId == request.auth.uid`).
