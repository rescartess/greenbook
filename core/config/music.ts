import type { Design } from "@/core/design/theme";

/**
 * Songs for the record in every page title (owner request 28 Nov 2026). Each design has its own list; a
 * design with no songs shows no record. Only the owner picks songs. Files live in public/music/.
 * Use only music we may publish: our own recordings, public-domain tunes, or tracks with a licence for
 * websites. The owner's first picks (Goth, the Godfather theme, Amélie's "Comptine", Let It Happen) are
 * copyrighted, so every design plays Jingle Bells until the owner chooses licensed tracks (28 Nov 2026).
 */
export type Song = { title: string; src: string };

// Jingle Bells (J. L. Pierpont, 1857, public domain), our own music-box and sleigh-bell recording.
const JINGLE: Song = { title: "Jingle Bells", src: "/music/jingle-bells.mp3" };

export const SONGS: Record<Design, Song[]> = {
  default: [JINGLE],
  strawberry: [JINGLE],
  premium: [JINGLE],
  study: [JINGLE],
  winter: [JINGLE],
};

/** Designs that have at least one song, so the record is shown there. */
export const DESIGNS_WITH_MUSIC = (Object.keys(SONGS) as Design[]).filter((d) => SONGS[d].length > 0);
