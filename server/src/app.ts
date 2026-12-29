import path from "node:path";
import { fileURLToPath } from "node:url";
import bcrypt from "bcrypt";
import express, { type NextFunction, type Request, type Response } from "express";
import {
  formatReference,
  getBookByIndex,
  stripTrailingNewlines,
  validVerse,
  type Reference,
} from "@scribe/shared";
import { prisma } from "./prisma.js";
import { rateLimit } from "./rate-limit.js";
import { lookup, windowVerses } from "./scripture.js";
import { clearSession, createSession, deleteOtherSessions, userFromRequest } from "./session.js";

const authLimit = rateLimit(10, 15 * 60 * 1000);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const dummyHash = bcrypt.hashSync("scribe-missing-user", 12);

type Authed = Request & { user?: { id: string; email: string } };

function clientDir(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../client/dist");
}

function readReference(query: Request["query"]): Reference | null {
  const bookIndex = Number(query.bookIndex);
  const chapter = Number(query.chapter);
  const verse = Number(query.verse);
  const book = getBookByIndex(bookIndex);
  if (!book || !validVerse(book, chapter, verse)) return null;
  return { bookIndex: book.index, bookName: book.name, chapter, verse };
}

async function requireUser(req: Authed, res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (!user) {
    res.status(401).json({ error: "Not signed in" });
    return;
  }
  req.user = user;
  next();
}

export function createApp() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "1mb" }));

  app.post("/api/auth/register", authLimit, async (req, res) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    if (!emailPattern.test(email)) {
      res.status(400).json({ error: "Enter a valid email address" });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters" });
      return;
    }
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({ error: "An account with that email already exists" });
      return;
    }
    const user = await prisma.user.create({
      data: { email, passwordHash: await bcrypt.hash(password, 12) },
    });
    await createSession(res, user.id);
    res.status(201).json({ id: user.id, email: user.email });
  });

  app.post("/api/auth/login", authLimit, async (req, res) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const user = await prisma.user.findUnique({ where: { email } });
    const hash = user?.passwordHash ?? dummyHash;
    const matches = await bcrypt.compare(password, hash).catch(() => false);
    if (!user || !matches) {
      res.status(401).json({ error: "Email or password is incorrect" });
      return;
    }
    await createSession(res, user.id);
    res.json({ id: user.id, email: user.email });
  });

  app.post("/api/auth/logout", async (req, res) => {
    await clearSession(req, res);
    res.json({ ok: true });
  });

  app.post("/api/auth/password", authLimit, requireUser, async (req: Authed, res) => {
    const currentPassword = String(req.body?.currentPassword ?? "");
    const newPassword = String(req.body?.newPassword ?? "");
    const confirmPassword = String(req.body?.confirmPassword ?? "");
    if (newPassword.length < 8) {
      res.status(400).json({ error: "Password must be at least 8 characters" });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: "New passwords do not match" });
      return;
    }
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    const matches = user ? await bcrypt.compare(currentPassword, user.passwordHash).catch(() => false) : false;
    if (!user || !matches) {
      res.status(401).json({ error: "Current password is incorrect" });
      return;
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await bcrypt.hash(newPassword, 12) },
    });
    await deleteOtherSessions(req, user.id);
    res.json({ ok: true });
  });

  app.get("/api/auth/me", async (req, res) => {
    const user = await userFromRequest(req);
    if (!user) {
      res.status(401).json({ error: "Not signed in" });
      return;
    }
    res.json(user);
  });

  app.get("/api/notes/count", requireUser, async (req: Authed, res) => {
    const count = await prisma.note.count({ where: { userId: req.user!.id } });
    res.json({ count });
  });

  app.get("/api/notes/export", requireUser, async (req: Authed, res) => {
    const rows = await prisma.note.findMany({
      where: { userId: req.user!.id },
      orderBy: [{ bookIndex: "asc" }, { chapter: "asc" }, { verse: "asc" }],
    });
    res.json({
      notes: rows.map((row) => ({
        bookIndex: row.bookIndex,
        bookName: getBookByIndex(row.bookIndex)?.name ?? "",
        chapter: row.chapter,
        verse: row.verse,
        body: row.body,
      })),
    });
  });

  app.get("/api/notes/search", requireUser, async (req: Authed, res) => {
    const q = String(req.query.q ?? "");
    if (q.trim().length === 0) {
      res.json({ results: [] });
      return;
    }
    const needle = q.toLowerCase();
    const rows = await prisma.note.findMany({
      where: { userId: req.user!.id, body: { contains: q, mode: "insensitive" } },
      orderBy: [{ bookIndex: "asc" }, { chapter: "asc" }, { verse: "asc" }],
    });
    const results = rows
      .filter((row) => row.body.toLowerCase().includes(needle))
      .map((row) => ({
        bookIndex: row.bookIndex,
        bookName: getBookByIndex(row.bookIndex)?.name ?? "",
        chapter: row.chapter,
        verse: row.verse,
        body: row.body,
        label: formatReference({
          bookIndex: row.bookIndex,
          bookName: getBookByIndex(row.bookIndex)?.name ?? "",
          chapter: row.chapter,
          verse: row.verse,
        }),
      }));
    res.json({ results });
  });

  app.get("/api/notes", requireUser, async (req: Authed, res) => {
    const ref = readReference(req.query);
    if (!ref) {
      res.status(400).json({ error: "Invalid reference" });
      return;
    }
    const note = await prisma.note.findUnique({
      where: {
        userId_bookIndex_chapter_verse: {
          userId: req.user!.id,
          bookIndex: ref.bookIndex,
          chapter: ref.chapter,
          verse: ref.verse,
        },
      },
    });
    res.json({ body: note?.body ?? null });
  });

  app.put("/api/notes", requireUser, async (req: Authed, res) => {
    const bookIndex = Number(req.body?.bookIndex);
    const chapter = Number(req.body?.chapter);
    const verse = Number(req.body?.verse);
    const book = getBookByIndex(bookIndex);
    if (!book || !validVerse(book, chapter, verse) || typeof req.body?.body !== "string") {
      res.status(400).json({ error: "Invalid note" });
      return;
    }
    const body = stripTrailingNewlines(req.body.body);
    const where = {
      userId_bookIndex_chapter_verse: {
        userId: req.user!.id,
        bookIndex,
        chapter,
        verse,
      },
    };
    const existing = await prisma.note.findUnique({ where });
    await prisma.note.upsert({
      where,
      create: { userId: req.user!.id, bookIndex, chapter, verse, body },
      update: { body },
    });
    const count = await prisma.note.count({ where: { userId: req.user!.id } });
    res.json({ body, created: !existing, count });
  });

  app.delete("/api/notes", requireUser, async (req: Authed, res) => {
    const ref = readReference(req.query);
    if (!ref) {
      res.status(400).json({ error: "Invalid reference" });
      return;
    }
    await prisma.note.deleteMany({
      where: {
        userId: req.user!.id,
        bookIndex: ref.bookIndex,
        chapter: ref.chapter,
        verse: ref.verse,
      },
    });
    const count = await prisma.note.count({ where: { userId: req.user!.id } });
    res.json({ count });
  });

  app.get("/api/scripture/window", requireUser, (req, res) => {
    const ref = readReference(req.query);
    if (!ref) {
      res.status(400).json({ error: "Invalid reference" });
      return;
    }
    const before = clamp(req.query.before, 3, 0, 50);
    const after = clamp(req.query.after, 21, 0, 80);
    const verses = windowVerses(ref, before, after);
    res.json({ reference: ref, current: lookup(ref), verses });
  });

  app.get("/api/scripture/passage", requireUser, (req, res) => {
    const ref = readReference(req.query);
    if (!ref) {
      res.status(400).json({ error: "Invalid reference" });
      return;
    }
    const count = clamp(req.query.count, 2, 1, 200);
    const verses = windowVerses(ref, 0, count - 1);
    res.json({ reference: ref, verses });
  });

  if (process.env.NODE_ENV === "production") {
    const dist = clientDir();
    app.use(express.static(dist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(dist, "index.html"));
    });
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(error);
    res.status(500).json({ error: "Something went wrong" });
  });

  return app;
}

function clamp(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}
