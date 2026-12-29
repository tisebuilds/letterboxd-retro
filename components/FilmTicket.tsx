import type { Film } from "@/types/film";
import { barcodeBars, formatTicketDate } from "@/lib/ticketBarcode";

export function FilmTicket({
  film,
  onOpen,
}: {
  film: Film;
  onOpen: () => void;
}) {
  const bars = barcodeBars(film.guid);
  const rating = film.contentRating;

  return (
    <button
      type="button"
      className="film-ticket"
      onClick={onOpen}
      aria-label={`${film.filmTitle}. Open in Card view.`}
    >
      <span className="film-ticket-poster">
        {film.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote Letterboxd posters
          <img src={film.image} alt="" draggable={false} />
        ) : (
          <span className="film-ticket-poster-fallback" />
        )}
      </span>

      <span className="film-ticket-stub">
        <span className="film-ticket-meta">
          <span className="film-ticket-date">{formatTicketDate(film.watchedDate)}</span>
          {rating ? (
            <span className="film-ticket-rating">{rating}</span>
          ) : null}
        </span>
        <span className="film-ticket-barcode" aria-hidden>
          {bars.map((width, index) => (
            <span
              key={index}
              className="film-ticket-bar"
              style={{ flexGrow: width }}
            />
          ))}
        </span>
      </span>
    </button>
  );
}
