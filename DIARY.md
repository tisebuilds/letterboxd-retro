# Updating the film diary

The site no longer depends on Letterboxd RSS alone. RSS currently returns only the **10 newest diary entries**, so older films used to disappear. The full diary now lives in the repo, and RSS is used to pick up new logs.

## How the site loads films

1. Read the archived diary in `data/diary.json`.
2. Fetch `https://letterboxd.com/teeshay24/rss/`.
3. Merge the two lists:
   - Archived films stay on the wall.
   - Matching RSS entries refresh rating, like, poster, and review text.
   - Brand-new RSS films that are not in the archive are added.
4. If RSS fails, the archived diary still renders.

Custom screencaps still go in `data/custom-images.json`. Keys can be the archived Letterboxd URI (`https://boxd.it/...`) or an RSS guid (`letterboxd-watch-...`).

## Preview locally

```bash
npm run dev
```

Then open [http://localhost:3000](http://localhost:3000).

Pan the canvas to move through the full diary. The wall opens around the middle of the archive; newer films are toward the top, older films toward the bottom.

## Refresh from a new Letterboxd export

Letterboxd RSS only keeps the latest 10 diary entries. A film logged after the last export stays visible while it is in that window. After it falls out of RSS, it will disappear unless the archive is updated.

1. In Letterboxd, export your data.
2. From the project root, run one of:

```bash
npm run import-diary -- "/path/to/letterboxd-export.zip"
```

```bash
npm run import-diary -- "/path/to/unzipped-export"
```

If `data/letterboxd/diary.csv` and `data/letterboxd/likes/films.csv` are already in place, this also works:

```bash
npm run import-diary
```

The import script:

- Reads `diary.csv` and `likes/films.csv`
- Reuses cached posters in `data/letterboxd/posters.json`
- Fetches any missing posters from Letterboxd
- Reuses cached reviews in `data/letterboxd/reviews.json`, or `reviews.csv` when the export includes it
- Rewrites `data/diary.json`

Letterboxd diary exports do not include review text. After importing, refresh reviews from Tise's public Letterboxd diary pages:

```bash
npm run fetch-reviews
```

Ticket view badges use USA MPAA ratings cached from Letterboxd film pages. Refresh them with:

```bash
npm run fetch-ratings
```

Do not import `profile.csv`. It is not needed for the site.

## After updating the archive

1. Run `npm run dev` and confirm the new films are on the wall.
2. Commit the updated `data/diary.json` and, if you refreshed them, the files in `data/letterboxd/`.
3. Deploy so the live site picks up the new archive.

## Files that matter

| File | Role |
|---|---|
| `data/diary.json` | Full diary the site renders |
| `data/letterboxd/diary.csv` | Source export of diary entries |
| `data/letterboxd/likes/films.csv` | Liked films, used for the like flag |
| `data/letterboxd/posters.json` | Poster URL cache for re-imports |
| `data/letterboxd/reviews.json` | Cached Letterboxd review text keyed by diary URI |
| `data/letterboxd/ratings.json` | Cached USA MPAA ratings from Letterboxd film pages |
| `data/custom-images.json` | Optional personal screencap overrides |
| `scripts/import-letterboxd-export.mjs` | Rebuilds the archive from an export |
| `scripts/fetch-letterboxd-reviews.mjs` | Pulls published reviews from Letterboxd diary pages |
| `scripts/fetch-letterboxd-ratings.mjs` | Pulls USA MPAA certifications from Letterboxd film pages |
