import { z } from "zod";
import type { Enums, Json, Tables } from "@/lib/supabase/database.types";
import { NO_OFF_DAYS, type OffDays } from "@/lib/holidays";
import { estimateTier, isRush, type Tier, type TierMapping } from "@/lib/tiers";

// Shared by the New Design Request form (browser) and the submit action
// (server), so both check exactly the same rules. The database checks them a
// third time inside submit_request().

export type FormQuestion = {
  id: string;
  requestTypeId: string;
  label: string;
  helpText: string | null;
  fieldType: Enums<"field_type">;
  options: string[];
  allowOther: boolean;
  required: boolean;
  isOutputNeeded: boolean;
  // Shows a "Not applicable" tick box; ticking it saves "N/A" (owner, Dec 15).
  allowNa: boolean;
  // Number questions: the lowest and highest answer allowed.
  minValue: number | null;
  maxValue: number | null;
  // General questions every type answers (no type): "overview", "audience",
  // "timeline" or "common" (owner, Dec 14). Null for a type's own questions.
  section: QuestionSection | null;
};

export type QuestionSection = "overview" | "audience" | "timeline" | "common";

export const QUESTION_COLUMNS =
  "id, request_type_id, label, help_text, field_type, options, allow_other, required, is_output_needed, sort_order, section, allow_na, min_value, max_value";

export function toFormQuestion(
  row: Pick<
    Tables<"form_questions">,
    | "id"
    | "request_type_id"
    | "label"
    | "help_text"
    | "field_type"
    | "options"
    | "allow_other"
    | "required"
    | "is_output_needed"
    | "section"
    | "allow_na"
    | "min_value"
    | "max_value"
  >,
): FormQuestion {
  return {
    id: row.id,
    requestTypeId: row.request_type_id ?? "",
    label: row.label,
    helpText: row.help_text,
    fieldType: row.field_type,
    options: Array.isArray(row.options) ? row.options.filter((o): o is string => typeof o === "string") : [],
    allowOther: row.allow_other,
    required: row.required,
    isOutputNeeded: row.is_output_needed,
    section: (row.section as QuestionSection | null) ?? null,
    allowNa: row.allow_na,
    minValue: row.min_value,
    maxValue: row.max_value,
  };
}

// A typed "Other" answer is saved as "Other: <text>".
export const OTHER_PREFIX = "Other: ";
export const isOtherAnswer = (value: string) => value.startsWith("Other:");
// The typed text after "Other:", untrimmed so the input keeps spaces as typed.
export const otherText = (value: string) =>
  value.startsWith(OTHER_PREFIX) ? value.slice(OTHER_PREFIX.length) : value.slice("Other:".length);

export type AnswerValue = string | string[];

// The saved answer when "Not applicable" is ticked.
export const NOT_APPLICABLE = "N/A";
export const isNotApplicable = (q: Pick<FormQuestion, "allowNa">, value: AnswerValue | undefined) =>
  q.allowNa && typeof value === "string" && value.trim() === NOT_APPLICABLE;

export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const NUMBER_PATTERN = /^-?\d{1,12}(\.\d{1,4})?$/;

export const FINAL_APPROVER = {
  myself: "Myself (same as the requester)",
  other: "Other",
} as const;

const MAX_TEXT = 5000;

export type RequestSchemaOptions = {
  // A Final Delivery Deadline / First Draft Deadline allowed even if it's now
  // in the past (the request's current date, when the requester edits it).
  keepDate?: string;
  keepFirstDraft?: string;
  // For the tier estimate and RUSH (BU Head required when RUSH).
  tiers?: Tier[];
  mapping?: TierMapping[];
  // Greyed-out holidays ahead, skipped by the RUSH check (owner, Dec 21).
  offDays?: string[];
  // New requests: the Requester Acknowledgement must be ticked.
  requireAck?: boolean;
  // Business units whose rush requests need no BU Head (Marketing, owner Dec 14).
  marketingTeamIds?: string[];
};

// `questions`: the chosen type's questions plus the general ones.
export function buildRequestSchema(questions: FormQuestion[], today: string, options: RequestSchemaOptions = {}) {
  const {
    keepDate,
    keepFirstDraft,
    tiers = [],
    mapping = [],
    offDays = [],
    requireAck = false,
    marketingTeamIds = [],
  } = options;
  const off = new Set(offDays);
  return z
    .object({
      requester_name: z.string().trim().min(1, "Please enter your name.").max(200),
      title: z
        .string()
        .trim()
        .min(1, "Please enter a request title.")
        .max(200, "Please keep the title under 200 characters."),
      // General Information for every type (owner, Oct 22); "and Background"
      // since the brief split out the Objective (Dec 14).
      project_overview: z
        .string()
        .trim()
        .min(1, "Please answer: Project Overview and Background")
        .max(5000, "Please keep the Project Overview and Background under 5,000 characters."),
      team_id: z.string().min(1, "Please choose your business unit."),
      request_type_id: z.string().min(1, "Please choose a type of design request."),
      // "Date Needed" is shown as the Final Delivery Deadline (owner, Dec 14).
      date_needed: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose the Final Delivery Deadline.")
        .refine((d) => d >= today || d === keepDate, "The Final Delivery Deadline cannot be in the past."),
      // Required on every request (owner, Nov 26), on or before the Final Delivery Deadline.
      first_draft_due: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Please choose the First Draft Deadline.")
        .refine((d) => d >= today || d === keepFirstDraft, "The First Draft Deadline cannot be in the past."),
      final_approver: z.enum(["myself", "other"], { error: "Please choose the final approver of the design." }),
      approver_name: z.string().trim().max(200),
      approver_email: z.string().trim().max(200),
      is_deal: z.enum(["yes", "no"], { error: "Please choose Yes or No." }),
      deal_name: z.string().trim().max(200),
      deal_size: z.string().trim().max(20),
      // RUSH requests (owner, Dec 14): the BU Head is recorded, not asked.
      bu_head_name: z.string().trim().max(200),
      bu_head_email: z.string().trim().max(200),
      acknowledged: z.boolean(),
      answers: answersRecord,
    })
    .superRefine((v, ctx) => {
      if (v.first_draft_due && v.date_needed && v.first_draft_due > v.date_needed) {
        ctx.addIssue({
          code: "custom",
          path: ["first_draft_due"],
          message: "The First Draft Deadline must be on or before the Final Delivery Deadline.",
        });
      }
      if (requireAck && !v.acknowledged) {
        ctx.addIssue({
          code: "custom",
          path: ["acknowledged"],
          message: "Please read and tick the acknowledgement before submitting.",
        });
      }
      if (requestIsRush(v, questions, tiers, mapping, today, off) && !marketingTeamIds.includes(v.team_id)) {
        if (!v.bu_head_name) {
          ctx.addIssue({ code: "custom", path: ["bu_head_name"], message: "Please enter the BU Head's name." });
        }
        if (!z.email().safeParse(v.bu_head_email).success) {
          ctx.addIssue({ code: "custom", path: ["bu_head_email"], message: "Please enter a valid email address." });
        }
      }
      if (v.final_approver === "other") {
        if (!v.approver_name) {
          ctx.addIssue({ code: "custom", path: ["approver_name"], message: "Please enter the approver's name." });
        }
        if (!z.email().safeParse(v.approver_email).success) {
          ctx.addIssue({ code: "custom", path: ["approver_email"], message: "Please enter a valid email address." });
        }
      }

      if (v.is_deal === "yes") {
        if (!v.deal_name) {
          ctx.addIssue({ code: "custom", path: ["deal_name"], message: "Please enter the deal name." });
        }
        if (!/^\d{1,15}$/.test(v.deal_size)) {
          ctx.addIssue({ code: "custom", path: ["deal_size"], message: "Please enter the deal size in whole pesos." });
        }
      }
      checkAnswers(v.answers, questions, ctx);
    });
}

const answersRecord = z.record(z.string(), z.union([z.string(), z.array(z.string())]).optional());

// The specification answers on their own (staff editing a request's specs).
// Staff edits don't require answers: older requests don't have the newer
// questions (owner, Dec 14).
export function buildAnswersSchema(questions: FormQuestion[], { required = true }: { required?: boolean } = {}) {
  return z
    .object({ answers: answersRecord })
    .superRefine((v, ctx) => checkAnswers(v.answers, questions, ctx, required));
}

export type AnswersFormValues = z.input<ReturnType<typeof buildAnswersSchema>>;

// The rules every answer must pass; errors go on ["answers", questionId].
function checkAnswers(
  answers: Record<string, AnswerValue | undefined>,
  questions: FormQuestion[],
  ctx: z.RefinementCtx,
  required = true,
) {
  for (const q of questions) {
    const path = ["answers", q.id];
    if (isNotApplicable(q, answers[q.id])) continue;
    const items = answerItems(answers[q.id]);
    if (items.length === 0) {
      if (q.required && required) ctx.addIssue({ code: "custom", path, message: "This question is required." });
      continue;
    }
    for (const item of items) {
      if (item.length > MAX_TEXT) {
        ctx.addIssue({ code: "custom", path, message: `Please keep this under ${MAX_TEXT} characters.` });
      } else if (isOtherAnswer(item)) {
        if (!q.allowOther) ctx.addIssue({ code: "custom", path, message: "Please choose one of the options." });
        else if (!otherText(item).trim())
          ctx.addIssue({ code: "custom", path, message: "Please type your answer for Other." });
      } else if ((q.fieldType === "single_select" || q.fieldType === "multi_select") && !q.options.includes(item)) {
        if (required) ctx.addIssue({ code: "custom", path, message: "Please choose one of the options." });
      } else if (q.fieldType === "email" && !EMAIL_PATTERN.test(item)) {
        ctx.addIssue({ code: "custom", path, message: "Please enter a valid email address." });
      } else if (q.fieldType === "number") {
        if (!NUMBER_PATTERN.test(item)) {
          ctx.addIssue({ code: "custom", path, message: "Please enter a number." });
        } else if (required && q.minValue !== null && Number(item) < q.minValue) {
          ctx.addIssue({ code: "custom", path, message: `Please enter ${q.minValue} or more.` });
        } else if (required && q.maxValue !== null && Number(item) > q.maxValue) {
          ctx.addIssue({ code: "custom", path, message: `Please enter ${q.maxValue} or less.` });
        }
      } else if (q.fieldType === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(item)) {
        ctx.addIssue({ code: "custom", path, message: "Please choose a date." });
      }
    }
  }
}

export type RequestFormValues = z.input<ReturnType<typeof buildRequestSchema>>;

// The Output Needed answer of the chosen type (the starred question).
export function outputAnswer(
  values: Pick<RequestFormValues, "request_type_id" | "answers">,
  questions: FormQuestion[],
): string | undefined {
  const star = questions.find((q) => q.requestTypeId === values.request_type_id && q.isOutputNeeded);
  const value = star ? values.answers[star.id] : undefined;
  return typeof value === "string" ? value.trim() : undefined;
}

// The estimated tier of what's filled in so far (null until it can tell).
export function estimatedTier(
  values: Pick<RequestFormValues, "request_type_id" | "answers">,
  questions: FormQuestion[],
  tiers: Tier[],
  mapping: TierMapping[],
): Tier | undefined {
  if (!values.request_type_id) return undefined;
  const id = estimateTier(mapping, values.request_type_id, outputAnswer(values, questions));
  return tiers.find((t) => t.id === id);
}

export function requestIsRush(
  values: Pick<RequestFormValues, "request_type_id" | "answers" | "first_draft_due" | "date_needed">,
  questions: FormQuestion[],
  tiers: Tier[],
  mapping: TierMapping[],
  today: string,
  off: OffDays = NO_OFF_DAYS,
): boolean {
  const tier = estimatedTier(values, questions, tiers, mapping);
  return isRush(tier, values.first_draft_due, values.date_needed, today, off);
}

// Non-empty, trimmed answer items ("" and [] count as not answered).
function answerItems(value: AnswerValue | undefined): string[] {
  const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return list.map((s) => s.trim()).filter(Boolean);
}

function cleanItem(item: string) {
  return isOtherAnswer(item) ? `${OTHER_PREFIX}${otherText(item).trim()}` : item;
}

// The payload submit_request() expects. Only answers to the chosen type's
// questions are sent, so switching types midway doesn't leave stray answers.
export function toSubmitPayload(values: RequestFormValues, questions: FormQuestion[]): Json {
  const answers = toAnswersPayload(values.answers, questions);
  return {
    requester_name: values.requester_name.trim(),
    title: values.title.trim(),
    project_overview: values.project_overview.trim(),
    team_id: values.team_id,
    request_type_id: values.request_type_id,
    date_needed: values.date_needed,
    first_draft_due: values.first_draft_due,
    final_approver: values.final_approver,
    approver_name: values.approver_name.trim(),
    approver_email: values.approver_email.trim(),
    is_deal: values.is_deal === "yes",
    deal_name: values.is_deal === "yes" ? values.deal_name.trim() : "",
    deal_size: values.is_deal === "yes" ? values.deal_size.trim() : "",
    bu_head_name: values.bu_head_name.trim(),
    bu_head_email: values.bu_head_email.trim(),
    acknowledged: values.acknowledged,
    answers,
  };
}

// Cleaned answers for the given questions only.
export function toAnswersPayload(
  values: Record<string, AnswerValue | undefined>,
  questions: FormQuestion[],
): Record<string, string | string[]> {
  const answers: Record<string, string | string[]> = {};
  for (const q of questions) {
    if (isNotApplicable(q, values[q.id])) {
      answers[q.id] = NOT_APPLICABLE;
      continue;
    }
    const items = answerItems(values[q.id]).map(cleanItem);
    if (items.length === 0) continue;
    answers[q.id] = q.fieldType === "multi_select" ? items : items[0]!;
  }
  return answers;
}

export const FIRST_DRAFT_HELP =
  "Select the date when you need the first draft to review. It should be on or before the Final Delivery Deadline, so there's time for revisions.";

export const PROJECT_OVERVIEW_LABEL = "Project Overview and Background";
export const PROJECT_OVERVIEW_HELP =
  "What is this project and why now? A brief background helps the designers understand the context and direction of your request.";

// The general sections, in form order.
export const SECTION_TITLES: Record<QuestionSection, string> = {
  overview: "Request Overview",
  audience: "Audience and Message",
  timeline: "Timeline",
  common: "Common Creative Inputs",
};
