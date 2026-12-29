"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import type { Film } from "@/types/film";
import { formatWatchedCaps } from "@/lib/cardDates";
import { LetterboxdStars } from "@/components/LetterboxdStars";
import { PostcardBack } from "@/components/PostcardBack";
import { rectFromDom, type ZoomRect } from "@/lib/sharedZoom";

const SWIPE_MS = 280;
const SPRING_MS = 220;
const DRAG_START_PX = 8;
const SWIPE_PX = 56;
const SWIPE_VELOCITY = 0.45;
const showWatchedDate = false;

export type FilmCardHandle = {
  getPosterRect: () => ZoomRect | null;
  isFlipped: () => boolean;
  getIndex: () => number;
  settleMotion: () => void;
};

type SwipeTransition = {
  dir: 1 | -1;
  fromIndex: number;
  toIndex: number;
  fromX: number;
  fromFlipped: boolean;
};

function wrapIndex(index: number, total: number) {
  return ((index % total) + total) % total;
}

function CardFace({
  film,
  flipped,
  reducedMotion,
  interactive,
  buttonRef,
  className,
  style,
  onFlip,
}: {
  film: Film;
  flipped: boolean;
  reducedMotion: boolean;
  interactive: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
  className?: string;
  style?: CSSProperties;
  onFlip?: () => void;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      tabIndex={interactive ? 0 : -1}
      className={`card-flip${flipped ? " is-flipped" : ""}${
        reducedMotion ? " is-reduced" : ""
      }${className ? ` ${className}` : ""}`}
      style={style}
      aria-pressed={flipped}
      aria-hidden={!interactive}
      aria-label={
        flipped
          ? `${film.filmTitle}. Showing Tise's note. Press to show the poster.`
          : `${film.filmTitle}. Showing poster. Press to read the note.`
      }
      onClick={onFlip}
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
  );
}

function CardMeta({
  film,
  flipped,
  className,
}: {
  film: Film;
  flipped: boolean;
  className?: string;
}) {
  const titleLong = film.filmTitle.length > 25;
  return (
    <div className={`card-meta${flipped ? " is-flipped" : ""}${className ? ` ${className}` : ""}`}>
      <h1 className={`card-title${titleLong ? " is-long" : ""}`}>{film.filmTitle}</h1>
      <p className="card-year">{film.filmYear}</p>
      <LetterboxdStars rating={film.memberRating} />
      <p className="card-date" hidden={!showWatchedDate}>
        {formatWatchedCaps(film.watchedDate)}
      </p>
    </div>
  );
}

export const FilmCardView = forwardRef<
  FilmCardHandle,
  {
    films: Film[];
    initialIndex?: number;
    phase?: "idle" | "entering" | "leaving" | "crossfade";
    interactive?: boolean;
    onIndexChange?: (index: number) => void;
  }
>(function FilmCardView({
  films,
  initialIndex = 0,
  phase = "idle",
  interactive = true,
  onIndexChange,
}, ref) {
  const [index, setIndex] = useState(() =>
    films.length ? Math.min(Math.max(initialIndex, 0), films.length - 1) : 0
  );
  const [flipped, setFlipped] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [transition, setTransition] = useState<SwipeTransition | null>(null);
  const [springing, setSpringing] = useState(false);

  const cardRef = useRef<HTMLButtonElement>(null);
  const outgoingRef = useRef<HTMLButtonElement>(null);
  const incomingRef = useRef<HTMLButtonElement>(null);
  const indexRef = useRef(index);
  const flippedRef = useRef(flipped);
  const transitionRef = useRef(transition);
  const dragXRef = useRef(0);
  const queueRef = useRef<Array<1 | -1>>([]);
  const reducedRef = useRef(false);
  const interactiveRef = useRef(interactive);
  const animTimer = useRef(0);
  const swipeRef = useRef<{
    id: number;
    x: number;
    y: number;
    lastX: number;
    lastT: number;
    vx: number;
    dragging: boolean;
  } | null>(null);
  const skipClickRef = useRef(false);

  indexRef.current = index;
  flippedRef.current = flipped;
  transitionRef.current = transition;
  dragXRef.current = dragX;
  reducedRef.current = reducedMotion;
  interactiveRef.current = interactive;

  const film = films[index] ?? null;
  const total = films.length;

  const clearMotion = useCallback(() => {
    window.clearTimeout(animTimer.current);
    queueRef.current = [];
    setTransition(null);
    setDragging(false);
    setSpringing(false);
    setDragX(0);
    dragXRef.current = 0;
  }, []);

  const finishTransition = useCallback(() => {
    const current = transitionRef.current;
    if (!current) return;
    setIndex(current.toIndex);
    setFlipped(false);
    setTransition(null);
    setDragX(0);
    dragXRef.current = 0;
    const nextDir = queueRef.current.shift();
    if (nextDir && interactiveRef.current) {
      const fromIndex = current.toIndex;
      const toIndex = wrapIndex(fromIndex + nextDir, films.length);
      const next: SwipeTransition = {
        dir: nextDir,
        fromIndex,
        toIndex,
        fromX: 0,
        fromFlipped: false,
      };
      setTransition(next);
      window.clearTimeout(animTimer.current);
      animTimer.current = window.setTimeout(
        finishTransition,
        reducedRef.current ? 180 : SWIPE_MS
      );
    }
  }, [films.length]);

  const startTransition = useCallback(
    (dir: 1 | -1, fromX = 0) => {
      if (!total || !interactiveRef.current) return;
      if (transitionRef.current) {
        if (queueRef.current.length < 4) queueRef.current.push(dir);
        return;
      }
      const fromIndex = indexRef.current;
      const toIndex = wrapIndex(fromIndex + dir, total);
      if (reducedRef.current) {
        setFlipped(false);
        setDragX(0);
        setTransition({
          dir,
          fromIndex,
          toIndex,
          fromX: 0,
          fromFlipped: flippedRef.current,
        });
        window.clearTimeout(animTimer.current);
        animTimer.current = window.setTimeout(finishTransition, 180);
        return;
      }
      setFlipped(false);
      setDragging(false);
      setSpringing(false);
      cardRef.current?.blur();
      setTransition({
        dir,
        fromIndex,
        toIndex,
        fromX,
        fromFlipped: flippedRef.current,
      });
      window.clearTimeout(animTimer.current);
      animTimer.current = window.setTimeout(finishTransition, SWIPE_MS);
    },
    [finishTransition, total]
  );

  const go = useCallback(
    (dir: number) => {
      if (dir !== 1 && dir !== -1) return;
      startTransition(dir, 0);
    },
    [startTransition]
  );

  const toggleFlip = useCallback(() => {
    if (!interactiveRef.current || transitionRef.current || dragging) return;
    setFlipped((value) => !value);
  }, [dragging]);

  const settleMotion = useCallback(() => {
    const current = transitionRef.current;
    window.clearTimeout(animTimer.current);
    queueRef.current = [];
    if (current) {
      setIndex(current.toIndex);
      setFlipped(false);
    }
    setTransition(null);
    setDragging(false);
    setSpringing(false);
    setDragX(0);
    dragXRef.current = 0;
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      getPosterRect: () => {
        const node = cardRef.current;
        if (!node) return null;
        const rect = node.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) return null;
        return rectFromDom(rect);
      },
      isFlipped: () => flippedRef.current,
      getIndex: () =>
        transitionRef.current ? transitionRef.current.toIndex : indexRef.current,
      settleMotion,
    }),
    [settleMotion]
  );

  useEffect(() => {
    onIndexChange?.(transition ? transition.toIndex : index);
  }, [index, onIndexChange, transition]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!interactive) {
      clearMotion();
      return;
    }
    cardRef.current?.focus();
  }, [clearMotion, index, interactive, transition]);

  useEffect(() => {
    return () => window.clearTimeout(animTimer.current);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!interactive) return;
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
  }, [go, interactive, toggleFlip]);

  useEffect(() => {
    if (!transition || reducedMotion) return;
    const outgoing = outgoingRef.current;
    const incoming = incomingRef.current;
    if (!outgoing || !incoming) return;

    const dir = transition.dir;
    const fromX = transition.fromX;
    const outX = dir === 1 ? -Math.max(window.innerWidth * 0.42, 220) : Math.max(window.innerWidth * 0.42, 220);
    const inFrom = dir === 1 ? Math.max(window.innerWidth * 0.38, 200) : -Math.max(window.innerWidth * 0.38, 200);
    const outRot = dir === 1 ? -8 : 8;
    const inRot = dir === 1 ? 7 : -7;
    const easing = "cubic-bezier(0.22, 1, 0.36, 1)";

    const outAnim = outgoing.animate(
      [
        {
          transform: `translateX(${fromX}px) rotate(${fromX * 0.035}deg)`,
          opacity: 1,
        },
        {
          transform: `translateX(${outX}px) rotate(${outRot}deg)`,
          opacity: 0,
        },
      ],
      { duration: SWIPE_MS, easing, fill: "forwards" }
    );
    const inAnim = incoming.animate(
      [
        {
          transform: `translateX(${fromX === 0 ? inFrom : fromX + (dir === 1 ? incoming.offsetWidth + 36 : -(incoming.offsetWidth + 36))}px) rotate(${fromX === 0 ? inRot : inRot * 0.4}deg)`,
          opacity: fromX === 0 ? 0.35 : 0.85,
        },
        {
          transform: "translateX(0px) rotate(0deg)",
          opacity: 1,
        },
      ],
      { duration: SWIPE_MS, easing, fill: "forwards" }
    );

    return () => {
      outAnim.cancel();
      inAnim.cancel();
    };
  }, [reducedMotion, transition]);

  const positionLabel = useMemo(() => {
    if (!total) return "00 / 00";
    const shown = transition ? transition.toIndex : index;
    return `${String(shown + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`;
  }, [index, total, transition]);

  if (!film) {
    return (
      <main className="card-view">
        <p className="card-empty">No films to show.</p>
      </main>
    );
  }

  const outgoingFilm = transition ? films[transition.fromIndex] ?? null : null;
  const incomingFilm = transition ? films[transition.toIndex] ?? film : film;
  const dragDir: 1 | -1 | 0 = dragging || springing ? (dragX < 0 ? 1 : dragX > 0 ? -1 : 0) : 0;
  const peekFilm =
    !transition && dragDir !== 0 ? films[wrapIndex(index + dragDir, total)] ?? null : null;
  const dragProgress = Math.min(1, Math.abs(dragX) / 180);
  const currentStyle: CSSProperties | undefined =
    !transition && (dragging || springing)
      ? {
          transform: `translateX(${dragX}px) rotate(${Math.max(-7, Math.min(7, dragX * 0.035))}deg)`,
          opacity: 1 - dragProgress * 0.28,
          transition: springing
            ? `transform ${SPRING_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${SPRING_MS}ms ease`
            : "none",
        }
      : undefined;
  const peekStyle: CSSProperties | undefined = peekFilm
    ? {
        transform: `translateX(${
          dragX + (dragDir === 1 ? 1 : -1) * ((cardRef.current?.offsetWidth ?? 260) + 36)
        }px) rotate(${(dragDir === 1 ? 7 : -7) * (1 - dragProgress)}deg)`,
        opacity: 0.35 + dragProgress * 0.65,
        transition: springing
          ? `transform ${SPRING_MS}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${SPRING_MS}ms ease`
          : "none",
      }
    : undefined;

  return (
    <main
      className={`card-view${phase === "entering" ? " is-entering" : ""}${
        phase === "leaving" ? " is-leaving" : ""
      }${phase === "crossfade" ? " is-crossfade" : ""}${
        transition ? " is-swiping" : ""
      }${reducedMotion && transition ? " is-swipe-fade" : ""}`}
    >
      {outgoingFilm?.image ? (
        <div className="card-ambient is-outgoing" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element -- remote Letterboxd posters */}
          <img src={outgoingFilm.image} alt="" />
        </div>
      ) : null}
      <div className={`card-ambient${transition ? " is-incoming" : ""}`} aria-hidden>
        {incomingFilm.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote Letterboxd posters
          <img src={incomingFilm.image} alt="" />
        ) : null}
      </div>
      <div className="card-frame" aria-hidden />

      <div
        className="card-stage"
        onPointerDown={(e) => {
          if (!interactive || e.button !== 0 || transitionRef.current) return;
          swipeRef.current = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            lastX: e.clientX,
            lastT: performance.now(),
            vx: 0,
            dragging: false,
          };
          skipClickRef.current = false;
        }}
        onPointerMove={(e) => {
          const swipe = swipeRef.current;
          if (!swipe || swipe.id !== e.pointerId || reducedMotion) return;
          const dx = e.clientX - swipe.x;
          const dy = e.clientY - swipe.y;
          const now = performance.now();
          const dt = Math.max(1, now - swipe.lastT);
          swipe.vx = (e.clientX - swipe.lastX) / dt;
          swipe.lastX = e.clientX;
          swipe.lastT = now;
          if (!swipe.dragging) {
            if (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) < Math.abs(dy) * 1.15) {
              return;
            }
            swipe.dragging = true;
            skipClickRef.current = true;
            setDragging(true);
            setSpringing(false);
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          dragXRef.current = dx;
          setDragX(dx);
        }}
        onPointerUp={(e) => {
          const swipe = swipeRef.current;
          swipeRef.current = null;
          if (!swipe || swipe.id !== e.pointerId) return;
          const dx = e.clientX - swipe.x;
          const dy = e.clientY - swipe.y;
          if (!swipe.dragging) {
            if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.25) {
              skipClickRef.current = true;
              go(dx < 0 ? 1 : -1);
            }
            return;
          }
          const shouldSwipe =
            Math.abs(dx) > SWIPE_PX ||
            (Math.abs(swipe.vx) > SWIPE_VELOCITY && Math.abs(dx) > 18);
          if (shouldSwipe && Math.abs(dx) > Math.abs(dy) * 0.8) {
            startTransition(dx < 0 ? 1 : -1, dx);
            return;
          }
          setDragging(false);
          setSpringing(true);
          setDragX(0);
          dragXRef.current = 0;
          window.clearTimeout(animTimer.current);
          animTimer.current = window.setTimeout(() => setSpringing(false), SPRING_MS);
        }}
        onPointerCancel={() => {
          swipeRef.current = null;
          if (!dragging && !springing) return;
          setDragging(false);
          setSpringing(true);
          setDragX(0);
          dragXRef.current = 0;
          window.clearTimeout(animTimer.current);
          animTimer.current = window.setTimeout(() => setSpringing(false), SPRING_MS);
        }}
      >
        <div className="card-deck">
          {outgoingFilm ? (
            <CardFace
              film={outgoingFilm}
              flipped={transition?.fromFlipped ?? false}
              reducedMotion={reducedMotion}
              interactive={false}
              buttonRef={outgoingRef}
              className="is-outgoing"
            />
          ) : null}
          {peekFilm ? (
            <CardFace
              film={peekFilm}
              flipped={false}
              reducedMotion={reducedMotion}
              interactive={false}
              className="is-peek"
              style={peekStyle}
            />
          ) : null}
          <CardFace
            key={`face-${transition ? transition.toIndex : index}`}
            film={incomingFilm}
            flipped={transition ? false : flipped}
            reducedMotion={reducedMotion}
            interactive={interactive && !transition}
            buttonRef={(node) => {
              cardRef.current = node;
              incomingRef.current = node;
            }}
            className={transition ? "is-incoming" : undefined}
            style={currentStyle}
            onFlip={() => {
              if (skipClickRef.current) {
                skipClickRef.current = false;
                return;
              }
              toggleFlip();
            }}
          />
        </div>

        <div className="card-meta-stack">
          {outgoingFilm ? (
            <CardMeta
              film={outgoingFilm}
              flipped={transition?.fromFlipped ?? false}
              className="is-outgoing"
            />
          ) : null}
          <CardMeta
            film={incomingFilm}
            flipped={transition ? false : flipped}
            className={transition ? "is-incoming" : undefined}
          />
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
        {incomingFilm.filmTitle} ({incomingFilm.filmYear}),{" "}
        {formatWatchedCaps(incomingFilm.watchedDate).toLowerCase()}
        {!transition && flipped ? ". Showing the note." : ". Showing the poster."}
      </p>
    </main>
  );
});
