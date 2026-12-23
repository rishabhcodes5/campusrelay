import { CATEGORIES } from '../types/marketplace';
import type { AppView, CategoryId } from '../types/marketplace';

interface FooterProps {
  onNavigate: (view: AppView) => void;
  onSelectCategory: (category: CategoryId) => void;
}

export function Footer({ onNavigate, onSelectCategory }: FooterProps) {
  return (
    <footer className="mt-20 border-t border-[#E2E2DC] bg-[#FFFFFF]">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-14 sm:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div>
          <p className="font-display text-lg font-bold tracking-tight text-[#14181F]">
            QuadMarket
          </p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#59616B]">
            Everyday campus essentials alongside verified student-to-student resale for books, stationery, electronics, clothing, and bicycles.
          </p>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-[#14181F]">Categories</h3>
          <ul className="mt-3 space-y-2 text-sm text-[#59616B]">
            {CATEGORIES.map((cat) => (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  className="hover:text-[#14181F] hover:underline"
                >
                  {cat.label}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-[#14181F]">Marketplace</h3>
          <ul className="mt-3 space-y-2 text-sm text-[#59616B]">
            <li>
              <button type="button" onClick={() => onNavigate('shop')} className="hover:text-[#14181F] hover:underline">
                Campus Store
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('resale')} className="hover:text-[#14181F] hover:underline">
                Student Resale
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('sell')} className="hover:text-[#14181F] hover:underline">
                List an Item
              </button>
            </li>
            <li>
              <button type="button" onClick={() => onNavigate('messages')} className="hover:text-[#14181F] hover:underline">
                Peer Messaging
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="font-display text-sm font-semibold text-[#14181F]">Campus Meetup Safety</h3>
          <p className="mt-3 text-sm leading-relaxed text-[#59616B]">
            Exchange resale items in well-lit public campus locations such as the Student Union Desk, Main Library Steps, or Dining Commons Courtyard.
          </p>
        </div>
      </div>

      <div className="border-t border-[#ECECE8]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-2 px-6 py-5 text-xs text-[#78808A] sm:flex-row sm:items-center lg:px-8">
          <p>© {new Date().getFullYear()} QuadMarket Campus Exchange</p>
          <p>Free pickup at Student Union Desk · Verified checkout gateway</p>
        </div>
      </div>
    </footer>
  );
}
