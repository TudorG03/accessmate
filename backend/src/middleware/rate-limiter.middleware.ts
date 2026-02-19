interface RateLimitConfig {
  limit: number;
  windowMs: number;
}

interface RateLimitResult {
  allowed: boolean;
  remaining: number;
}

const WINDOW_MS = 60_000; // 1 minute

const ROUTE_LIMITS: { pattern: string; limit: number }[] = [
  { pattern: "/auth/register", limit: 3 },
  { pattern: "/auth/login", limit: 5 },
  { pattern: "/api/routing", limit: 10 },
];

const DEFAULT_LIMIT = 60;

export function getRateLimitConfig(path: string): RateLimitConfig {
  for (const route of ROUTE_LIMITS) {
    if (path.startsWith(route.pattern)) {
      return { limit: route.limit, windowMs: WINDOW_MS };
    }
  }
  return { limit: DEFAULT_LIMIT, windowMs: WINDOW_MS };
}

export function createRateLimiter() {
  const store = new Map<string, { count: number; resetTime: number }>();

  return {
    check(ip: string, path: string): RateLimitResult {
      const config = getRateLimitConfig(path);
      const key = `${ip}:${path}`;
      const now = Date.now();

      let record = store.get(key);
      if (!record || now > record.resetTime) {
        record = { count: 0, resetTime: now + config.windowMs };
        store.set(key, record);
      }

      record.count++;

      if (record.count > config.limit) {
        return { allowed: false, remaining: 0 };
      }

      return { allowed: true, remaining: config.limit - record.count };
    },
  };
}
