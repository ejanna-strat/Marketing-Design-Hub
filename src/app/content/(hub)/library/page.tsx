import { requireStaff } from "@/lib/auth";
import { loadItems, loadLists } from "@/lib/content-data";
import { createClient } from "@/lib/supabase/server";
import { LibraryTable } from "@/app/content/LibraryTable";

// Content Hub library: completed content (owner, Dec 28).
export default async function ContentLibraryPage() {
  const user = await requireStaff();
  const supabase = await createClient();
  const [items, lists] = await Promise.all([loadItems(supabase, "completed"), loadLists(supabase)]);
  return <LibraryTable items={items} lists={lists} stage="completed" canEdit={user.isStaff} />;
}
