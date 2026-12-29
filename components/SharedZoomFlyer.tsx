"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { ZoomRect } from "@/lib/sharedZoom";

type SharedZoomFlyerProps = {
  image: string | null;
  title: string;
  from: ZoomRect;
  to: ZoomRect;
  duration: number;
  pickup: boolean;
  settle: boolean;
  startFlipped: boolean;
  onDone: () => void;
};

function shadow(lifted: boolean): string {
  return lifted
    ? "0 28px 54px rgba(0, 0, 0, 0.55), 0 8px 18px rgba(0, 0, 0, 0.32)"
    : "0 10px 24px rgba(0, 0, 0, 0.38)";
}

export function SharedZoomFlyer({
  image,
  title,
  from,
  to,
  duration,
  pickup,
  settle,
  startFlipped,
  onDone,
}: SharedZoomFlyerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [showBack, setShowBack] = useState(startFlipped);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  useLayoutEffect(() => {
    const node = rootRef.current;
    if (!node || typeof node.animate !== "function") {
      doneRef.current();
      return;
    }

    const easing = settle
      ? "cubic-bezier(0.16, 1, 0.3, 1)"
      : "cubic-bezier(0.22, 1, 0.36, 1)";

    const frames: Keyframe[] = pickup
      ? [
          {
            left: `${from.left}px`,
            top: `${from.top}px`,
            width: `${from.width}px`,
            height: `${from.height}px`,
            borderRadius: "2px",
            transform: "translateY(0px) rotate(0deg)",
            boxShadow: shadow(false),
            offset: 0,
          },
          {
            left: `${from.left - from.width * 0.03}px`,
            top: `${from.top - 10}px`,
            width: `${from.width * 1.06}px`,
            height: `${from.height * 1.06}px`,
            borderRadius: "4px",
            transform: "translateY(-6px) rotate(-2.4deg)",
            boxShadow: shadow(true),
            offset: 0.18,
          },
          {
            left: `${to.left}px`,
            top: `${to.top}px`,
            width: `${to.width}px`,
            height: `${to.height}px`,
            borderRadius: "12px",
            transform: "translateY(0px) rotate(0deg)",
            boxShadow:
              "0 22px 45px rgba(0, 0, 0, 0.48), 0 4px 12px rgba(0, 0, 0, 0.25)",
            offset: 1,
          },
        ]
      : [
          {
            left: `${from.left}px`,
            top: `${from.top}px`,
            width: `${from.width}px`,
            height: `${from.height}px`,
            borderRadius: "12px",
            transform: "translateY(0px) rotate(0deg)",
            boxShadow:
              "0 22px 45px rgba(0, 0, 0, 0.48), 0 4px 12px rgba(0, 0, 0, 0.25)",
            offset: 0,
          },
          {
            left: `${to.left}px`,
            top: `${to.top}px`,
            width: `${to.width}px`,
            height: `${to.height}px`,
            borderRadius: "2px",
            transform: "translateY(0px) rotate(0deg)",
            boxShadow: shadow(false),
            offset: 1,
          },
        ];

    const animation = node.animate(frames, {
      duration,
      easing,
      fill: "forwards",
    });

    let flipTimer = 0;
    if (startFlipped) {
      flipTimer = window.setTimeout(() => setShowBack(false), duration * 0.38);
    }

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      doneRef.current();
    };
    animation.onfinish = finish;

    return () => {
      window.clearTimeout(flipTimer);
      animation.onfinish = null;
      animation.cancel();
    };
  }, [duration, from, pickup, settle, startFlipped, to]);

  return (
    <div
      ref={rootRef}
      className={`shared-zoom${showBack ? " is-showing-back" : ""}`}
      style={{
        left: from.left,
        top: from.top,
        width: from.width,
        height: from.height,
      }}
      aria-hidden
    >
      <div className="shared-zoom-inner">
        <div className="shared-zoom-face shared-zoom-front">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element -- remote Letterboxd posters
            <img src={image} alt="" draggable={false} />
          ) : (
            <span className="shared-zoom-fallback">{title}</span>
          )}
        </div>
        <div className="shared-zoom-face shared-zoom-back">
          <span className="shared-zoom-back-title">{title}</span>
          <span className="shared-zoom-back-sign">Thank you for the movie, Tise</span>
        </div>
      </div>
    </div>
  );
}
