
import { CAMPUS_PICKUP_SPOTS } from '../data/storeCatalog';
import { CATEGORIES } from '../types/marketplace';
import type { AppView, CategoryId } from '../types/marketplace';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onSelectCategory: (category: CategoryId) => void;
}

export function Footer({ onNavigate, onSelectCategory }: FooterProps) {
  return (
    <footer className="mt-16 border-t border-[#DDD3C4]/90 bg-[#FCF9F4]/92 pb-20 backdrop-blur-md sm:mt-24 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-4">
            <p className="font-brand text-xl font-extrabold tracking-[-0.03em] text-[#2B241E]">
              CampusRelay
            </p>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#65594E]">
              A calm, student-to-student campus exchange where textbooks, bikes, electronics, and dorm essentials find another semester.
            </p>
            <p className="mt-5 text-xs font-medium text-[#8C6A43]">
              Zero listing fees · Private campus messaging
            </p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
              Categories
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#65594E]">
              {CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat.id)}
                    className="transition-colors hover:text-[#2B241E] hover:underline"
                  >
                    {cat.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
              Navigate
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm text-[#65594E]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('shop')}
                  className="transition-colors hover:text-[#2B241E] hover:underline"
                >
                  Shop listings
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('sell')}
                  className="transition-colors hover:text-[#2B241E] hover:underline"
                >
                  Sell an item
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('messages')}
                  className="transition-colors hover:text-[#2B241E] hover:underline"
                >
                  Private chats
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className="transition-colors hover:text-[#2B241E] hover:underline"
                >
                  Student account
                </button>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-4">
            <h3 className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
              Verified Meetup Spots
            </h3>
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-[#65594E]">
              {CAMPUS_PICKUP_SPOTS.map((spot) => (
                <span key={spot} className="truncate">
                  {spot}
                </span>
              ))}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-[#86786A]">
              Phone numbers stay hidden at all times. Agree on your meetup time and spot inside chat.
            </p>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-2 border-t border-[#ECE4D7] pt-6 text-xs text-[#86786A] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} CampusRelay</p>
          <p>Student-to-student campus exchange</p>
        </div>
      </div>
    </footer>
  );
}
