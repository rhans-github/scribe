#!/usr/bin/env node
/**
 * Download every note for one website account and write Java Scribe XML files.
 *
 *   node scripts/download-notes.mjs --email you@example.com --out "%USERPROFILE%\Desktop\scribe-notes"
 *
 * Defaults:
 *   --url  https://scribe-production-1d70e34c.up.railway.app
 *   --out  %USERPROFILE%\Desktop\scribe-notes
 */
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { formatNotesXml, notesFileName } from "../shared/dist/index.js";
import { argument, askHidden } from "./prompt.mjs";

const site = (argument("--url") ?? "https://scribe-production-1d70e34c.up.railway.app").replace(/\/$/, "");
const email = argument("--email")?.trim().toLowerCase();
const outDir = argument("--out") ?? path.join(os.homedir(), "Desktop", "scribe-notes");

if (!email) {
  console.error("Usage: node scripts/download-notes.mjs --email <account> [--out <folder>] [--url <site>]");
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

const notes = Array.isArray(payload.notes) ? payload.notes : [];
const byBook = new Map();
for (const note of notes) {
  if (!note?.bookName) continue;
  const list = byBook.get(note.bookName) ?? [];
  list.push({ chapter: note.chapter, verse: note.verse, body: note.body ?? "" });
  byBook.set(note.bookName, list);
}

await mkdir(outDir, { recursive: true });
for (const [bookName, bookNotes] of byBook) {
  const file = path.join(outDir, notesFileName(bookName));
  await writeFile(file, formatNotesXml(bookNotes), "utf8");
}

await fetch(`${site}/api/auth/logout`, { method: "POST", headers: { cookie } }).catch(() => {});

console.log(`Wrote ${notes.length} notes in ${byBook.size} files to ${outDir}`);

function cookieHeader(response) {
  const parts = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  const pairs = parts.map((part) => part.split(";")[0]?.trim()).filter(Boolean);
  return pairs.join("; ");
}
