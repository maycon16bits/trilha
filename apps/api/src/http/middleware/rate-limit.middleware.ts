import { createHash } from "node:crypto";
import express, { type Application, type RequestHandler } from "express";

const MINUTE = 60_000;
const MAX_KEYS = 10_000;

type Counter = { attempts: number; expiresAt: number; blockedUntil: number };

export function rateLimit(limit: number, byAccount = false): RequestHandler {
  const counters = new Map<string, Counter>();
  const windowMs = byAccount ? 15 * MINUTE : MINUTE;

  return (req, res, next) => {
    const now = Date.now();
    // Fixed windows keep entries in expiration order.
    for (const [key, counter] of counters) {
      if (counter.expiresAt > now) break;
      counters.delete(key);
    }
    const email = req.body?.email;
    if (byAccount && typeof email !== "string") return next();
    const key = byAccount
      ? createHash("sha256").update(email.trim().toLowerCase()).digest("hex")
      : (req.ip ?? req.socket.remoteAddress ?? "unknown");

    function reject(until: number) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((until - now) / 1000))));
      res
        .set("Cache-Control", "no-store")
        .status(429)
        .json({
          error: { code: "RATE_LIMITED", message: "Muitas tentativas. Aguarde e tente novamente." },
        });
    }

    let counter = counters.get(key);
    if (!counter) {
      if (counters.size >= MAX_KEYS) return reject(now + MINUTE);
      counter = { attempts: 0, expiresAt: now + windowMs, blockedUntil: 0 };
      counters.set(key, counter);
    }
    if (now < counter.blockedUntil) return reject(counter.blockedUntil);

    counter.attempts++;
    if (byAccount) {
      // Count concurrent attempts before starting scrypt. Successful login resets the account.
      if (counter.attempts >= limit) {
        const delay = Math.min(300, 30 * 2 ** (counter.attempts - limit));
        counter.blockedUntil = Math.min(counter.expiresAt, now + delay * 1000);
      }
      res.once("finish", () => {
        if (res.statusCode === 200 && counters.get(key) === counter) counters.delete(key);
      });
    } else if (counter.attempts > limit) {
      return reject(counter.expiresAt);
    }
    next();
  };
}

export function registerRateLimits(app: Application) {
  app.post("/auth/login", rateLimit(30), express.json(), rateLimit(5, true));
  app.post("/invitations/accept", rateLimit(20));
  app.post("/invitations/contacts", rateLimit(20));
  app.post("/teacher-invitations/contacts", rateLimit(20));
  app.post("/teacher-invitations/accept", rateLimit(20));
  app.get("/teacher-invitations", rateLimit(120));
  app.get("/student-applications/correction/form", rateLimit(30));
  app.post("/student-applications/correction/submit", rateLimit(20));
  const list = rateLimit(120);
  app.get("/student-applications", list);
  app.post("/student-applications/search", list);
}
