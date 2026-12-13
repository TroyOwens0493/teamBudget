const CSRF_HEADER_NAME = "x-team-budget-csrf";

let inMemoryToken: string | null = null;

export async function getCsrfToken(): Promise<string> {
  if (inMemoryToken) {
    return inMemoryToken;
  }

  const response = await fetch("/api/auth/csrf", {
    credentials: "same-origin",
  });
  if (!response.ok) {
    throw new Error("Could not initialize request protection.");
  }

  const body = (await response.json()) as { csrfToken?: string };
  if (!body.csrfToken) {
    throw new Error("Could not initialize request protection.");
  }

  inMemoryToken = body.csrfToken;
  return body.csrfToken;
}

export async function csrfHeaders(extra: Record<string, string> = {}): Promise<Record<string, string>> {
  const token = await getCsrfToken();
  return {
    ...extra,
    [CSRF_HEADER_NAME]: token,
  };
}

export function clearCsrfToken(): void {
  inMemoryToken = null;
}
