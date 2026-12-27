#!/usr/bin/env node
/**
 * Clear the website database and reload notes from Java Scribe XML files.
 *
 * This deletes users, sessions, notes, and verses, then reseeds the King James
 * text, recreates the account, and imports the XML folder.
 *
 *   node scripts/reset-website-db.mjs --dir "%USERPROFILE%\Desktop\scribe-notes" --email you@example.com
 *
 * By default the script opens a Railway tunnel to the production Postgres
 * service. Pass --local to reset the database in server/.env instead.
 * Pass --database-url to use a connection string you already have.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { argument, ask, askHidden } from "./prompt.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = argument("--dir");
const email = argument("--email")?.trim().toLowerCase();
const local = process.argv.includes("--local");
const givenUrl = argument("--database-url");

// bcrypt's native loader treats --dir as node-pre-gyp's --directory option.
process.argv = process.argv.slice(0, 2);
const { default: bcrypt } = await import("bcrypt");
const { PrismaClient } = await import("@prisma/client");

if (!dir || !email) {
  console.error(
    "Usage: node scripts/reset-website-db.mjs --dir <notes-folder> --email <account> [--local] [--database-url <url>]",
  );
  process.exit(1);
}
if (!existsSync(dir)) {
  console.error(`Notes folder not found: ${dir}`);
  process.exit(1);
}

const password = process.env.SCRIBE_PASSWORD || (await askHidden("New account password: "));
if (!password || password.length < 8) {
  console.error("Password must be at least 8 characters.");
  process.exit(1);
}

const target = local ? "the local database in server/.env" : "the website database";
console.log(`This will delete every user, session, note, and verse in ${target}, then reload from:`);
console.log(`  ${dir}`);
const typed = (await ask('Type RESET to continue: ')).trim();
if (typed !== "RESET") {
  console.error("Reset cancelled.");
  process.exit(1);
}

let tunnel;
let databaseUrl = givenUrl;
try {
  if (!databaseUrl && local) databaseUrl = localDatabaseUrl();
  if (!databaseUrl) {
    const opened = await openRailwayTunnel();
    tunnel = opened.child;
    databaseUrl = opened.url;
  }

  const env = { ...process.env, DATABASE_URL: databaseUrl };
  await run("npx", ["prisma", "migrate", "deploy"], path.join(root, "server"), env);

  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    await prisma.session.deleteMany();
    await prisma.note.deleteMany();
    await prisma.user.deleteMany();
    await prisma.verse.deleteMany();
  } finally {
    await prisma.$disconnect();
  }

  await run("npm", ["run", "db:seed"], root, env);

  const prismaAfter = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    await prismaAfter.user.create({
      data: { email, passwordHash: await bcrypt.hash(password, 12) },
    });
  } finally {
    await prismaAfter.$disconnect();
  }

  await run("npx", ["tsx", "src/import-notes.ts", "--dir", dir, "--email", email], path.join(root, "server"), env);
  console.log(`Reset complete. Sign in as ${email}.`);
} finally {
  if (tunnel && !tunnel.killed) tunnel.kill();
}

function railwayBinary() {
  if (process.platform !== "win32") return "railway";
  const installed = path.join(process.env.USERPROFILE ?? "", ".railway", "bin", "railway.exe");
  return existsSync(installed) ? installed : "railway.exe";
}

function localDatabaseUrl() {
  const envPath = path.join(root, "server", ".env");
  if (!existsSync(envPath)) throw new Error("server/.env is missing");
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("DATABASE_URL=")) continue;
    return trimmed.slice("DATABASE_URL=".length).trim();
  }
  throw new Error("DATABASE_URL is missing from server/.env");
}

function openRailwayTunnel() {
  return new Promise((resolve, reject) => {
    const child = spawn(railwayBinary(), ["connect", "Postgres", "--tunnel-only", "--ssh"], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    let output = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("Timed out waiting for the Railway database tunnel."));
    }, 30000);

    const onChunk = (chunk) => {
      output += String(chunk);
      const url = connectionUrl(output);
      if (!url) return;
      clearTimeout(timer);
      child.stdout?.off("data", onChunk);
      child.stderr?.off("data", onChunk);
      resolve({ child, url });
    };
    child.stdout?.on("data", onChunk);
    child.stderr?.on("data", onChunk);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      const detail = tunnelError(output);
      reject(new Error(`Railway tunnel exited before it was ready (${code ?? "unknown"}).${detail}`));
    });
  });
}

function tunnelError(text) {
  const cleaned = text
    .replace(/postgres(?:ql)?:\/\/[^\s]+/gi, "postgresql://***")
    .replace(/(password\s*[:=]\s*)\S+/gi, "$1***")
    .trim();
  return cleaned ? `\n${cleaned}` : "";
}

function connectionUrl(text) {
  const match = text.match(/postgres(?:ql)?:\/\/[^\s]+/i);
  if (!match) return null;
  return match[0].replace(/[)\].,;]+$/, "");
}

function run(command, args, cwd, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} ${args.join(" ")} failed with exit ${code}`));
    });
  });
}
