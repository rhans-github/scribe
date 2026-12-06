import type { NextFunction, Request, Response } from "express";

const hits = new Map<string, number[]>();

export function rateLimit(limit: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const bucket = `${req.ip}:${req.path}`;
    const now = Date.now();
    const recent = (hits.get(bucket) ?? []).filter((time) => now - time < windowMs);
    if (recent.length >= limit) {
      res.status(429).json({ error: "Too many attempts. Try again later." });
      return;
    }
    recent.push(now);
    hits.set(bucket, recent);
    next();
  };
}
