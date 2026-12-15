import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo } from "@/core/design/ui";
import { BottomTabs } from "./SideNav";
import { ProfileLink } from "./ProfileLink";
import { ThemeButton } from "./ThemeButton";
import { BerryStripe, Sprinkles } from "./stickers";
import { MidnightScene } from "./midnight";
import { NavProgress } from "./nav-progress";
import { StrawberryScene } from "./strawberry";
import { WinterScene } from "./winter";

/**
 * The logged-in frame around the exam pages: a flush side panel (laptops), an icon rail
 * (narrow windows) or a bottom bar (phones). `nav` is the SideNav, passed in so its
 * signed-in parts can load behind a Suspense boundary.
 */
export function Shell({ nav, children }: { nav: ReactNode; children: ReactNode }) {
  return (
    <div className="gb-colors relative flex min-h-dvh bg-canvas">
      <StrawberryScene />
      <Sprinkles />
      <BerryStripe />
      <WinterScene />
      <MidnightScene />
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      {nav}
      <main className="relative min-w-0 flex-1 px-4 pb-28 pt-4 sm:px-8 sm:pb-12 sm:pt-8 nav:px-10">
        <div className="mx-auto max-w-[1280px]">
          <div className="mb-6 flex items-center justify-between sm:hidden">
            <Link href="/" className="text-ink">
              <Logo size={28} />
            </Link>
            <span className="flex gap-1">
              <ThemeButton />
              <Suspense fallback={<span className="h-8 w-8" />}>
                <ProfileLink />
              </Suspense>
            </span>
          </div>
          {children}
        </div>
      </main>
      <Suspense fallback={null}>
        <BottomTabs />
      </Suspense>
    </div>
  );
}
