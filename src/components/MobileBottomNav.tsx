
import { MessageSquare, PlusCircle, Store, User } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { AppView } from '../types/marketplace';

interface MobileBottomNavProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  unreadMessages: number;
  unreadNotifications: number;
}

interface NavTabSpec {
  view: AppView;
  label: string;
  Icon: LucideIcon;
  badge?: number;
}

export function MobileBottomNav({
  currentView,
  onNavigate,
  unreadMessages,
  unreadNotifications,
}: MobileBottomNavProps) {
  const tabs: NavTabSpec[] = [
    { view: 'shop', label: 'Shop', Icon: Store },
    { view: 'sell', label: 'Sell', Icon: PlusCircle },
    { view: 'messages', label: 'Chats', Icon: MessageSquare, badge: unreadMessages },
    { view: 'account', label: 'Account', Icon: User, badge: unreadNotifications },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="pb-mobile-nav fixed inset-x-0 bottom-0 z-40 border-t border-[#DDD3C4]/90 bg-[#FCF9F4]/95 shadow-[0_-6px_22px_-14px_rgba(43,36,30,0.2)] backdrop-blur-md md:hidden"
    >
      <div className="grid h-14 grid-cols-4 items-center">
        {tabs.map(({ view, label, Icon, badge = 0 }) => {
          const active =
            currentView === view ||
            (view === 'shop' && (currentView === 'home' || currentView === 'product'));
          return (
            <button
              key={view}
              type="button"
              onClick={() => onNavigate(view)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex h-full min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 transition-colors active:scale-[0.95] ${
                active ? 'text-[#2F4A3A]' : 'text-[#65594E]'
              }`}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className="h-[20px] w-[20px]"
                  strokeWidth={active ? 2.2 : 1.75}
                />
                {badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[#8E352E] px-1 text-[10px] font-semibold leading-4 text-white tabular-nums">
                    {badge > 9 ? '9+' : badge}
                  </span>
                )}
              </span>
              <span
                className={`text-[11px] leading-none tracking-tight ${
                  active ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[2px] w-8 rounded-b-full bg-[#2F4A3A]"
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
