import {
  firstChapter,
  formatReference,
  inferBook,
  validChapter,
  validVerse,
  type CanonBook,
  type Reference,
} from "@scribe/shared";

export const WAKE_WORDS = ["baruch", "baroque", "brook", "barack", "baruk", "barook"] as const;

const WAKE_SET = new Set<string>(WAKE_WORDS);

const NUMBERED_BOOKS = "samuel|kings|chronicles|corinthians|thessalonians|timothy|peter|john";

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

const CHAPTER_VERSE_WORDS = new Set([
  "chapter",
  "chapters",
  "verse",
  "verses",
  "and",
  ...Object.keys(SMALL_NUMBERS),
  ...Object.keys(TENS),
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
  const normalized = normalizeBookSpeech(utterance);
  if (!normalized) return { status: "none" };

  const tokens = normalized.split(" ");
  const matched = matchBook(tokens);
  if (!matched) return { status: "none" };

  const rest = tokens.slice(matched.consumed).filter((token) => token !== "chapter" && token !== "chapters" && token !== "verse" && token !== "verses");
  if (rest.length === 0) {
    return jumpTo(matched.book, firstChapter(matched.book), 1);
  }
  if (!rest.every(isChapterVerseToken)) return { status: "none" };

  const numbers = readChapterVerse(rest, matched.book);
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
  text = text.replace(/\bsongs? of (?:solomon|songs)\b/g, "song of solomon");
  text = text.replace(/\b(?:psalm|songs?)\b/g, "psalms");
  text = text.replace(/\b(?:phillipians|philipians)\b/g, "philippians");
  text = text.replace(/\bphileman\b/g, "philemon");
  text = text.replace(/\bgalations\b/g, "galatians");
  text = text.replace(/\bhabakuk\b/g, "habakkuk");
  text = text.replace(/\brevelations\b/g, "revelation");
  text = text.replace(new RegExp(`\\b(?:first|1st|one)\\s+(${NUMBERED_BOOKS})\\b`, "g"), "1 $1");
  text = text.replace(new RegExp(`\\b(?:second|2nd|two)\\s+(${NUMBERED_BOOKS})\\b`, "g"), "2 $1");
  text = text.replace(new RegExp(`\\b(?:third|3rd|three)\\s+(${NUMBERED_BOOKS})\\b`, "g"), "3 $1");
  text = text.replace(/(?<![123]\s)\bthessalonians\b/g, "1 thessalonians");
  return text;
}

function matchBook(tokens: string[]): { book: CanonBook; consumed: number } | null {
  const max = Math.min(4, tokens.length);
  for (let count = max; count >= 1; count--) {
    const phrase = tokens.slice(0, count).join(" ");
    const book = inferBook(phrase) ?? inferBook(tokens.slice(0, count).join(""));
    if (book) return { book, consumed: count };
  }
  return null;
}

function isChapterVerseToken(token: string): boolean {
  if (/^\d+$/.test(token) || /^\d+:\d+$/.test(token)) return true;
  return CHAPTER_VERSE_WORDS.has(token);
}

function readChapterVerse(tokens: string[], book: CanonBook): { chapter: number; verse: number } | null {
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
    if (token === "and" || token === "a") {
      index += 1;
      continue;
    }
    const parsed = parseOneNumber(expanded, index);
    if (!parsed) return null;
    numbers.push(parsed.value);
    index = parsed.next;
  }

  if (book.singleChapter) {
    if (numbers.length === 1) return { chapter: 0, verse: numbers[0]! };
    if (numbers.length === 2 && (numbers[0] === 0 || numbers[0] === 1)) {
      return { chapter: 0, verse: numbers[1]! };
    }
    return null;
  }

  if (numbers.length === 1) return { chapter: numbers[0]!, verse: 1 };
  if (numbers.length === 2) return { chapter: numbers[0]!, verse: numbers[1]! };
  return null;
}

function parseOneNumber(tokens: string[], start: number): { value: number; next: number } | null {
  const token = tokens[start];
  if (!token) return null;
  if (/^\d+$/.test(token)) return { value: Number.parseInt(token, 10), next: start + 1 };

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
