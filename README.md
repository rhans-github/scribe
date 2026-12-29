# Scribe

A mobile web port of the Scribe Bible notebook. Each account has its own plain-text note per verse. The King James text is shared.

## Layout

- `shared/` — canon, reference entry, and navigation
- `server/` — Express, Prisma, and Postgres
- `client/` — Vite, React, TypeScript, Tailwind, and shadcn/ui

## Local setup

1. Create a Postgres database and copy `server/.env.example` to `server/.env`.
2. Set `DATABASE_URL` and `SESSION_SECRET`.
3. Install and prepare the database:

```bash
npm install
npm run db:migrate
npm run db:seed
```

4. Start the API and the Vite dev server:

```bash
npm run dev
```

The client runs at `http://localhost:5173` and proxies `/api` to the server on port `3001`.

## Import existing notes

Register an account, then import the desktop XML notes. Each file is `*.xml` in the writer format (`<Notes><Note><Ref>chapter:verse</Ref><Text>...</Text></Note></Notes>`). The file name, with underscores removed, is matched through the book alias list. Single-chapter books use `0:verse`.

```bash
npm run import-notes -- --dir <notes-folder> --email <account>
```

## Railway

One service. The release command runs `prisma migrate deploy`, then `npm run start` listens on `PORT` and serves `client/dist`.

Set:

- `DATABASE_URL` — Postgres connection string used by Prisma
- `SESSION_SECRET` — HMAC key for the session cookie
- `NODE_ENV=production`

The session cookie is httpOnly and, in production, `Secure`. It carries the session id signed with `SESSION_SECRET`.

## Desktop scripts

Download every note for an account into Java Scribe XML files:

```bash
npm run download-notes -- --email <account> --out <folder>
```

The default site is the Railway deployment, and the default folder is `Desktop\scribe-notes`. The script asks for the account password.

Reset the website database, then reload notes from a folder of XML files:

```bash
npm run reset-website-db -- --dir <notes-folder> --email <account>
```

That command opens a Railway tunnel, deletes users, sessions, notes, and verses, reseeds the King James text, recreates the account, and imports the XML files. It asks for the new password and requires typing `RESET`. Add `--local` to reset the database in `server/.env` instead.

Export every note to one text file in canonical order:

```bash
npm run export-notes-text -- --email <account> --out <file>
```

Export every note to one XML file in canonical order:

```bash
npm run export-notes-xml -- --email <account> --out <file>
```

Split that combined XML file into the same per-book files the download writes:

```bash
npm run split-notes-xml -- --in <combined-xml> --out <folder>
```

A desktop window for those commands is in `scripts/scribe_manager.py`. It remembers the email, download folder, export notes folder, and reset folder in `scripts/config.json`. The text and single-file XML exports ask where to save, starting in the export notes folder. The single XML filename is prepended with the current date. Split asks for the combined file and the output folder. Hover a button to see what it does. Create or refresh the Desktop shortcut with:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\create_shortcut.ps1
```

## Tests

```bash
npm test
```
