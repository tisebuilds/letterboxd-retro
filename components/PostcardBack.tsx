import type { Film } from "@/types/film";
import {
  formatStarRating,
  formatWatchedCaps,
  formatWatchedStamp,
} from "@/lib/cardDates";

function Postmark({ dateLabel }: { dateLabel: string }) {
  return (
    <svg className="postcard-stamp" viewBox="0 0 120 120" aria-hidden>
      <defs>
        <path
          id="stamp-ring"
          d="M60,60 m-42,0 a42,42 0 1,1 84,0 a42,42 0 1,1 -84,0"
        />
      </defs>
      <circle cx="60" cy="60" r="52" />
      <circle cx="60" cy="60" r="46" />
      <circle cx="60" cy="60" r="28" />
      <text className="postcard-stamp-ring">
        <textPath href="#stamp-ring" startOffset="0%">
          TISE WATCHED · TISE WATCHED ·
        </textPath>
      </text>
      <text x="60" y="57" textAnchor="middle" className="postcard-stamp-year">
        {dateLabel}
      </text>
      <text x="60" y="70" textAnchor="middle" className="postcard-stamp-mark">
        ★
      </text>
    </svg>
  );
}

export function PostcardBack({ film }: { film: Film }) {
  const watched = formatWatchedStamp(film.watchedDate);
  const stars = formatStarRating(film.memberRating);
  const year = film.watchedDate.slice(2, 4);

  return (
    <article className="postcard">
      <header className="postcard-head">
        <div className="postcard-type">
          <p>{film.filmTitle}</p>
          {film.filmYear ? <p>{film.filmYear}</p> : null}
          <p>{formatWatchedCaps(film.watchedDate)}</p>
        </div>
        <Postmark dateLabel={year} />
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

      <p className="postcard-signoff">xoxo</p>
    </article>
  );
}
