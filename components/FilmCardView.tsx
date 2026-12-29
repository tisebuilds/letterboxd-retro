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

const DECK_MS = 300;
const SPRING_MS = 240;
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

type DeckTransition = {
  dir: 1 | -1;
  fromIndex: number;
  toIndex: number;
  fromX: number;
  fromFlipped: boolean;
};

type Pose = {
  x: number;
  y: number;
  r: number;
  s: number;
  o: number;
};

const STACK: Pose[] = [
  { x: 0, y: 0, r: 0, s: 1, o: 1 },
  { x: 7, y: 8, r: 2.4, s: 0.965, o: 1 },
  { x: 13, y: 15, r: 4.2, s: 0.93, o: 1 },
];

function wrapIndex(index: number, total: number) {
  return ((index % total) + total) % total;
}

function poseTransform(pose: Pose) {
  return `translate(${pose.x}px, ${pose.y}px) rotate(${pose.r}deg) scale(${pose.s})`;
}

function dragPose(dx: number): Pose {
  const lift = Math.min(18, Math.abs(dx) * 0.06);
  return {
    x: dx,
    y: -lift,
    r: Math.max(-12, Math.min(12, dx * 0.045)),
    s: 1,
    o: 1,
  };
}

function flickPose(dir: 1 | -1, width: number): Pose {
  const travel = Math.max(width * 1.15, 280);
  return dir === 1
    ? { x: -travel, y: -22, r: -14, s: 1.02, o: 0 }
    : { x: -travel, y: -16, r: -12, s: 1.02, o: 0 };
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
  const [transition, setTransition] = useState<DeckTransition | null>(null);
  const [springing, setSpringing] = useState(false);

  const cardRef = useRef<HTMLButtonElement>(null);
  const deckRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef(new Map<number, HTMLDivElement>());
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
      setTransition({
        dir: nextDir,
        fromIndex,
        toIndex,
        fromX: 0,
        fromFlipped: false,
      });
      window.clearTimeout(animTimer.current);
      animTimer.current = window.setTimeout(
        finishTransition,
        reducedRef.current ? 180 : DECK_MS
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
      setFlipped(false);
      setDragging(false);
      setSpringing(false);
      cardRef.current?.blur();
      setTransition({
        dir,
        fromIndex,
        toIndex,
        fromX: reducedRef.current ? 0 : fromX,
        fromFlipped: flippedRef.current,
      });
      window.clearTimeout(animTimer.current);
      animTimer.current = window.setTimeout(
        finishTransition,
        reducedRef.current ? 180 : DECK_MS
      );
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
    const deck = slotRefs.current;
    const width = deckRef.current?.offsetWidth ?? 280;
    const easing = "cubic-bezier(0.22, 1, 0.36, 1)";
    const animations: Animation[] = [];

    const play = (filmIndex: number, from: Pose, to: Pose, z: number) => {
      const node = deck.get(filmIndex);
      if (!node) return;
      node.style.zIndex = String(z);
      animations.push(
        node.animate(
          [
            { transform: poseTransform(from), opacity: from.o },
            { transform: poseTransform(to), opacity: to.o },
          ],
          { duration: DECK_MS, easing, fill: "forwards" }
        )
      );
    };

    const from = transition.fromIndex;
    if (transition.dir === 1) {
      const startTop =
        transition.fromX === 0 ? STACK[0] : dragPose(transition.fromX);
      play(from, startTop, flickPose(1, width), 6);
      play(wrapIndex(from + 1, total), STACK[1], STACK[0], 5);
      if (total > 2) play(wrapIndex(from + 2, total), STACK[2], STACK[1], 3);
      if (total > 3) {
        play(
          wrapIndex(from + 3, total),
          { ...STACK[2], o: 0 },
          STACK[2],
          2
        );
      }
    } else {
      const startTop =
        transition.fromX === 0 ? STACK[0] : dragPose(transition.fromX);
      play(transition.toIndex, flickPose(-1, width), STACK[0], 6);
      play(from, startTop, STACK[1], 4);
      if (total > 2) play(wrapIndex(from + 1, total), STACK[1], STACK[2], 3);
      if (total > 3) {
        play(
          wrapIndex(from + 2, total),
          STACK[2],
          { ...STACK[2], o: 0 },
          1
        );
      }
    }

    return () => {
      animations.forEach((animation) => animation.cancel());
    };
  }, [reducedMotion, total, transition]);

  const positionLabel = useMemo(() => {
    if (!total) return { current: "00", total: "00" };
    const shown = transition ? transition.toIndex : index;
    return {
      current: String(shown + 1).padStart(2, "0"),
      total: String(total).padStart(2, "0"),
    };
  }, [index, total, transition]);

  if (!film) {
    return (
      <main className="card-view">
        <p className="card-empty">No films to show.</p>
      </main>
    );
  }

  const shownIndex = transition ? transition.toIndex : index;
  const shownFilm = films[shownIndex] ?? film;
  const outgoingFilm = transition ? films[transition.fromIndex] ?? null : null;
  const dragActive = !transition && (dragging || springing);
  const dragProgress = Math.min(1, Math.abs(dragX) / 180);

  const stackIndexes = (() => {
    const indexes: number[] = [];
    const push = (filmIndex: number) => {
      if (!indexes.includes(filmIndex)) indexes.push(filmIndex);
    };
    if (!transition || reducedMotion) {
      const base = transition ? transition.fromIndex : index;
      for (let depth = 0; depth < Math.min(3, total); depth++) {
        push(wrapIndex(base + depth, total));
      }
      return indexes;
    }
    if (transition.dir === 1) {
      for (let depth = 0; depth < Math.min(4, total); depth++) {
        push(wrapIndex(transition.fromIndex + depth, total));
      }
      return indexes;
    }
    push(transition.toIndex);
    for (let depth = 0; depth < Math.min(3, total); depth++) {
      push(wrapIndex(transition.fromIndex + depth, total));
    }
    return indexes;
  })();

  const restDepth = (filmIndex: number) => {
    const base = transition && reducedMotion ? transition.fromIndex : index;
    if (transition && !reducedMotion) return null;
    const depth = wrapIndex(filmIndex - base, total);
    return depth <= 2 ? depth : null;
  };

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
        {shownFilm.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote Letterboxd posters
          <img src={shownFilm.image} alt="" />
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
        <div className="card-deck" ref={deckRef}>
          {stackIndexes.map((filmIndex) => {
            const depth = restDepth(filmIndex);
            const isTop =
              (!transition && filmIndex === index) ||
              (!!transition && reducedMotion && filmIndex === transition.fromIndex);
            const pose = depth == null ? STACK[0] : STACK[depth];
            const topDrag = isTop && dragActive ? dragPose(dragX) : null;
            const underRise =
              !transition &&
              dragActive &&
              dragX < 0 &&
              filmIndex === wrapIndex(index + 1, total)
                ? {
                    ...STACK[1],
                    x: STACK[1].x * (1 - dragProgress),
                    y: STACK[1].y * (1 - dragProgress),
                    r: STACK[1].r * (1 - dragProgress),
                    s: STACK[1].s + (1 - STACK[1].s) * dragProgress,
                  }
                : null;
            let slotPose = topDrag ?? underRise ?? pose;
            let zIndex = isTop ? 4 : 4 - (depth ?? 1);
            if (transition && !reducedMotion) {
              if (transition.dir === 1) {
                if (filmIndex === transition.fromIndex) {
                  slotPose =
                    transition.fromX === 0 ? STACK[0] : dragPose(transition.fromX);
                  zIndex = 6;
                } else if (filmIndex === wrapIndex(transition.fromIndex + 1, total)) {
                  slotPose = STACK[1];
                  zIndex = 5;
                } else if (filmIndex === wrapIndex(transition.fromIndex + 2, total)) {
                  slotPose = STACK[2];
                  zIndex = 3;
                } else {
                  slotPose = { ...STACK[2], o: 0 };
                  zIndex = 2;
                }
              } else if (filmIndex === transition.toIndex) {
                slotPose = flickPose(-1, deckRef.current?.offsetWidth ?? 280);
                zIndex = 6;
              } else if (filmIndex === transition.fromIndex) {
                slotPose =
                  transition.fromX === 0 ? STACK[0] : dragPose(transition.fromX);
                zIndex = 4;
              } else if (filmIndex === wrapIndex(transition.fromIndex + 1, total)) {
                slotPose = STACK[1];
                zIndex = 3;
              } else {
                slotPose = STACK[2];
                zIndex = 1;
              }
            }
            const slotStyle: CSSProperties = {
              transform: poseTransform(slotPose),
              opacity: slotPose.o,
              zIndex,
              transition: springing
                ? `transform ${SPRING_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : "none",
            };
            const cardFilm = films[filmIndex];
            if (!cardFilm) return null;
            const topInteractive = interactive && !transition && filmIndex === index;
            return (
              <div
                key={cardFilm.guid}
                ref={(node) => {
                  if (node) slotRefs.current.set(filmIndex, node);
                  else slotRefs.current.delete(filmIndex);
                }}
                className={`card-deck-slot${
                  isTop || (transition && !reducedMotion && filmIndex === transition.toIndex)
                    ? " is-top"
                    : ""
                }${
                  transition && filmIndex === transition.fromIndex && transition.dir === 1
                    ? " is-flinging"
                    : ""
                }${
                  transition && filmIndex === transition.toIndex && transition.dir === -1
                    ? " is-flinging"
                    : ""
                }`}
                style={slotStyle}
                aria-hidden={!topInteractive}
              >
                <CardFace
                  film={cardFilm}
                  flipped={topInteractive ? flipped : transition?.fromIndex === filmIndex ? transition.fromFlipped : false}
                  reducedMotion={reducedMotion}
                  interactive={topInteractive}
                  buttonRef={!transition && filmIndex === index ? cardRef : undefined}
                  className={
                    transition && reducedMotion && filmIndex === transition.fromIndex
                      ? "is-outgoing"
                      : undefined
                  }
                  onFlip={() => {
                    if (skipClickRef.current) {
                      skipClickRef.current = false;
                      return;
                    }
                    toggleFlip();
                  }}
                />
              </div>
            );
          })}
          {transition && reducedMotion && films[transition.toIndex] ? (
            <div
              className="card-deck-slot is-top is-reduced-incoming"
              style={{
                transform: poseTransform(STACK[0]),
                opacity: 0,
                zIndex: 7,
              }}
              aria-hidden
            >
              <CardFace
                film={films[transition.toIndex]}
                flipped={false}
                reducedMotion={reducedMotion}
                interactive={false}
                className="is-incoming"
              />
            </div>
          ) : null}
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
            film={shownFilm}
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
        <p className="card-counter">
          <span>{positionLabel.current}</span>
          <span className="card-counter-slash">/</span>
          <span>{positionLabel.total}</span>
        </p>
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
        {shownFilm.filmTitle} ({shownFilm.filmYear}),{" "}
        {formatWatchedCaps(shownFilm.watchedDate).toLowerCase()}
        {!transition && flipped ? ". Showing the note." : ". Showing the poster."}
      </p>
    </main>
  );
});
