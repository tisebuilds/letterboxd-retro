const STAR_PATH =
  "M12 2.5 15.09 8.76 22 9.77 17 14.64 18.18 21.5 12 18.27 5.82 21.5 7 14.64 2 9.77 8.91 8.76 12 2.5z";

function Star({ fraction }: { fraction: 0 | 0.5 | 1 }) {
  if (fraction === 0) return null;
  if (fraction === 1) {
    return (
      <span className="card-star">
        <svg viewBox="0 0 24 24" aria-hidden>
          <path d={STAR_PATH} fill="currentColor" />
        </svg>
      </span>
    );
  }
  return (
    <span className="card-star">
      <svg className="card-star-half" viewBox="0 0 24 24" aria-hidden>
        <path d={STAR_PATH} fill="currentColor" />
      </svg>
    </span>
  );
}

export function LetterboxdStars({ rating }: { rating: number | null }) {
  if (rating == null) {
    return <div className="card-unrated">Not rated</div>;
  }
  const fractions = [0, 1, 2, 3, 4].map((i) => {
    const x = rating - i;
    if (x >= 1) return 1;
    if (x >= 0.5) return 0.5;
    return 0;
  }) as (0 | 0.5 | 1)[];

  return (
    <div
      className="card-stars"
      role="img"
      aria-label={`${rating} out of 5 stars`}
    >
      {fractions.map((fraction, i) =>
        fraction === 0 ? null : <Star key={i} fraction={fraction} />
      )}
    </div>
  );
}
