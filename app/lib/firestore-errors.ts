import { FirebaseError } from "firebase/app";

export type DatabaseErrorCode =
  | "permission-denied"
  | "not-found"
  | "unavailable"
  | "invalid-input"
  | "already-exists"
  | "conflict"
  | "unknown";

const CODE_MESSAGE_MAP: Record<string, { code: DatabaseErrorCode; message: string }> = {
  "permission-denied": {
    code: "permission-denied",
    message: "You do not have permission to perform this action.",
  },
  "not-found": {
    code: "not-found",
    message: "The requested data could not be found.",
  },
  unavailable: {
    code: "unavailable",
    message: "The database is temporarily unavailable. Please try again.",
  },
  "invalid-argument": {
    code: "invalid-input",
    message: "One or more values are invalid.",
  },
  "already-exists": {
    code: "already-exists",
    message: "This item already exists.",
  },
  "failed-precondition": {
    code: "conflict",
    message: "This operation could not be completed due to current data state.",
  },
  aborted: {
    code: "conflict",
    message: "This operation conflicted with another update. Please retry.",
  },
};

export class DatabaseServiceError extends Error {
  readonly code: DatabaseErrorCode;
  readonly causeError: unknown;

  constructor(code: DatabaseErrorCode, message: string, causeError: unknown) {
    super(message);
    this.code = code;
    this.causeError = causeError;
  }
}

export function toDatabaseServiceError(error: unknown, fallbackMessage: string): DatabaseServiceError {
  if (error instanceof DatabaseServiceError) {
    return error;
  }

  if (error instanceof FirebaseError) {
    const normalizedCode = error.code.includes("/") ? error.code.split("/")[1] : error.code;
    const mapped = CODE_MESSAGE_MAP[normalizedCode];

    if (mapped) {
      return new DatabaseServiceError(mapped.code, mapped.message, error);
    }
  }

  return new DatabaseServiceError("unknown", fallbackMessage, error);
}

export function throwInvalidInput(message: string): never {
  throw new DatabaseServiceError("invalid-input", message, null);
}
