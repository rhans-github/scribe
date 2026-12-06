import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { inferBook } from "@scribe/shared";

const prisma = new PrismaClient();
const kjvPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../data/kjv.txt");

async function main() {
  const lines = readFileSync(kjvPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const data = lines.map((line) => {
    const parts = line.split("%");
    if (parts.length < 4) throw new Error(`Bad KJV line: ${line}`);
    const book = inferBook(parts[0] ?? "");
    if (!book) throw new Error(`Unknown book in KJV line: ${parts[0]}`);
    return {
      bookIndex: book.index,
      bookName: book.name,
      chapter: Number(parts[1]),
      verse: Number(parts[2]),
      text: parts.slice(3).join("%"),
    };
  });

  await prisma.verse.deleteMany();
  const batchSize = 1000;
  for (let i = 0; i < data.length; i += batchSize) {
    await prisma.verse.createMany({ data: data.slice(i, i + batchSize) });
  }
  console.log(`Seeded ${data.length} KJV verses`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
