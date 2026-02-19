import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  createRateLimiter,
  getRateLimitConfig,
} from "../../middleware/rate-limiter.middleware.ts";

// --- getRateLimitConfig tests ---

Deno.test("getRateLimitConfig - auth login gets strict limit", () => {
  const config = getRateLimitConfig("/auth/login");
  assertEquals(config.limit, 5);
  assertEquals(config.windowMs, 60_000);
});

Deno.test("getRateLimitConfig - auth register gets strict limit", () => {
  const config = getRateLimitConfig("/auth/register");
  assertEquals(config.limit, 3);
  assertEquals(config.windowMs, 60_000);
});

Deno.test("getRateLimitConfig - routing endpoint gets moderate limit", () => {
  const config = getRateLimitConfig("/api/routing/accessible-route");
  assertEquals(config.limit, 10);
  assertEquals(config.windowMs, 60_000);
});

Deno.test("getRateLimitConfig - general endpoint gets default limit", () => {
  const config = getRateLimitConfig("/api/markers");
  assertEquals(config.limit, 60);
  assertEquals(config.windowMs, 60_000);
});

Deno.test("getRateLimitConfig - unknown path gets default limit", () => {
  const config = getRateLimitConfig("/something/else");
  assertEquals(config.limit, 60);
  assertEquals(config.windowMs, 60_000);
});

// --- createRateLimiter tests ---

Deno.test("createRateLimiter - allows requests under limit", () => {
  const limiter = createRateLimiter();
  const result = limiter.check("192.168.1.1", "/api/markers");
  assertEquals(result.allowed, true);
});

Deno.test("createRateLimiter - blocks requests over limit", () => {
  const limiter = createRateLimiter();
  const ip = "10.0.0.1";
  const path = "/auth/login"; // limit: 5

  for (let i = 0; i < 5; i++) {
    const result = limiter.check(ip, path);
    assertEquals(result.allowed, true, `Request ${i + 1} should be allowed`);
  }

  const blocked = limiter.check(ip, path);
  assertEquals(blocked.allowed, false, "6th request should be blocked");
});

Deno.test("createRateLimiter - different IPs are independent", () => {
  const limiter = createRateLimiter();
  const path = "/auth/login"; // limit: 5

  for (let i = 0; i < 5; i++) {
    limiter.check("1.1.1.1", path);
  }

  // Different IP should still be allowed
  const result = limiter.check("2.2.2.2", path);
  assertEquals(result.allowed, true);
});

Deno.test("createRateLimiter - different paths have separate counters", () => {
  const limiter = createRateLimiter();
  const ip = "3.3.3.3";

  // Use up auth/login limit (5)
  for (let i = 0; i < 5; i++) {
    limiter.check(ip, "/auth/login");
  }

  // General endpoint should still be allowed (separate counter)
  const result = limiter.check(ip, "/api/markers");
  assertEquals(result.allowed, true);
});

Deno.test("createRateLimiter - returns remaining count", () => {
  const limiter = createRateLimiter();
  const ip = "4.4.4.4";
  const path = "/auth/register"; // limit: 3

  const r1 = limiter.check(ip, path);
  assertEquals(r1.remaining, 2);

  const r2 = limiter.check(ip, path);
  assertEquals(r2.remaining, 1);

  const r3 = limiter.check(ip, path);
  assertEquals(r3.remaining, 0);

  const r4 = limiter.check(ip, path);
  assertEquals(r4.allowed, false);
  assertEquals(r4.remaining, 0);
});
