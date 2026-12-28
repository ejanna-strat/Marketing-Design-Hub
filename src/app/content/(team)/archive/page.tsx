import { LibraryTable } from "@/app/content/LibraryTable";
import { requireStaff } from "@/lib/auth";
import { loadItems, loadLists } from "@/lib/content-data";
import { createClient } from "@/lib/supabase/server";

// Archived library content (owner, Dec 29): nothing is deleted; Marketing only.
export default async function ContentArchivePage() {
  const user = await requireStaff();
  const supabase = await createClient();
  const [items, lists] = await Promise.all([loadItems(supabase, "archived"), loadLists(supabase)]);
  return <LibraryTable items={items} lists={lists} stage="archived" canEdit={user.isStaff} />;
}
