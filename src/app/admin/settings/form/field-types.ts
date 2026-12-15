import type { Enums } from "@/lib/supabase/database.types";

type FieldType = Enums<"field_type">;

// The response types the Request form editor offers, in menu order, with a
// line on what the requester sees.
export const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  short_text: "Short text",
  long_text: "Long text",
  url: "Link",
  email: "Email",
  number: "Number",
  date: "Date",
  single_select: "Single choice",
  multi_select: "Multiple choice",
};

export const FIELD_TYPE_HELP: Record<FieldType, string> = {
  short_text: "One line of text.",
  long_text: "A bigger box for several lines.",
  url: "A link (or a few links, or a short note).",
  email: "An email address. Checked when they submit.",
  number: "A number, with an optional lowest and highest value.",
  date: "A date picked from a calendar.",
  single_select: "Pick one option from a list.",
  multi_select: "Tick all the options that apply.",
};

export const FIELD_TYPES = Object.keys(FIELD_TYPE_LABELS) as FieldType[];
export const isChoice = (t: FieldType) => t === "single_select" || t === "multi_select";
