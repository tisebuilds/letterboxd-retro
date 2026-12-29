"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Film } from "@/types/film";
import { formatWatchedCaps } from "@/lib/cardDates";
import { LetterboxdStars } from "@/components/LetterboxdStars";
import { PostcardBack } from "@/components/PostcardBack";

const SWIPE_PX = 45;
// Flip to true to show the watched date under the stars on the card front.
const showWatchedDate = false;

export function FilmCardView({
  films,
  initialIndex = 0,
}: {
  films: Film[];
  initialIndex?: number;
}) {
  const [index, setIndex] = useState(() =>
    films.length ? Math.min(Math.max(initialIndex, 0), films.length - 1) : 0
  );
  const [flipped, setFlipped] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const cardRef = useRef<HTMLButtonElement>(null);
  const swipeRef = useRef<{
    id: number;
    x: number;
    y: number;
  } | null>(null);
  const skipClickRef = useRef(false);

  const film = films[index] ?? null;
  const total = films.length;

  const go = useCallback(
    (dir: number) => {
      if (!total) return;
      setIndex((current) => (current + dir + total) % total);
      setFlipped(false);
    },
    [total]
  );

  const toggleFlip = useCallback(() => {
    setFlipped((value) => !value);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    cardRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (
        e.target instanceof Element &&
        e.target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        go(1);
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(-1);
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        toggleFlip();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [go, toggleFlip]);

  const backdrop = film?.image ?? "";
  const titleLong = (film?.filmTitle.length ?? 0) > 25;
  const positionLabel = useMemo(() => {
    if (!total) return "00 / 00";
    return `${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  }, [index, total]);

  if (!film) {
    return (
      <main className="card-view">
        <p className="card-empty">No films to show.</p>
      </main>
    );
  }

  return (
    <main className="card-view">
      <div className="card-ambient" aria-hidden>
        {backdrop ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote Letterboxd posters
          <img src={backdrop} alt="" />
        ) : null}
      </div>
      <div className="card-frame" aria-hidden />

      <div
        className="card-stage"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          swipeRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          skipClickRef.current = false;
        }}
        onPointerUp={(e) => {
          const swipe = swipeRef.current;
          swipeRef.current = null;
          if (!swipe || swipe.id !== e.pointerId) return;
          const dx = e.clientX - swipe.x;
          const dy = e.clientY - swipe.y;
          if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.25) {
            skipClickRef.current = true;
            go(dx < 0 ? 1 : -1);
          }
        }}
        onPointerCancel={() => {
          swipeRef.current = null;
        }}
      >
        <button
          ref={cardRef}
          type="button"
          className={`card-flip${flipped ? " is-flipped" : ""}${reducedMotion ? " is-reduced" : ""}`}
          aria-pressed={flipped}
          aria-label={
            flipped
              ? `${film.filmTitle}. Showing Tise's note. Press to show the poster.`
              : `${film.filmTitle}. Showing poster. Press to read the note.`
          }
          onClick={() => {
            if (skipClickRef.current) {
              skipClickRef.current = false;
              return;
            }
            toggleFlip();
          }}
        >
          <span className="card-flip-inner">
            <span className="card-flip-face card-flip-front">
              {film.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- remote Letterboxd posters
                <img
                  src={film.image}
                  alt={`${film.filmTitle} (${film.filmYear}) poster`}
                  draggable={false}
                />
              ) : (
                <span className="card-poster-fallback">{film.filmTitle}</span>
              )}
            </span>
            <span className="card-flip-face card-flip-back">
              <PostcardBack film={film} />
            </span>
          </span>
        </button>

        <div className={`card-meta${flipped ? " is-flipped" : ""}`}>
          <h1 className={`card-title${titleLong ? " is-long" : ""}`}>
            {film.filmTitle}
          </h1>
          <p className="card-year">{film.filmYear}</p>
          <LetterboxdStars rating={film.memberRating} />
          <p className="card-date" hidden={!showWatchedDate}>
            {formatWatchedCaps(film.watchedDate)}
          </p>
        </div>
      </div>

      <div className="card-nav">
        <button
          type="button"
          className="card-nav-btn"
          aria-label="Previous film"
          onClick={() => go(-1)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="m15 18-6-6 6-6" />
          </svg>
        </button>
        <p className="card-counter">{positionLabel}</p>
        <button
          type="button"
          className="card-nav-btn"
          aria-label="Next film"
          onClick={() => go(1)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </button>
      </div>
      <p className="sr-only" aria-live="polite">
        {film.filmTitle} ({film.filmYear}), {formatWatchedCaps(film.watchedDate).toLowerCase()}
        {flipped ? ". Showing the note." : ". Showing the poster."}
      </p>
    </main>
  );
}
