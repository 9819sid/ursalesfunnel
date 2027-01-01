import type { z } from "zod";

/** Uniform result for server actions consumed by useActionState. */
export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** One-time values shown to the user (e.g. an invitation link). */
  data?: Record<string, string>;
};

export const initialActionState: ActionState = { ok: false };

export function validationError(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return { ok: false, message: "Please fix the highlighted fields.", fieldErrors };
}

/** Maps Postgres/PostgREST errors to safe user-facing messages. */
export function dbErrorMessage(error: { code?: string; message?: string } | null): string {
  switch (error?.code) {
    case "23505":
      return "That value is already in use.";
    case "42501":
      return "You do not have permission to do that.";
    case "P0001":
    case "P0002":
    case "22023":
      return error.message ?? "Request rejected.";
    default:
      return "Something went wrong. Please try again.";
  }
}
