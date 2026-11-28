import { MusicProvider } from "@/core/shell";

/** Every student page shares one music player, so songs keep playing from page to page. */
export default function StudentPagesLayout({ children }: { children: React.ReactNode }) {
  return <MusicProvider>{children}</MusicProvider>;
}
