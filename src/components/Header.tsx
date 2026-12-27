import { useState } from 'react';
import type { RefObject } from 'react';
import { Menu, X } from 'lucide-react';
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#DDD3C4]/85 bg-[#FCF9F4]/88 shadow-[0_6px_22px_-16px_rgba(43,36,30,0.22)] backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:h-16 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="font-brand shrink-0 whitespace-nowrap text-[19px] font-extrabold tracking-[-0.03em] text-[#2B241E] transition-all hover:opacity-75 active:scale-[0.98] sm:text-[21px]"
        >
          CampusRelay
        </button>

        {/* Zone 2: Exact 4 core sections — Shop, Sell, Chats, Account */}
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
                onClick={() => handleSelect(item.view)}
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
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <div ref={bagBtnRef} key={bagBumpKey} className={bagBumpKey > 0 ? 'animate-bag-pop' : ''}>
            <RippleButton
              onClick={onOpenCart}
              className="btn-kinetic shrink-0 whitespace-nowrap rounded-lg bg-[#2F4A3A] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#23382C] sm:px-4 sm:text-sm"
            >
              <span className="tabular-nums">Bag ({cartCount})</span>
            </RippleButton>
          </div>
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="btn-ghost-kinetic inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E] md:hidden sm:h-10 sm:w-10"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="animate-tab-panel border-t border-[#DDD3C4] bg-[#FCF9F4]/98 px-4 py-2 shadow-[0_14px_30px_-14px_rgba(43,36,30,0.22)] backdrop-blur-md md:hidden"
        >
          <div className="flex flex-col divide-y divide-[#ECE4D7]">
            {navItems.map((item) => {
              const active =
                currentView === item.view || (item.view === 'shop' && currentView === 'home');
              return (
                <button
                  key={item.view}
                  type="button"
                  onClick={() => handleSelect(item.view)}
                  className={`flex min-h-[46px] items-center justify-between px-1 text-left text-[15px] transition-colors active:bg-[#ECE4D7]/50 ${
                    active ? 'font-semibold text-[#2F4A3A]' : 'font-medium text-[#65594E]'
                  }`}
                >
                  <span>{item.label}</span>
                  {active && <span className="h-1.5 w-1.5 rounded-full bg-[#2F4A3A]" />}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
