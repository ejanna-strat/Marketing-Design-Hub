import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { loadFixedFields } from "@/lib/requests/form-data";
import { QUESTION_COLUMNS, toFormQuestion } from "@/lib/requests/schema";
import { createClient } from "@/lib/supabase/server";
import { FormEditor, type EditorQuestion, type EditorType } from "./FormEditor";

// Hub settings → Request form (owner, Dec 15): the New Design Request form's
// questions and types of request, edited in the app. Super Admins and the
// people ticked in Settings → Access. Changes are live on save.
export default async function RequestFormPage() {
  const user = await requireStaff();
  if (!user.canEditForm) redirect("/admin/settings");
  const supabase = await createClient();

  const [types, questions, teams, fixed] = await Promise.all([
    supabase.from("request_types").select("id, name, active").order("sort_order"),
    supabase.from("form_questions").select(`${QUESTION_COLUMNS}, active, request_answers(count)`).order("sort_order"),
    supabase.from("teams").select("id, name, is_marketing, active").order("sort_order"),
    loadFixedFields(supabase),
  ]);
  const error = types.error ?? questions.error ?? teams.error;
  if (error) throw new Error(error.message);

  const editorQuestions: EditorQuestion[] = (questions.data ?? []).map((row) => ({
    ...toFormQuestion(row),
    active: row.active,
    answers: row.request_answers[0]?.count ?? 0,
  }));
  const editorTypes: EditorType[] = (types.data ?? []).map((t) => ({ id: t.id, name: t.name, active: t.active }));

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold">Request form</h1>
        <p className="max-w-3xl text-muted-foreground">
          The questions on the New Design Request form. Pick a part of the form or a type of request to see its
          questions. Fixed fields (🔒) can be reworded but not hidden. Changes show on the form as soon as you save, so
          use Preview to check first.
        </p>
      </div>
      <FormEditor
        types={editorTypes}
        questions={editorQuestions}
        fixed={fixed}
        teams={(teams.data ?? []).map((t) => ({
          id: t.id,
          name: t.name,
          isMarketing: t.is_marketing,
          active: t.active,
        }))}
      />
    </div>
  );
}
