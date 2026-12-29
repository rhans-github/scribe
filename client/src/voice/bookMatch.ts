import { CANON, inferBook, type CanonBook } from "@scribe/shared";

export const BOOK_SIMILARITY_THRESHOLD = 0.72;

const NUMBERED_BOOKS =
  "samuel|kings|chronicles|corinthians|thessalonians|timothy|peter|john|lesser lonians";

/** Longest phrases first so multi-word mishearings win over shorter aliases. */
const SPEECH_BOOK_ALIASES: [string, string][] = [
  ["how about cook", "habakkuk"],
  ["have a cook", "habakkuk"],
  ["dude around me", "deuteronomy"],
  ["lesser lonians", "thessalonians"],
  ["song of solomon", "song of solomon"],
  ["song of songs", "song of solomon"],
  ["songs of solomon", "song of solomon"],
  ["filet man", "philemon"],
  ["oh badaya", "obadiah"],
  ["near maya", "nehemiah"],
  ["hag eye", "haggai"],
  ["hey guy", "haggai"],
  ["name him", "nahum"],
  ["ecclesiastis", "ecclesiastes"],
  ["ecclesiastes", "ecclesiastes"],
  ["thessalonians", "thessalonians"],
  ["philippians", "philippians"],
  ["phillipians", "philippians"],
  ["philipians", "philippians"],
  ["deuteronomy", "deuteronomy"],
  ["revelations", "revelation"],
  ["galatians", "galatians"],
  ["galations", "galatians"],
  ["golations", "galatians"],
  ["colossians", "colossians"],
  ["collisions", "colossians"],
  ["zephaniah", "zephaniah"],
  ["stephania", "zephaniah"],
  ["leviticus", "leviticus"],
  ["levitical", "leviticus"],
  ["philemon", "philemon"],
  ["philamon", "philemon"],
  ["philamin", "philemon"],
  ["phileman", "philemon"],
  ["habakkuk", "habakkuk"],
  ["habakuk", "habakkuk"],
  ["obadiah", "obadiah"],
  ["nehemiah", "nehemiah"],
  ["malachi", "malachi"],
  ["malaki", "malachi"],
  ["haggai", "haggai"],
  ["nahum", "nahum"],
  ["psalms", "psalms"],
  ["psalm", "psalms"],
  ["songs", "psalms"],
  ["song", "psalms"],
  ["some", "psalms"],
  ["palm", "psalms"],
  ["esther", "esther"],
  ["easter", "esther"],
  ["hosea", "hosea"],
  ["jose", "hosea"],
  ["ezra", "ezra"],
  ["extra", "ezra"],
  ["joel", "joel"],
  ["jole", "joel"],
  ["amos", "amos"],
  ["famous", "amos"],
];

const BOOK_CANDIDATES = CANON.flatMap((book) => {
  const labels = new Set<string>([book.name.toLowerCase(), book.name.toLowerCase().replace(/\s+/g, "")]);
  const numbered = book.name.match(/^([123])\s*(.+)$/);
  if (numbered) {
    labels.add(`${numbered[1]} ${numbered[2]!.toLowerCase()}`);
    labels.add(`${numbered[1]}${numbered[2]!.toLowerCase().replace(/\s+/g, "")}`);
  }
  return [...labels].map((label) => ({ book, label, compact: label.replace(/\s+/g, "") }));
});

export function normalizeSpokenBookPhrase(text: string): string {
  let next = text;
  next = next.replace(/\bsongs? of (?:solomon|songs)\b/g, "song of solomon");
  next = next.replace(new RegExp(`\\b(?:first|1st|one|won)\\s+(?=(?:${NUMBERED_BOOKS})\\b)`, "g"), "1 ");
  next = next.replace(new RegExp(`\\b(?:second|2nd|two|to|too)\\s+(?=(?:${NUMBERED_BOOKS})\\b)`, "g"), "2 ");
  next = next.replace(new RegExp(`\\b(?:third|3rd|three)\\s+(?=(?:${NUMBERED_BOOKS})\\b)`, "g"), "3 ");
  for (const [alias, canonical] of SPEECH_BOOK_ALIASES) {
    next = next.replace(new RegExp(`\\b${alias}\\b`, "g"), canonical);
  }
  next = next.replace(/(?<![123]\s)\bthessalonians\b/g, "1 thessalonians");
  return next.replace(/\s+/g, " ").trim();
}

export function matchSpokenBook(tokens: string[]): { book: CanonBook; consumed: number } | null {
  if (tokens.length === 0) return null;
  const phrase = tokens.join(" ");
  const compact = tokens.join("");
  const exact = inferBook(phrase) ?? inferBook(compact);
  if (exact) return { book: exact, consumed: tokens.length };

  const spoken = compact;
  if (spoken.length < 5) return null;

  let best: { book: CanonBook; score: number } | null = null;
  for (const candidate of BOOK_CANDIDATES) {
    const score = Math.max(similarity(phrase, candidate.label), similarity(spoken, candidate.compact));
    if (score < BOOK_SIMILARITY_THRESHOLD) continue;
    if (!best || score > best.score) best = { book: candidate.book, score };
  }
  return best ? { book: best.book, consumed: tokens.length } : null;
}

export function similarity(left: string, right: string): number {
  if (left === right) return 1;
  const longest = Math.max(left.length, right.length);
  if (longest === 0) return 1;
  return 1 - levenshtein(left, right) / longest;
}

function levenshtein(left: string, right: string): number {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const previous = Array.from({ length: cols }, (_, index) => index);
  const current = new Array<number>(cols);
  for (let i = 1; i < rows; i++) {
    current[0] = i;
    for (let j = 1; j < cols; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + cost);
    }
    for (let j = 0; j < cols; j++) previous[j] = current[j]!;
  }
  return previous[right.length]!;
}
