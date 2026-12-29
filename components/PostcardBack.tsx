"use client";

import { useId, useLayoutEffect, useRef } from "react";
import type { Film } from "@/types/film";
import { formatWatchedCaps } from "@/lib/cardDates";

const REVIEW_MAX_PX = 12;
const REVIEW_MIN_PX = 8;
const NOTE_MAX_PX = 13;
const NOTE_MIN_PX = 11;

const HEART_PATH =
  "M50 63.4 37.2 51.2c-3.6-3.5-3.7-9.2-.3-12.7 3.4-3.5 8.9-3.6 12.4-.3L50 38.8l.4-.4c3.5-3.3 9-3.2 12.4.3 3.4 3.5 3.3 9.2-.3 12.7L50 63.4z";

type StampTone = "rust" | "grey";

function LikeStamp({ tone = "rust" }: { tone?: StampTone }) {
  const uid = useId().replace(/:/g, "");
  const topArc = `stamp-top-${uid}`;
  const bottomArc = `stamp-bottom-${uid}`;
  const wear = `stamp-wear-${uid}`;
  const ink = `stamp-ink-${uid}`;

  return (
    <span
      className={`postcard-like-stamp${tone === "grey" ? " is-grey" : ""}`}
      aria-label="Liked"
    >
      <svg viewBox="0 0 100 100" aria-hidden>
        <defs>
          <path
            id={topArc}
            d="M 17.2 50 A 32.8 32.8 0 0 1 82.8 50"
            fill="none"
          />
          <path
            id={bottomArc}
            d="M 82.8 50 A 32.8 32.8 0 0 1 17.2 50"
            fill="none"
          />
          <filter id={wear} x="-6%" y="-6%" width="112%" height="112%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.9"
              numOctaves="2"
              seed="7"
              result="grain"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="grain"
              scale="0.35"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <filter id={ink} x="0" y="0" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="1.35"
              numOctaves="4"
              seed="11"
              result="speckle"
            />
            <feColorMatrix
              in="speckle"
              type="matrix"
              values="0 0 0 0 0
                      0 0 0 0 0
                      0 0 0 0 0
                      0 0 0 -1.8 1.15"
            />
          </filter>
          <mask id={`stamp-mask-${uid}`}>
            <rect width="100" height="100" fill="white" />
            <rect
              width="100"
              height="100"
              fill="black"
              filter={`url(#${ink})`}
              opacity="0.22"
            />
          </mask>
        </defs>
        <g fill="none" stroke="currentColor" mask={`url(#stamp-mask-${uid})`}>
          <g filter={`url(#${wear})`}>
            <circle
              cx="50"
              cy="50"
              r="46.4"
              strokeWidth="1.55"
              strokeDasharray="0.15 2.05"
              strokeLinecap="round"
            />
            <circle cx="50" cy="50" r="41.2" strokeWidth="1.45" />
            <circle
              cx="50"
              cy="50"
              r="24.8"
              strokeWidth="1.05"
              strokeDasharray="0.15 1.85"
              strokeLinecap="round"
            />
          </g>
          <text
            fill="currentColor"
            stroke="none"
            fontFamily="var(--font-sans), Inter, sans-serif"
            fontSize="7.4"
            fontWeight="700"
            letterSpacing="0.85"
          >
            <textPath href={`#${topArc}`} startOffset="50%" textAnchor="middle">
              LOVED BY TISE
            </textPath>
          </text>
          <text
            fill="currentColor"
            stroke="none"
            fontFamily="var(--font-sans), Inter, sans-serif"
            fontSize="7.4"
            fontWeight="700"
            letterSpacing="0.85"
          >
            <textPath href={`#${bottomArc}`} startOffset="50%" textAnchor="middle">
              LOVED BY TISE
            </textPath>
          </text>
          <circle cx="15.4" cy="50" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="84.6" cy="50" r="1.2" fill="currentColor" stroke="none" />
          <path d={HEART_PATH} fill="currentColor" stroke="none" />
        </g>
      </svg>
    </span>
  );
}

function fitHandwriting(node: HTMLElement, maxPx: number, minPx: number) {
  const parent = node.parentElement;
  if (!parent) return;
  const sign = parent.parentElement?.querySelector(".postcard-signoff");
  let size = maxPx;
  node.style.fontSize = `${size}px`;
  node.style.lineHeight = "1.65";
  parent.style.overflowY = "hidden";
  const overflows = () => {
    const textBox = node.getBoundingClientRect();
    const bodyBox = parent.getBoundingClientRect();
    const signTop = sign?.getBoundingClientRect().top ?? bodyBox.bottom;
    return (
      node.scrollHeight > parent.clientHeight + 1 ||
      node.scrollWidth > parent.clientWidth + 1 ||
      textBox.bottom > Math.min(bodyBox.bottom, signTop) - 8
    );
  };
  while (size > minPx && overflows()) {
    size -= 0.5;
    node.style.fontSize = `${size}px`;
  }
  if (overflows()) node.style.lineHeight = "1.38";
  if (overflows()) parent.style.overflowY = "auto";
}

export function PostcardBack({ film }: { film: Film }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const text = textRef.current;
    const body = bodyRef.current;
    if (!text || !body) return;
    const maxPx = film.review ? REVIEW_MAX_PX : NOTE_MAX_PX;
    const minPx = film.review ? REVIEW_MIN_PX : NOTE_MIN_PX;
    const fit = () => fitHandwriting(text, maxPx, minPx);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(body);
    void document.fonts?.ready.then(fit);
    return () => observer.disconnect();
  }, [film.review]);

  return (
    <article className="postcard">
      <header className="postcard-head">
        <p className="postcard-type">{formatWatchedCaps(film.watchedDate)}</p>
        {film.memberLike ? <LikeStamp /> : <span className="postcard-stamp-slot" aria-hidden />}
      </header>

      <div className="postcard-body" ref={bodyRef}>
        {film.review ? (
          <p className="postcard-review" ref={textRef}>
            {film.review}
          </p>
        ) : (
          <p className="postcard-empty" ref={textRef}>
            No notes
          </p>
        )}
      </div>

      <p className="postcard-signoff">Thank you for the movie, Tise</p>
    </article>
  );
}
