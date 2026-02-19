import { AppError } from "../errors/app-errors.ts";

interface ErrorResponseContext {
  response: {
    status: number;
    body: unknown;
    headers: Headers;
  };
}

export function handleError(ctx: ErrorResponseContext, error: unknown): void {
  const errorId = crypto.randomUUID();

  if (error instanceof AppError && error.isOperational) {
    console.error(`[${errorId}] ${error.statusCode} - ${error.message}`);
    ctx.response.status = error.statusCode;
    ctx.response.body = { message: error.message, errorId };
    return;
  }

  // Non-operational / unknown errors: log full details, return generic message
  console.error(`[${errorId}] Unhandled error:`, error);
  ctx.response.status = 500;
  ctx.response.body = { message: "Internal server error", errorId };
}
