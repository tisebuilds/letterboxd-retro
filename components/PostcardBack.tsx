"use client";

import { useLayoutEffect, useRef } from "react";
import type { Film } from "@/types/film";
import { formatWatchedCaps } from "@/lib/cardDates";

const REVIEW_MAX_PX = 12;
const REVIEW_MIN_PX = 8;
const NOTE_MAX_PX = 13;
const NOTE_MIN_PX = 11;

function LikeStamp() {
  return (
    <span className="postcard-like-stamp" aria-label="Liked">
      {/* eslint-disable-next-line @next/next/no-img-element -- local stamp artwork */}
      <img src="/stamps/loved-by-tise-orange.png" alt="" draggable={false} />
    </span>
  );
}

function fitHandwriting(node: HTMLElement, maxPx: number, minPx: number) {
  const parent = node.parentElement;
  if (!parent) return;
  const sign = parent.parentElement?.querySelector(".postcard-signoff");
  node.style.fontSize = "";
  const fittedMax = parseFloat(getComputedStyle(node).fontSize) || maxPx;
  let size = fittedMax;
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
