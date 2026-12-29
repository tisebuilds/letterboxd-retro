import { XMLParser } from "fast-xml-parser";
import type { Film } from "@/types/film";
import customImages from "@/data/custom-images.json";
import diaryArchive from "@/data/diary.json";
import ratingsCache from "@/data/letterboxd/ratings.json";
import {
  extractReviewFromRssDescription,
  normalizeReview,
} from "@/lib/reviewText";

const RSS_URL = "https://letterboxd.com/teeshay24/rss/";
const REVALIDATE_SECONDS = 21600;
/** Avoid hanging forever when Letterboxd or the network is slow. */
const FETCH_TIMEOUT_MS = 25_000;

const POSTER_RE =
  /src="(https?:\/\/[^"]*a\.ltrbxd\.com[^"]*)"/;

type DiaryArchiveFilm = Film & {
  letterboxdUri?: string;
  loggedDate?: string;
};

type DiaryArchive = {
  films: DiaryArchiveFilm[];
};

function stripXmlNamespaces(xml: string): string {
  return xml
    .replace(/letterboxd:/g, "lbd_")
    .replace(/tmdb:/g, "tmdb_");
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#0*39;/g, "'")
    .replace(/&#x0*27;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function textContent(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return decodeHtmlEntities(v.trim());
  if (typeof v === "object" && "#text" in (v as object)) {
    const t = (v as { "#text"?: string })["#text"];
    return typeof t === "string" ? decodeHtmlEntities(t.trim()) : "";
  }
  return decodeHtmlEntities(String(v).trim());
}

function extractPosterFromDescription(description: string): string | null {
  const m = description.match(POSTER_RE);
  return m?.[1] ?? null;
}

function parseMemberRating(item: Record<string, unknown>): number | null {
  const raw = textContent(item["lbd_memberRating"]);
  if (!raw) return null;
  const n = parseFloat(raw);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(5, n);
}

function normalizeTitle(title: string): string {
  return decodeHtmlEntities(title)
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .trim()
    .toLowerCase();
}

function contentRatingFor(film: Pick<Film, "filmTitle" | "filmYear">): string | null {
  const ratings = (ratingsCache as { ratings?: Record<string, string | null> })
    .ratings;
  if (!ratings) return null;
  const key = `${film.filmTitle.trim().toLowerCase()}::${film.filmYear}`;
  return ratings[key] ?? null;
}

function entryKey(film: Pick<Film, "filmTitle" | "filmYear" | "watchedDate">) {
  return `${film.watchedDate}::${normalizeTitle(film.filmTitle)}::${film.filmYear}`;
}

function resolveImage(
  film: Pick<Film, "guid" | "image"> & { letterboxdUri?: string },
  rssImage?: string | null
): string | null {
  const overrides = customImages as Record<string, string>;
  const override =
    overrides[film.guid]?.trim() ||
    (film.letterboxdUri ? overrides[film.letterboxdUri]?.trim() : "") ||
    "";
  return override || rssImage || film.image || null;
}

function archiveFilms(): Film[] {
  const archive = diaryArchive as DiaryArchive;
  return archive.films.map((film) => ({
    guid: film.guid,
    watchedDate: film.watchedDate,
    image: resolveImage(film),
    filmTitle: film.filmTitle,
    filmYear: film.filmYear,
    memberRating: film.memberRating,
    memberLike: film.memberLike,
    review: normalizeReview(film.review),
    contentRating: contentRatingFor(film),
  }));
}

function sortFilms(films: Film[]): Film[] {
  return [...films].sort((a, b) => {
    if (a.watchedDate !== b.watchedDate) {
      return a.watchedDate < b.watchedDate ? 1 : -1;
    }
    return 0;
  });
}

function mergeArchiveWithRss(archive: Film[], rssFilms: Film[]): Film[] {
  const rssByKey = new Map(rssFilms.map((film) => [entryKey(film), film]));
  const used = new Set<string>();

  const merged = archive.map((film) => {
    const rss = rssByKey.get(entryKey(film));
    if (!rss) return film;
    used.add(entryKey(film));
    return {
      ...film,
      image: resolveImage(film, rss.image),
      memberRating: rss.memberRating ?? film.memberRating,
      memberLike: rss.memberLike,
      review: rss.review ?? film.review,
    };
  });

  const extras = rssFilms
    .filter((film) => !used.has(entryKey(film)))
    .map((film) => ({
      ...film,
      image: resolveImage(film, film.image),
    }));
  return sortFilms([...extras, ...merged]);
}

async function fetchRssFilms(): Promise<Film[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(RSS_URL, {
      headers: { "User-Agent": "tisebuilds-films/1.0" },
      next: { revalidate: REVALIDATE_SECONDS },
      signal: controller.signal,
    });

    if (!res.ok) {
      throw new Error(`RSS request failed (${res.status})`);
    }

    const xml = await res.text();
    const cleaned = stripXmlNamespaces(xml);
    const parser = new XMLParser({
      ignoreAttributes: false,
      trimValues: true,
    });
    const doc = parser.parse(cleaned) as Record<string, unknown>;
    const rss = doc.rss as Record<string, unknown> | undefined;
    const channel = rss?.channel as Record<string, unknown> | undefined;
    const rawItems = channel?.item;

    const items: Record<string, unknown>[] = Array.isArray(rawItems)
      ? rawItems
      : rawItems
        ? [rawItems as Record<string, unknown>]
        : [];

    const films: Film[] = [];

    for (const item of items) {
      const guid = textContent(item.guid);
      if (!guid) continue;

      const watchedDate = textContent(item["lbd_watchedDate"]);
      if (!watchedDate) continue;

      const desc = textContent(item.description);
      const poster = desc ? extractPosterFromDescription(desc) : null;
      const filmTitle = textContent(item["lbd_filmTitle"]) || "Film";
      const filmYear = textContent(item["lbd_filmYear"]);
      const memberRating = parseMemberRating(item);
      const memberLike = textContent(item["lbd_memberLike"]) === "Yes";
      const review = desc ? extractReviewFromRssDescription(desc) : null;

      films.push({
        guid,
        watchedDate,
        image: poster,
        filmTitle,
        filmYear,
        memberRating,
        memberLike,
        review,
        contentRating: contentRatingFor({ filmTitle, filmYear }),
      });
    }

    return films;
  } finally {
    clearTimeout(timeout);
  }
}

export async function getFilms(): Promise<{ films: Film[]; error?: string }> {
  const archive = archiveFilms();

  try {
    const rssFilms = await fetchRssFilms();
    return { films: mergeArchiveWithRss(archive, rssFilms) };
  } catch (e) {
    const message =
      e instanceof Error
        ? e.name === "AbortError"
          ? `RSS request timed out after ${FETCH_TIMEOUT_MS / 1000}s`
          : e.message
        : "Failed to load Letterboxd diary";
    return { films: archive, error: message };
  }
}
