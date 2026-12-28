import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";
import { prisma } from "./prisma.js";

const COOKIE = "scribe_session";
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export function sessionSecret(): string {
  const value = process.env.SESSION_SECRET;
  if (value && value.length > 0) return value;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET is required in production");
  }
  return "dev-session-secret";
}

function sign(id: string): string {
  const sig = createHmac("sha256", sessionSecret()).update(id).digest("base64url");
  return `${id}.${sig}`;
}

function readCookie(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function verifySessionId(token: string | null): string | null {
  if (!token) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const id = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = createHmac("sha256", sessionSecret()).update(id).digest("base64url");
  const actual = Buffer.from(sig);
  const wanted = Buffer.from(expected);
  if (actual.length !== wanted.length || !timingSafeEqual(actual, wanted)) return null;
  return id;
}

function cookieHeader(value: string, maxAge: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${COOKIE}=${encodeURIComponent(value)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export async function createSession(res: Response, userId: string): Promise<void> {
  const id = randomBytes(32).toString("base64url");
  await prisma.session.create({
    data: { id, userId, expiresAt: new Date(Date.now() + SESSION_MS) },
  });
  res.setHeader("Set-Cookie", cookieHeader(sign(id), Math.floor(SESSION_MS / 1000)));
}

export async function deleteOtherSessions(req: Request, userId: string): Promise<void> {
  const id = verifySessionId(readCookie(req));
  await prisma.session.deleteMany({
    where: id ? { userId, id: { not: id } } : { userId },
  });
}

export async function clearSession(req: Request, res: Response): Promise<void> {
  const id = verifySessionId(readCookie(req));
  if (id) await prisma.session.deleteMany({ where: { id } });
  res.setHeader("Set-Cookie", cookieHeader("", 0));
}

export async function userFromRequest(req: Request): Promise<{ id: string; email: string } | null> {
  const id = verifySessionId(readCookie(req));
  if (!id) return null;
  const session = await prisma.session.findUnique({
    where: { id },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await prisma.session.deleteMany({ where: { id } });
    return null;
  }
  return session.user;
}
