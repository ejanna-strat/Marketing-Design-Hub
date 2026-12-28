import { requireStaff } from "@/lib/auth";
import { loadItems, loadLists } from "@/lib/content-data";
import { createClient } from "@/lib/supabase/server";
import { LibraryTable } from "@/app/content/LibraryTable";

// Content still being written or reviewed (owner, Dec 28): a separate list.
// Later the request's approvers see the items they review here too.
export default async function ContentInProgressPage() {
  const user = await requireStaff();
  const supabase = await createClient();
  const [items, lists] = await Promise.all([loadItems(supabase, "in_progress"), loadLists(supabase)]);
  return <LibraryTable items={items} lists={lists} stage="in_progress" canEdit={user.isStaff} />;
}
