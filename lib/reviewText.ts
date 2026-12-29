const WATCHED_ONLY_RE =
  /^Watched on (?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) .+\.$/i;

export function decodeHtmlEntities(value: string): string {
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

function stripTags(html: string): string {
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

/** Pull review copy out of a Letterboxd RSS description. Watched-only logs return null. */
export function extractReviewFromRssDescription(
  description: string
): string | null {
  if (!description) return null;
  const withoutImages = description.replace(
    /<p>\s*<img[\s\S]*?<\/p>/gi,
    ""
  );
  const paragraphs = [...withoutImages.matchAll(/<p>([\s\S]*?)<\/p>/gi)]
    .map((match) => stripTags(match[1] ?? ""))
    .filter(Boolean);
  const text = (paragraphs.length ? paragraphs.join("\n\n") : stripTags(withoutImages)).trim();
  if (!text) return null;
  if (WATCHED_ONLY_RE.test(text)) return null;
  return text;
}

export function normalizeReview(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  return text ? text : null;
}
