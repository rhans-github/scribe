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

## Tests

```bash
npm test
```
