import Link from "next/link";
import { SQB_CREDIT } from "@/core/config/practice";
import { Logo } from "@/core/design/ui";
import { BerryStripe, BtnLink, DesignPicker, Fireworks, Sprinkles, Sticker, ThemeButton, Village, WinterScene } from "@/core/shell";
import { FeatureGrid, HeroStack } from "./Features";
import { HangingPass } from "./HangingPass";
import { HeroScene } from "./hero3d/HeroScene";
import { Showcase } from "./Showcase";

/**
 * The first page visitors see (owner request 28 Nov 2026, fifth pass: "3D moving, premium, cool, minimalistic,
 * cold, unique, mysterious", ideas from a reference video). Very few words. Hero: answer keys lock into a sphere
 * around a chrome Q over the giant name (hero3d/). Then the profile and leaderboard, six features under "Why us?",
 * the design dial and profiles, each rising out of depth as it scrolls in, and a closing banner with a hanging pass.
 */

const NAV = [
  { href: "#why", label: "Why us" },
  { href: "#designs", label: "Designs" },
  { href: "#profiles", label: "Profiles" },
];

function Title({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`text-[40px] font-extrabold leading-[1] tracking-[-0.045em] sm:text-[64px] ${className}`}>{children}</h2>;
}

export function HomePage() {
  return (
    <div className="gb-colors fp-display relative min-h-dvh overflow-x-clip bg-canvas">
      <Sprinkles roomy />
      <BerryStripe />
      <WinterScene roomy />

      <header className="sticky top-3 z-40 px-3 sm:top-4 sm:px-6">
        <nav className="fp-glass mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-3 rounded-full border border-hairline pl-4 pr-2 sm:h-16 sm:pl-6">
          <Link href="/" className="text-ink">
            <Logo size={28} wordmarkClassName="text-[19px]" />
          </Link>
          <div className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="fp-label rounded-full px-3.5 py-2 text-[14px] font-semibold text-ink-soft transition-colors hover:bg-mist hover:text-ink">
                {n.label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <ThemeButton />
            <Link href="/login" className="fp-label hidden rounded-full px-3.5 py-2 text-[14px] font-semibold text-ink-soft hover:text-ink sm:inline">
              Log in
            </Link>
            <BtnLink href="/login" className="h-10 sm:h-11">
              Start
            </BtnLink>
          </div>
        </nav>
      </header>

      {/* Hero (always dark, owner request 28 Nov 2026: "3D moving, premium, cold, mysterious"): the line on the
          left, answer keys locking into a sphere around a chrome Q on the right, the name across the bottom. */}
      <section className="fp-dark fp-hero relative -mt-[88px] flex min-h-[100svh] flex-col overflow-hidden pt-[88px] sm:-mt-[96px] sm:pt-[96px]">
        <Fireworks />
        <div className="fp-hero-glow pointer-events-none absolute inset-0" />
        <HeroScene />
        <div className="relative mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-5 sm:px-8 lg:px-12 xl:flex-row xl:items-center xl:px-[120px]">
          <div className="relative z-10 pt-12 sm:pt-16 xl:w-[44%] xl:pb-40 xl:pt-0">
            <p className="text-[64px] font-extrabold leading-[0.9] tracking-[-0.055em] sm:text-[104px] lg:text-[clamp(88px,8vw,116px)]">
              They not
              <br />
              <span className="fp-accent">like us.</span>
            </p>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <BtnLink href="/login" className="h-12 px-8 text-[16px]">
                Start
                <Sticker emoji="🍓" size={18} tilt={0} />
                <Sticker design="winter" emoji="🎁" size={18} tilt={0} />
              </BtnLink>
              <BtnLink href="#why" tone="quiet" className="h-12 px-7 text-[16px]">
                Why us?
              </BtnLink>
            </div>
          </div>
          {/* The sphere is drawn where this box is (HeroScene reads its place and size). */}
          <div
            data-sphere-slot
            className="mx-auto my-4 aspect-square w-[min(100%,430px,52svh)] shrink-0 sm:w-[min(100%,520px,56svh)] xl:absolute xl:right-[4%] xl:top-[63%] xl:my-0 xl:w-[min(48vw,76svh,760px)] xl:-translate-y-1/2"
          />
          <ol className="fp-facts pointer-events-none absolute right-[120px] top-12 z-10 hidden space-y-1 text-right font-mono text-[12px] text-graphite xl:block">
            <li>(01) Free.</li>
            <li>(02) Adaptive.</li>
            <li>(03) 200 to 800.</li>
          </ol>
          <p className="pointer-events-none relative z-10 mb-3 font-mono text-[12px] text-graphite xl:absolute xl:bottom-6 xl:left-[120px] xl:mb-0">
            Touch the sphere. Press a key.
          </p>
        </div>

        {/* The name, huge, across the bottom; the sphere passes in front of it. */}
        <h1 className="fp-masthead pointer-events-none relative z-[4] mx-auto w-full max-w-[1440px] select-none whitespace-nowrap px-5 text-center text-[15vw] font-extrabold leading-[0.78] tracking-[-0.065em] sm:px-8 lg:text-[min(15vw,216px)]">
          <span className="fp-word-1">Quantum</span>
          <span className="fp-word-2">Test</span>
        </h1>
      </section>

      {/* The dashboard's profile and leaderboard (owner request 28 Nov 2026, 10:33), rising out of the dark. */}
      <section id="rank" className="fp-dark relative overflow-hidden px-5 pb-4 pt-28 sm:px-8 sm:pb-8 sm:pt-40">
        <div className="relative mx-auto grid max-w-[1320px] items-center gap-14 xl:grid-cols-12 xl:gap-12">
          <div className="relative z-10 text-[52px] font-extrabold leading-[0.96] tracking-[-0.05em] sm:text-[80px] xl:col-span-5 xl:text-[clamp(60px,5.8vw,84px)]">
            <p>Your name.</p>
            <p className="text-graphite">Ranked.</p>
          </div>
          <div className="fp-depth xl:col-span-7">
            <HeroStack />
          </div>
        </div>
      </section>

      {/* Second page: what it does. Why us? Explore. */}
      <section id="why" className="fp-dark relative scroll-mt-24 overflow-hidden px-5 py-24 sm:px-8 sm:py-32">
        <div className="relative mx-auto grid max-w-[1320px] items-center gap-14 lg:grid-cols-12 lg:gap-12">
          <div className="relative z-10 text-[52px] font-extrabold leading-[0.96] tracking-[-0.05em] sm:text-[80px] lg:order-2 lg:col-span-5 lg:text-[clamp(60px,5.8vw,84px)] lg:sticky lg:top-28 lg:self-start lg:pt-10">
            <p className="text-graphite">Why us?</p>
            <p>
              <Link href="/login" className="fp-accent underline decoration-[0.06em] underline-offset-[0.12em] transition-opacity hover:opacity-80">
                Explore.
              </Link>
            </p>
            <p>
              Not another
              <br />
              prep site.
            </p>
          </div>
          <div className="lg:order-1 lg:col-span-7">
            <FeatureGrid />
          </div>
        </div>
      </section>

      {/* Design dial */}
      <section id="designs" className="relative scroll-mt-24 px-3 sm:px-6">
        <div className="fp-dial fp-depth mx-auto max-w-[1248px] overflow-hidden rounded-[28px] px-5 py-16 sm:px-10 sm:py-24">
          <div className="mx-auto max-w-[1100px]">
            <Title>
              Pick a mood.
              <br />
              <span className="opacity-60">Watch this page obey.</span>
            </Title>
            <DesignPicker className="fp-dial-picker mt-12 [&>legend]:sr-only [&>p]:sr-only" />
            <p className="mt-6 text-[15px] opacity-60">The test screen doesn’t care. It stays test day.</p>
          </div>
        </div>
      </section>

      {/* Profiles */}
      <section id="profiles" className="relative scroll-mt-24 px-5 py-24 sm:px-8 sm:py-32">
        <div className="mx-auto grid max-w-[1200px] items-center gap-14 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <Title>
            Make it yours.
            <br />
            <span className="text-graphite">Photo. Bio. Rank.</span>
          </Title>
          <div className="fp-depth">
            <Showcase />
          </div>
        </div>
      </section>

      {/* Closing: the line on the left, a QuantumTest pass hanging on a cord on the right. */}
      <section className="relative px-3 pb-6 sm:px-6">
        <div className="fp-ink-card fp-closing relative mx-auto flex max-w-[1248px] flex-col items-start gap-6 overflow-hidden rounded-[28px] px-6 pb-20 pt-0 sm:px-12 sm:pb-28 lg:min-h-[560px] lg:justify-center lg:pt-28">
          <Village className="pointer-events-none absolute inset-x-0 bottom-0 opacity-90" />
          <HangingPass className="self-center lg:absolute lg:right-[4%] lg:top-0 xl:right-[7%]" />
          <div className="relative">
            <h2 className="text-[64px] font-extrabold leading-[0.9] tracking-[-0.055em] sm:text-[112px] lg:text-[112px] xl:text-[136px]">Your choice.</h2>
            <p className="mt-7 text-[20px] leading-snug opacity-70 sm:text-[24px]">
              We don’t sell hope.
              <br />
              We give it.
            </p>
            <Link href="/login" className="fp-label mt-10 inline-flex h-14 items-center rounded-[var(--fp-r-btn)] bg-paper px-8 text-[17px] font-bold text-ink transition-transform hover:-translate-y-0.5">
              Start
            </Link>
          </div>
        </div>
      </section>

      <footer className="relative px-5 sm:px-8">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-start justify-between gap-6 py-10 text-[13px] leading-normal text-graphite">
          <div className="max-w-[640px] space-y-1.5">
            <Logo size={24} wordmarkClassName="text-[16px]" />
            <p className="pt-2">SAT is a registered trademark of the College Board, which is not affiliated with QuantumTest.</p>
            <p>SQB topics: {SQB_CREDIT}</p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            <p className="flex gap-4">
              <Link href="/privacy" className="hover:text-ink">Privacy</Link>
              <Link href="/terms" className="hover:text-ink">Terms</Link>
            </p>
            <p>
              © 2026 QuantumTest<span className="rp-only"> · made with 🍓</span><span className="wm-only"> · Happy New Year 🎆</span>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
