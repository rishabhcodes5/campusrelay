import { useState } from 'react';
import {
  ArrowRight,
  Bell,
  ChevronDown,
  Lock,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { CAMPUS_PICKUP_SPOTS } from '../data/storeCatalog';
import { RippleButton } from './MotionPrimitives';
import type { AppView } from '../types/marketplace';

/* 1. Four-item Architectural Highlights Strip (inspired by Aufrecht's top trust strip) */
export function TrustHighlightsStrip() {
  const highlights = [
    {
      Icon: Wallet,
      title: 'Zero listing fees',
      detail: 'Keep 100% of every student sale on campus.',
    },
    {
      Icon: Lock,
      title: 'Private in-app chat',
      detail: 'Phone numbers stay hidden from public view.',
    },
    {
      Icon: MapPin,
      title: '6 campus pickup spots',
      detail: 'Exchange safely at Library, SAC, or Canteen.',
    },
    {
      Icon: Bell,
      title: 'Instant order alerts',
      detail: 'Buyers and sellers coordinate handoffs fast.',
    },
  ];

  return (
    <section
      aria-label="CampusRelay exchange highlights"
      className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 sm:pb-8 lg:px-8"
    >
      <div className="editorial-card grid grid-cols-1 divide-y divide-[#DDD3C4]/85 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {highlights.map(({ Icon, title, detail }) => (
          <div key={title} className="flex items-start gap-3.5 px-5 py-4 sm:px-6 sm:py-5">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#DDD3C4] bg-[#F4EFE6] text-[#2F4A3A]">
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#2B241E]">{title}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#65594E]">{detail}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}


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

/* 4. Four-Column Numbers Strip + Interactive 4-Step Process Stepper (inspired by Aufrecht's stats + step tips) */
const PROCESS_STEPS = [
  {
    number: '1',
    title: 'Browse or list in minutes',
    summary: 'Filter by department, gear category, or budget—or publish your own item with up to 4 real photos.',
    tip: 'Listings with natural daylight photos and filled-in condition specs sell much faster during the first two weeks of semester.',
  },
  {
    number: '2',
    title: 'Chat & negotiate privately',
    summary: 'Ask follow-up questions or send a fair counter-offer without exposing your phone number.',
    tip: 'Use the "Make offer" shortcut inside Chats so the seller sees your exact offer amount highlighted cleanly.',
  },
  {
    number: '3',
    title: 'Reserve or pay securely',
    summary: 'Add items to your bag and confirm with UPI, card checkout, or Pay at Meetup.',
    tip: 'Applying CAMPUS10 or FINALS15 in the bag drawer gives instant student savings on qualifying orders.',
  },
  {
    number: '4',
    title: 'Meet & inspect on campus',
    summary: 'Agree on a public campus landmark between lectures, inspect the item, and wrap up the handoff.',
    tip: 'Once handed over, sellers can toggle the listing from Available to Sold in one click from Account.',
  },
];

export function ExchangeMetricsAndSteps() {
  const [activeStep, setActiveStep] = useState(0);

  const metrics = [
    { value: '6', label: 'Campus Categories' },
    { value: '0%', label: 'Platform Commission' },
    { value: '6', label: 'Verified Meetup Hubs' },
    { value: '100%', label: 'Private Phone Numbers' },
  ];

  return (
    <section className="mx-auto mt-12 max-w-7xl space-y-8 px-4 sm:mt-16 sm:space-y-10 sm:px-6 lg:px-8">
      {/* 4-column Key Numbers Strip */}
      <div className="editorial-card grid grid-cols-2 divide-x divide-y divide-[#ECE4D7] sm:grid-cols-4 sm:divide-y-0">
        {metrics.map((metric) => (
          <div key={metric.label} className="px-5 py-6 text-center sm:px-6 sm:py-8">
            <p className="font-display text-3xl font-semibold tracking-tight text-[#2F4A3A] tabular-nums sm:text-4xl">
              {metric.value}
            </p>
            <p className="mt-1.5 text-xs font-medium text-[#65594E] sm:text-sm">
              {metric.label}
            </p>
          </div>
        ))}
      </div>

      {/* Interactive 4-Step Stepper */}
      <div className="editorial-card p-6 sm:p-8 lg:p-10">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
              Step by Step
            </p>
            <h2 className="mt-2 font-display text-2xl font-medium tracking-tight text-[#2B241E] sm:text-3xl [text-wrap:balance]">
              From listing to campus handover
            </h2>
          </div>
          <p className="text-xs font-medium text-[#86786A]">
            Select any step below for a practical tip.
          </p>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PROCESS_STEPS.map((step, idx) => {
            const selected = activeStep === idx;
            return (
              <button
                key={step.number}
                type="button"
                onClick={() => setActiveStep(idx)}
                className={`flex flex-col rounded-2xl border p-5 text-left transition-all duration-200 ${
                  selected
                    ? 'border-[#2F4A3A] bg-[#E9EFEA]/75 shadow-[0_10px_24px_-16px_rgba(47,74,58,0.35)]'
                    : 'border-[#ECE4D7] bg-[#F4EFE6]/70 hover:border-[#C7B9A5]'
                }`}
              >
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-full font-mono text-xs font-semibold tabular-nums ${
                    selected
                      ? 'bg-[#2F4A3A] text-[#FCF9F4]'
                      : 'border border-[#DDD3C4] bg-[#FCF9F4] text-[#2B241E]'
                  }`}
                >
                  {step.number}
                </span>
                <h3 className="mt-4 font-display text-base font-semibold text-[#2B241E]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#65594E]">
                  {step.summary}
                </p>
              </button>
            );
          })}
        </div>

        <div
          key={activeStep}
          className="animate-tab-panel mt-5 flex items-start gap-3 rounded-xl border border-[#DDD3C4] bg-[#F4EFE6] px-4 py-3.5 sm:px-5"
        >
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
          <p className="text-xs leading-relaxed text-[#2B241E] sm:text-sm">
            <span className="font-semibold">Tip for step {PROCESS_STEPS[activeStep].number}: </span>
            {PROCESS_STEPS[activeStep].tip}
          </p>
        </div>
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
    <section className="mx-auto mt-12 max-w-7xl px-4 sm:mt-16 sm:px-6 lg:px-8">
      <div className="editorial-card p-6 sm:p-8 lg:p-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-5 lg:sticky lg:top-24 lg:self-start">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
              Good to Know
            </p>
            <h2 className="mt-2 font-display text-2xl font-medium tracking-tight text-[#2B241E] sm:text-3xl [text-wrap:balance]">
              Common questions from students.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#65594E]">
              Everything you need to know about listing gear, negotiating safely, and meeting up across campus.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('sell')}
                className="btn-kinetic rounded-xl bg-[#2F4A3A] px-5 py-2.5 text-xs font-semibold text-[#FCF9F4] hover:bg-[#23382C] sm:text-sm"
              >
                Post a listing
              </button>
              <button
                type="button"
                onClick={() => onNavigate('messages')}
                className="btn-ghost-kinetic rounded-xl border border-[#DDD3C4] bg-[#FCF9F4] px-5 py-2.5 text-xs font-semibold text-[#2B241E] hover:border-[#2F4A3A] sm:text-sm"
              >
                Go to Chats
              </button>
            </div>
          </div>

          <div className="divide-y divide-[#ECE4D7] lg:col-span-7">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div key={item.q} className="py-4 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 py-1 text-left"
                  >
                    <span className="font-display text-base font-semibold text-[#2B241E] sm:text-[17px]">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[#65594E] transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#2F4A3A]' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <p className="animate-tab-panel mt-2.5 pr-6 text-sm leading-relaxed text-[#65594E]">
                      {item.a}
                    </p>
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
