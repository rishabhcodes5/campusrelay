import { CATEGORIES } from '../types/marketplace';
import type { AppView, CategoryId } from '../types/marketplace';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onSelectCategory: (category: CategoryId) => void;
}

export function Footer({ onNavigate, onSelectCategory }: FooterProps) {
  return (
    <footer className="mt-14 border-t border-[#DDD3C4]/85 bg-[#FCF9F4]/92 pb-20 backdrop-blur-md sm:mt-20 md:pb-0">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-2 sm:gap-10 sm:px-6 lg:grid-cols-4 lg:px-8">
        <div>
          <p className="font-brand text-xl font-extrabold tracking-[-0.03em] text-[#2B241E]">
            CampusRelay
          </p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#65594E]">
            The campus exchange where everyday student gear finds a second semester.
          </p>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-[#2B241E]">Categories</h3>
          <ul className="mt-3 space-y-2 text-sm text-[#65594E]">
            {CATEGORIES.map((cat) => (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className="hover:text-[#2B241E] hover:underline"
                >
                  {cat.label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-[#2B241E]">Navigate</h3>
          <ul className="mt-3 space-y-2 text-sm text-[#65594E]">
            <li>
              <button type="button" onClick={() => onNavigate('shop')} className="hover:text-[#2B241E] hover:underline">
                Shop
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('sell')} className="hover:text-[#2B241E] hover:underline">
                Sell an item
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('messages')} className="hover:text-[#2B241E] hover:underline">
                Chats
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('account')} className="hover:text-[#2B241E] hover:underline">
                Account
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-[#2B241E]">Built on trust</h3>
          <p className="mt-3 text-sm leading-relaxed text-[#65594E]">
            Contact details stay private. Settle questions, offers, and your meetup spot inside chat.
          </p>
        </div>
      </div>

      <div className="border-t border-[#ECE4D7]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-4 py-5 text-xs text-[#86786A] sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} CampusRelay</p>
          <p>Student-to-student campus exchange</p>
        </div>
      </div>
    </footer>
  );
}
