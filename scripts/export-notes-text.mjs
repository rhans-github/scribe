#!/usr/bin/env node
/**
 * Download every note for one website account and write one text file
 * in canonical Bible order.
 *
 *   node scripts/export-notes-text.mjs --email you@example.com --out "%USERPROFILE%\Desktop\scribe-notes.txt"
 *
 * Default site:
 *   --url  https://scribe-production-1d70e34c.up.railway.app
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { formatReference } from "../shared/dist/index.js";
import { argument, askHidden } from "./prompt.mjs";

const site = (argument("--url") ?? "https://scribe-production-1d70e34c.up.railway.app").replace(/\/$/, "");
const email = argument("--email")?.trim().toLowerCase();
const outFile = argument("--out");

if (!email || !outFile) {
  console.error("Usage: node scripts/export-notes-text.mjs --email <account> --out <file> [--url <site>]");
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

const blocks = notes.map((note) => {
  const label = formatReference({
    bookIndex: note.bookIndex,
    bookName: note.bookName,
    chapter: note.chapter,
    verse: note.verse,
  });
  const body = String(note.body ?? "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").trimEnd();
  return `${label}\n${body}`;
});

await mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
await writeFile(outFile, blocks.length ? `${blocks.join("\n\n")}\n` : "", "utf8");

await fetch(`${site}/api/auth/logout`, { method: "POST", headers: { cookie } }).catch(() => {});

console.log(`Wrote ${notes.length} notes to ${outFile}`);

function cookieHeader(response) {
  const parts = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  const pairs = parts.map((part) => part.split(";")[0]?.trim()).filter(Boolean);
  return pairs.join("; ");
}
