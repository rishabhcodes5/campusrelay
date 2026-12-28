import { ArrowRight, Bell, Lock, MessageSquare, ShieldCheck } from 'lucide-react';
import { RippleButton } from './MotionPrimitives';

interface LoginViewProps {
  onGoogleSignIn: () => Promise<void>;
  title?: string;
  subtitle?: string;
}

export function LoginView({
  onGoogleSignIn,
  title = 'Sign in to CampusRelay',
  subtitle = 'Buy with confidence, manage your listings, and coordinate campus handovers privately.',
}: LoginViewProps) {
  return (
    <section className="animate-view-switch mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-16 lg:px-8">
      <div className="editorial-card p-6 sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.14em] text-[#8C6A43] uppercase">
              Member Access
            </p>
            <h1 className="mt-2.5 font-display text-2xl font-medium tracking-tight text-[#2B241E] sm:text-4xl [text-wrap:balance]">
              {title}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[#65594E] sm:mt-4 sm:text-[15px]">
              {subtitle}
            </p>

            <ul className="mt-6 space-y-3.5 text-sm text-[#65594E] sm:mt-8">
              <li className="flex items-start gap-3">
                <Bell className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
                <span>Instant alerts the moment someone orders your item.</span>
              </li>
              <li className="flex items-start gap-3">
                <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
                <span>Settle prices and meetup spots in chat — numbers stay private.</span>
              </li>
              <li className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2F4A3A]" />
                <span>One calm place for purchases, listings, and saved finds.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#DDD3C4] bg-[#F4EFE6]/85 p-6 sm:p-8 lg:col-span-6">
            <p className="text-xs font-semibold tracking-[0.1em] text-[#86786A] uppercase">
              Campus Account
            </p>
            <h2 className="mt-1.5 font-display text-xl font-semibold text-[#2B241E]">
              Continue with Google
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#65594E]">
              Use your Google account to list items, save favorites across devices, message sellers, and track orders.
            </p>

            <RippleButton
              type="button"
              onClick={() => void onGoogleSignIn()}
              className="btn-kinetic mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2F4A3A] px-5 py-3.5 text-sm font-semibold text-[#FCF9F4] hover:bg-[#23382C]"
            >
              Sign in with Google
              <ArrowRight className="h-4 w-4" />
            </RippleButton>

            <p className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-[#86786A]">
              <Lock className="h-3 w-3 shrink-0" />
              <span>Your email and phone number are never shown publicly.</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
