import { z } from "zod";
import {
  CreateCommitmentInputSchema,
  CreateFollowUpInputSchema,
  CreateProjectInputSchema,
  CreateTaskInputSchema,
  UpdateTaskInputSchema,
} from "./domain-inputs.js";

export const ToolNameSchema = z.enum([
  "create_task",
  "update_task",
  "complete_task",
  "create_project",
  "search_tasks",
  "search_notes",
  "get_calendar",
  "propose_schedule",
  "apply_schedule_proposal",
  "create_commitment",
  "create_followup",
  "search_memory",
  "prepare_daily_review",
  "prepare_weekly_review",
  "export_data",
]);

export type ToolName = z.infer<typeof ToolNameSchema>;

export interface ToolPermissionSpec {
  name: ToolName;
  version: "1.0.0";
  mutatesState: boolean;
  requiresApproval: boolean;
  externalAction: boolean;
  description: string;
  inputSchema: z.ZodTypeAny;
}

export const TOOL_REGISTRY_SPECS: Record<ToolName, ToolPermissionSpec> = {
  create_task: {
    name: "create_task",
    version: "1.0.0",
    mutatesState: true,
    requiresApproval: false,
    externalAction: false,
    description: "Create a structured task in the local database while preserving source text.",
    inputSchema: CreateTaskInputSchema,
  },
  update_task: {
    name: "update_task",
    version: "1.0.0",
    mutatesState: true,
    requiresApproval: false,
    externalAction: false,
    description: "Update an existing local task.",
    inputSchema: z.object({
      taskId: z.string().min(1),
      patch: UpdateTaskInputSchema,
    }),
  },
  complete_task: {
    name: "complete_task",
    version: "1.0.0",
    mutatesState: true,
    requiresApproval: false,
    externalAction: false,
    description: "Mark a task completed and cancel obsolete pending reminders.",
    inputSchema: z.object({ taskId: z.string().min(1) }),
  },
  create_project: {
    name: "create_project",
    version: "1.0.0",
    mutatesState: true,
    requiresApproval: false,
    externalAction: false,
    description: "Create a local project.",
    inputSchema: CreateProjectInputSchema,
  },
  search_tasks: {
    name: "search_tasks",
    version: "1.0.0",
    mutatesState: false,
    requiresApproval: false,
    externalAction: false,
    description: "Search local tasks by keyword or status.",
    inputSchema: z.object({
      query: z.string().max(240).optional(),
      status: z.string().max(40).optional(),
    }),
  },
  search_notes: {
    name: "search_notes",
    version: "1.0.0",
    mutatesState: false,
    requiresApproval: false,
    externalAction: false,
    description: "Search local notes and decisions.",
    inputSchema: z.object({ query: z.string().min(1).max(240) }),
  },
  get_calendar: {
    name: "get_calendar",
    version: "1.0.0",
    mutatesState: false,
    requiresApproval: false,
    externalAction: false,
    description: "Read events and scheduled blocks for a given date.",
    inputSchema: z.object({ dateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  },
  propose_schedule: {
    name: "propose_schedule",
    version: "1.0.0",
    mutatesState: true,
    requiresApproval: false,
    externalAction: false,
    description: "Generate a non-destructive Plan Diff schedule proposal without moving fixed events.",
    inputSchema: z.object({ dateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  },
  apply_schedule_proposal: {
    name: "apply_schedule_proposal",
    version: "1.0.0",
    mutatesState: true,
    requiresApproval: true,
    externalAction: false,
    description: "Apply a previously generated Plan Diff proposal. Requires explicit user approval.",
    inputSchema: z.object({
      proposalId: z.string().min(1),
      approvedByUser: z.literal(true),
    }),
  },
  create_commitment: {
    name: "create_commitment",
    version: "1.0.0",
    mutatesState: true,
    requiresApproval: false,
    externalAction: false,
    description: "Create a commitment linked to a contact, project, or task.",
    inputSchema: CreateCommitmentInputSchema,
  },
  create_followup: {
    name: "create_followup",
    version: "1.0.0",
    mutatesState: true,
    requiresApproval: false,
    externalAction: false,
    description: "Create a follow-up reminder action.",
    inputSchema: CreateFollowUpInputSchema,
  },
  search_memory: {
    name: "search_memory",
    version: "1.0.0",
    mutatesState: false,
    requiresApproval: false,
    externalAction: false,
    description: "Retrieve non-deleted persistent memory items with source attribution.",
    inputSchema: z.object({ query: z.string().max(240) }),
  },
  prepare_daily_review: {
    name: "prepare_daily_review",
    version: "1.0.0",
    mutatesState: false,
    requiresApproval: false,
    externalAction: false,
    description: "Build a grounded daily review from local task, focus, and commitment records.",
    inputSchema: z.object({ dateISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  },
  prepare_weekly_review: {
    name: "prepare_weekly_review",
    version: "1.0.0",
    mutatesState: false,
    requiresApproval: false,
    externalAction: false,
    description: "Build a grounded weekly review summary.",
    inputSchema: z.object({ weekStartISO: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  },
  export_data: {
    name: "export_data",
    version: "1.0.0",
    mutatesState: false,
    requiresApproval: true,
    externalAction: true,
    description: "Export portable local snapshot. Requires explicit user approval.",
    inputSchema: z.object({
      format: z.literal("tracker.backup.v1"),
      approvedByUser: z.literal(true),
    }),
  },
};

export const ToolCallRequestSchema = z.object({
  tool: ToolNameSchema,
  version: z.literal("1.0.0").default("1.0.0"),
  args: z.unknown(),
  approvedByUser: z.boolean().default(false),
  actor: z.enum(["user", "ai", "system"]).default("ai"),
  source: z.string().max(120).default("assistant"),
});

export type ToolCallRequest = z.infer<typeof ToolCallRequestSchema>;
