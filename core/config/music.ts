import type { Design } from "@/core/design/theme";

/**
 * Songs for the record in every page title (owner request 28 Nov 2026). Each design has its own list; a
 * design with no songs shows no record. Only the owner picks songs. Files live in public/music/.
 * Use only music we may publish: our own recordings, public-domain tunes, or tracks with a licence for
 * websites. The owner's first picks (Goth, the Godfather theme, Amélie's "Comptine", Let It Happen) are
 * copyrighted, so on 29 Nov 2026 the owner asked for our own pieces in the same mood instead. They are
 * written and recorded by us in code (outside the repo, /home/claude/music/*.py): our own melodies,
 * nothing taken from the original songs.
 */
export type Song = { title: string; src: string };

// Jingle Bells (J. L. Pierpont, 1857; public domain): our own orchestra arrangement, 16 Dec 2026, after the
// owner didn't like the Air Force Band's recording. Played note by note with recordings of real instruments
// (violins, clarinet, horns, trumpet, harp, glockenspiel, sleigh bells) from VSCO 2 Community Edition, which
// is CC0: free for any use. Score and player: scripts/jingle-bells/.
const JINGLE: Song = { title: "Jingle Bells", src: "/music/jingle-bells-orchestra.mp3" };

export const SONGS: Record<Design, Song[]> = {
  // Midnight (owner request 15 Dec 2026): the slow dark wave that was Blue's "Blue Hour" (deep pads,
  // half-time drums, a bell melody in the dark), renamed "Event Horizon".
  midnight: [{ title: "Event Horizon", src: "/music/event-horizon.mp3" }],
  // Blue (15 Dec 2026, "calming ... like Interstellar but not this ticking sound"): soft organ flutes and
  // warm pads with a slow arpeggio, no clock.
  default: [{ title: "Quiet Orbit", src: "/music/quiet-orbit.mp3" }],
  // A French café waltz: piano, toy piano and accordion.
  strawberry: [{ title: "Petit Matin", src: "/music/petit-matin.mp3" }],
  // An old-film Sicilian waltz: tremolo mandolin, guitar and strings.
  premium: [{ title: "Velvet Room", src: "/music/velvet-room.mp3" }],
  // Dreamy psychedelic synth-pop with a record-skip break.
  study: [{ title: "Phase Shift", src: "/music/phase-shift.mp3" }],
  winter: [JINGLE],
};

/** Designs that have at least one song, so the record is shown there. */
export const DESIGNS_WITH_MUSIC = (Object.keys(SONGS) as Design[]).filter((d) => SONGS[d].length > 0);
