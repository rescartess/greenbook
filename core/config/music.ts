import type { Design } from "@/core/design/theme";

/**
 * Songs for the dashboard's record (owner request 28 Nov 2026). Each design has its own list; a design
 * with no songs shows no record. Only the owner picks songs. Files live in public/music/.
 * Use only music we may publish: our own recordings, public-domain tunes, or tracks with a licence for websites.
 */
export type Song = { title: string; src: string };

export const SONGS: Record<Design, Song[]> = {
  default: [],
  strawberry: [],
  premium: [],
  study: [],
  // Jingle Bells (J. L. Pierpont, 1857, public domain), our own music-box and sleigh-bell recording.
  winter: [{ title: "Jingle Bells", src: "/music/jingle-bells.mp3" }],
};

/** Designs that have at least one song, so the record is shown there. */
export const DESIGNS_WITH_MUSIC = (Object.keys(SONGS) as Design[]).filter((d) => SONGS[d].length > 0);
