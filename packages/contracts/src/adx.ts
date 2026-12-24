import { z } from "zod";

/**
 * Versioned ADX OS integration contracts.
 * Enforces PRD Section 16: Tracker never shares its private SQLite database with ADX OS.
 * All integration is disabled by default, explicitly scoped, and revocable.
 */
export const AdxIntegrationScopeV1Schema = z.enum([
  "assignments:import",
  "deadlines:read",
  "progress:report",
]);

export const AdxAssignmentEnvelopeV1Schema = z.object({
  contractVersion: z.literal("adx.assignment.v1"),
  externalId: z.string().min(1).max(120),
  workspaceId: z.string().min(1).max(120),
  title: z.string().trim().min(1).max(240),
  summary: z.string().max(2000).default(""),
  dueAt: z.string().datetime({ offset: true }).nullable().default(null),
  estimatedMinutes: z.number().int().min(5).max(1440).default(45),
  issuedAt: z.string().datetime({ offset: true }),
});

export const AdxDeadlineProjectionV1Schema = z.object({
  contractVersion: z.literal("adx.deadline.v1"),
  externalId: z.string().min(1).max(120),
  label: z.string().trim().min(1).max(200),
  dueAt: z.string().datetime({ offset: true }),
  isHardDeadline: z.boolean().default(true),
});

export const AdxProgressUpdateV1Schema = z.object({
  contractVersion: z.literal("adx.progress.v1"),
  externalId: z.string().min(1).max(120),
  status: z.enum(["accepted", "in_progress", "blocked", "completed"]),
  note: z.string().max(500).default(""),
  updatedAt: z.string().datetime({ offset: true }),
  userApproved: z.literal(true),
});

export type AdxIntegrationScopeV1 = z.infer<typeof AdxIntegrationScopeV1Schema>;
export type AdxAssignmentEnvelopeV1 = z.infer<typeof AdxAssignmentEnvelopeV1Schema>;
export type AdxDeadlineProjectionV1 = z.infer<typeof AdxDeadlineProjectionV1Schema>;
export type AdxProgressUpdateV1 = z.infer<typeof AdxProgressUpdateV1Schema>;
