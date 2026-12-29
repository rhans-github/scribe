#!/usr/bin/env node
/**
 * Download every note for one website account and write one XML file
 * in canonical Bible order.
 *
 *   node scripts/export-notes-xml.mjs --email you@example.com --out "%USERPROFILE%\Desktop\scribe-notes.xml"
 *
 * Default site:
 *   --url  https://scribe-production-1d70e34c.up.railway.app
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { encodeXml } from "../shared/dist/index.js";
import { argument, askHidden } from "./prompt.mjs";

const site = (argument("--url") ?? "https://scribe-production-1d70e34c.up.railway.app").replace(/\/$/, "");
const email = argument("--email")?.trim().toLowerCase();
const outFile = argument("--out");

if (!email || !outFile) {
  console.error("Usage: node scripts/export-notes-xml.mjs --email <account> --out <file> [--url <site>]");
  process.exit(1);
}

const password = process.env.SCRIBE_PASSWORD || (await askHidden("Password: "));
if (!password) {
  console.error("A password is required.");
  process.exit(1);
}

const login = await fetch(`${site}/api/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email, password }),
});
const loginBody = await login.json().catch(() => ({}));
if (!login.ok) {
  console.error(loginBody.error ?? "Could not sign in");
  process.exit(1);
}

const cookie = cookieHeader(login);
if (!cookie) {
  console.error("The site did not return a session cookie.");
  process.exit(1);
}

const exported = await fetch(`${site}/api/notes/export`, { headers: { cookie } });
const payload = await exported.json().catch(() => ({}));
if (!exported.ok) {
  console.error(payload.error ?? "Could not download notes");
  process.exit(1);
}

const notes = (Array.isArray(payload.notes) ? payload.notes : [])
  .filter((note) => note?.bookName)
  .sort((left, right) => {
    if (left.bookIndex !== right.bookIndex) return left.bookIndex - right.bookIndex;
    if (left.chapter !== right.chapter) return left.chapter - right.chapter;
    return left.verse - right.verse;
  });

const books = [];
for (const note of notes) {
  const last = books[books.length - 1];
  if (!last || last.name !== note.bookName) {
    books.push({ name: note.bookName, notes: [note] });
  } else {
    last.notes.push(note);
  }
}

const bookBlocks = books.map((book) => {
  const noteBlocks = book.notes.map(
    (note) =>
      `    <Note>\n      <Ref>${note.chapter}:${note.verse}</Ref>\n      <Text>${encodeXml(note.body ?? "")}</Text>\n    </Note>`,
  );
  return `  <Book name="${encodeXml(book.name)}">\n${noteBlocks.join("\n")}\n  </Book>`;
});

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<Notes>\n${bookBlocks.join("\n")}\n</Notes>\n`;
await mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
await writeFile(outFile, xml, "utf8");

await fetch(`${site}/api/auth/logout`, { method: "POST", headers: { cookie } }).catch(() => {});

console.log(`Wrote ${notes.length} notes to ${outFile}`);

function cookieHeader(response) {
  const parts = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  const pairs = parts.map((part) => part.split(";")[0]?.trim()).filter(Boolean);
  return pairs.join("; ");
}
