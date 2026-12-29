#!/usr/bin/env node
/**
 * Cache USA MPAA certifications from Letterboxd film pages.
 *
 * Usage:
 *   node scripts/fetch-letterboxd-ratings.mjs
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIARY_JSON = join(ROOT, "data/diary.json");
const RATINGS_JSON = join(ROOT, "data/letterboxd/ratings.json");
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FETCH_GAP_MS = 160;
const CONCURRENCY = 3;
const MPAA = new Set(["G", "PG", "PG-13", "R", "NC-17"]);

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function filmKey(title, year) {
  return `${title.trim().toLowerCase()}::${year}`;
}

function readCache() {
  if (!existsSync(RATINGS_JSON)) {
    return { fetchedAt: null, source: "letterboxd-usa-certification", ratings: {} };
  }
  return JSON.parse(readFileSync(RATINGS_JSON, "utf8"));
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
    redirect: "follow",
  });
  if (!res.ok) {
    throw new Error(`${res.status} ${url}`);
  }
  return { url: res.url, html: await res.text() };
}

function slugFromUrl(url) {
  const match = url.match(/letterboxd\.com\/(?:[^/]+\/)?film\/([^/]+)/i);
  return match?.[1] ?? null;
}

function slugFromPoster(image) {
  if (!image) return null;
  const match = image.match(/\/\d+-([^/]+?)(?:-0-600-0-900|-0-)/);
  return match?.[1] ?? null;
}

function slugifyTitle(title, year) {
  const base = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return year ? `${base}-${year}` : base;
}

function usaCertification(html) {
  const labels = [
    ...html.matchAll(
      /alt="Flag for the USA"[\s\S]{0,400}?class="label">([^<]+)</g
    ),
  ].map((match) => match[1].trim().toUpperCase());
  const mpaa = labels.find((label) => MPAA.has(label));
  return mpaa ?? null;
}

async function ratingForFilm(film) {
  const candidates = [];
  const posterSlug = slugFromPoster(film.image);
  if (posterSlug) candidates.push(posterSlug);
  candidates.push(slugifyTitle(film.filmTitle, ""));
  candidates.push(slugifyTitle(film.filmTitle, film.filmYear));

  try {
    const start = film.letterboxdUri || film.guid;
    const resolved = await fetchText(start);
    const redirected = slugFromUrl(resolved.url);
    if (redirected) candidates.unshift(redirected);
  } catch {
    // boxd.it sometimes returns 403; fall back to the film page slug.
  }

  const tried = new Set();
  let lastError = null;
  for (const slug of candidates) {
    if (!slug || tried.has(slug)) continue;
    tried.add(slug);
    try {
      const page = await fetchText(`https://letterboxd.com/film/${slug}/`);
      if (/just a moment/i.test(page.html) || page.html.length < 2000) {
        throw new Error(`Blocked or empty page for ${slug}`);
      }
      const title = page.html.match(/<title>([^<]+)/)?.[1] ?? "";
      if (film.filmYear && !title.includes(film.filmYear)) continue;
      return usaCertification(page.html);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error(`No film page for ${film.filmTitle}`);
}

async function mapPool(items, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
      await sleep(FETCH_GAP_MS);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, run));
  return results;
}

const diary = JSON.parse(readFileSync(DIARY_JSON, "utf8"));
const cache = readCache();
const unique = [];
const seen = new Set();
for (const film of diary.films) {
  const key = filmKey(film.filmTitle, film.filmYear);
  if (seen.has(key)) continue;
  seen.add(key);
  unique.push(film);
}

const pending = unique.filter((film) => {
  const key = filmKey(film.filmTitle, film.filmYear);
  return !(key in cache.ratings);
});

console.log(
  `Unique films: ${unique.length}. Cached: ${unique.length - pending.length}. Fetching: ${pending.length}.`
);

let fetched = 0;
let failed = 0;
await mapPool(pending, async (film) => {
  const key = filmKey(film.filmTitle, film.filmYear);
  try {
    const rating = await ratingForFilm(film);
    cache.ratings[key] = rating;
    fetched++;
    console.log(`${rating ?? "none"}  ${film.filmTitle} (${film.filmYear})`);
  } catch (error) {
    failed++;
    console.error(
      `fail  ${film.filmTitle} (${film.filmYear}): ${error instanceof Error ? error.message : error}`
    );
  }
});

cache.fetchedAt = new Date().toISOString();
cache.source = "letterboxd-usa-certification";
writeFileSync(RATINGS_JSON, `${JSON.stringify(cache, null, 2)}\n`);

const values = Object.values(cache.ratings);
const withRating = values.filter(Boolean).length;
console.log(
  `Wrote ${RATINGS_JSON}. Rated: ${withRating}/${values.length}. Failed this run: ${failed}. Fetched: ${fetched}.`
);
