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
  bagBumpKey?: number;
  bagBtnRef?: RefObject<HTMLDivElement | null>;
}

export function Header({
  currentView,
  onNavigate,
  cartCount,
  onOpenCart,
  unreadMessages,
  bagBumpKey = 0,
  bagBtnRef,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: { view: AppView; label: string }[] = [
    { view: 'shop', label: 'Shop' },
    { view: 'resale', label: 'Resale' },
    { view: 'sell', label: 'Sell' },
    {
      view: 'messages',
      label: unreadMessages > 0 ? `Messages (${unreadMessages})` : 'Messages',
    },
    { view: 'account', label: 'Account' },
  ];

  const handleSelect = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#DFDFD7]/90 bg-[#F3F3EF]/85 shadow-[0_6px_24px_-16px_rgba(20,24,31,0.18)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6 lg:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          className="shrink-0 whitespace-nowrap font-display text-xl font-bold tracking-tight text-[#14181F] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.97]"
        >
          QuadMarket
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-7 md:flex"
        >
          {navItems.map((item) => {
            const active = currentView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleSelect(item.view)}
                className={`relative shrink-0 whitespace-nowrap py-1 text-sm transition-all duration-150 active:scale-[0.96] ${
                  active
                    ? 'font-semibold text-[#14181F]'
                    : 'font-medium text-[#555E68] hover:text-[#14181F]'
                }`}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#1B3B5F] transition-transform duration-200 origin-left ${
                    active ? 'scale-x-100' : 'scale-x-0'
                  }`}
                />
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex shrink-0 items-center gap-3">
          <div ref={bagBtnRef} key={bagBumpKey} className={bagBumpKey > 0 ? 'animate-bag-pop' : ''}>
            <RippleButton
              onClick={onOpenCart}
              className="btn-kinetic shrink-0 whitespace-nowrap rounded-lg bg-[#1B3B5F] px-4 py-2 text-sm font-medium text-white shadow-[0_6px_16px_-6px_rgba(27,59,95,0.45)] hover:bg-[#132C47]"
            >
              <span className="tabular-nums">Bag ({cartCount})</span>
            </RippleButton>
          </div>
          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="btn-ghost-kinetic inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#DFDFD7] bg-[#FFFFFF] text-[#14181F] md:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="animate-rise border-t border-[#DFDFD7] bg-[#FFFFFF] px-6 py-3 shadow-lg md:hidden"
        >
          <div className="flex flex-col divide-y divide-[#ECECE8]">
            {navItems.map((item) => {
              const active = currentView === item.view;
              return (
                <button
                  key={item.view}
                  type="button"
                  onClick={() => handleSelect(item.view)}
                  className={`flex h-11 items-center text-left text-sm transition-transform active:translate-x-1 ${
                    active ? 'font-semibold text-[#1B3B5F]' : 'font-medium text-[#555E68]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
