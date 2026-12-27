import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Lock, Send } from 'lucide-react';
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
import { LoginView } from './LoginView';
import { BLUEPRINT_LIMITS, formatPrice } from '../types/marketplace';
import type { ChatMessageRecord, ConversationRecord } from '../types/marketplace';

interface MessagesViewProps {
  user: User | null;
  isDemo?: boolean;
  activeUserId?: string | null;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  demoMessagesMap?: Record<string, ChatMessageRecord[]>;
  onSelectConversation: (id: string) => void;
  onSendDemoMessage?: (
    convId: string,
    kind: 'text' | 'offer' | 'meetup' | 'order',
    text: string,
    offerAmount: number
  ) => void;
  onMarkDemoRead?: (convId: string) => void;
  onSignIn: () => Promise<void>;
  onEnterDemo?: (name: string, email: string) => void;
  onBrowseShop: () => void;
}

export function MessagesView({
  user,
  isDemo = false,
  activeUserId,
  conversations,
  activeConversationId,
  demoMessagesMap = {},
  onSelectConversation,
  onSendDemoMessage,
  onMarkDemoRead,
  onSignIn,
  onEnterDemo,
  onBrowseShop,
}: MessagesViewProps) {
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [draftText, setDraftText] = useState('');
  const [offerAmount, setOfferAmount] = useState('');
  const [showOfferRow, setShowOfferRow] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(activeConversationId));

  // Scroll only the inner chat container — NEVER window scroll via scrollIntoView()
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollBottomRef = useRef(false);

  const uid = user?.uid || activeUserId || null;
  const activeConv =
    conversations.find((c) => c.id === activeConversationId) || conversations[0] || null;
  const isLocalConv = Boolean(isDemo || (activeConv && activeConv.id.startsWith('demo_')));

  useEffect(() => {
    if (activeConversationId) {
      setMobileShowThread(true);
    }
  }, [activeConversationId]);

  useEffect(() => {
    if (!uid || !activeConv) {
      setMessages([]);
      return;
    }

    if (isLocalConv) {
      setMessages(demoMessagesMap[activeConv.id] || []);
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
  }, [uid, activeConv?.id, isLocalConv, demoMessagesMap]);

  useEffect(() => {
    if (!uid || !activeConv) return;
    if (activeConv.unreadFor === uid) {
      if (isLocalConv) {
        onMarkDemoRead?.(activeConv.id);
        return;
      }
      void updateDoc(doc(db, 'conversations', activeConv.id), {
        unreadFor: '',
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConv.id}`);
      });
    }
  }, [uid, activeConv?.id, activeConv?.unreadFor, isLocalConv, onMarkDemoRead]);

  // Only scroll inner message list after sending a message or switching conversations
  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el || !shouldScrollBottomRef.current) return;
    el.scrollTop = el.scrollHeight;
    shouldScrollBottomRef.current = false;
  }, [messages.length, activeConv?.id]);

  const sendMessage = async (
    kind: 'text' | 'offer' | 'meetup' | 'order',
    customText?: string,
    numericOffer = 0
  ) => {
    if (!uid || !activeConv || sending) return;
    const textToSend = (customText ?? draftText).trim().slice(0, BLUEPRINT_LIMITS.maxMessageText);
    if (!textToSend) return;

    setError('');
    shouldScrollBottomRef.current = true;

    if (isLocalConv) {
      onSendDemoMessage?.(activeConv.id, kind, textToSend, numericOffer);
      setDraftText('');
      setOfferAmount('');
      setShowOfferRow(false);
      return;
    }

    setSending(true);
    const otherUid =
      activeConv.buyerId === uid ? activeConv.sellerId : activeConv.buyerId;
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const senderName = (user?.displayName || user?.email?.split('@')[0] || 'Student').slice(
      0,
      BLUEPRINT_LIMITS.maxDisplayName
    );

    const batch = writeBatch(db);
    batch.set(doc(db, 'conversations', activeConv.id, 'messages', msgId), {
      id: msgId,
      senderId: uid,
      senderName,
      text: textToSend,
      kind,
      offerAmount: numericOffer,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'conversations', activeConv.id), {
      lastMessageText: textToSend.slice(0, BLUEPRINT_LIMITS.maxLastMessage),
      lastMessageSenderId: uid,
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
      setError('Enter a valid amount in rupees.');
      return;
    }
    void sendMessage('offer', `Would you take ${formatPrice(val)} for ${activeConv?.listingTitle}?`, val);
  };

  if (!uid) {
    return (
      <LoginView
        title="Private campus chats"
        subtitle="Ask about condition, make an offer, and agree on a meetup spot—no phone numbers exchanged."
        onGoogleSignIn={onSignIn}
        onEnterDemo={onEnterDemo || (() => {})}
      />
    );
  }

  return (
    <section className="animate-view-switch mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#2B241E] sm:text-3xl">
            Chats
          </h1>
          <p className="mt-1 text-sm text-[#65594E]">
            {isDemo
              ? 'Demo preview — messages stay inside your browser.'
              : 'Decide prices, pickup times, and meetup spots directly here.'}
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3 py-1.5 text-xs text-[#65594E]">
          <Lock className="h-3.5 w-3.5 shrink-0 text-[#2F4A3A]" />
          <span>Phone numbers stay hidden</span>
        </div>
      </div>

      {conversations.length === 0 ? (
        <div className="rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-6 py-14 text-center shadow-[0_12px_28px_-16px_rgba(43,36,30,0.12)]">
          <h2 className="font-display text-lg font-semibold text-[#2B241E]">
            No conversations yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#65594E]">
            Tap Contact seller on any listing to ask questions or arrange a handover.
          </p>
          <button
            type="button"
            onClick={onBrowseShop}
            className="btn-kinetic mt-6 rounded-lg bg-[#2F4A3A] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#23382C]"
          >
            Browse Shop
          </button>
        </div>
      ) : (
        <div className="grid h-[calc(100dvh-14.5rem)] min-h-[460px] max-h-[680px] grid-cols-1 overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_14px_34px_-16px_rgba(43,36,30,0.14)] lg:grid-cols-12">
          {/* Conversation list (full width on mobile unless a thread is selected) */}
          <div
            className={`overflow-y-auto border-[#DDD3C4] lg:col-span-4 lg:block lg:border-r ${
              mobileShowThread ? 'hidden' : 'block'
            }`}
          >
            <div className="divide-y divide-[#ECE4D7]">
              {conversations.map((conv) => {
                const isActive = activeConv?.id === conv.id;
                const peerName = conv.buyerId === uid ? conv.sellerName : conv.buyerName;
                const peerRole = conv.buyerId === uid ? 'Seller' : 'Buyer';
                const isUnread = conv.unreadFor === uid;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      shouldScrollBottomRef.current = true;
                      setMobileShowThread(true);
                    }}
                    className={`flex w-full items-start gap-3 px-4 py-4 text-left transition-colors ${
                      isActive ? 'bg-[#E9EFEA]' : 'hover:bg-[#F4EFE6]'
                    }`}
                  >
                    <div className="h-12 w-14 shrink-0 overflow-hidden rounded-md bg-[#ECE4D7]">
                      <ProductMedia
                        imageKey={conv.listingImageKey}
                        alt={conv.listingTitle}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`truncate text-sm ${
                            isUnread ? 'font-bold text-[#2B241E]' : 'font-semibold text-[#2B241E]'
                          }`}
                        >
                          {peerName}{' '}
                          <span className="text-[11px] font-normal text-[#86786A]">
                            · {peerRole}
                          </span>
                        </p>
                        {isUnread && (
                          <span className="shrink-0 text-[11px] font-semibold text-[#2F4A3A]">
                            New
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-[#65594E]">{conv.listingTitle}</p>
                      <p className="mt-1 truncate text-xs text-[#86786A]">
                        {conv.lastMessageText || 'Say hello to get started'}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active chat thread */}
          <div
            className={`flex min-h-0 flex-col lg:col-span-8 lg:flex ${
              mobileShowThread ? 'flex' : 'hidden'
            }`}
          >
            {activeConv && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD3C4] px-3.5 py-3 sm:px-5">
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      aria-label="Back to all chats"
                      onClick={() => setMobileShowThread(false)}
                      className="btn-ghost-kinetic inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E] lg:hidden"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <div className="h-10 w-12 shrink-0 overflow-hidden rounded-md bg-[#ECE4D7]">
                      <ProductMedia
                        imageKey={activeConv.listingImageKey}
                        alt={activeConv.listingTitle}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-[#2B241E]">
                        {activeConv.listingTitle}
                      </p>
                      <p className="truncate text-xs text-[#65594E]">
                        {activeConv.buyerId === uid
                          ? `Seller: ${activeConv.sellerName}`
                          : `Buyer: ${activeConv.buyerName}`}{' '}
                        ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatPrice(activeConv.listingPrice)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setShowOfferRow((prev) => !prev)}
                      className="btn-ghost-kinetic flex-1 whitespace-nowrap rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3 py-1.5 text-xs font-medium text-[#2B241E] hover:border-[#2F4A3A] sm:flex-none"
                    >
                      Make offer
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void sendMessage(
                          'meetup',
                          'When and where on campus would be most convenient for us to meet and exchange this?'
                        )
                      }
                      className="btn-ghost-kinetic flex-1 whitespace-nowrap rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3 py-1.5 text-xs font-medium text-[#2B241E] hover:border-[#2F4A3A] sm:flex-none"
                    >
                      Plan meetup
                    </button>
                  </div>
                </div>

                <div
                  key={activeConv.id}
                  ref={scrollAreaRef}
                  className="animate-tab-panel min-h-0 flex-1 space-y-3 overflow-y-auto bg-[#F4EFE6]/70 px-4 py-4 sm:px-5 sm:py-5"
                >
                  {messages.length === 0 && (
                    <p className="py-12 text-center text-sm text-[#86786A]">
                      No messages yet. Ask a question, make an offer, or decide on a meetup time below.
                    </p>
                  )}
                  {messages.map((msg) => {
                    const isMine = msg.senderId === uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[76%] ${
                            isMine
                              ? 'bg-[#2F4A3A] text-white'
                              : msg.kind === 'order'
                              ? 'border border-[#2F4A3A]/30 bg-[#E9EFEA] text-[#2B241E]'
                              : 'border border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E]'
                          }`}
                        >
                          {msg.kind === 'offer' && (
                            <p
                              className={`mb-1 font-mono text-[11px] font-medium ${
                                isMine ? 'text-white/80' : 'text-[#2F4A3A]'
                              }`}
                            >
                              Offer · {formatPrice(msg.offerAmount)}
                            </p>
                          )}
                          {msg.kind === 'meetup' && (
                            <p
                              className={`mb-1 text-[11px] font-medium ${
                                isMine ? 'text-white/80' : 'text-[#65594E]'
                              }`}
                            >
                              Meetup note
                            </p>
                          )}
                          {msg.kind === 'order' && (
                            <p
                              className={`mb-1 text-[11px] font-semibold ${
                                isMine ? 'text-white/85' : 'text-[#2F4A3A]'
                              }`}
                            >
                              Order placed · Plan exchange
                            </p>
                          )}
                          <p className="leading-relaxed">{msg.text}</p>
                        </div>
                        <span className="mt-1 px-1 text-[11px] text-[#86786A]">
                          {isMine ? 'You' : msg.senderName}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {showOfferRow && (
                  <form
                    onSubmit={handleSubmitOffer}
                    className="flex flex-wrap items-center gap-2 border-t border-[#DDD3C4] bg-[#E9EFEA] px-4 py-3 sm:px-5"
                  >
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={offerAmount}
                      onChange={(e) => setOfferAmount(e.target.value)}
                      placeholder="Offer amount (₹)"
                      className="w-36 flex-1 rounded-lg border border-[#C7B9A5] bg-[#FCF9F4] px-3 py-1.5 font-mono text-sm text-[#2B241E] sm:flex-none"
                    />
                    <button
                      type="submit"
                      disabled={sending}
                      className="btn-kinetic rounded-lg bg-[#2F4A3A] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#23382C] disabled:opacity-50"
                    >
                      Send offer
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOfferRow(false)}
                      className="ml-auto text-xs text-[#65594E] hover:text-[#2B241E]"
                    >
                      Cancel
                    </button>
                  </form>
                )}

                {error && (
                  <p className="border-t border-[#8E352E]/20 bg-[#8E352E]/5 px-4 py-2 text-xs text-[#8E352E] sm:px-5">
                    {error}
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage('text');
                  }}
                  className="flex items-center gap-2 border-t border-[#DDD3C4] bg-[#FCF9F4] px-3 py-3 sm:px-4"
                >
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.maxMessageText}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Write a message..."
                    className="min-w-0 flex-1 rounded-lg border border-[#DDD3C4] px-3.5 py-2.5 text-sm text-[#2B241E]"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draftText.trim()}
                    className="btn-kinetic inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[#2F4A3A] px-3.5 text-sm font-medium text-white hover:bg-[#23382C] disabled:opacity-50 sm:px-4"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">Send</span>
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
