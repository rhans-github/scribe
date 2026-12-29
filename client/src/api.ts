import type { Reference } from "@scribe/shared";

export type User = { id: string; email: string };

export type VerseText = Reference & { text: string };

export type SearchHit = Reference & { body: string; label: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data as T;
}

function refQuery(ref: Reference, extra?: Record<string, string | number>): string {
  const params = new URLSearchParams({
    bookIndex: String(ref.bookIndex),
    chapter: String(ref.chapter),
    verse: String(ref.verse),
  });
  for (const [key, value] of Object.entries(extra ?? {})) params.set(key, String(value));
  return params.toString();
}

export const api = {
  me: () => request<User>("/api/auth/me"),
  register: (email: string, password: string) =>
    request<User>("/api/auth/register", { method: "POST", body: JSON.stringify({ email, password }) }),
  login: (email: string, password: string) =>
    request<User>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  logout: () => request<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),
  changePassword: (currentPassword: string, newPassword: string, confirmPassword: string) =>
    request<{ ok: boolean }>("/api/auth/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    }),
  noteCount: () => request<{ count: number }>("/api/notes/count"),
  getNote: (ref: Reference) => request<{ body: string | null }>(`/api/notes?${refQuery(ref)}`),
  saveNote: (ref: Reference, body: string) =>
    request<{ body: string; created: boolean; count: number }>("/api/notes", {
      method: "PUT",
      body: JSON.stringify({ ...ref, body }),
    }),
  deleteNote: (ref: Reference) =>
    request<{ count: number }>(`/api/notes?${refQuery(ref)}`, { method: "DELETE" }),
  search: (q: string) => request<{ results: SearchHit[] }>(`/api/notes/search?q=${encodeURIComponent(q)}`),
  window: (ref: Reference, before: number, after: number) =>
    request<{ reference: Reference; current: VerseText; verses: VerseText[] }>(
      `/api/scripture/window?${refQuery(ref, { before, after })}`,
    ),
  passage: (ref: Reference, count: number) =>
    request<{ reference: Reference; verses: VerseText[] }>(`/api/scripture/passage?${refQuery(ref, { count })}`),
};
