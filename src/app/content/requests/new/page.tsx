import { requireUser } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { ContentRequestForm } from "./ContentRequestForm";

// New content request (owner, Dec 28): the content writer's Google Form
// questions, for her to check on staging.
export default async function NewContentRequestPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: teams } = await supabase.from("teams").select("id, name").eq("active", true).order("sort_order");
  return (
    <ContentRequestForm
      user={{ name: user.fullName, email: user.email, teamId: user.teamId }}
      teams={teams ?? []}
      today={todayInManila()}
    />
  );
}
