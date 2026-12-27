import { useState } from 'react';
import { ArrowRight, Bell, Lock, MessageSquare, ShieldCheck, UserCheck } from 'lucide-react';
import { RippleButton } from './MotionPrimitives';
import { DEFAULT_DEMO_PROFILE } from '../data/demoMarketplace';

interface LoginViewProps {
  onGoogleSignIn: () => Promise<void>;
  onEnterDemo: (name: string, email: string) => void;
  title?: string;
  subtitle?: string;
}

export function LoginView({
  onGoogleSignIn,
  onEnterDemo,
  title = 'Sign in to CampusRelay',
  subtitle = 'Buy with confidence, manage your listings, and coordinate campus handovers privately.',
}: LoginViewProps) {
  const [demoName, setDemoName] = useState(DEFAULT_DEMO_PROFILE.displayName);
  const [demoEmail, setDemoEmail] = useState(DEFAULT_DEMO_PROFILE.campusEmail);

  const handleDemoSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = demoName.trim() || DEFAULT_DEMO_PROFILE.displayName;
    const cleanEmail = demoEmail.trim() || DEFAULT_DEMO_PROFILE.campusEmail;
    onEnterDemo(cleanName, cleanEmail);
  };

  return (
    <section className="animate-view-switch mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8 lg:py-16">
      <div className="grid grid-cols-1 items-stretch gap-7 lg:grid-cols-12 lg:gap-10">
        {/* Left editorial welcome */}
        <div className="flex flex-col justify-center lg:col-span-5">
          <p className="text-xs font-medium tracking-wide text-[#8C6A43]">
            Member access
          </p>
          <h1 className="mt-2.5 font-display text-2xl font-medium tracking-tight text-[#2B241E] sm:text-4xl [text-wrap:balance]">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#65594E] sm:mt-4 sm:text-[15px]">
            {subtitle}
          </p>

          <ul className="mt-6 space-y-3 text-sm text-[#65594E] sm:mt-8 sm:space-y-3.5">
            <li className="flex items-start gap-2.5">
              <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
              <span>Instant alerts the moment someone orders your item.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
              <span>Settle prices and meetup spots in chat — numbers stay private.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
              <span>One calm place for purchases, sales, and saved finds.</span>
            </li>
          </ul>
        </div>

        {/* Right sign-in & demo account card */}
        <div className="vellum-panel rounded-2xl p-5 sm:p-8 lg:col-span-7">
          <div>
            <p className="text-xs font-medium text-[#65594E]">Recommended</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-[#2B241E]">
              Continue with Google
            </h2>
            <button
              type="button"
              onClick={() => void onGoogleSignIn()}
              className="btn-kinetic mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-[#2F4A3A] px-5 py-3 text-sm font-medium text-[#FCF9F4] hover:bg-[#23382C]"
            >
              Sign in with Google
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="my-6 flex items-center gap-3 text-xs text-[#86786A] sm:my-7">
            <span className="h-px flex-1 bg-[#DDD3C4]" />
            <span>or explore with a demo login</span>
            <span className="h-px flex-1 bg-[#DDD3C4]" />
          </div>

          <form onSubmit={handleDemoSubmit} className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-lg border border-[#DDD3C4] bg-[#E9EFEA]/70 px-3.5 py-2.5 text-xs text-[#2B241E]">
              <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
              <span>
                <strong>Demo Student Account</strong> — pre-loaded with sample purchases, sales, alerts, and chats.
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="demo-name" className="text-xs font-medium text-[#2B241E]">
                  Display name
                </label>
                <input
                  id="demo-name"
                  required
                  maxLength={60}
                  value={demoName}
                  onChange={(e) => setDemoName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
                />
              </div>
              <div>
                <label htmlFor="demo-email" className="text-xs font-medium text-[#2B241E]">
                  Campus email
                </label>
                <input
                  id="demo-email"
                  type="email"
                  required
                  value={demoEmail}
                  onChange={(e) => setDemoEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DDD3C4] bg-[#FCF9F4] px-3.5 py-2.5 text-sm text-[#2B241E]"
                />
              </div>
            </div>

            <RippleButton
              type="submit"
              className="btn-ghost-kinetic flex w-full items-center justify-center gap-2 rounded-lg border border-[#2F4A3A] bg-[#FCF9F4] px-5 py-3 text-sm font-semibold text-[#2F4A3A] hover:bg-[#E9EFEA]"
            >
              Enter Demo Account
            </RippleButton>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-[#86786A]">
              <Lock className="h-3 w-3 shrink-0" />
              <span>Runs locally in your browser — no real password or payment needed.</span>
            </p>
          </form>
        </div>
      </div>
    </section>
  );
}
