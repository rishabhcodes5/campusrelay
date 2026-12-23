import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, parseFirestoreUserMessage } from '../lib/firebase';
import { ProductMedia } from './ProductMedia';
import { BLUEPRINT_LIMITS, formatPrice } from '../types/marketplace';
import type { ChatMessageRecord, ConversationRecord } from '../types/marketplace';

interface MessagesViewProps {
  user: User | null;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onSignIn: () => Promise<void>;
  onBrowseResale: () => void;
}

export function MessagesView({
  user,
  conversations,
  activeConversationId,
  onSelectConversation,
  onSignIn,
  onBrowseResale,
}: MessagesViewProps) {
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [draftText, setDraftText] = useState('');
  const [offerAmount, setOfferAmount] = useState('');
  const [showOfferRow, setShowOfferRow] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeConv =
    conversations.find((c) => c.id === activeConversationId) || conversations[0] || null;

  useEffect(() => {
    if (!user || !activeConv) {
      setMessages([]);
      return;
    }

    const msgPath = `conversations/${activeConv.id}/messages`;
    const q = query(
      collection(db, msgPath),
      orderBy('createdAt', 'asc'),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const rows: ChatMessageRecord[] = snapshot.docs.map((d) => d.data() as ChatMessageRecord);
        setMessages(rows);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, msgPath);
      }
    );

    return unsubscribe;
  }, [user, activeConv?.id]);

  // Mark thread read when opened and user is the unread recipient
  useEffect(() => {
    if (!user || !activeConv) return;
    if (activeConv.unreadFor === user.uid) {
      void updateDoc(doc(db, 'conversations', activeConv.id), {
        unreadFor: '',
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConv.id}`);
      });
    }
  }, [user, activeConv?.id, activeConv?.unreadFor]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const sendMessage = async (kind: 'text' | 'offer' | 'meetup', customText?: string, numericOffer = 0) => {
    if (!user || !activeConv || sending) return;
    const textToSend = (customText ?? draftText).trim().slice(0, BLUEPRINT_LIMITS.maxMessageText);
    if (!textToSend) return;

    setError('');
    setSending(true);
    const otherUid =
      activeConv.buyerId === user.uid ? activeConv.sellerId : activeConv.buyerId;
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const senderName = (user.displayName || user.email?.split('@')[0] || 'Student').slice(
      0,
      BLUEPRINT_LIMITS.maxDisplayName
    );

    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', activeConv.id, 'messages', msgId), {
      id: msgId,
      senderId: user.uid,
      senderName,
      text: textToSend,
      kind,
      offerAmount: numericOffer,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'conversations', activeConv.id), {
      lastMessageText: textToSend.slice(0, BLUEPRINT_LIMITS.maxLastMessage),
      lastMessageSenderId: user.uid,
      lastOfferAmount: numericOffer > 0 ? numericOffer : activeConv.lastOfferAmount,
      unreadFor: otherUid,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      setDraftText('');
      setOfferAmount('');
      setShowOfferRow(false);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `conversations/${activeConv.id}`);
      } catch (wrapped) {
        setError(parseFirestoreUserMessage(wrapped));
      }
    } finally {
      setSending(false);
    }
  };

  const handleSubmitOffer = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(offerAmount);
    if (!Number.isFinite(val) || val <= 0 || val > BLUEPRINT_LIMITS.maxPrice) {
      setError('Enter a valid offer amount.');
      return;
    }
    void sendMessage('offer', `Offer: ${formatPrice(val)} for ${activeConv?.listingTitle}`, val);
  };

  if (!user) {
    return (
      <section className="mx-auto max-w-4xl px-6 py-16 lg:px-8">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#14181F]">
          Peer-to-peer messages
        </h1>
        <p className="mt-2 max-w-lg text-[15px] text-[#59616B]">
          Sign in to negotiate prices, ask about item condition, and coordinate safe campus pickups directly with buyers and sellers.
        </p>
        <button
          type="button"
          onClick={onSignIn}
          className="mt-6 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#132C47]"
        >
          Sign in with Google
        </button>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-6 py-10 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#14181F]">
            Messages
          </h1>
          <p className="mt-1 text-sm text-[#59616B]">
            Real-time peer-to-peer threads synced directly with fellow students.
          </p>
        </div>
      </div>

      {conversations.length === 0 ? (
        <div className="border border-[#E2E2DC] bg-[#FFFFFF] px-8 py-14 text-center">
          <h2 className="font-display text-lg font-semibold text-[#14181F]">
            No conversations yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#59616B]">
            Open any student resale listing and select Message Seller to ask questions or send an offer.
          </p>
          <button
            type="button"
            onClick={onBrowseResale}
            className="mt-6 rounded-lg bg-[#1B3B5F] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#132C47]"
          >
            Browse Student Resale
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 border border-[#E2E2DC] bg-[#FFFFFF] lg:grid-cols-12 min-h-[540px]">
          {/* Thread Sidebar */}
          <div className="border-b border-[#E2E2DC] lg:col-span-4 lg:border-r lg:border-b-0">
            <div className="divide-y divide-[#ECECE8]">
              {conversations.map((conv) => {
                const isActive = activeConv?.id === conv.id;
                const peerName = conv.buyerId === user.uid ? conv.sellerName : conv.buyerName;
                const isUnread = conv.unreadFor === user.uid;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectConversation(conv.id)}
                    className={`flex w-full items-start gap-3 px-4 py-4 text-left transition-colors ${
                      isActive ? 'bg-[#EEF2F6]' : 'hover:bg-[#F6F6F3]'
                    }`}
                  >
                    <div className="h-12 w-14 shrink-0 overflow-hidden bg-[#ECECE8]">
                      <ProductMedia
                        imageKey={conv.listingImageKey}
                        alt={conv.listingTitle}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className={`truncate text-sm ${isUnread ? 'font-bold text-[#14181F]' : 'font-semibold text-[#14181F]'}`}>
                          {peerName}
                        </p>
                        {isUnread && (
                          <span className="shrink-0 text-[11px] font-semibold text-[#1B3B5F]">
                            Unread
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-[#59616B]">{conv.listingTitle}</p>
                      <p className="mt-1 truncate text-xs text-[#78808A]">
                        {conv.lastMessageText || 'Start the conversation'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Thread */}
          <div className="flex flex-col lg:col-span-8">
            {activeConv && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E2DC] px-5 py-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-12 shrink-0 overflow-hidden bg-[#ECECE8]">
                      <ProductMedia
                        imageKey={activeConv.listingImageKey}
                        alt={activeConv.listingTitle}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-[#14181F]">
                        {activeConv.listingTitle}
                      </p>
                      <p className="text-xs text-[#59616B]">
                        {activeConv.buyerId === user.uid
                          ? `Seller: ${activeConv.sellerName}`
                          : `Buyer: ${activeConv.buyerName}`}{' '}
                        · Asking{' '}
                        <span className="font-mono tabular-nums">
                          {formatPrice(activeConv.listingPrice)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowOfferRow((prev) => !prev)}
                      className="whitespace-nowrap rounded-md border border-[#E2E2DC] px-3 py-1.5 text-xs font-medium text-[#14181F] hover:border-[#1B3B5F]"
                    >
                      Make Offer
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void sendMessage(
                          'meetup',
                          'Can we meet at the Student Union Desk or Main Library Steps today?'
                        )
                      }
                      className="whitespace-nowrap rounded-md border border-[#E2E2DC] px-3 py-1.5 text-xs font-medium text-[#14181F] hover:border-[#1B3B5F]"
                    >
                      Suggest Meetup
                    </button>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5 bg-[#F6F6F3]/60">
                  {messages.length === 0 && (
                    <p className="py-12 text-center text-sm text-[#78808A]">
                      No messages yet. Ask about condition, availability, or make an offer below.
                    </p>
                  )}
                  {messages.map((msg) => {
                    const isMine = msg.senderId === user.uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] rounded-lg px-4 py-2.5 text-sm ${
                            isMine
                              ? 'bg-[#1B3B5F] text-white'
                              : 'border border-[#E2E2DC] bg-[#FFFFFF] text-[#14181F]'
                          }`}
                        >
                          {msg.kind === 'offer' && (
                            <p className={`mb-1 font-mono text-[11px] font-medium ${isMine ? 'text-white/80' : 'text-[#1B3B5F]'}`}>
                              Price Offer · {formatPrice(msg.offerAmount)}
                            </p>
                          )}
                          {msg.kind === 'meetup' && (
                            <p className={`mb-1 text-[11px] font-medium ${isMine ? 'text-white/80' : 'text-[#59616B]'}`}>
                              Campus Meetup Proposal
                            </p>
                          )}
                          <p className="leading-relaxed">{msg.text}</p>
                        </div>
                        <span className="mt-1 px-1 text-[11px] text-[#78808A]">
                          {isMine ? 'You' : msg.senderName}
                        </span>
                      </div>
                    );
                  })}
                  <div ref={bottomRef} />
                </div>

                {showOfferRow && (
                  <form
                    onSubmit={handleSubmitOffer}
                    className="flex items-center gap-2 border-t border-[#E2E2DC] bg-[#EEF2F6] px-5 py-3"
                  >
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      required
                      value={offerAmount}
                      onChange={(e) => setOfferAmount(e.target.value)}
                      placeholder="Offer amount ($)"
                      className="w-40 rounded-md border border-[#CFCDC5] bg-[#FFFFFF] px-3 py-1.5 font-mono text-sm text-[#14181F]"
                    />
                    <button
                      type="submit"
                      disabled={sending}
                      className="rounded-md bg-[#1B3B5F] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#132C47] disabled:opacity-50"
                    >
                      Send Offer
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOfferRow(false)}
                      className="ml-auto text-xs text-[#59616B] hover:text-[#14181F]"
                    >
                      Cancel
                    </button>
                  </form>
                )}

                {error && (
                  <p className="border-t border-[#991B1B]/20 bg-[#991B1B]/5 px-5 py-2 text-xs text-[#991B1B]">
                    {error}
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage('text');
                  }}
                  className="flex items-center gap-2 border-t border-[#E2E2DC] bg-[#FFFFFF] px-4 py-3"
                >
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.maxMessageText}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Write a message..."
                    className="flex-1 rounded-md border border-[#E2E2DC] px-3.5 py-2.5 text-sm text-[#14181F]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draftText.trim()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#1B3B5F] px-4 text-sm font-medium text-white transition-colors hover:bg-[#132C47] disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    Send
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
