export type AsyncStatus = "idle" | "loading" | "success" | "error";

export type AppErrorCode =
  | "UNKNOWN_ERROR"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UPLOAD_FAILED"
  | "PROCESSING_FAILED"
  | "NETWORK_ERROR";

export interface ServiceResult<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
