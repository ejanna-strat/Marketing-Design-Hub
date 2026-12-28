import { requireStaff } from "@/lib/auth";
import { loadItems, loadLists } from "@/lib/content-data";
import { createClient } from "@/lib/supabase/server";
import { LibraryTable } from "@/app/content/LibraryTable";

// Library items still being written (owner, Dec 28), e.g. imported ones; moved
// under In progress on Dec 29, when In progress became the moving requests.
// Later the request's approvers see the items they review here too.
export default async function ContentInProgressPage() {
  const user = await requireStaff();
  const supabase = await createClient();
  const [items, lists] = await Promise.all([loadItems(supabase, "in_progress"), loadLists(supabase)]);
  return <LibraryTable items={items} lists={lists} stage="in_progress" canEdit={user.isStaff} />;
}
