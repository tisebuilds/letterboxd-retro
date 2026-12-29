import type { Film } from "@/types/film";
import {
  formatStarRating,
  formatWatchedCaps,
  formatWatchedStamp,
} from "@/lib/cardDates";

export function PostcardBack({ film }: { film: Film }) {
  const watched = formatWatchedStamp(film.watchedDate);
  const stars = formatStarRating(film.memberRating);

  return (
    <article className="postcard">
      <header className="postcard-head">
        <p className="postcard-type">{formatWatchedCaps(film.watchedDate)}</p>
      </header>

      <div className="postcard-body">
        {film.review ? (
          <p className="postcard-review">{film.review}</p>
        ) : (
          <div className="postcard-fallback">
            {stars ? <p>Rated {stars}</p> : null}
            <p>Watched {watched}</p>
          </div>
        )}
      </div>

      <p className="postcard-signoff">- Tise</p>
    </article>
  );
}
