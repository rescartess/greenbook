"use client";

import { useEffect, useRef, useState } from "react";
import { DESIGNS_WITH_MUSIC, SONGS } from "@/core/config/music";
import { useDesign } from "@/core/design/theme";

/**
 * The record in the dashboard's top-right corner (owner request 28 Nov 2026). Off by default: a tap drops the
 * needle, the record spins and the design's songs play in turn; another tap stops it. Shown only on designs
 * with songs (core/config/music.ts). Leaving the dashboard stops it, so tests and practices stay silent.
 */
export function MusicDisc() {
  const { design } = useDesign();
  return (
    <div className="qt-music" data-for={DESIGNS_WITH_MUSIC.join(" ")}>
      {/* A new player per design: switching designs stops the old song. */}
      <Player key={design} design={design} />
    </div>
  );
}

function Player({ design }: { design: keyof typeof SONGS }) {
  const songs = SONGS[design];
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [index, setIndex] = useState(0);
  const song = songs[index % Math.max(1, songs.length)];

  // Leaving the page (or the page being hidden by the router) stops the music.
  useEffect(
    () => () => {
      audio.current?.pause();
      audio.current = null;
      setPlaying(false);
    },
    [],
  );

  const play = (i: number) => {
    const next = songs[i % songs.length];
    if (!next) return;
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.volume = 0.5;
      audio.current.preload = "auto";
    }
    const a = audio.current;
    a.loop = songs.length === 1;
    a.onended = () => {
      const after = (i + 1) % songs.length;
      setIndex(after);
      play(after);
    };
    if (!a.src.endsWith(next.src)) a.src = next.src;
    a.play().then(
      () => setPlaying(true),
      () => setPlaying(false),
    );
  };

  const toggle = () => {
    if (playing) {
      audio.current?.pause();
      setPlaying(false);
    } else play(index);
  };

  const label = song ? `${playing ? "Stop" : "Play"} music: ${song.title}` : "Music";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={!song}
      aria-pressed={playing}
      aria-label={label}
      title={song ? (playing ? `Playing ${song.title}` : `Play ${song.title}`) : undefined}
      className="qt-disc group relative block h-[64px] w-[76px] shrink-0 rounded-full outline-offset-4 sm:h-[76px] sm:w-[90px]"
      data-playing={playing ? "" : undefined}
    >
      <svg viewBox="0 0 120 100" className="h-full w-full overflow-visible" aria-hidden="true">
        {/* Record */}
        <g className="qt-disc-spin">
          <circle cx="50" cy="50" r="48" fill="var(--qt-vinyl)" />
          {Array.from({ length: 11 }, (_, i) => (
            <circle key={i} cx="50" cy="50" r={22 + i * 2.3} fill="none" stroke="var(--qt-groove)" strokeWidth="0.6" />
          ))}
          <circle cx="50" cy="50" r="18" fill="var(--qt-label)" />
          <circle cx="50" cy="50" r="14.5" fill="none" stroke="var(--qt-label-ink)" strokeOpacity="0.35" strokeWidth="0.8" />
          {/* An off-centre mark, so the spin can be seen */}
          <path
            d="M50 35.2l1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5z"
            fill="var(--qt-label-dot)"
          />
          <circle cx="50" cy="50" r="2.2" fill="var(--gb-canvas)" />
        </g>
        {/* Light on the vinyl stays still while the record turns */}
        <path d="M50 50 L22 13 A48 48 0 0 1 38 4 Z" fill="#fff" opacity="0.07" />
        <path d="M50 50 L78 87 A48 48 0 0 1 62 96 Z" fill="#fff" opacity="0.07" />
        <circle cx="50" cy="50" r="47.6" fill="none" stroke="#fff" strokeOpacity="0.12" strokeWidth="0.8" />
        {/* Tone arm: rests off the record, swings on while playing */}
        <g className="qt-disc-arm">
          <circle cx="108" cy="12" r="6.5" fill="var(--qt-arm-base)" />
          <circle cx="108" cy="12" r="2.6" fill="var(--qt-arm)" />
          <path d="M108 12 L104 58 L86 74" fill="none" stroke="var(--qt-arm)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="79" y="70" width="10" height="6" rx="1.5" transform="rotate(-40 84 73)" fill="var(--qt-arm)" />
        </g>
      </svg>
    </button>
  );
}
