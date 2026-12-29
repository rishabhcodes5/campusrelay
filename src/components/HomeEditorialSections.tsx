import { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  MessageSquare,
} from 'lucide-react';
import { CAMPUS_PICKUP_SPOTS } from '../data/storeCatalog';
import { RippleButton } from './MotionPrimitives';
import type { AppView } from '../types/marketplace';


/* 3. Deep Forest Contrast Split Banner (inspired by Aufrecht's dark feature section) */
export function CampusMeetupBanner({
  onNavigate,
}: {
  onNavigate: (view: AppView) => void;
}) {
  return (
    <section className="mx-auto mt-12 max-w-7xl px-4 sm:mt-16 sm:px-6 lg:px-8">
      <div className="editorial-dark-panel p-7 text-[#FCF9F4] sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#D4B483] uppercase">
              Built for Real Campus Life
            </p>
            <h2 className="mt-3 font-display text-2xl font-medium leading-[1.15] tracking-tight text-[#FCF9F4] sm:text-4xl [text-wrap:balance]">
              Meet at familiar campus spots, never off-site with strangers.
            </h2>
            <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-[#D8D3C8]">
              Every semester ends with calculators packed away, bikes left idle, and textbooks waiting for their next owner. Keep exchanges right inside the quad—with private messaging and zero personal phone exposure.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3.5">
              <RippleButton
                onClick={() => onNavigate('sell')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#FCF9F4] px-6 py-3 text-sm font-semibold text-[#1C2E24] shadow-sm transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#F4EFE6]"
              >
                List an item
                <ArrowRight className="h-4 w-4" />
              </RippleButton>
              <button
                type="button"
                onClick={() => onNavigate('messages')}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-medium text-[#FCF9F4] transition-colors hover:bg-white/10"
              >
                <MessageSquare className="h-4 w-4 text-[#D4B483]" />
                Open private chats
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6 lg:grid-cols-1">
            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-5 sm:p-6">
              <p className="text-xs font-semibold tracking-[0.1em] text-[#D4B483] uppercase">
                Popular Pickup Locations
              </p>
              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm text-[#FCF9F4]/90">
                {CAMPUS_PICKUP_SPOTS.map((spot) => (
                  <span key={spot} className="truncate">
                    {spot}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-5 sm:p-6">
              <p className="text-xs font-semibold tracking-[0.1em] text-[#D4B483] uppercase">
                Flexible Student Checkout
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-[#D8D3C8]">
                Pay via <strong className="font-semibold text-[#FCF9F4]">UPI</strong>,{' '}
                <strong className="font-semibold text-[#FCF9F4]">Card</strong>, or{' '}
                <strong className="font-semibold text-[#FCF9F4]">Pay at Meetup</strong> after inspecting the item in person.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* 4. Compact Key Numbers + Short 4-Step Strip */
const PROCESS_STEPS = [
  {
    number: '01',
    title: 'Browse or list',
    summary: 'Find gear or post with photos in minutes.',
  },
  {
    number: '02',
    title: 'Chat & offer',
    summary: 'Ask questions and agree on a fair price.',
  },
  {
    number: '03',
    title: 'Reserve or pay',
    summary: 'Use UPI, card, or Pay at Meetup.',
  },
  {
    number: '04',
    title: 'Meet on campus',
    summary: 'Inspect and hand over at a campus spot.',
  },
];

export function ExchangeMetricsAndSteps() {
  const metrics = [
    { value: '6', label: 'Campus Categories' },
    { value: '0%', label: 'Commission' },
    { value: '6', label: 'Pickup Hubs' },
    { value: '100%', label: 'Student-to-Student' },
  ];

  return (
    <section className="mx-auto mt-10 max-w-7xl space-y-5 px-4 sm:mt-12 sm:px-6 lg:px-8">
      {/* Compact 4-column Key Numbers Strip */}
      <div className="editorial-card grid grid-cols-2 divide-x divide-y divide-[#ECE4D7] sm:grid-cols-4 sm:divide-y-0">
        {metrics.map((metric) => (
          <div key={metric.label} className="px-4 py-4 text-center sm:px-5 sm:py-5">
            <p className="font-display text-2xl font-semibold tracking-tight text-[#2F4A3A] tabular-nums sm:text-3xl">
              {metric.value}
            </p>
            <p className="mt-1 text-xs font-medium text-[#65594E]">
              {metric.label}
            </p>
          </div>
        ))}
      </div>

      {/* Compact Horizontal 4-Step Strip */}
      <div className="editorial-card overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#ECE4D7] px-5 py-3.5 sm:px-6">
          <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
            How it works
          </p>
          <p className="text-xs text-[#65594E]">
            Four quick steps from listing to handover
          </p>
        </div>

        <ol className="grid grid-cols-1 divide-y divide-[#ECE4D7] sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {PROCESS_STEPS.map((step) => (
            <li key={step.number} className="flex items-start gap-3 px-5 py-4 sm:px-6">
              <span className="mt-0.5 shrink-0 font-mono text-xs font-semibold text-[#2F4A3A] tabular-nums">
                {step.number}.
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-sm font-semibold text-[#2B241E]">
                  {step.title}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#65594E]">
                  {step.summary}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* 5. Sticky-Left 2-Column FAQ Accordion (inspired by Aufrecht's "Gut zu wissen") */
const FAQ_ITEMS = [
  {
    q: 'Are phone numbers shared when I message or place an order?',
    a: 'No. Your email and phone number stay strictly private inside your account profile. All questions, price offers, and campus meetup arrangements happen inside CampusRelay Chats.',
  },
  {
    q: 'How can I pay for an item on CampusRelay?',
    a: 'You can check out using UPI, Card (Stripe or test verification), or choose Pay at Meetup to pay in cash or UPI after inspecting the item in person on campus.',
  },
  {
    q: 'Can I negotiate the price before buying?',
    a: 'Yes. Listings marked "Open to offers" let you open Chats and click "Make offer" to send a numeric price proposal directly to the seller.',
  },
  {
    q: 'Where do buyers and sellers usually meet?',
    a: 'We recommend public, high-footfall campus landmarks such as the Student Activity Centre, Central Library Steps, Canteen Courtyard, or Hostel Block B Lobby during daytime hours.',
  },
  {
    q: 'How do I mark my listing as sold after handing it over?',
    a: 'Open Account → My listings (or open your listing page) and click "Mark as Sold" to update its status immediately across Shop.',
  },
];

export function CampusFaqSection({
  onNavigate,
}: {
  onNavigate: (view: AppView) => void;
}) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <section
      aria-label="Frequently asked questions"
      className="mt-14 w-full border-y border-[#DDD3C4] bg-[#FCF9F4] sm:mt-20"
    >
      <div className="mx-auto w-full px-4 py-12 sm:px-6 sm:py-16 lg:px-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-4 lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
              Good to Know
            </p>
            <h2 className="mt-2 font-display text-2xl font-medium tracking-tight text-[#2B241E] sm:text-3xl [text-wrap:balance]">
              Common questions from students.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4D4238]">
              Clear answers on listing gear, negotiating safely, and meeting up across campus without sharing personal phone numbers.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('sell')}
                className="btn-kinetic whitespace-nowrap rounded-xl bg-[#2F4A3A] px-5 py-2.5 text-xs font-semibold text-[#FCF9F4] hover:bg-[#23382C] sm:text-sm"
              >
                Post a listing
              </button>
              <button
                type="button"
                onClick={() => onNavigate('messages')}
                className="btn-ghost-kinetic whitespace-nowrap rounded-xl border border-[#DDD3C4] bg-[#F4EFE6] px-5 py-2.5 text-xs font-semibold text-[#2B241E] hover:border-[#2F4A3A] sm:text-sm"
              >
                Go to Chats
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#E4DACB] border-t border-[#E4DACB] lg:col-span-8 lg:border-t-0">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div
                  key={item.q}
                  className={`transition-colors duration-150 ${
                    isOpen ? 'bg-[#F4EFE6]' : 'bg-[#FCF9F4] hover:bg-[#F7F3EC]'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-4 py-5 text-left sm:px-6"
                  >
                    <span className="font-display text-base font-semibold text-[#2B241E] sm:text-[18px]">
                      {item.q}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                        isOpen
                          ? 'border-[#2F4A3A] bg-[#2F4A3A] text-[#FCF9F4]'
                          : 'border-[#DDD3C4] bg-[#FCF9F4] text-[#65594E]'
                      }`}
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </span>
                  </button>
                  {isOpen && (
                    <div className="animate-tab-panel px-4 pb-5 sm:px-6">
                      <p className="max-w-3xl text-[15px] leading-relaxed text-[#4D4238]">
                        {item.a}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
