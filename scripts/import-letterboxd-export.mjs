#!/usr/bin/env node
/**
 * Build data/diary.json from a Letterboxd export.
 *
 * Usage:
 *   node scripts/import-letterboxd-export.mjs
 *   node scripts/import-letterboxd-export.mjs /path/to/letterboxd-export.zip
 *   node scripts/import-letterboxd-export.mjs /path/to/unzipped-export
 */

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_EXPORT_DIR = join(ROOT, "data/letterboxd");
const DIARY_JSON = join(ROOT, "data/diary.json");
const POSTER_CACHE = join(ROOT, "data/letterboxd/posters.json");
const REVIEWS_JSON = join(ROOT, "data/letterboxd/reviews.json");
const RSS_URL = "https://letterboxd.com/teeshay24/rss/";
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const POSTER_RE =
  /https:\/\/a\.ltrbxd\.com\/resized\/(?:film-poster|sm\/upload)\/[^"'\\\s]+/g;
const JSON_IMAGE_RE = /"image"\s*:\s*"(https:\/\/a\.ltrbxd\.com\/[^"]+)"/;
const FETCH_GAP_MS = 120;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += c;
      }
      continue;
    }
    if (c === '"') {
      inQuotes = true;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      continue;
    }
    if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      continue;
    }
    if (c !== "\r") field += c;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const header = rows.shift() ?? [];
  return rows
    .filter((r) => r.some((cell) => cell.trim() !== ""))
    .map((r) => {
      const obj = {};
      header.forEach((key, i) => {
        obj[key] = r[i] ?? "";
      });
      return obj;
    });
}

function filmKey(title, year) {
  return `${title.trim().toLowerCase()}::${String(year).trim()}`;
}

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function fetchTextWithCurl(url) {
  const output = execFileSync(
    "curl",
    [
      "-sL",
      "--max-time",
      "25",
      "-A",
      USER_AGENT,
      "-w",
      "\n__FINAL_URL__:%{url_effective}",
      url,
    ],
    { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 }
  );
  const marker = "\n__FINAL_URL__:";
  const idx = output.lastIndexOf(marker);
  if (idx === -1) {
    throw new Error(`curl failed for ${url}`);
  }
  return {
    url: output.slice(idx + marker.length).trim(),
    text: output.slice(0, idx),
  };
}

async function fetchText(url) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "*/*" },
      redirect: "follow",
    });
    if (!res.ok) {
      throw new Error(`${url} failed (${res.status})`);
    }
    return { url: res.url, text: await res.text() };
  } catch {
    return fetchTextWithCurl(url);
  }
}

function extractPoster(html) {
  const jsonImage = html.match(JSON_IMAGE_RE)?.[1];
  if (jsonImage) return jsonImage.replace(/\\\//g, "/");
  const matches = html.match(POSTER_RE) ?? [];
  const preferred =
    matches.find((url) => url.includes("-0-600-0-900-crop.")) ?? matches[0];
  return preferred ?? null;
}

function filmSlugFromMemberUrl(url) {
  const m = url.match(/\/film\/([^/]+)/);
  return m?.[1] ?? null;
}

function loadExportDir(inputPath) {
  if (!inputPath) return DEFAULT_EXPORT_DIR;
  const abs = resolve(inputPath);
  if (abs.endsWith(".zip")) {
    const dest = mkdtempSync(join(tmpdir(), "letterboxd-export-"));
    execFileSync("unzip", ["-o", abs, "diary.csv", "likes/films.csv", "-d", dest]);
    try {
      execFileSync("unzip", ["-o", abs, "reviews.csv", "-d", dest]);
    } catch {
      // Older exports may omit reviews.csv; cached Letterboxd reviews still apply.
    }
    return dest;
  }
  return abs;
}

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8"));
}

async function postersFromRss() {
  const posters = new Map();
  try {
    const { text } = await fetchText(RSS_URL);
    const items = text.split("<item>").slice(1);
    for (const item of items) {
      const title = item.match(/<letterboxd:filmTitle>([^<]*)<\/letterboxd:filmTitle>/)?.[1];
      const year = item.match(/<letterboxd:filmYear>([^<]*)<\/letterboxd:filmYear>/)?.[1];
      const poster = extractPoster(item);
      if (title && year && poster) posters.set(filmKey(title, year), poster);
    }
  } catch (err) {
    console.warn("RSS poster lookup skipped:", err instanceof Error ? err.message : err);
  }
  return posters;
}

async function posterForFilm(entry, cache) {
  const key = filmKey(entry.Name, entry.Year);
  if (cache[key]) return cache[key];

  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const memberPage = await fetchText(entry["Letterboxd URI"]);
      const slug = filmSlugFromMemberUrl(memberPage.url);
      const filmUrl = slug
        ? `https://letterboxd.com/film/${slug}/`
        : memberPage.url;
      const filmPage =
        filmUrl === memberPage.url ? memberPage : await fetchText(filmUrl);
      const poster = extractPoster(filmPage.text) ?? extractPoster(memberPage.text);
      if (poster) cache[key] = poster;
      return poster;
    } catch (err) {
      lastError = err;
      await sleep(400 * attempt);
    }
  }
  throw lastError;
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
      await sleep(FETCH_GAP_MS);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

async function main() {
  const exportDir = loadExportDir(process.argv[2]);
  const diaryPath = join(exportDir, "diary.csv");
  const likesPath = join(exportDir, "likes/films.csv");
  if (!existsSync(diaryPath)) {
    throw new Error(`Missing diary.csv in ${exportDir}`);
  }

  const diary = parseCsv(readFileSync(diaryPath, "utf8"));
  const likes = existsSync(likesPath)
    ? parseCsv(readFileSync(likesPath, "utf8"))
    : [];
  const liked = new Set(likes.map((row) => filmKey(row.Name, row.Year)));
  const reviewsPath = join(exportDir, "reviews.csv");
  const reviewRows = existsSync(reviewsPath)
    ? parseCsv(readFileSync(reviewsPath, "utf8"))
    : [];
  const reviewsByUri = new Map();
  for (const row of reviewRows) {
    const uri = row["Letterboxd URI"]?.trim();
    const review = row.Review?.trim();
    if (uri && review) reviewsByUri.set(uri, review);
  }
  const cachedReviews = readJson(REVIEWS_JSON, { reviews: {} }).reviews ?? {};

  const cache = readJson(POSTER_CACHE, {});
  const rssPosters = await postersFromRss();
  for (const [key, poster] of rssPosters) {
    if (!cache[key]) cache[key] = poster;
  }

  const uniqueFilms = [];
  const seen = new Set();
  for (const row of diary) {
    const key = filmKey(row.Name, row.Year);
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueFilms.push(row);
  }

  const missing = uniqueFilms.filter((row) => !cache[filmKey(row.Name, row.Year)]);
  console.log(
    `Diary entries: ${diary.length}. Unique films: ${uniqueFilms.length}. Cached posters: ${uniqueFilms.length - missing.length}. Fetching: ${missing.length}.`
  );

  let fetched = 0;
  await mapPool(missing, 4, async (row) => {
    try {
      const poster = await posterForFilm(row, cache);
      fetched++;
      if (fetched % 20 === 0 || fetched === missing.length) {
        console.log(`Fetched posters ${fetched}/${missing.length}`);
      }
      if (!poster) {
        console.warn(`No poster for ${row.Name} (${row.Year})`);
      }
    } catch (err) {
      console.warn(
        `Poster lookup failed for ${row.Name} (${row.Year}):`,
        err instanceof Error ? err.message : err
      );
    }
  });

  mkdirSync(dirname(POSTER_CACHE), { recursive: true });
  writeFileSync(POSTER_CACHE, `${JSON.stringify(cache, null, 2)}\n`);

  const films = diary
    .map((row) => {
      const ratingRaw = row.Rating?.trim();
      const rating = ratingRaw ? Number.parseFloat(ratingRaw) : NaN;
      const key = filmKey(row.Name, row.Year);
      return {
        guid: row["Letterboxd URI"],
        letterboxdUri: row["Letterboxd URI"],
        watchedDate: row["Watched Date"],
        loggedDate: row.Date,
        image: cache[key] ?? null,
        filmTitle: row.Name,
        filmYear: row.Year,
        memberRating: Number.isFinite(rating) && rating > 0 ? Math.min(5, rating) : null,
        memberLike: liked.has(key),
        review:
          reviewsByUri.get(row["Letterboxd URI"]) ||
          cachedReviews[row["Letterboxd URI"]] ||
          null,
      };
    })
    .sort((a, b) => {
      if (a.watchedDate !== b.watchedDate) {
        return a.watchedDate < b.watchedDate ? 1 : -1;
      }
      if (a.loggedDate !== b.loggedDate) {
        return a.loggedDate < b.loggedDate ? 1 : -1;
      }
      return 0;
    });

  const missingImages = films.filter((film) => !film.image).length;
  const payload = {
    exportedAt: new Date().toISOString(),
    source: "letterboxd-diary-export",
    films,
  };
  writeFileSync(DIARY_JSON, `${JSON.stringify(payload, null, 2)}\n`);
  console.log(
    `Wrote ${films.length} films to data/diary.json (${missingImages} missing posters).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
