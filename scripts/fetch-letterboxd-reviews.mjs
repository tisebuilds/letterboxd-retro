#!/usr/bin/env node
/**
 * Pull Tise's published Letterboxd reviews into data/letterboxd/reviews.json
 * and merge them onto data/diary.json.
 *
 * Usage:
 *   node scripts/fetch-letterboxd-reviews.mjs
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIARY_JSON = join(ROOT, "data/diary.json");
const REVIEWS_JSON = join(ROOT, "data/letterboxd/reviews.json");
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FETCH_GAP_MS = 140;
const CONCURRENCY = 3;

function sleep(ms) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#0*39;/g, "'")
    .replace(/&#x0*27;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCharCode(Number.parseInt(n, 16))
    );
}

function stripTags(html) {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>/gi, "\n\n")
      .replace(/<[^>]+>/g, "")
  )
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractReviewFromHtml(html) {
  const body = html.match(
    /class="[^"]*js-review-body[^"]*"[^>]*>([\s\S]*?)<\/div>/i
  );
  if (body?.[1]) {
    const text = stripTags(body[1]);
    if (text) return text;
  }

  const ld = html.match(
    /<script type="application\/ld\+json">\s*(?:\/\*\s*<!\[CDATA\[\s*\*\/)?\s*(\{[\s\S]*?\})\s*(?:\/\*\s*\]\]>\s*\*\/)?\s*<\/script>/i
  );
  if (ld?.[1] && ld[1].includes("reviewBody")) {
    try {
      const parsed = JSON.parse(ld[1]);
      const text =
        typeof parsed.reviewBody === "string" ? parsed.reviewBody.trim() : "";
      if (text) return text;
    } catch {
      const m = ld[1].match(/"reviewBody"\s*:\s*"((?:\\.|[^"\\])*)"/);
      if (m?.[1]) {
        const text = JSON.parse(`"${m[1]}"`).trim();
        if (text) return text;
      }
    }
  }

  return null;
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
  if (idx === -1) throw new Error(`curl failed for ${url}`);
  return {
    url: output.slice(idx + marker.length).trim(),
    text: output.slice(0, idx),
  };
}

async function fetchText(url) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,*/*" },
      redirect: "follow",
    });
    if (!res.ok) throw new Error(`${url} failed (${res.status})`);
    const text = await res.text();
    if (text.includes("Just a moment...") && text.includes("cf-")) {
      throw new Error("cloudflare challenge");
    }
    return { url: res.url, text };
  } catch {
    return fetchTextWithCurl(url);
  }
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

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8"));
}

async function reviewForUri(uri) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const page = await fetchText(uri);
      if (page.text.includes("Just a moment...")) {
        throw new Error("cloudflare challenge");
      }
      return extractReviewFromHtml(page.text);
    } catch (err) {
      lastError = err;
      await sleep(500 * attempt);
    }
  }
  throw lastError;
}

async function main() {
  const diary = readJson(DIARY_JSON, null);
  if (!diary?.films?.length) {
    throw new Error("Missing data/diary.json films");
  }

  const cache = readJson(REVIEWS_JSON, { reviews: {} });
  const reviews = cache.reviews ?? {};

  const pending = diary.films.filter((film) => {
    const uri = film.letterboxdUri || film.guid;
    return uri && reviews[uri] === undefined;
  });

  console.log(
    `Diary entries: ${diary.films.length}. Cached reviews: ${diary.films.length - pending.length}. Fetching: ${pending.length}.`
  );

  let fetched = 0;
  let found = 0;
  await mapPool(pending, CONCURRENCY, async (film) => {
    const uri = film.letterboxdUri || film.guid;
    try {
      const review = await reviewForUri(uri);
      reviews[uri] = review;
      fetched++;
      if (review) found++;
      if (fetched % 20 === 0 || fetched === pending.length) {
        console.log(
          `Fetched ${fetched}/${pending.length} (${found} reviews in this batch)`
        );
      }
    } catch (err) {
      console.warn(
        `Review lookup failed for ${film.filmTitle} (${film.watchedDate}):`,
        err instanceof Error ? err.message : err
      );
    }
  });

  const payload = {
    fetchedAt: new Date().toISOString(),
    source: "letterboxd-member-film-pages",
    reviews,
  };
  writeFileSync(REVIEWS_JSON, `${JSON.stringify(payload, null, 2)}\n`);

  let withReview = 0;
  diary.films = diary.films.map((film) => {
    const uri = film.letterboxdUri || film.guid;
    const review = reviews[uri] ?? film.review ?? null;
    if (review) withReview++;
    return { ...film, review: review || null };
  });
  writeFileSync(DIARY_JSON, `${JSON.stringify(diary, null, 2)}\n`);

  const films2026 = diary.films.filter((film) =>
    film.watchedDate.startsWith("2026")
  );
  const reviews2026 = films2026.filter((film) => film.review).length;
  console.log(
    `Wrote ${Object.keys(reviews).length} lookups. Diary reviews: ${withReview}/${diary.films.length}. 2026 reviews: ${reviews2026}/${films2026.length}.`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
