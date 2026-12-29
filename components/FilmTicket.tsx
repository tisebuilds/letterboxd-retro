"use client";

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { useCallback, useEffect, useState, type PointerEvent } from "react";
import type { Film } from "@/types/film";
import { LetterboxdStars } from "@/components/LetterboxdStars";
import { barcodeBars, formatTicketDate } from "@/lib/ticketBarcode";

const SPRING = { stiffness: 200, damping: 20 };

function canHoverTilt() {
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}

export function FilmTicket({ film }: { film: Film }) {
  const bars = barcodeBars(film.guid);
  const rating = film.contentRating;
  const reduceMotion = useReducedMotion();
  const [hoverEnabled, setHoverEnabled] = useState(false);
  const [hovered, setHovered] = useState(false);

  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const hoverT = useMotionValue(0);

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const apply = () => setHoverEnabled(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const tiltOn = hoverEnabled && !reduceMotion;
  const rotateX = useSpring(
    useTransform(my, (v) => (tiltOn ? -v * 11 : 0)),
    SPRING
  );
  const rotateY = useSpring(
    useTransform(mx, (v) => (tiltOn ? v * 11 : 0)),
    SPRING
  );
  const scale = useSpring(
    useTransform(hoverT, (t) => 1 + t * (tiltOn ? 0.0175 : 0)),
    SPRING
  );
  const shadowY = useSpring(useTransform(hoverT, [0, 1], [18, 22]), SPRING);
  const shadowBlur = useSpring(useTransform(hoverT, [0, 1], [40, 46]), SPRING);
  const shadowAlpha = useSpring(useTransform(hoverT, [0, 1], [0.38, 0.42]), SPRING);
  const boxShadow = useMotionTemplate`0 ${shadowY}px ${shadowBlur}px rgba(0, 0, 0, ${shadowAlpha})`;

  const resetTilt = useCallback(() => {
    mx.set(0);
    my.set(0);
    hoverT.set(0);
    setHovered(false);
  }, [hoverT, mx, my]);

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (!tiltOn || event.pointerType === "touch") return;
      const rect = event.currentTarget.getBoundingClientRect();
      mx.set((event.clientX - rect.left) / rect.width - 0.5);
      my.set((event.clientY - rect.top) / rect.height - 0.5);
    },
    [mx, my, tiltOn]
  );

  const onPointerEnter = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (event.pointerType === "touch" || !canHoverTilt()) return;
      if (reduceMotion) return;
      setHovered(true);
      if (!reduceMotion) hoverT.set(1);
    },
    [hoverT, reduceMotion]
  );

  return (
    <motion.article
      className={`film-ticket${hovered ? " is-hovered" : ""}`}
      aria-label={`${film.filmTitle}${film.filmYear ? ` (${film.filmYear})` : ""}`}
      style={{
        rotateX,
        rotateY,
        scale,
        boxShadow,
        transformPerspective: 900,
      }}
      onPointerMove={onPointerMove}
      onPointerEnter={onPointerEnter}
      onPointerLeave={resetTilt}
    >
      <span className="film-ticket-poster" data-ticket-poster>
        {film.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote Letterboxd posters
          <img src={film.image} alt="" draggable={false} />
        ) : (
          <span className="film-ticket-poster-fallback" />
        )}
      </span>

      <span className="film-ticket-stub">
        <span className="film-ticket-meta">
          <span className="film-ticket-date">{formatTicketDate(film.watchedDate)}</span>
          {rating ? (
            <span className="film-ticket-rating">{rating}</span>
          ) : null}
        </span>
        <span className="film-ticket-copy">
          <span className="film-ticket-title">{film.filmTitle}</span>
          {film.memberRating != null ? (
            <span className="film-ticket-stars">
              <LetterboxdStars rating={film.memberRating} />
            </span>
          ) : (
            <span className="film-ticket-stars is-empty" aria-hidden />
          )}
        </span>
        <span className="film-ticket-barcode" aria-hidden>
          {bars.map((width, index) => (
            <span
              key={index}
              className="film-ticket-bar"
              style={{ flexGrow: width }}
            />
          ))}
        </span>
      </span>
      <span className="film-ticket-paper" aria-hidden />
    </motion.article>
  );
}
