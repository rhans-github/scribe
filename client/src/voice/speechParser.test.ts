import { describe, expect, it } from "vitest";
import { CANON, formatReference, type Reference } from "@scribe/shared";
import {
  appendDictation,
  applySpokenPunctuation,
  classifyActiveUtterance,
  findWakeWord,
  parseSpokenReference,
} from "./speechParser";

function ref(bookName: string, chapter: number, verse: number): Reference {
  const book = CANON.find((item) => item.name === bookName);
  if (!book) throw new Error(bookName);
  return { bookIndex: book.index, bookName: book.name, chapter, verse };
}

function jumped(utterance: string): string {
  const parsed = parseSpokenReference(utterance);
  if (parsed.status !== "jump") throw new Error(`${utterance} -> ${parsed.status}`);
  return formatReference(parsed.reference);
}

describe("wake word", () => {
  it("matches phonetic variants and strips the wake word", () => {
    expect(findWakeWord("Baruch")).toEqual({ heard: true, rest: "" });
    expect(findWakeWord("baroque John 3 16")).toEqual({ heard: true, rest: "john 3 16" });
    expect(findWakeWord("Brook, save this note")).toEqual({ heard: true, rest: "save this note" });
    expect(findWakeWord("please open John")).toEqual({ heard: false, rest: "" });
  });
});

describe("spoken references", () => {
  it("normalizes common spoken chapter and verse forms", () => {
    expect(jumped("John 3 16")).toBe("John 3:16");
    expect(jumped("John chapter 3 verse 16")).toBe("John 3:16");
    expect(jumped("John three sixteen")).toBe("John 3:16");
    expect(jumped("John 3:16")).toBe("John 3:16");
    expect(jumped("go to John 3:16")).toBe("John 3:16");
    expect(jumped("Psalm 23")).toBe("Psalms 23:1");
  });

  it("normalizes numbered books and speech errors", () => {
    expect(jumped("first Corinthians 13 4")).toBe("1 Corinthians 13:4");
    expect(jumped("second timothy 2 15")).toBe("2 Timothy 2:15");
    expect(jumped("first john 1 9")).toBe("1 John 1:9");
    expect(jumped("song 23")).toBe("Psalms 23:1");
    expect(jumped("phillipians 4 13")).toBe("Philippians 4:13");
    expect(jumped("phileman 5")).toBe("Philemon 5");
    expect(jumped("galations 2 20")).toBe("Galatians 2:20");
    expect(jumped("revelations 21 4")).toBe("Revelation 21:4");
    expect(jumped("habakuk 2 4")).toBe("Habakkuk 2:4");
    expect(jumped("thessalonians 5 16")).toBe("1 Thessalonians 5:16");
    expect(jumped("Jude 5")).toBe("Jude 5");
    expect(jumped("Psalm one hundred nineteen verse 105")).toBe("Psalms 119:105");
  });

  it("leaves ordinary sentences as dictation", () => {
    expect(parseSpokenReference("John said that grace is enough")).toEqual({ status: "none" });
    expect(classifyActiveUtterance("The Lord is my shepherd")).toEqual({
      kind: "dictate",
      text: "The Lord is my shepherd",
    });
  });
});

describe("commands and dictation", () => {
  it("classifies save and cancel phrases", () => {
    expect(classifyActiveUtterance("save this note")).toEqual({ kind: "save" });
    expect(classifyActiveUtterance("never mind")).toEqual({ kind: "cancel" });
    expect(classifyActiveUtterance("Baruch cancel")).toEqual({ kind: "cancel" });
  });

  it("turns spoken punctuation into note text", () => {
    expect(applySpokenPunctuation("grace comma then peace period new paragraph amen")).toBe(
      "Grace, then peace.\n\nAmen",
    );
    expect(appendDictation("The Lord is my shepherd", "period I shall not want")).toBe(
      "The Lord is my shepherd. I shall not want",
    );
    expect(appendDictation("God's love for the world", "and his gift period")).toBe(
      "God's love for the world and his gift.",
    );
    expect(appendDictation("", "in the beginning")).toBe("In the beginning");
  });

  it("jumps from a classified reference", () => {
    expect(classifyActiveUtterance("open John three sixteen")).toEqual({
      kind: "jump",
      reference: ref("John", 3, 16),
      text: "John 3:16",
    });
  });
});
