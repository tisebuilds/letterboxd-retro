import type { Film } from "@/types/film";
import { formatWatchedCaps } from "@/lib/cardDates";

const HEART_PATH =
  "M32 50.2 14.8 33.6c-4.7-4.6-4.8-12.1-.3-16.8 4.4-4.6 11.8-4.8 16.5-.4L32 17.5l1-1.1c4.7-4.4 12.1-4.2 16.5.4 4.5 4.7 4.4 12.2-.3 16.8L32 50.2z";

function LikeStamp() {
  return (
    <span className="postcard-like-stamp" aria-label="Liked">
      <svg viewBox="0 0 64 64" aria-hidden>
        <circle
          cx="32"
          cy="32"
          r="28.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeDasharray="2.4 1.5 7.5 1.8 3.2 1.2"
        />
        <circle
          cx="32"
          cy="32"
          r="24.2"
          fill="none"
          stroke="currentColor"
          strokeWidth="0.9"
          opacity="0.7"
        />
        <path d={HEART_PATH} fill="currentColor" />
        <circle cx="18" cy="20" r="1.1" fill="#f3eee4" opacity="0.55" />
        <circle cx="46" cy="41" r="0.9" fill="#f3eee4" opacity="0.45" />
        <circle cx="39" cy="16" r="0.7" fill="#f3eee4" opacity="0.4" />
      </svg>
    </span>
  );
}

export function PostcardBack({ film }: { film: Film }) {
  return (
    <article className="postcard">
      <header className="postcard-head">
        <p className="postcard-type">{formatWatchedCaps(film.watchedDate)}</p>
      </header>
      {film.memberLike ? <LikeStamp /> : null}

      <div className="postcard-body">
        {film.review ? (
          <p className="postcard-review">{film.review}</p>
        ) : (
          <p className="postcard-empty">No notes</p>
        )}
      </div>

      <p className="postcard-signoff">- Tise</p>
    </article>
  );
}
