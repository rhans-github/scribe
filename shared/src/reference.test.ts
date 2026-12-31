import { describe, expect, it } from "vitest";
import { CANON } from "./canon.js";
import { ReferenceHistory } from "./history.js";
import { bookFromNotesFile, formatNotesXml, notesFileName, parseCombinedNotesXml, parseNotesXml } from "./notes-xml.js";
import {
  formatChapterVerse,
  formatReference,
  highlightMatches,
  nextBookReference,
  nextChapter,
  nextVerse,
  clearBookNameNearEnd,
  parseReferenceField,
  previousBookReference,
  previousChapter,
  previousVerse,
  stripTrailingNewlines,
  verseWindow,
  type Reference,
} from "./reference.js";

function ref(bookName: string, chapter: number, verse: number): Reference {
  const book = CANON.find((item) => item.name === bookName);
  if (!book) throw new Error(bookName);
  return { bookIndex: book.index, bookName: book.name, chapter, verse };
}

describe("canon navigation", () => {
  it("wraps verse, chapter, and book at the ends of the canon", () => {
    expect(previousVerse(ref("Genesis", 1, 1))).toEqual(ref("Revelation", 22, 21));
    expect(nextVerse(ref("Revelation", 22, 21))).toEqual(ref("Genesis", 1, 1));
    expect(nextVerse(ref("Genesis", 1, 31))).toEqual(ref("Genesis", 2, 1));
    expect(nextChapter(ref("Genesis", 50, 10))).toEqual(ref("Exodus", 1, 1));
    expect(previousChapter(ref("Exodus", 1, 8))).toEqual(ref("Genesis", 50, 1));
    expect(previousChapter(ref("Genesis", 1, 4))).toEqual(ref("Revelation", 22, 1));
    expect(previousBookReference(ref("Genesis", 12, 3))).toEqual(ref("Revelation", 1, 1));
    expect(nextBookReference(ref("Revelation", 2, 2))).toEqual(ref("Genesis", 1, 1));
    expect(nextBookReference(ref("Malachi", 4, 6))).toEqual(ref("Matthew", 1, 1));
  });

  it("treats Obadiah, Philemon, 2 John, 3 John, and Jude as chapter 0", () => {
    expect(nextVerse(ref("Obadiah", 0, 21))).toEqual(ref("Jonah", 1, 1));
    expect(previousVerse(ref("Jonah", 1, 1))).toEqual(ref("Obadiah", 0, 21));
    expect(nextBookReference(ref("3 John", 0, 4))).toEqual(ref("Jude", 0, 1));
    expect(previousBookReference(ref("Jude", 0, 2))).toEqual(ref("3 John", 0, 1));
    expect(nextChapter(ref("Philemon", 0, 3))).toEqual(ref("Hebrews", 1, 1));
    expect(formatReference(ref("Jude", 0, 5))).toBe("Jude 5");
    expect(formatChapterVerse(ref("Jude", 0, 5))).toBe("5");
    expect(formatChapterVerse(ref("John", 3, 16))).toBe("3:16");
    expect(parseReferenceField("Obadiah 0:5")).toEqual({
      text: "Obadiah 5",
      reference: ref("Obadiah", 0, 5),
    });
  });

  it("builds a window of 3 verses before and 21 after", () => {
    const window = verseWindow(ref("Genesis", 1, 1), 3, 21);
    expect(window).toHaveLength(25);
    expect(window[0]).toEqual(ref("Revelation", 22, 19));
    expect(window[3]).toEqual(ref("Genesis", 1, 1));
    expect(window[24]).toEqual(ref("Genesis", 1, 22));
  });
});

describe("reference field", () => {
  it("completes book aliases and accepts chapter:verse", () => {
    expect(parseReferenceField("gen")).toEqual({ text: "Genesis ", reference: null });
    expect(parseReferenceField("joh 3:16")).toEqual({
      text: "John 3:16",
      reference: ref("John", 3, 16),
    });
    expect(parseReferenceField("1 co 13:4").reference).toEqual(ref("1 Corinthians", 13, 4));
    expect(parseReferenceField("song of solomon 1:1").reference).toEqual(ref("Song of Solomon", 1, 1));
  });

  it("stores a bare verse number as chapter 0 on a single-chapter book", () => {
    expect(parseReferenceField("ob 5")).toEqual({
      text: "Obadiah 5",
      reference: ref("Obadiah", 0, 5),
    });
    expect(parseReferenceField("Obadiah 0:5").reference).toEqual(ref("Obadiah", 0, 5));
    expect(highlightMatches("God's love for the world", "love")).toEqual([
      { text: "God's ", match: false },
      { text: "love", match: true },
      { text: " for the world", match: false },
    ]);
    expect(highlightMatches("Love and love", "LOVE")).toEqual([
      { text: "Love", match: true },
      { text: " and ", match: false },
      { text: "love", match: true },
    ]);
    expect(parseReferenceField("jude 26")).toEqual({
      text: "Jude 2",
      reference: ref("Jude", 0, 2),
    });
  });

  it("does not navigate an invalid chapter, and shortens an invalid verse", () => {
    expect(parseReferenceField("gen 51")).toEqual({ text: "Genesis 5", reference: null });
    expect(parseReferenceField("gen 51:1")).toEqual({ text: "Genesis 5:1", reference: null });
    expect(parseReferenceField("Genesis 5:1").reference).toEqual(ref("Genesis", 5, 1));
    expect(parseReferenceField("joh 3:160")).toEqual({
      text: "John 3:16",
      reference: ref("John", 3, 16),
    });
    expect(parseReferenceField("zzz")).toEqual({ text: "zzz", reference: null });
  });

  it("clears the field on escape and home", () => {
    expect(parseReferenceField("John 3:16", "Escape")).toEqual({ text: "", reference: null });
    expect(parseReferenceField("John 3:16", "Home")).toEqual({ text: "", reference: null });
  });

  it("clears a completed book name when the cursor is near its end", () => {
    expect(clearBookNameNearEnd("Genesis ", 8)).toBe("");
    expect(clearBookNameNearEnd("Genesis ", 6)).toBe("");
    expect(clearBookNameNearEnd("Genesis 3:16", 7)).toBe("3:16");
    expect(clearBookNameNearEnd("Genesis ", 4)).toBeNull();
    expect(clearBookNameNearEnd("Genesis 3:16", 12)).toBeNull();
    expect(clearBookNameNearEnd("gen", 3)).toBeNull();
    expect(clearBookNameNearEnd("1 John 3:16", "1 John".length)).toBe("3:16");
    expect(clearBookNameNearEnd("1 John ", "1 John".length)).toBe("");
    expect(clearBookNameNearEnd("1 John 3:16", 1)).toBeNull();
    expect(clearBookNameNearEnd("1 Timothy 1:2", "1 Timothy".length)).toBe("1:2");
    expect(clearBookNameNearEnd("Song of Solomon 1:1", "Song of Solomon".length)).toBe("1:1");
    expect(clearBookNameNearEnd("2 John 5", "2 John".length)).toBe("5");
  });
});

describe("history", () => {
  it("skips a duplicate of the last entry and does not trim the forward list", () => {
    const history = new ReferenceHistory();
    const a = ref("Genesis", 1, 1);
    const b = ref("John", 3, 16);
    const c = ref("Romans", 8, 1);
    const d = ref("Jude", 0, 4);
    history.push(a);
    history.push(a);
    expect(history.entries()).toEqual([a]);
    history.push(b);
    history.push(c);
    expect(history.back()).toEqual(b);
    history.push(d);
    expect(history.entries()).toEqual([a, b, c, d]);
    expect(history.currentIndex()).toBe(3);
    expect(history.isAtEnd()).toBe(true);
    expect(history.back()).toEqual(c);
    expect(history.forward()).toEqual(d);
    expect(history.isAtFront()).toBe(false);
  });
});

describe("notes", () => {
  it("strips trailing newlines only", () => {
    expect(stripTrailingNewlines("a\n\n")).toBe("a");
    expect(stripTrailingNewlines("a\n")).toBe("a");
    expect(stripTrailingNewlines("a\r\n")).toBe("a\r");
    expect(stripTrailingNewlines("line\nline")).toBe("line\nline");
    expect(stripTrailingNewlines("")).toBe("");
  });

  it("imports writer-format XML onto the book named by the file", () => {
    const book = bookFromNotesFile("1_kings.xml");
    expect(book?.name).toBe("1 Kings");
    expect(bookFromNotesFile("song_of_solomon.xml")?.name).toBe("Song of Solomon");
    expect(notesFileName("Song of Solomon")).toBe("song_of_solomon.xml");
    expect(notesFileName("1 Kings")).toBe("1_kings.xml");
    const written = formatNotesXml([{ chapter: 1, verse: 2, body: "required.\nSource: Ravi & Hans\n" }]);
    expect(parseNotesXml(written, book!)).toEqual([
      {
        bookIndex: book!.index,
        bookName: "1 Kings",
        chapter: 1,
        verse: 2,
        body: "required.\nSource: Ravi & Hans\n",
      },
    ]);
    expect(bookFromNotesFile("not_a_book.xml")).toBeNull();
    const combined = `<?xml version="1.0" encoding="UTF-8"?>
<Notes>
  <Book name="1 Kings">
    <Note>
      <Ref>1:2</Ref>
      <Text>required.&#xD;
Source: Ravi &amp; Hans&#xD;
</Text>
    </Note>
  </Book>
</Notes>
`;
    expect(parseCombinedNotesXml(combined)).toEqual([
      {
        book: book!,
        notes: [{ chapter: 1, verse: 2, body: "required.\nSource: Ravi & Hans\n" }],
      },
    ]);

    const xml = `<?xml version="1.0"?>
<Notes>
  <Note>
    <Ref>1:1</Ref>
    <Text>Now king David
was old &amp; cold
</Text>
  </Note>
  <Note>
    <Ref>0:3</Ref>
    <Text>chapter zero</Text>
  </Note>
  <Note>
    <Ref>4</Ref>
    <Text>no colon</Text>
  </Note>
</Notes>`;
    const withBreaks = `<Notes><Note><Ref>1:2</Ref><Text>required.&#xD;
Source: Ravi &amp; Hans&#xD;
</Text></Note></Notes>`;
    expect(parseNotesXml(withBreaks, book!)).toEqual([
      {
        bookIndex: book!.index,
        bookName: "1 Kings",
        chapter: 1,
        verse: 2,
        body: "required.\nSource: Ravi & Hans\n",
      },
    ]);

    expect(parseNotesXml(xml, book!)).toEqual([
      {
        bookIndex: book!.index,
        bookName: "1 Kings",
        chapter: 1,
        verse: 1,
        body: "Now king David\nwas old & cold\n",
      },
      {
        bookIndex: book!.index,
        bookName: "1 Kings",
        chapter: 0,
        verse: 3,
        body: "chapter zero",
      },
    ]);
  });
});
