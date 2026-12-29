export {
  ALIASES,
  CANON,
  firstChapter,
  getBook,
  getBookByIndex,
  inferBook,
  lastChapter,
  lastVerse,
  nextBook,
  previousBook,
  validChapter,
  validVerse,
  type CanonBook,
} from "./canon.js";

export {
  compareReferences,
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
  referenceKey,
  sameReference,
  stripTrailingNewlines,
  verseWindow,
  type ParsedField,
  type Reference,
} from "./reference.js";

export { ReferenceHistory } from "./history.js";

export {
  bookFromNotesFile,
  encodeXml,
  formatNotesXml,
  notesFileName,
  parseCombinedNotesXml,
  parseNotesXml,
  type CombinedBookNotes,
  type ImportedNote,
} from "./notes-xml.js";
