import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import {
  Home,
  Menu,
  MessageSquare,
  PlusCircle,
  ShoppingBag,
  Store,
  User,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { RippleButton } from './MotionPrimitives';
import type { AppView } from '../types/marketplace';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  cartCount: number;
  onOpenCart: () => void;
  unreadMessages: number;
  unreadNotifications: number;
  bagBumpKey?: number;
  bagBtnRef?: RefObject<HTMLDivElement | null>;
}

export function Header({
  currentView,
  onNavigate,
  cartCount,
  onOpenCart,
  unreadMessages,
  unreadNotifications,
  bagBumpKey = 0,
  bagBtnRef,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  const navItems: { view: AppView; label: string }[] = [
    { view: 'shop', label: 'Shop' },
    { view: 'sell', label: 'Sell' },
    {
      view: 'messages',
      label: unreadMessages > 0 ? `Chats (${unreadMessages})` : 'Chats',
    },
    {
      view: 'account',
      label: unreadNotifications > 0 ? `Account (${unreadNotifications})` : 'Account',
    },
  ];

  const compactMenuItems: {
    view: AppView;
    label: string;
    Icon: LucideIcon;
    count?: number;
  }[] = [
    { view: 'home', label: 'Home', Icon: Home },
    { view: 'shop', label: 'Shop', Icon: Store },
    { view: 'sell', label: 'Sell an item', Icon: PlusCircle },
    { view: 'messages', label: 'Chats', Icon: MessageSquare, count: unreadMessages },
    { view: 'account', label: 'Account', Icon: User, count: unreadNotifications },
  ];

  useEffect(() => {
    setMenuOpen(false);
  }, [currentView]);

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleMenuNavigate = (view: AppView) => {
    setMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#DDD3C4]/90 bg-[#FCF9F4]/92 shadow-[0_4px_20px_-14px_rgba(43,36,30,0.18)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:h-16 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-brand shrink-0 whitespace-nowrap text-[19px] font-extrabold tracking-[-0.03em] text-[#2B241E] transition-opacity hover:opacity-75 active:scale-[0.98] sm:text-[21px]"
        >
          CampusRelay
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-8 md:flex"
        >
          {navItems.map((item) => {
            const active =
              currentView === item.view || (item.view === 'shop' && currentView === 'home');
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                className={`relative shrink-0 whitespace-nowrap py-2 text-sm transition-colors duration-150 ${
                  active
                    ? 'font-semibold text-[#2B241E]'
                    : 'font-medium text-[#65594E] hover:text-[#2B241E]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute right-0 bottom-0 left-0 h-[2px] origin-left rounded-full bg-[#2F4A3A] transition-transform duration-200 ease-out ${
                    active ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Compact Menu icon + Bag icon */}
        <div className="flex shrink-0 items-center gap-2">
          {/* 1. Menu symbol with compact curved dropdown box */}
          <div ref={menuWrapRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className={`btn-ghost-kinetic inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors ${
                menuOpen
                  ? 'border-[#2F4A3A] bg-[#E9EFEA] text-[#2F4A3A]'
                  : 'border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E] hover:border-[#2F4A3A]'
              }`}
            >
              {menuOpen ? <X className="h-[18px] w-[18px]" /> : <Menu className="h-[18px] w-[18px]" />}
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Quick menu"
                className="animate-modal-in absolute top-[calc(100%+0.625rem)] right-0 z-50 w-56 overflow-hidden rounded-2xl border border-[#DDD3C4] bg-[#FCF9F4] p-1.5 shadow-[0_18px_40px_-14px_rgba(43,36,30,0.28)]"
              >
                <div className="space-y-0.5">
                  {compactMenuItems.map(({ view, label, Icon, count = 0 }) => {
                    const active = currentView === view;
                    return (
                      <button
                        key={view}
                        type="button"
                        role="menuitem"
                        onClick={() => handleMenuNavigate(view)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${
                          active
                            ? 'bg-[#E9EFEA] font-semibold text-[#2F4A3A]'
                            : 'font-medium text-[#2B241E] hover:bg-[#F4EFE6]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? 'text-[#2F4A3A]' : 'text-[#65594E]'
                            }`}
                          />
                          <span className="whitespace-nowrap">{label}</span>
                        </span>
                        {count > 0 && (
                          <span className="font-mono text-xs font-semibold text-[#8E352E] tabular-nums">
                            {count > 99 ? '99+' : count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-1.5 border-t border-[#ECE4D7] pt-1.5">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenCart();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#2B241E] transition-colors hover:bg-[#F4EFE6]"
                  >
                    <span className="flex items-center gap-2.5">
                      <ShoppingBag className="h-4 w-4 shrink-0 text-[#65594E]" />
                      <span className="whitespace-nowrap">Shopping bag</span>
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#2F4A3A] tabular-nums">
                      {cartCount}
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 2. Bag symbol button */}
          <div ref={bagBtnRef} key={bagBumpKey} className={`relative ${bagBumpKey > 0 ? 'animate-bag-pop' : ''}`}>
            <RippleButton
              onClick={onOpenCart}
              aria-label={`Open bag (${cartCount} ${cartCount === 1 ? 'item' : 'items'})`}
              className="btn-kinetic inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#2F4A3A] text-[#FCF9F4] hover:bg-[#23382C]"
            >
              <ShoppingBag className="h-[18px] w-[18px]" />
            </RippleButton>
            {cartCount > 0 && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1.5 -right-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full border-2 border-[#FCF9F4] bg-[#8E352E] px-1 font-mono text-[10px] font-bold leading-none text-[#FCF9F4] tabular-nums"
              >
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
