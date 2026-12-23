import type { AnswerValue, FormQuestion, RequestFormValues } from "@/lib/requests/schema";
import { toAnswersPayload } from "@/lib/requests/schema";

// The parts of a saved request the New Design Request form needs.
export type SavedRequest = {
  requester_name: string;
  requester_email: string;
  title: string;
  team_id: string;
  request_type_id: string;
  date_needed: string;
  first_draft_due: string | null;
  final_approver_name: string;
  final_approver_email: string;
  is_deal: boolean;
  deal_name: string | null;
  deal_size: number | null;
  project_overview: string | null;
  bu_head_name: string | null;
  bu_head_email: string | null;
  answers: { question_id: string; value: unknown }[];
};

// A saved request as form values (Edit request, and Duplicate request since
// Dec 23).
export function requestToFormValues(request: SavedRequest): RequestFormValues {
  const answers: Record<string, AnswerValue> = {};
  for (const a of request.answers) {
    if (Array.isArray(a.value)) answers[a.question_id] = a.value.map(String);
    else if (typeof a.value === "string") answers[a.question_id] = a.value;
  }
  const approverIsMe =
    request.final_approver_email.toLowerCase() === request.requester_email.toLowerCase() &&
    request.final_approver_name === request.requester_name;
  return {
    requester_name: request.requester_name,
    title: request.title,
    team_id: request.team_id,
    request_type_id: request.request_type_id,
    date_needed: request.date_needed,
    first_draft_due: request.first_draft_due ?? "",
    final_approver: approverIsMe ? "myself" : "other",
    approver_name: approverIsMe ? "" : request.final_approver_name,
    approver_email: approverIsMe ? "" : request.final_approver_email,
    is_deal: request.is_deal ? "yes" : "no",
    deal_name: request.deal_name ?? "",
    deal_size: request.deal_size === null ? "" : String(request.deal_size),
    project_overview: request.project_overview ?? "",
    bu_head_name: request.bu_head_name ?? "",
    bu_head_email: request.bu_head_email ?? "",
    acknowledged: true,
    answers,
  };
}

// Every detail that makes two requests the same (owner, Dec 23: a request
// can't be submitted when every detail matches another of the requester's
// requests): title, overview, business unit, type, both deadlines, approver,
// deal and every answer to today's questions. Spacing and capital letters
// don't count. The requester's own name and the BU Head don't count.
export function requestFingerprint(values: RequestFormValues, questions: FormQuestion[], requesterEmail: string) {
  const norm = (s: string | undefined) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  const forType = questions.filter((q) => q.section || q.requestTypeId === values.request_type_id);
  const answers = Object.entries(toAnswersPayload(values.answers, forType))
    .map(([id, v]) => [id, Array.isArray(v) ? v.map(norm).sort() : norm(v)] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  const deal = values.is_deal === "yes";
  return JSON.stringify([
    norm(values.title),
    norm(values.project_overview),
    values.team_id,
    values.request_type_id,
    values.date_needed,
    values.first_draft_due,
    norm(values.final_approver === "myself" ? requesterEmail : values.approver_email),
    deal,
    deal ? norm(values.deal_name) : "",
    deal ? norm(values.deal_size) : "",
    answers,
  ]);
}

// The form fields a copy is checked on, by their name (and the field's id).
const COPY_FIELDS = [
  "title",
  "project_overview",
  "team_id",
  "request_type_id",
  "first_draft_due",
  "date_needed",
  "final_approver",
  "approver_name",
  "approver_email",
  "is_deal",
  "deal_name",
  "deal_size",
  "bu_head_name",
  "bu_head_email",
] as const;

// The details of a copy still the same as the request it came from (owner,
// Dec 23): field names, and "answer:<question id>" for answers. Details that
// were empty in the original don't count. Spacing and capitals don't count.
export function unchangedFields(original: RequestFormValues, current: RequestFormValues): Set<string> {
  const norm = (v: unknown): string =>
    Array.isArray(v)
      ? v.map(norm).filter(Boolean).sort().join("\u0000")
      : String(v ?? "")
          .trim()
          .toLowerCase()
          .replace(/\s+/g, " ");
  const same = new Set<string>();
  for (const f of COPY_FIELDS) {
    const before = norm(original[f]);
    if (before && before === norm(current[f])) same.add(f);
  }
  for (const [id, value] of Object.entries(original.answers)) {
    const before = norm(value);
    if (before && before === norm(current.answers[id])) same.add(`answer:${id}`);
  }
  return same;
}
