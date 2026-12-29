import {
  firstChapter,
  formatReference,
  lastChapter,
  validChapter,
  validVerse,
  type CanonBook,
  type Reference,
} from "@scribe/shared";
import { matchSpokenBook, normalizeSpokenBookPhrase } from "@/voice/bookMatch";

export const WAKE_WORDS = ["baruch", "baroque", "brook", "barack", "baruk", "barook"] as const;

const WAKE_SET = new Set<string>(WAKE_WORDS);

const SMALL_NUMBERS: Record<string, number> = {
  zero: 0,
  oh: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

const HOMOPHONES: Record<string, string> = {
  won: "1",
  to: "2",
  too: "2",
  for: "4",
  ate: "8",
};

const CHAPTER_VERSE_WORDS = new Set([
  "chapter",
  "chapters",
  "verse",
  "verses",
  "and",
  ...Object.keys(SMALL_NUMBERS),
  ...Object.keys(TENS),
  ...Object.keys(HOMOPHONES),
  "hundred",
  "a",
]);

export type ActiveCommand =
  | { kind: "empty" }
  | { kind: "cancel" }
  | { kind: "save" }
  | { kind: "jump"; reference: Reference; text: string }
  | { kind: "invalid-jump" }
  | { kind: "dictate"; text: string };

export function speechRecognitionSupported(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

export function normalizeSpeech(text: string): string {
  return text
    .toLowerCase()
    .replace(/[“”"']/g, "")
    .replace(/[.?!,;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function findWakeWord(utterance: string, leadingOnly = false): { heard: boolean; rest: string } {
  const normalized = normalizeSpeech(utterance);
  if (!normalized) return { heard: false, rest: "" };
  const words = normalized.split(" ");
  const index = leadingOnly
    ? WAKE_SET.has((words[0] ?? "").replace(/[^a-z]/g, ""))
      ? 0
      : -1
    : words.findIndex((word) => WAKE_SET.has(word.replace(/[^a-z]/g, "")));
  if (index === -1) return { heard: false, rest: "" };
  return { heard: true, rest: words.slice(index + 1).join(" ") };
}

export function classifyActiveUtterance(utterance: string): ActiveCommand {
  const wake = findWakeWord(utterance, true);
  const spoken = wake.heard ? wake.rest : utterance;
  const text = normalizeSpeech(spoken);
  if (!text) return { kind: "empty" };
  if (text === "stop" || text === "never mind" || text === "nevermind" || text === "cancel") {
    return { kind: "cancel" };
  }
  if (text === "save" || text === "save note" || text === "save this note") {
    return { kind: "save" };
  }
  const parsed = parseSpokenReference(spoken);
  if (parsed.status === "jump") {
    return { kind: "jump", reference: parsed.reference, text: formatReference(parsed.reference) };
  }
  if (parsed.status === "invalid") return { kind: "invalid-jump" };
  return { kind: "dictate", text: spoken.trim() };
}

export type SpokenReference =
  | { status: "jump"; reference: Reference }
  | { status: "invalid" }
  | { status: "none" };

export function parseSpokenReference(utterance: string): SpokenReference {
  const parsed = readSpokenReference(utterance);
  const label = parsed.status === "jump" ? formatReference(parsed.reference) : parsed.status;
  console.debug("[Voice] raw:", utterance, "-> parsed:", label);
  return parsed;
}

function readSpokenReference(utterance: string): SpokenReference {
  const normalized = normalizeBookSpeech(utterance);
  if (!normalized) return { status: "none" };

  const tokens = normalized.split(" ");
  const bookTokens = takeBookTokens(tokens);
  const matched = matchSpokenBook(bookTokens);
  if (!matched) return { status: "none" };

  const rest = tokens.slice(matched.consumed).map(normalizeChapterVerseToken);
  if (rest.length === 0) {
    return jumpTo(matched.book, firstChapter(matched.book), 1);
  }
  if (!rest.every(isChapterVerseToken)) return { status: "none" };

  const numbers = rest.some(isChapterVerseKeyword)
    ? readKeywordChapterVerse(rest, matched.book)
    : readChapterVerse(rest, matched.book);
  if (!numbers) return { status: "invalid" };
  return jumpTo(matched.book, numbers.chapter, numbers.verse);
}

export function applySpokenPunctuation(spoken: string, capitalizeStart = true): string {
  let text = spoken.trim();
  const replacements: [RegExp, string][] = [
    [/\bnew paragraph\b/gi, "\n\n"],
    [/\bnew line\b/gi, "\n"],
    [/\bexclamation (?:mark|point)\b/gi, "!"],
    [/\bquestion mark\b/gi, "?"],
    [/\bfull stop\b/gi, "."],
    [/\bopen quote\b/gi, '"'],
    [/\bclose quote\b/gi, '"'],
    [/\bperiod\b/gi, "."],
    [/\bcomma\b/gi, ","],
    [/\bcolon\b/gi, ":"],
    [/\bsemicolon\b/gi, ";"],
    [/\b(?:dash|hyphen)\b/gi, "—"],
  ];
  for (const [pattern, replacement] of replacements) {
    text = text.replace(pattern, replacement);
  }
  text = text.replace(/[ \t]+([.,?!:;"—])/g, "$1");
  text = text.replace(/([.,?!:;])([^\s\n])/g, "$1 $2");
  text = text.replace(/"[ \t]+/g, '"');
  text = text.replace(/[ \t]*\n[ \t]*/g, "\n");
  text = text.replace(/[ \t]{2,}/g, " ");
  const punctuated = text.trim();
  return capitalizeStart ? capitalizeSentences(punctuated) : capitalizeSentences(` ${punctuated}`).slice(1);
}

export function appendDictation(note: string, spoken: string): string {
  const startNewSentence = note.length === 0 || /[.!?]\s*$/.test(note) || /\n\s*$/.test(note);
  let chunk = applySpokenPunctuation(spoken, startNewSentence);
  if (!chunk) return note;
  if (!note) return chunk;
  if (chunk.startsWith("\n") || /^[.,?!:;"—]/.test(chunk) || /\s$/.test(note)) {
    return note + chunk;
  }
  return `${note} ${chunk}`;
}

function capitalizeSentences(text: string): string {
  return text.replace(/(^|[.!?]\s+|\n+)([a-z])/g, (_match, prefix: string, letter: string) => prefix + letter.toUpperCase());
}

function normalizeBookSpeech(utterance: string): string {
  let text = normalizeSpeech(utterance);
  text = text.replace(/^(?:please\s+)?(?:go to|goto|open|jump to|turn to|read)\s+/, "");
  return normalizeSpokenBookPhrase(text);
}

function takeBookTokens(tokens: string[]): string[] {
  let index = 0;
  if (/^[123]$/.test(tokens[0] ?? "")) index = 1;
  while (index < tokens.length && !startsChapterVerse(tokens[index] ?? "")) index += 1;
  return tokens.slice(0, index);
}

function startsChapterVerse(token: string): boolean {
  if (isChapterVerseKeyword(token)) return true;
  if (/^\d+$/.test(token) || /^\d+:\d+$/.test(token)) return true;
  return (
    SMALL_NUMBERS[token] !== undefined ||
    TENS[token] !== undefined ||
    HOMOPHONES[token] !== undefined ||
    token === "hundred"
  );
}

function isChapterVerseKeyword(token: string): boolean {
  return token === "chapter" || token === "chapters" || token === "verse" || token === "verses";
}

function isChapterVerseToken(token: string): boolean {
  if (/^\d+$/.test(token) || /^\d+:\d+$/.test(token)) return true;
  return CHAPTER_VERSE_WORDS.has(token);
}

function normalizeChapterVerseToken(token: string): string {
  return HOMOPHONES[token] ?? token;
}

function readKeywordChapterVerse(tokens: string[], book: CanonBook): { chapter: number; verse: number } | null {
  const chapterIndex = tokens.findIndex((token) => token === "chapter" || token === "chapters");
  const verseIndex = tokens.findIndex((token) => token === "verse" || token === "verses");
  if (chapterIndex >= 0 && verseIndex >= 0 && verseIndex < chapterIndex) return null;

  let chapterTokens: string[] = [];
  let verseTokens: string[] = [];
  if (chapterIndex >= 0 && verseIndex >= 0) {
    if (tokens.slice(0, chapterIndex).some((token) => token !== "and")) return null;
    chapterTokens = tokens.slice(chapterIndex + 1, verseIndex);
    verseTokens = tokens.slice(verseIndex + 1);
  } else if (chapterIndex >= 0) {
    if (tokens.slice(0, chapterIndex).some((token) => token !== "and")) return null;
    chapterTokens = tokens.slice(chapterIndex + 1);
  } else if (verseIndex >= 0) {
    chapterTokens = tokens.slice(0, verseIndex);
    verseTokens = tokens.slice(verseIndex + 1);
  }

  const chapterNumbers = readNumbers(chapterTokens);
  const verseNumbers = readNumbers(verseTokens);
  if (!chapterNumbers || !verseNumbers) return null;

  if (verseIndex >= 0) {
    if (verseNumbers.length !== 1) return null;
    if (chapterNumbers.length === 0) {
      return resolveChapterVerse(book, firstChapter(book) || 1, verseNumbers[0]!, true);
    }
    if (chapterNumbers.length === 1) {
      return resolveChapterVerse(book, chapterNumbers[0]!, verseNumbers[0]!, true);
    }
    return null;
  }

  if (chapterNumbers.length === 1) {
    return resolveBareNumber(book, chapterNumbers[0]!, true);
  }
  if (chapterNumbers.length === 2) {
    return resolveChapterVerse(book, chapterNumbers[0]!, chapterNumbers[1]!, true);
  }
  return null;
}

function readChapterVerse(tokens: string[], book: CanonBook): { chapter: number; verse: number } | null {
  const separated = tokens.some((token) => token.includes(":")) || tokens.filter((token) => token !== "and" && token !== "a").length > 1;
  const numbers = readNumbers(tokens);
  if (!numbers) return null;

  if (numbers.length === 1) return resolveBareNumber(book, numbers[0]!, separated);
  if (numbers.length === 2) return resolveChapterVerse(book, numbers[0]!, numbers[1]!, separated);
  return null;
}

function readNumbers(tokens: string[]): number[] | null {
  const expanded: string[] = [];
  for (const token of tokens) {
    if (/^\d+:\d+$/.test(token)) {
      const [chapter, verse] = token.split(":");
      expanded.push(chapter ?? "", verse ?? "");
    } else {
      expanded.push(token);
    }
  }

  const numbers: number[] = [];
  let index = 0;
  while (index < expanded.length) {
    const token = expanded[index] ?? "";
    if (token === "and" || token === "a" || isChapterVerseKeyword(token)) {
      index += 1;
      continue;
    }
    const parsed = parseOneNumber(expanded, index);
    if (!parsed) return null;
    numbers.push(parsed.value);
    index = parsed.next;
  }
  return numbers;
}

function resolveBareNumber(
  book: CanonBook,
  value: number,
  separated: boolean,
): { chapter: number; verse: number } | null {
  if (book.singleChapter) {
    if (validVerse(book, 0, value)) return { chapter: 0, verse: value };
    return splitMergedDigits(book, value);
  }

  if (!separated) {
    const merged = maybeSplitMergedChapter(book, value);
    if (merged) return merged;
  }
  if (validChapter(book, value)) return { chapter: value, verse: 1 };
  return splitMergedDigits(book, value);
}

function resolveChapterVerse(
  book: CanonBook,
  chapter: number,
  verse: number,
  _separated: boolean,
): { chapter: number; verse: number } | null {
  if (book.singleChapter) {
    if ((chapter === 0 || chapter === 1) && validVerse(book, 0, verse)) {
      return { chapter: 0, verse };
    }
    const split = splitMergedDigits(book, chapter);
    if (split && (verse === 1 || verse === split.verse)) return split;
    return null;
  }

  if (validChapter(book, chapter) && validVerse(book, chapter, verse)) {
    return { chapter, verse };
  }
  if (!validChapter(book, chapter) || chapter > lastChapter(book)) {
    const split = splitMergedDigits(book, chapter);
    if (split && (verse === 1 || verse === split.verse) && validVerse(book, split.chapter, split.verse)) {
      return split;
    }
  }
  return { chapter, verse };
}

function maybeSplitMergedChapter(book: CanonBook, value: number): { chapter: number; verse: number } | null {
  if (value < 10 || value > 99) return null;
  const tooFewChapters = lastChapter(book) < value;
  const commonMerge = value === 11;
  if (!tooFewChapters && !commonMerge) return null;
  return splitMergedDigits(book, value);
}

function splitMergedDigits(book: CanonBook, value: number): { chapter: number; verse: number } | null {
  if (value < 10 || value > 99) return null;
  const chapter = Math.floor(value / 10);
  const verse = value % 10;
  if (verse === 0) return null;
  if (book.singleChapter) {
    if ((chapter === 0 || chapter === 1) && validVerse(book, 0, verse)) {
      return { chapter: 0, verse };
    }
    return null;
  }
  if (validChapter(book, chapter) && validVerse(book, chapter, verse)) {
    return { chapter, verse };
  }
  return null;
}

function parseOneNumber(tokens: string[], start: number): { value: number; next: number } | null {
  const token = tokens[start];
  if (!token) return null;
  if (/^\d+$/.test(token)) return { value: Number.parseInt(token, 10), next: start + 1 };
  const homophone = HOMOPHONES[token];
  if (homophone) return { value: Number.parseInt(homophone, 10), next: start + 1 };

  let index = start;
  let total = 0;
  let saw = false;

  if ((tokens[index] === "a" || SMALL_NUMBERS[tokens[index] ?? ""] !== undefined) && tokens[index + 1] === "hundred") {
    const hundreds = tokens[index] === "a" ? 1 : SMALL_NUMBERS[tokens[index] ?? ""]!;
    total += hundreds * 100;
    index += 2;
    saw = true;
    if (tokens[index] === "and") index += 1;
  } else if (tokens[index] === "hundred") {
    total += 100;
    index += 1;
    saw = true;
    if (tokens[index] === "and") index += 1;
  }

  const tens = TENS[tokens[index] ?? ""];
  if (tens !== undefined) {
    total += tens;
    index += 1;
    saw = true;
    const ones = SMALL_NUMBERS[tokens[index] ?? ""];
    if (ones !== undefined && ones > 0 && ones < 10) {
      total += ones;
      index += 1;
    }
    return { value: total, next: index };
  }

  const small = SMALL_NUMBERS[tokens[index] ?? ""];
  if (small !== undefined) {
    total += small;
    index += 1;
    saw = true;
  }

  return saw ? { value: total, next: index } : null;
}

function jumpTo(book: CanonBook, chapter: number, verse: number): SpokenReference {
  if (!validChapter(book, chapter) || !validVerse(book, chapter, verse)) return { status: "invalid" };
  return {
    status: "jump",
    reference: {
      bookIndex: book.index,
      bookName: book.name,
      chapter,
      verse,
    },
  };
}
