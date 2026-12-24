export type TrackerErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "CONFLICT"
  | "DEPENDENCY_CYCLE"
  | "PERMISSION_DENIED"
  | "CLOUD_AI_DISABLED"
  | "INVALID_TOOL_CALL"
  | "APPROVAL_REQUIRED"
  | "STORAGE_ERROR"
  | "STORAGE_LOW"
  | "CHECKSUM_MISMATCH"
  | "FIXED_EVENT_PROTECTED";

export class TrackerError extends Error {
  public readonly code: TrackerErrorCode;
  public readonly details?: unknown;

  constructor(code: TrackerErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = "TrackerError";
    this.code = code;
    this.details = details;
  }
}
