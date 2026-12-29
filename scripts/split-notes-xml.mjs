#!/usr/bin/env node
/**
 * Split one combined notes XML file into the per-book Java Scribe XML files.
 *
 *   node scripts/split-notes-xml.mjs --in "%USERPROFILE%\Desktop\scribe-notes.xml" --out "%USERPROFILE%\Desktop\scribe-notes"
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { formatNotesXml, notesFileName, parseCombinedNotesXml } from "../shared/dist/index.js";
import { argument } from "./prompt.mjs";

const inFile = argument("--in");
const outDir = argument("--out");

if (!inFile || !outDir) {
  console.error("Usage: node scripts/split-notes-xml.mjs --in <combined-xml> --out <folder>");
  process.exit(1);
}
if (!existsSync(inFile)) {
  console.error(`Combined XML file not found: ${inFile}`);
  process.exit(1);
}

const xml = await readFile(inFile, "utf8");
const books = parseCombinedNotesXml(xml);
if (books.length === 0) {
  console.error("No <Book> sections found. Choose the single combined XML export.");
  process.exit(1);
}

await mkdir(outDir, { recursive: true });
let noteCount = 0;
for (const entry of books) {
  const file = path.join(outDir, notesFileName(entry.book.name));
  await writeFile(file, formatNotesXml(entry.notes), "utf8");
  noteCount += entry.notes.length;
}

console.log(`Wrote ${noteCount} notes in ${books.length} files to ${outDir}`);
