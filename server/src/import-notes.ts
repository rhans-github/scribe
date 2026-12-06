import "./load-env.js";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { bookFromNotesFile, parseNotesXml } from "@scribe/shared";
import { prisma } from "./prisma.js";

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  return process.argv[index + 1];
}

const dir = argument("--dir");
const email = argument("--email")?.trim().toLowerCase();

if (!dir || !email) {
  console.error("Usage: npm run import-notes -- --dir <notes-folder> --email <account>");
  process.exit(1);
}

const user = await prisma.user.findUnique({ where: { email } });
if (!user) {
  console.error(`No account found for ${email}. Register first, then rerun the import.`);
  await prisma.$disconnect();
  process.exit(1);
}

const files = (await readdir(dir)).filter((name) => name.toLowerCase().endsWith(".xml"));
let imported = 0;
let skipped = 0;

for (const name of files) {
  const book = bookFromNotesFile(name);
  if (!book) {
    console.warn(`Skipping ${name}: could not infer a book`);
    skipped += 1;
    continue;
  }
  const xml = await readFile(path.join(dir, name), "utf8");
  const notes = parseNotesXml(xml, book);
  for (const note of notes) {
    await prisma.note.upsert({
      where: {
        userId_bookIndex_chapter_verse: {
          userId: user.id,
          bookIndex: note.bookIndex,
          chapter: note.chapter,
          verse: note.verse,
        },
      },
      create: {
        userId: user.id,
        bookIndex: note.bookIndex,
        chapter: note.chapter,
        verse: note.verse,
        body: note.body,
      },
      update: { body: note.body },
    });
    imported += 1;
  }
}

console.log(`Imported ${imported} notes from ${files.length - skipped} files into ${email}`);
if (skipped > 0) console.log(`Skipped ${skipped} files`);
await prisma.$disconnect();
