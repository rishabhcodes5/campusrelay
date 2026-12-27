import type { RefObject } from 'react';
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

  return (
    <header className="sticky top-0 z-40 border-b border-[#DDD3C4]/85 bg-[#FCF9F4]/92 shadow-[0_6px_22px_-16px_rgba(43,36,30,0.2)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-brand shrink-0 whitespace-nowrap text-[19px] font-extrabold tracking-[-0.03em] text-[#2B241E] transition-all hover:opacity-75 active:scale-[0.98] sm:text-[21px]"
        >
          CampusRelay
        </button>

        {/* Zone 2: Exact 4 core sections — Shop, Sell, Chats, Account (desktop; mobile uses bottom tab bar) */}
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
                className={`relative shrink-0 whitespace-nowrap py-1.5 text-sm transition-all duration-200 active:scale-[0.96] ${
                  active
                    ? 'font-semibold text-[#2B241E]'
                    : 'font-medium text-[#65594E] hover:text-[#2B241E]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute right-0 bottom-0 left-0 h-[2px] origin-left rounded-full bg-[#2F4A3A] transition-transform duration-300 ease-out ${
                    active ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex shrink-0 items-center">
          <div ref={bagBtnRef} key={bagBumpKey} className={bagBumpKey > 0 ? 'animate-bag-pop' : ''}>
            <RippleButton
              onClick={onOpenCart}
              className="btn-kinetic min-h-[40px] shrink-0 whitespace-nowrap rounded-lg bg-[#2F4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#23382C] sm:min-h-0 sm:text-sm"
            >
              <span className="tabular-nums">Bag ({cartCount})</span>
            </RippleButton>
          </div>
        </div>
      </div>
    </header>
  );
}
