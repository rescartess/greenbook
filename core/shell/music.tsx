"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { DESIGNS_WITH_MUSIC, SONGS, type Song } from "@/core/config/music";
import { useDesign } from "@/core/design/theme";

/**
 * Music on the student pages (owner request 28 Nov 2026): on by default, keeps playing from page to page
 * (the provider sits in app/(app)/layout.tsx, above every subject page), and stops only when the student
 * taps the record. Test and practice screens are outside it, so they are always silent. Browsers don't let
 * a page make sound before the person has clicked or typed once. The home page's "Begin the journey" and
 * "Sign in" call `unlockMusic()` in that click (owner request 15 Dec 2026: "play automatically when they
 * enter the dashboard, every time a person opens the website"), so the song starts as the dashboard opens;
 * someone who comes straight to a student page sees "Tap to play" and the first click anywhere starts it.
 * Stopping it holds for this visit only (sessionStorage); the next visit plays again.
 * It pauses whenever the site is hidden or closed (another tab or app, a locked phone) and resumes on return.
 */

type State = "off" | "waiting" | "playing";
type Music = { state: State; song: Song | null; toggle: () => void };

const MusicContext = createContext<Music | null>(null);
const PREF = "music";

function wantsMusic() {
  try {
    return sessionStorage.getItem(PREF) !== "off";
  } catch {
    return true;
  }
}
function remember(on: boolean) {
  try {
    sessionStorage.setItem(PREF, on ? "on" : "off");
    localStorage.removeItem(PREF); // the old "off for good" setting, from before 15 Dec 2026
  } catch {
    // Storage can be blocked (private mode); the choice still holds for this visit.
  }
}

// A tiny silent sound, played during a click so the browser lets this audio element make sound later.
const SILENCE =
  "data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
type Unlocked = Window & { __qtAudio?: HTMLAudioElement };

/** The one audio element of the site, made (and unlocked) by a click on the home page if there was one. */
function sharedAudio() {
  const w = window as Unlocked;
  if (!w.__qtAudio) w.__qtAudio = new Audio();
  return w.__qtAudio;
}

/**
 * Call inside a click (the home page's buttons): the browser then lets the music start on the next page
 * without another click. Safe to call more than once; does nothing if the student stopped the music.
 */
export function unlockMusic() {
  if (!wantsMusic()) return;
  try {
    const a = sharedAudio();
    if (a.src && !a.src.startsWith("data:")) return;
    a.src = SILENCE;
    a.play().then(() => a.pause(), () => {});
  } catch {
    // No audio here: the first click on the next page starts it instead.
  }
}

/** The audio player itself, kept outside React so it survives re-renders. */
function createPlayer(onState: (s: State) => void, onEnded: () => void) {
  let audio: HTMLAudioElement | null = null;
  let want = false;
  let song: Song | null = null;
  let count = 0;
  let unarm: (() => void) | null = null;
  let hiddenPause = false;

  const start = () => {
    if (!song) return;
    if (!audio) {
      audio = sharedAudio();
      audio.volume = 0.45;
      // Nothing is downloaded until the song really plays (21 Dec 2026). With "auto" the whole song (1 to 2 MB)
      // came down on every visit, also for students whose browser was still waiting for a first click and who
      // never gave one. play() fetches what it needs by itself the moment the browser lets it start.
      audio.preload = "none";
      audio.onended = onEnded;
    }
    audio.loop = count === 1;
    if (!audio.src.endsWith(song.src)) audio.src = song.src;
    audio.play().then(
      () => {
        onState("playing");
        unarm?.();
      },
      () => {
        if (!want) return;
        onState("waiting");
        // Blocked until the person clicks or types once: start on that first touch.
        if (unarm) return;
        const go = (e: Event) => {
          if ((e.target as Element | null)?.closest?.(".qt-disc")) return; // the record handles its own tap
          if (want) start();
        };
        const events = ["pointerup", "touchend", "keydown", "click"] as const;
        events.forEach((t) => document.addEventListener(t, go, { capture: true }));
        unarm = () => {
          events.forEach((t) => document.removeEventListener(t, go, { capture: true }));
          unarm = null;
        };
      },
    );
  };

  return {
    setSong(next: Song | null, n: number) {
      const changed = next?.src !== song?.src;
      song = next;
      count = n;
      if (changed && want && audio) start();
    },
    play() {
      want = true;
      start();
    },
    stop() {
      want = false;
      hiddenPause = false;
      unarm?.();
      audio?.pause();
      onState("off");
    },
    /** The site is hidden (another tab or app, the phone locked) or being closed: go quiet. */
    hide() {
      if (audio && !audio.paused) {
        audio.pause();
        hiddenPause = true;
      }
    },
    /** Back on the site: carry on if the music was playing before. */
    show() {
      if (hiddenPause && want) start();
      hiddenPause = false;
    },
  };
}

export function MusicProvider({ children }: { children: ReactNode }) {
  const { design } = useDesign();
  const songs = SONGS[design];
  const [state, setState] = useState<State>("off");
  const [index, setIndex] = useState(0);
  const song = songs.length ? songs[index % songs.length] : null;
  const [player] = useState(() => createPlayer(setState, () => setIndex((i) => i + 1)));

  // Another design (or the next song in its list): switch to it.
  useEffect(() => player.setSong(song, songs.length), [player, song, songs.length]);

  // On by default: try to play as soon as the pages open. Leaving them (a test, a practice) stops it.
  useEffect(() => {
    if (wantsMusic()) player.play();
    return () => player.stop();
  }, [player]);

  // Leaving the site, switching tabs or apps, or locking the phone pauses it (owner, 29 Nov 2026: "the
  // song is still playing when I close the website"); coming back resumes it.
  useEffect(() => {
    const onVisibility = () => (document.visibilityState === "hidden" ? player.hide() : player.show());
    const onLeave = () => player.hide();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("pageshow", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("pageshow", onVisibility);
    };
  }, [player]);

  const toggle = useCallback(() => {
    remember(state !== "playing");
    if (state === "playing") player.stop();
    else player.play();
  }, [state, player]);

  return <MusicContext.Provider value={{ state, song, toggle }}>{children}</MusicContext.Provider>;
}

/** How far into the song we are, 0 to 1 (0 when nothing is loaded yet). */
function songProgress() {
  const a = (window as Unlocked).__qtAudio;
  if (!a || !a.duration || !Number.isFinite(a.duration) || a.src.startsWith("data:")) return 0;
  return Math.min(1, Math.max(0, a.currentTime / a.duration));
}

/**
 * The record in every page title's top-right corner. Tap to play or stop. It moves like a real record
 * player (owner, 19 Dec 2026: "its the disc thats moving not the stick, make the stick moving"): the record
 * turns in place; on play the arm swings over and sets down on the outer edge, then creeps toward the
 * label as the song goes on (`--qt-track`, 0 to 1), swaying a hair once per turn of the record, as arms do
 * on a record that sits a little off-centre; when the song starts again it swings back to the edge, and on
 * stop it returns to its rest. When stopped or waiting the record pulses so students see it can be pressed.
 *
 * The record only turns, it never leaves its place (owner, 20 Dec 2026: "it is still the disk ... moving out of its
 * position ... the disk only rotates"). It used to be turned about a point given in the drawing's units
 * (`transform-origin: 50px 50px`); Safari's engine puts such a point in the wrong place as soon as the page is
 * zoomed in or out, so the record swung 40 to 80 px around its place (measured in WebKit; nothing at exactly 100%,
 * nothing in Chrome). Now the record is drawn around 0,0 and the arm from its base at 0,0, each put in place by a
 * fixed shift, and CSS turns them about 0,0: there is no turning point left to get wrong.
 */
export function MusicDisc() {
  const music = useContext(MusicContext);
  const disc = useRef<HTMLButtonElement>(null);
  const playing = music?.state === "playing";

  // The arm follows the song: read where the song is twice a second and hand it to the CSS.
  useEffect(() => {
    const el = disc.current;
    if (!el || !playing) return;
    const follow = () => el.style.setProperty("--qt-track", songProgress().toFixed(4));
    follow();
    const timer = window.setInterval(follow, 500);
    return () => window.clearInterval(timer);
  }, [playing]);

  if (!music) return null;
  const { state, song, toggle } = music;
  const caption = !song ? "" : playing ? song.title : state === "waiting" ? "Tap to play" : "Play music";
  return (
    <div className="qt-music" data-for={DESIGNS_WITH_MUSIC.join(" ")}>
      <button
        ref={disc}
        type="button"
        onClick={toggle}
        disabled={!song}
        aria-pressed={playing}
        aria-label={song ? `${playing ? "Stop" : "Play"} music: ${song.title}` : "Music"}
        className="qt-disc group relative flex flex-col items-center gap-1 rounded-[12px] outline-offset-4"
        data-playing={playing ? "" : undefined}
        data-waiting={state === "waiting" ? "" : undefined}
      >
        {/* The deck is exactly 6 wide to 5 tall, like the drawing, so the record is its left 5/6. */}
        <span className="relative block h-[65px] w-[78px] sm:h-[85px] sm:w-[102px]">
          <span className="qt-disc-plate" aria-hidden="true">
            <span className="qt-disc-ring" />
          </span>
          <svg viewBox="0 0 120 100" className="qt-disc-layer" aria-hidden="true">
            {/* The record is drawn around the point 0,0 and put in its place by this fixed shift, so turning it
                needs no turning point at all: it turns about its own middle. See globals.css. */}
            <g transform="translate(50 50)">
              <g className="qt-disc-spin">
                <circle r="48" fill="var(--qt-vinyl)" />
                {Array.from({ length: 11 }, (_, i) => (
                  <circle key={i} r={22 + i * 2.3} fill="none" stroke="var(--qt-groove)" strokeWidth="0.6" />
                ))}
                <circle r="18" fill="var(--qt-label)" />
                <circle r="14.5" fill="none" stroke="var(--qt-label-ink)" strokeOpacity="0.35" strokeWidth="0.8" />
                <path d="M0 -14.8l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z" fill="var(--qt-label-dot)" />
                <circle r="2.2" fill="var(--gb-canvas)" />
              </g>
            </g>
            {/* The light on the record stays where it is while the record turns under it. */}
            <path d="M50 50 L22 13 A48 48 0 0 1 38 4 Z" fill="#fff" opacity="0.07" />
            <path d="M50 50 L78 87 A48 48 0 0 1 62 96 Z" fill="#fff" opacity="0.07" />
            <circle cx="50" cy="50" r="47.6" fill="none" stroke="#fff" strokeOpacity="0.12" strokeWidth="0.8" />
            <circle cx="108" cy="12" r="6.5" fill="var(--qt-arm-base)" />
            {/* The arm the same way: drawn from its base at 0,0, and the base put at (108, 12). */}
            <g transform="translate(108 12)">
              <g className="qt-disc-arm">
                <g className="qt-disc-sway">
                  <path d="M0 0 L-4 46 L-22 62" fill="none" stroke="var(--qt-arm)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                  <rect x="-29" y="58" width="10" height="6" rx="1.5" transform="rotate(-40 -24 61)" fill="var(--qt-arm)" />
                  <circle r="2.6" fill="var(--qt-arm)" />
                </g>
              </g>
            </g>
          </svg>
        </span>
        <span className="qt-disc-caption flex h-5 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[11px] font-bold">
          {playing ? (
            <span className="qt-eq" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true">
              <path d="M1 1l7 4-7 4z" fill="currentColor" />
            </svg>
          )}
          {caption}
        </span>
      </button>
    </div>
  );
}
