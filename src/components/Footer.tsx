import { CAMPUS_PICKUP_SPOTS } from '../data/storeCatalog';
import { CATEGORIES } from '../types/marketplace';
import type { AppView, CategoryId } from '../types/marketplace';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onSelectCategory: (category: CategoryId) => void;
}

export function Footer({ onNavigate, onSelectCategory }: FooterProps) {
  return (
    <footer className="border-t border-[#2F4A3A] bg-[#1C2E24] pb-[calc(4.75rem+env(safe-area-inset-bottom))] text-[#FCF9F4] md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-4">
            <p className="font-brand text-xl font-extrabold tracking-[-0.03em] text-[#FCF9F4]">
              CampusRelay
            </p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#D8D3C8]">
              A calm, student-to-student campus exchange where textbooks, bikes, electronics, and dorm essentials find another semester.
            </p>
            <p className="mt-5 text-xs font-medium text-[#D4B483]">
              Zero listing fees · Campus pickup hubs
            </p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#D4B483] uppercase">
              Categories
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#D8D3C8]">
              {CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat.id)}
                    className="transition-colors hover:text-[#FCF9F4] hover:underline"
                  >
                    {cat.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#D4B483] uppercase">
              Navigate
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#D8D3C8]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="transition-colors hover:text-[#FCF9F4] hover:underline"
                >
                  Shop listings
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('sell')}
                  className="transition-colors hover:text-[#FCF9F4] hover:underline"
                >
                  Sell an item
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('messages')}
                  className="transition-colors hover:text-[#FCF9F4] hover:underline"
                >
                  Chats
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="transition-colors hover:text-[#FCF9F4] hover:underline"
                >
                  Student account
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-4">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#D4B483] uppercase">
              Verified Meetup Spots
            </h3>
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-[#D8D3C8]">
              {CAMPUS_PICKUP_SPOTS.map((spot) => (
                <span key={spot} className="truncate">
                  {spot}
                </span>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#B9B3A6]">
              Agree on your meetup time and spot inside chat before heading over.
            </p>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-2 border-t border-white/12 pt-6 text-xs text-[#B9B3A6] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} CampusRelay</p>
          <p>Student-to-student campus exchange</p>
        </div>
      </div>
    </footer>
  );
}
