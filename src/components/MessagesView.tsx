import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, MessageSquare, Search, Send } from 'lucide-react';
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
  activeUserId?: string | null;
  conversations: ConversationRecord[];
  activeConversationId: string | null;
  localMessagesMap?: Record<string, ChatMessageRecord[]>;
  onSelectConversation: (id: string) => void;
  onSendLocalMessage?: (
    convId: string,
    kind: 'text' | 'offer' | 'meetup' | 'order',
    text: string,
    offerAmount: number
  ) => void;
  onMarkLocalRead?: (convId: string) => void;
  onSignIn: () => Promise<void>;
  onBrowseShop: () => void;
}

const QUICK_PROMPTS = [
  'Hi! Is this item still available?',
  'Can we meet near Central Library Steps today?',
  'Could you share any wear or accessory notes?',
];

export function MessagesView({
  user,
  activeUserId,
  conversations,
  activeConversationId,
  localMessagesMap = {},
  onSelectConversation,
  onSendLocalMessage,
  onMarkLocalRead,
  onSignIn,
  onBrowseShop,
}: MessagesViewProps) {
  const [messages, setMessages] = useState<ChatMessageRecord[]>([]);
  const [draftText, setDraftText] = useState('');
  const [offerAmount, setOfferAmount] = useState('');
  const [showOfferRow, setShowOfferRow] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(activeConversationId));

  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollBottomRef = useRef(false);

  const uid = user?.uid || activeUserId || null;
  const activeConv =
    conversations.find((c) => c.id === activeConversationId) || conversations[0] || null;
  const isLocalConv = Boolean(activeConv && activeConv.id.startsWith('local_'));

  const filteredConversations = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter((conv) => {
      const peerName = conv.buyerId === uid ? conv.sellerName : conv.buyerName;
      return `${peerName} ${conv.listingTitle} ${conv.lastMessageText}`
        .toLowerCase()
        .includes(q);
    });
  }, [conversations, threadSearch, uid]);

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
      setMessages(localMessagesMap[activeConv.id] || []);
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
  }, [uid, activeConv?.id, isLocalConv, localMessagesMap]);

  useEffect(() => {
    if (!uid || !activeConv) return;
    if (activeConv.unreadFor === uid) {
      if (isLocalConv) {
        onMarkLocalRead?.(activeConv.id);
        return;
      }
      void updateDoc(doc(db, 'conversations', activeConv.id), {
        unreadFor: '',
        updatedAt: serverTimestamp(),
      }).catch((err) => {
        handleFirestoreError(err, OperationType.UPDATE, `conversations/${activeConv.id}`);
      });
    }
  }, [uid, activeConv?.id, activeConv?.unreadFor, isLocalConv, onMarkLocalRead]);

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
      onSendLocalMessage?.(activeConv.id, kind, textToSend, numericOffer);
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
      setError('Enter a valid offer amount.');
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
      />
    );
  }

  return (
    <section className="animate-view-switch mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      {conversations.length === 0 ? (
        <div className="rounded-2xl border border-[#DDD3C4] bg-[#FCF9F4] px-6 py-16 text-center shadow-[0_14px_32px_-20px_rgba(43,36,30,0.14)]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DDD3C4] bg-[#F4EFE6] text-[#2F4A3A]">
            <MessageSquare className="h-5 w-5" />
          </div>
          <h2 className="mt-4 font-display text-xl font-semibold text-[#2B241E]">
            No conversations yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#65594E]">
            Tap Message on any listing in Shop to ask questions, propose an offer, or arrange a campus handover.
          </p>
          <button
            type="button"
            onClick={onBrowseShop}
            className="btn-kinetic mt-6 rounded-xl bg-[#2F4A3A] px-6 py-2.5 text-sm font-semibold text-[#FCF9F4] hover:bg-[#23382C]"
          >
            Browse Shop
          </button>
        </div>
      ) : (
        <div className="grid h-[calc(100dvh-10.5rem-env(safe-area-inset-bottom))] min-h-[400px] max-h-[760px] grid-cols-1 overflow-hidden rounded-2xl border border-[#DDD3C4] bg-[#FCF9F4] shadow-[0_18px_40px_-22px_rgba(43,36,30,0.18)] md:h-[calc(100dvh-8.5rem)] lg:grid-cols-12">
          {/* Conversation List Sidebar */}
          <div
            className={`flex min-h-0 flex-col border-[#DDD3C4] bg-[#FCF9F4] lg:col-span-4 lg:flex lg:border-r ${
              mobileShowThread ? 'hidden' : 'flex'
            }`}
          >
            <div className="border-b border-[#ECE4D7] p-3.5">
              <div className="flex items-center justify-between px-1 pb-2.5">
                <p className="text-xs font-semibold tracking-[0.08em] text-[#86786A] uppercase">
                  Inbox ({conversations.length})
                </p>
                {conversations.some((c) => c.unreadFor === uid) && (
                  <span className="text-xs font-semibold text-[#2F4A3A] tabular-nums">
                    {conversations.filter((c) => c.unreadFor === uid).length} unread
                  </span>
                )}
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#86786A]" />
                <input
                  type="search"
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder="Filter by item or student..."
                  aria-label="Filter conversations"
                  className="w-full rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] py-2 pr-3 pl-8 text-xs text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4]"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 divide-y divide-[#ECE4D7] overflow-y-auto">
              {filteredConversations.length === 0 ? (
                <p className="px-4 py-10 text-center text-xs text-[#86786A]">
                  No chats match &ldquo;{threadSearch}&rdquo;.
                </p>
              ) : (
                filteredConversations.map((conv) => {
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
                      className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                        isActive ? 'bg-[#E9EFEA]' : 'bg-[#FCF9F4] hover:bg-[#F7F3EC]'
                      }`}
                    >
                      <div className="h-12 w-14 shrink-0 overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#ECE4D7]">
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
                          <span className="shrink-0 font-mono text-[11px] font-semibold text-[#2B241E] tabular-nums">
                            {formatPrice(conv.listingPrice)}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="truncate text-xs font-medium text-[#4D4238]">
                            {conv.listingTitle}
                          </p>
                          {isUnread && (
                            <span className="shrink-0 text-[11px] font-semibold text-[#2F4A3A]">
                              Unread
                            </span>
                          )}
                        </div>
                        <p className="mt-1 truncate text-xs text-[#86786A]">
                          {conv.lastMessageText || 'Say hello to get started'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Chat Thread */}
          <div
            className={`flex min-h-0 flex-col bg-[#FCF9F4] lg:col-span-8 lg:flex ${
              mobileShowThread ? 'flex' : 'hidden'
            }`}
          >
            {activeConv && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DDD3C4] bg-[#FCF9F4] px-4 py-3.5 sm:px-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      aria-label="Back to all chats"
                      onClick={() => setMobileShowThread(false)}
                      className="btn-ghost-kinetic inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E] lg:hidden"
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <div className="h-11 w-14 shrink-0 overflow-hidden rounded-xl border border-[#DDD3C4] bg-[#ECE4D7]">
                      <ProductMedia
                        imageKey={activeConv.listingImageKey}
                        alt={activeConv.listingTitle}
                        className="h-full w-full"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-[#2B241E] sm:text-base">
                        {activeConv.listingTitle}
                      </p>
                      <p className="truncate text-xs text-[#65594E]">
                        {activeConv.buyerId === uid
                          ? `Seller: ${activeConv.sellerName}`
                          : `Buyer: ${activeConv.buyerName}`}{' '}
                        ·{' '}
                        <span className="font-mono font-semibold text-[#2B241E] tabular-nums">
                          {formatPrice(activeConv.listingPrice)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setShowOfferRow((prev) => !prev)}
                      className={`min-h-[38px] flex-1 whitespace-nowrap rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors sm:min-h-0 sm:flex-none ${
                        showOfferRow
                          ? 'border-[#2F4A3A] bg-[#E9EFEA] text-[#2F4A3A]'
                          : 'border-[#DDD3C4] bg-[#F7F3EC] text-[#2B241E] hover:border-[#2F4A3A]'
                      }`}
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
                      className="btn-ghost-kinetic min-h-[38px] flex-1 whitespace-nowrap rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-3.5 py-1.5 text-xs font-semibold text-[#2B241E] hover:border-[#2F4A3A] sm:min-h-0 sm:flex-none"
                    >
                      Plan meetup
                    </button>
                  </div>
                </div>

                {/* Solid High-Legibility Message Feed */}
                <div
                  key={activeConv.id}
                  ref={scrollAreaRef}
                  className="animate-tab-panel min-h-0 flex-1 space-y-3.5 overflow-y-auto bg-[#F7F3EC] px-4 py-5 sm:px-6"
                >
                  {messages.length === 0 && (
                    <div className="mx-auto max-w-md py-10 text-center">
                      <p className="font-display text-base font-semibold text-[#2B241E]">
                        Start the conversation
                      </p>
                      <p className="mt-1 text-xs text-[#65594E]">
                        Pick a quick starter below or type your own message.
                      </p>
                      <div className="mt-4 flex flex-col gap-2">
                        {QUICK_PROMPTS.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => void sendMessage('text', prompt)}
                            className="rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-4 py-2.5 text-xs font-medium text-[#2B241E] transition-colors hover:border-[#2F4A3A] hover:bg-[#E9EFEA]/55"
                          >
                            &ldquo;{prompt}&rdquo;
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {messages.map((msg) => {
                    const isMine = msg.senderId === uid;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm sm:max-w-[75%] ${
                            isMine
                              ? 'bg-[#2F4A3A] text-[#FCF9F4] shadow-sm'
                              : msg.kind === 'order'
                              ? 'border border-[#2F4A3A]/35 bg-[#E9EFEA] text-[#2B241E]'
                              : 'border border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E] shadow-[0_2px_6px_-4px_rgba(43,36,30,0.12)]'
                          }`}
                        >
                          {msg.kind === 'offer' && (
                            <p
                              className={`mb-1 font-mono text-[11px] font-semibold tabular-nums ${
                                isMine ? 'text-[#D4B483]' : 'text-[#2F4A3A]'
                              }`}
                            >
                              Offer · {formatPrice(msg.offerAmount)}
                            </p>
                          )}
                          {msg.kind === 'meetup' && (
                            <p
                              className={`mb-1 text-[11px] font-semibold ${
                                isMine ? 'text-[#FCF9F4]/85' : 'text-[#8C6A43]'
                              }`}
                            >
                              Meetup note
                            </p>
                          )}
                          {msg.kind === 'order' && (
                            <p
                              className={`mb-1 text-[11px] font-semibold ${
                                isMine ? 'text-[#FCF9F4]/85' : 'text-[#2F4A3A]'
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
                      className="w-40 flex-1 rounded-xl border border-[#C7B9A5] bg-[#FCF9F4] px-3 py-2 font-mono text-base text-[#2B241E] tabular-nums sm:flex-none sm:py-1.5 sm:text-sm"
                    />
                    <button
                      type="submit"
                      disabled={sending}
                      className="btn-kinetic min-h-[40px] rounded-xl bg-[#2F4A3A] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#23382C] disabled:opacity-50 sm:min-h-0"
                    >
                      Send offer
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowOfferRow(false)}
                      className="ml-auto text-xs font-medium text-[#4D4238] hover:text-[#2B241E]"
                    >
                      Cancel
                    </button>
                  </form>
                )}

                {error && (
                  <p className="border-t border-[#8E352E]/20 bg-[#8E352E]/8 px-4 py-2 text-xs text-[#8E352E] sm:px-5">
                    {error}
                  </p>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void sendMessage('text');
                  }}
                  className="flex items-center gap-2.5 border-t border-[#DDD3C4] bg-[#FCF9F4] px-4 py-3.5"
                >
                  <input
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.maxMessageText}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Write a message..."
                    className="min-w-0 flex-1 rounded-xl border border-[#DDD3C4] bg-[#F7F3EC] px-4 py-2.5 text-base text-[#2B241E] transition-colors focus:border-[#2F4A3A] focus:bg-[#FCF9F4] sm:text-sm"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draftText.trim()}
                    className="btn-kinetic inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[#2F4A3A] px-5 text-sm font-semibold text-[#FCF9F4] hover:bg-[#23382C] disabled:opacity-50 sm:h-10"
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
