import { Application, Router } from "https://deno.land/x/oak/mod.ts";
import { oakCors } from "https://deno.land/x/cors/mod.ts";
import logger from "https://deno.land/x/oak_logger/mod.ts";
import routerAuth from "./routes/auth/auth.router.ts";
import routerMarker from "./routes/marker/marker.router.ts";
import routerRouting from "./routes/routing/routing.router.ts";
import routerReview from "./routes/review/review.router.ts";
import routerNavigationHistory from "./routes/history/navigation-history.router.ts";
import routerType from "./routes/type/type.router.ts";
import routerRecommendation from "./routes/recommendation/recommendation.router.ts";
import { handleError } from "./middleware/error.middleware.ts";
import { AppError } from "./errors/app-errors.ts";
import { createRateLimiter } from "./middleware/rate-limiter.middleware.ts";

const app = new Application();

const ALLOWED_ORIGINS = Deno.env.get("ALLOWED_ORIGINS")?.split(",") || ["http://localhost:8081"];

// Global Error Handler
app.use(async (ctx, next) => {
  try {
    await next();
  } catch (err) {
    handleError(ctx, err);
  }
});

// Per-endpoint Rate Limiter
const rateLimiter = createRateLimiter();

app.use(async (ctx, next) => {
  const ip = ctx.request.ip;
  const path = ctx.request.url.pathname;
  const result = rateLimiter.check(ip, path);

  ctx.response.headers.set("X-RateLimit-Remaining", String(result.remaining));

  if (!result.allowed) {
    handleError(ctx, new AppError("Too many requests, please try again later.", 429));
    return;
  }

  await next();
});

// CORS middleware
app.use(oakCors({
  origin: ALLOWED_ORIGINS,
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization"],
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
}));

app.use(logger.logger);
app.use(logger.responseTime);

// Main Router
const mainRouter = new Router();
mainRouter
  .get("/", (ctx) => {
    ctx.response.body = "Default Oak endpoint!";
  })
  .use("/auth", routerAuth.routes())
  .use("/api/markers", routerMarker.routes())
  .use("/api/routing", routerRouting.routes())
  .use("/api/reviews", routerReview.routes())
  .use("/api/navigation-history", routerNavigationHistory.routes())
  .use("/api/type", routerType.routes())
  .use("/api/recommendations", routerRecommendation.routes());

// Apply routers
app.use(mainRouter.routes());
app.use(mainRouter.allowedMethods());

export default app;
