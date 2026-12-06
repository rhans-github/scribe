"""Generate shared/src/canon-data.ts from the legacy Bible.java canon."""

import re
from pathlib import Path

JAVA = Path(r"D:\data\code-from-gdrive\javacode\common\src\com\wordharbor\bible\Bible.java")
OUT = Path(r"D:\data\code\scribe\shared\src\canon-data.ts")


def js_string(value: str) -> str:
    return '"' + value.replace("\\", "\\\\").replace('"', '\\"') + '"'


def main() -> None:
    text = JAVA.read_text(encoding="utf-8")
    parts = re.split(r'book = new Book\("([^"]+)"\);', text)
    books = []
    for i in range(1, len(parts), 2):
        name = parts[i]
        body = parts[i + 1]
        aliases = re.findall(r'jReferences\.put\("([^"]+)", book\);', body)
        single = "setOnlyOneChapter(true)" in body
        cvs = [
            (int(chapter), int(verse))
            for chapter, verse in re.findall(r"addCAndV\((\d+),\s*(\d+)\)", body)
        ]
        books.append((name, aliases, single, cvs))

    if len(books) != 66:
        raise SystemExit(f"expected 66 books, found {len(books)}")

    lines = [
        "// Generated from the legacy Bible.java canon. Do not edit by hand.",
        "// Book index is 1-based, matching Bible.getCanonIndex.",
        "export type CanonBook = {",
        "  index: number;",
        "  name: string;",
        "  singleChapter: boolean;",
        "  /** Verse count keyed by chapter. Single-chapter books use chapter 0. */",
        "  verses: Record<number, number>;",
        "};",
        "",
        "export const CANON: CanonBook[] = [",
    ]
    for index, (name, _aliases, single, cvs) in enumerate(books, start=1):
        verse_bits = ", ".join(f"{chapter}: {verse}" for chapter, verse in cvs)
        lines.append(
            "  { "
            f"index: {index}, name: {js_string(name)}, "
            f"singleChapter: {'true' if single else 'false'}, "
            f"verses: {{ {verse_bits} }} "
            "},"
        )
    lines.append("];")
    lines.append("")
    lines.append("/** Lowercase alias or full name -> canonical book name. */")
    lines.append("export const ALIASES: Record<string, string> = {")
    for name, aliases, _single, _cvs in books:
        for alias in aliases:
            lines.append(f"  {js_string(alias)}: {js_string(name)},")
    lines.append("};")
    lines.append("")
    OUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"wrote {OUT} ({len(books)} books)")


if __name__ == "__main__":
    main()
