import {
  assertEquals,
  assertExists,
  assertStringIncludes,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  AppError,
  NotFoundError,
  ValidationError,
} from "../../errors/app-errors.ts";
import { handleError } from "../../middleware/error.middleware.ts";

// Minimal Oak Context mock for testing
function createMockContext() {
  const headers = new Headers();
  return {
    response: {
      status: 0,
      body: null as unknown,
      headers,
    },
  };
}

// --- AppError class tests ---

Deno.test("AppError - sets message, statusCode, and isOperational", () => {
  const err = new AppError("Something broke", 503);
  assertEquals(err.message, "Something broke");
  assertEquals(err.statusCode, 503);
  assertEquals(err.isOperational, true);
  assertEquals(err instanceof Error, true);
});

Deno.test("ValidationError - defaults to 400 status", () => {
  const err = new ValidationError("Bad input");
  assertEquals(err.message, "Bad input");
  assertEquals(err.statusCode, 400);
  assertEquals(err.isOperational, true);
});

Deno.test("NotFoundError - defaults to 404 status", () => {
  const err = new NotFoundError("Marker not found");
  assertEquals(err.message, "Marker not found");
  assertEquals(err.statusCode, 404);
  assertEquals(err.isOperational, true);
});

// --- handleError function tests ---

Deno.test("handleError - operational AppError returns its message and status", () => {
  const ctx = createMockContext();
  const err = new ValidationError("Email is required");

  handleError(ctx, err);

  assertEquals(ctx.response.status, 400);
  const body = ctx.response.body as { message: string; errorId: string };
  assertEquals(body.message, "Email is required");
  assertExists(body.errorId);
});

Deno.test("handleError - NotFoundError returns 404 with message", () => {
  const ctx = createMockContext();
  const err = new NotFoundError("Marker not found");

  handleError(ctx, err);

  assertEquals(ctx.response.status, 404);
  const body = ctx.response.body as { message: string; errorId: string };
  assertEquals(body.message, "Marker not found");
  assertExists(body.errorId);
});

Deno.test("handleError - generic Error returns 500 with generic message", () => {
  const ctx = createMockContext();
  const err = new Error("MongoServerError: connection refused at 192.168.1.1:27017");

  handleError(ctx, err);

  assertEquals(ctx.response.status, 500);
  const body = ctx.response.body as { message: string; errorId: string };
  assertEquals(body.message, "Internal server error");
  assertExists(body.errorId);
  // Must NOT contain the original error details
  const bodyStr = JSON.stringify(body);
  assertEquals(bodyStr.includes("MongoServerError"), false);
  assertEquals(bodyStr.includes("192.168.1.1"), false);
});

Deno.test("handleError - non-Error value returns 500 with generic message", () => {
  const ctx = createMockContext();

  handleError(ctx, "some string error");

  assertEquals(ctx.response.status, 500);
  const body = ctx.response.body as { message: string; errorId: string };
  assertEquals(body.message, "Internal server error");
  assertExists(body.errorId);
});

Deno.test("handleError - errorId is a valid UUID", () => {
  const ctx = createMockContext();
  const err = new Error("test");

  handleError(ctx, err);

  const body = ctx.response.body as { message: string; errorId: string };
  // UUID v4 pattern
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  assertEquals(uuidRegex.test(body.errorId), true);
});

Deno.test("handleError - custom AppError with 503 returns correct status", () => {
  const ctx = createMockContext();
  const err = new AppError("Service temporarily unavailable", 503);

  handleError(ctx, err);

  assertEquals(ctx.response.status, 503);
  const body = ctx.response.body as { message: string; errorId: string };
  assertEquals(body.message, "Service temporarily unavailable");
});

Deno.test("handleError - response body never contains 'error' field with raw details", () => {
  const ctx = createMockContext();
  const err = new Error("Sensitive: password hash mismatch for user admin@example.com");

  handleError(ctx, err);

  const body = ctx.response.body as Record<string, unknown>;
  assertEquals("error" in body, false, "Response body should not contain 'error' field");
});
