import { EventEmitter } from "node:events";
import type { Request, Response, RequestHandler } from "express";
import { rateLimit } from "./rate-limit.middleware";

function attempt(limit: RequestHandler, ip: string, email?: string, statusCode = 401) {
  const res = Object.assign(new EventEmitter(), {
    set: jest.fn().mockReturnThis(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
    statusCode,
  });
  const next = jest.fn();
  limit({ ip, body: { email } } as Request, res as unknown as Response, next);
  res.emit("finish");
  return { next, res };
}

describe("request limits", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it("limits each IP independently and resets the window", () => {
    const limit = rateLimit(1);
    expect(attempt(limit, "one").next).toHaveBeenCalled();
    const { next, res } = attempt(limit, "one");
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.set).toHaveBeenCalledWith("Retry-After", "60");
    expect(attempt(limit, "two").next).toHaveBeenCalled();
    jest.advanceTimersByTime(60000);
    expect(attempt(limit, "one").next).toHaveBeenCalled();
  });

  it("normalizes accounts, increases delays and resets after success", () => {
    const limit = rateLimit(2, true);
    const email = "ana@example.com";
    attempt(limit, "one", email);
    attempt(limit, "two", " ANA@example.com ");
    expect(attempt(limit, "three", email).res.set).toHaveBeenCalledWith("Retry-After", "30");
    jest.advanceTimersByTime(30000);
    attempt(limit, "one", email);
    expect(attempt(limit, "one", email).res.set).toHaveBeenCalledWith("Retry-After", "60");
    jest.advanceTimersByTime(60000);
    expect(attempt(limit, "one", email, 200).next).toHaveBeenCalled();
    expect(attempt(limit, "one", email).next).toHaveBeenCalled();
  });
});
