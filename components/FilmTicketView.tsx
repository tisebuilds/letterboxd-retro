"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Film } from "@/types/film";
import { FilmTicket } from "@/components/FilmTicket";

const GAP = 18;
const INSET = 28;
const DRAG_CLICK_PX = 6;
const OVERSCAN = 3;

function mod(value: number, size: number) {
  if (size <= 0) return 0;
  return ((value % size) + size) % size;
}

export function FilmTicketView({
  films,
  onOpenFilm,
}: {
  films: Film[];
  onOpenFilm: (index: number) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const velocityRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const dragRef = useRef<{
    id: number;
    x: number;
    lastX: number;
    lastT: number;
    moved: number;
  } | null>(null);
  const skipClickRef = useRef(false);
  const reducedRef = useRef(false);

  const [viewportWidth, setViewportWidth] = useState(0);
  const [ticketWidth, setTicketWidth] = useState(220);
  const [offset, setOffset] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const stride = ticketWidth + GAP;
  const loopWidth = films.length * stride;

  const syncOffset = useCallback((next: number) => {
    offsetRef.current = next;
    setOffset(next);
  }, []);

  const stopInertia = useCallback(() => {
    velocityRef.current = 0;
    if (frameRef.current != null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  const startInertia = useCallback(() => {
    if (reducedRef.current) {
      velocityRef.current = 0;
      return;
    }
    const step = () => {
      const velocity = velocityRef.current;
      if (Math.abs(velocity) < 0.15) {
        velocityRef.current = 0;
        frameRef.current = null;
        return;
      }
      syncOffset(offsetRef.current + velocity);
      velocityRef.current = velocity * 0.94;
      frameRef.current = requestAnimationFrame(step);
    };
    if (frameRef.current == null) {
      frameRef.current = requestAnimationFrame(step);
    }
  }, [syncOffset]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      reducedRef.current = mq.matches;
      setReducedMotion(mq.matches);
      if (mq.matches) stopInertia();
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [stopInertia]);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;

    const measure = () => {
      const width = node.clientWidth;
      setViewportWidth(width);
      const nextTicket =
        width < 761 ? Math.min(248, Math.max(188, width * 0.62)) : 228;
      setTicketWidth(nextTicket);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = viewportRef.current;
    if (!node) return;

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      stopInertia();
      const delta =
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
          ? event.deltaX
          : event.deltaY;
      syncOffset(offsetRef.current + delta);
    };

    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [stopInertia, syncOffset]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        stopInertia();
        syncOffset(offsetRef.current + stride);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stopInertia();
        syncOffset(offsetRef.current - stride);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stopInertia, stride, syncOffset]);

  useEffect(() => () => stopInertia(), [stopInertia]);

  const visible = useMemo(() => {
    if (!films.length || !viewportWidth || !loopWidth) return [];
    const start = offset - OVERSCAN * stride;
    const end = offset + viewportWidth + OVERSCAN * stride;
    const first = Math.floor(start / stride);
    const last = Math.ceil(end / stride);
    const items: { film: Film; index: number; x: number; key: string }[] = [];
    for (let slot = first; slot <= last; slot++) {
      const index = mod(slot, films.length);
      items.push({
        film: films[index],
        index,
        x: slot * stride - offset + INSET,
        key: `${slot}:${films[index].guid}`,
      });
    }
    return items;
  }, [films, loopWidth, offset, stride, viewportWidth]);

  if (!films.length) {
    return (
      <main className="ticket-view">
        <p className="ticket-empty">No films to show.</p>
      </main>
    );
  }

  return (
    <main className="ticket-view">
      <div
        ref={viewportRef}
        className={`ticket-rail${reducedMotion ? " is-reduced" : ""}`}
        tabIndex={0}
        role="list"
        aria-label="Film tickets, newest first"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          stopInertia();
          dragRef.current = {
            id: event.pointerId,
            x: event.clientX,
            lastX: event.clientX,
            lastT: performance.now(),
            moved: 0,
          };
          skipClickRef.current = false;
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.id !== event.pointerId) return;
          const dx = event.clientX - drag.lastX;
          const now = performance.now();
          const dt = Math.max(1, now - drag.lastT);
          drag.moved += Math.abs(event.clientX - drag.x);
          drag.lastX = event.clientX;
          drag.lastT = now;
          if (drag.moved > DRAG_CLICK_PX) {
            skipClickRef.current = true;
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.setPointerCapture(event.pointerId);
            }
          }
          syncOffset(offsetRef.current - dx);
          if (!reducedRef.current) {
            velocityRef.current = (-dx / dt) * 16;
          }
        }}
        onPointerUp={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.id !== event.pointerId) return;
          dragRef.current = null;
          if (skipClickRef.current) startInertia();
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
      >
        {visible.map((item) => (
          <div
            key={item.key}
            className="ticket-slot"
            role="listitem"
            style={{
              width: ticketWidth,
              transform: `translate3d(${item.x}px, 0, 0)`,
            }}
          >
            <FilmTicket
              film={item.film}
              onOpen={() => {
                if (skipClickRef.current) {
                  skipClickRef.current = false;
                  return;
                }
                onOpenFilm(item.index);
              }}
            />
          </div>
        ))}
      </div>
    </main>
  );
}
