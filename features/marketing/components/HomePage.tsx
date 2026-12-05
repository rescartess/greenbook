import Link from "next/link";
import { SQB_CREDIT } from "@/core/config/practice";
import { Logo } from "@/core/design/ui";
import { BerryStripe, BtnLink, DesignPicker, HangingFlakes, Hearth, Snowflake, Sprinkles, Sticker, ThemeButton, WinterScene } from "@/core/shell";
import { featureTiles, HeroStack } from "./Features";
import { HangingPass } from "./HangingPass";
import { FeatureRing, Journey, type Station } from "./Journey";
import { JOURNEY_END } from "./hero3d/path";
import { Showcase } from "./Showcase";

/**
 * The first page visitors see. Sixth pass (owner request 29 Nov 2026: "it still doesn't look 3D ... you move
 * inside, outside or sideways as if you are moving in a 3D place ... completely rebuild it into 3D"): the
 * whole page is one journey (Journey.tsx). The screen stays put; scrolling flies through a 3D world: into the
 * sphere of answer keys around the chrome Q, out the other side, on past drifting keys and through rings. Each
 * part comes out of the depth from one side, holds, and flies past: the profile and leaderboard, six features
 * on a turning ring, the design dial, profiles, and the closing pass. Very few words.
 */

const NAV = [
  { href: "#why", label: "Why us" },
  { href: "#designs", label: "Designs" },
  { href: "#profiles", label: "Profiles" },
];

function Title({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <h2 className={`text-[40px] font-extrabold leading-[1] tracking-[-0.045em] sm:text-[64px] ${className}`}>{children}</h2>;
}

// Where each part sits on the journey, in screens of scrolling (kept in step with PATH_STOPS in the engine).
const STATIONS: Station[] = [
  {
    id: "top",
    label: "Top",
    at: 0,
    hold: 0.3,
    side: 0,
    className: "fp-station-full",
    back: (
      <>
        <HangingFlakes variant="hero" />
        <div className="fp-hero-glow pointer-events-none absolute inset-0" />
        {/* The name, huge, across the bottom; the sphere floats in front of it. */}
        <h1 className="fp-masthead pointer-events-none absolute inset-x-0 bottom-[4svh] mx-auto w-full max-w-[1440px] select-none whitespace-nowrap px-5 text-center text-[15vw] font-extrabold leading-[0.78] tracking-[-0.065em] text-ink sm:px-8 lg:text-[min(15vw,216px)]">
          <span className="fp-word-1">Quantum</span>
          <span className="fp-word-2">Test</span>
        </h1>
      </>
    ),
    children: (
      <div className="relative mx-auto flex h-full w-full max-w-[1440px] flex-col px-5 pt-[88px] sm:px-8 sm:pt-[96px] lg:flex-row lg:items-center lg:px-12 xl:px-[120px]">
        <div className="relative z-10 pt-12 sm:pt-16 lg:w-[46%] lg:pb-40 lg:pt-0 xl:w-[44%]">
          <p className="text-[64px] font-extrabold leading-[0.9] tracking-[-0.055em] text-ink sm:text-[104px] lg:text-[clamp(88px,8vw,116px)]">
            They not
            <br />
            <span className="fp-accent">like us.</span>
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <BtnLink href="/login" className="h-12 px-8 text-[16px]">
              Start
              <Sticker emoji="🍓" size={18} tilt={0} />
              <Snowflake size={18} className="wm-only" />
            </BtnLink>
            <BtnLink href="#why" tone="quiet" className="h-12 px-7 text-[16px]">
              Why us?
            </BtnLink>
          </div>
        </div>
        {/* The sphere is drawn where this box is (the journey reads its place and size). */}
        <div
          data-sphere-slot
          className="mx-auto my-4 aspect-square w-[min(100%,430px,46svh)] shrink-0 sm:w-[min(100%,520px,50svh)] lg:absolute lg:right-[6%] lg:top-[56%] lg:my-0 lg:w-[min(46vw,72svh,740px)] lg:-translate-y-1/2"
        />
        <ol className="fp-facts pointer-events-none absolute right-12 top-[112px] z-10 hidden space-y-1 text-right font-mono text-[12px] text-graphite lg:block xl:right-[120px] xl:top-[120px]">
          <li>(01) Free.</li>
          <li>(02) Adaptive.</li>
          <li>(03) 200 to 800.</li>
        </ol>
        <p className="pointer-events-none absolute bottom-[calc(4svh+15vw*0.8)] left-5 z-10 font-mono text-[12px] text-graphite sm:left-8 lg:bottom-[calc(4svh+min(15vw,216px)*0.8)] lg:left-12 xl:left-[120px]">
          Touch the sphere. Press a key.
        </p>
      </div>
    ),
  },
  {
    id: "rank",
    label: "Ranked",
    at: 1.0,
    hold: 0.5,
    side: 1,
    children: (
      <div className="mx-auto grid w-full max-w-[1320px] items-center gap-10 xl:grid-cols-12 xl:gap-12">
        <div className="text-[48px] font-extrabold leading-[0.96] tracking-[-0.05em] text-ink sm:text-[72px] xl:col-span-5 xl:text-[clamp(60px,5.8vw,84px)]">
          <p>Your name.</p>
          <p className="text-graphite">Ranked.</p>
        </div>
        <div className="xl:col-span-7">
          <HeroStack />
        </div>
      </div>
    ),
  },
  {
    id: "why",
    label: "Why us",
    at: 2.0,
    hold: 2.0,
    side: -1,
    children: (
      <div className="mx-auto grid w-full max-w-[1320px] items-center gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="text-[44px] font-extrabold leading-[0.96] tracking-[-0.05em] text-ink sm:text-[64px] lg:col-span-5 lg:text-[clamp(56px,5.4vw,80px)]">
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
        <div className="lg:col-span-7">
          <FeatureRing tiles={featureTiles()} index={2} />
        </div>
      </div>
    ),
  },
  {
    id: "designs",
    label: "Designs",
    at: 4.6,
    hold: 0.5,
    side: 1,
    children: (
      <div className="fp-dial mx-auto max-w-[1248px] overflow-hidden rounded-[28px] px-5 py-12 sm:px-10 sm:py-16">
        <div className="mx-auto max-w-[1100px]">
          <Title>
            Pick a mood.
            <br />
            <span className="opacity-60">Watch this page obey.</span>
          </Title>
          <DesignPicker className="fp-dial-picker mt-10 [&>legend]:sr-only [&>p]:sr-only" />
          <p className="mt-6 text-[15px] opacity-60">The test screen doesn’t care. It stays test day.</p>
        </div>
      </div>
    ),
  },
  {
    id: "profiles",
    label: "Profiles",
    at: 5.7,
    hold: 0.5,
    side: -1,
    children: (
      <div className="mx-auto grid w-full max-w-[1200px] items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-14">
        <Title className="text-ink">
          Make it yours.
          <br />
          <span className="text-graphite">Photo. Bio. Rank.</span>
        </Title>
        <Showcase />
      </div>
    ),
  },
  {
    id: "start",
    label: "Start",
    at: 6.8,
    hold: 0.6,
    side: 1,
    children: (
      <div className="fp-ink-card fp-closing relative mx-auto flex w-full max-w-[1248px] flex-col items-start gap-6 overflow-hidden rounded-[28px] px-6 pb-16 pt-0 sm:px-12 sm:pb-24 lg:min-h-[540px] lg:justify-center lg:pt-24">
        <Hearth className="pointer-events-none absolute inset-x-0 bottom-0" />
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
    ),
  },
];

export function HomePage() {
  return (
    <div className="gb-colors fp-display relative min-h-dvh overflow-x-clip bg-canvas">
      <Sprinkles roomy />
      <BerryStripe />
      <WinterScene home />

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

      <Journey stations={STATIONS} end={JOURNEY_END} />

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
              © 2026 QuantumTest<span className="rp-only"> · made with 🍓</span><span className="wm-only"> · Happy New Year <Snowflake size={13} className="inline-block align-[-2px]" /></span>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
