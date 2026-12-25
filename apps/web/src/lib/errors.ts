import type { AppErrorCode } from "@/types";

export class AppError extends Error {
  public readonly code: AppErrorCode;
  public readonly statusCode?: number;
  public readonly details?: unknown;

  constructor(
    message: string,
    code: AppErrorCode = "UNKNOWN_ERROR",
    statusCode?: number,
    details?: unknown
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function normalizeError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Error) {
    return new AppError(error.message, "UNKNOWN_ERROR");
  }

  if (typeof error === "string") {
    return new AppError(error, "UNKNOWN_ERROR");
  }

  return new AppError("An unexpected error occurred.", "UNKNOWN_ERROR");
}

export function getErrorMessage(error: unknown, fallback = "Something went wrong."): string {
  if (error instanceof AppError) {
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
