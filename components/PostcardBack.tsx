import type { Film } from "@/types/film";
import { formatWatchedCaps } from "@/lib/cardDates";

export function PostcardBack({ film }: { film: Film }) {
  return (
    <article className="postcard">
      <header className="postcard-head">
        <p className="postcard-type">{formatWatchedCaps(film.watchedDate)}</p>
      </header>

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
