"use client";

export type DiaryView = "gallery" | "card";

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
    </nav>
  );
}
