import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { getRequestByCode } from "@/lib/requests/detail";
import { loadFormQuestions } from "@/lib/requests/form-data";
import type { AnswerValue } from "@/lib/requests/schema";
import { createClient } from "@/lib/supabase/server";
import { SpecsForm } from "./SpecsForm";

// Marketing team: edit a request's specification answers. The type of
// request is fixed (a different type needs a new request).
export default async function EditSpecificationsPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  await requireStaff();
  const supabase = await createClient();
  const request = await getRequestByCode(supabase, code);
  if (!request) notFound();
  // Cancelled and Returned requests are read-only (owner, Oct 21).
  if (request.status === "cancelled" || request.status === "rejected")
    redirect(`/admin/requests/${request.request_code}`);

  const questions = await loadFormQuestions(supabase, request.request_type_id);

  const answers: Record<string, AnswerValue> = {};
  for (const a of request.answers) {
    if (Array.isArray(a.value)) answers[a.question_id] = a.value.map(String);
    else if (typeof a.value === "string") answers[a.question_id] = a.value;
  }

  return (
    <SpecsForm
      requestId={request.id}
      code={request.request_code}
      title={request.title}
      typeName={request.request_type?.name ?? ""}
      questions={questions}
      initialAnswers={answers}
    />
  );
}
