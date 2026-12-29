"use client";

import { SHOW_TICKET_VIEW } from "@/lib/viewFlags";

export type DiaryView = "ticket" | "card" | "gallery";

export function ViewSwitcher({
  view,
  onChange,
}: {
  view: DiaryView;
  onChange: (view: DiaryView) => void;
}) {
  return (
    <nav
      className="view-switcher"
      aria-label="Film diary views"
    >
      <button
        type="button"
        aria-pressed={view === "gallery"}
        aria-label="Grid"
        onClick={() => onChange("gallery")}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
        Grid
      </button>
      <button
        type="button"
        aria-pressed={view === "card"}
        onClick={() => onChange("card")}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <rect x="5" y="2.5" width="14" height="19" rx="2" />
          <path d="M9 17h6" />
        </svg>
        Card
      </button>
      {SHOW_TICKET_VIEW ? (
        <button
          type="button"
          aria-pressed={view === "ticket"}
          aria-label="Ticket"
          onClick={() => onChange("ticket")}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5v2a1.5 1.5 0 0 0 0 3v2A1.5 1.5 0 0 1 18.5 16h-13A1.5 1.5 0 0 1 4 14.5v-2a1.5 1.5 0 0 0 0-3v-2Z" />
            <path d="M9 6v10" strokeDasharray="1.6 1.8" />
          </svg>
          Ticket
        </button>
      ) : null}
    </nav>
  );
}
