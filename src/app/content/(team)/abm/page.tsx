import { ContentPipelineTable } from "@/app/content/(team)/pipeline/ContentPipelineTable";
import { loadRequestList } from "@/app/content/(team)/pipeline/load";
import { requestTiles } from "@/app/content/(team)/pipeline/RequestTiles";
import { requireStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// The ABM question that names the company (e.g. "Target account(s)").
const ACCOUNT_QUESTION = /account|company/i;

// ABM Requests (owner, Dec 29), like Creative Hub's, with Total / Pending /
// Completed tiles and an ABM Account column: the account named on the request
// plus any account others recorded on its library item, without repeats.
export default async function Page() {
  await requireStaff();
  const supabase = await createClient();
  const { requests, teams } = await loadRequestList(supabase, "abm");
  const itemIds = requests.map((r) => r.library_item_id).filter((x): x is string => !!x);
  const [{ data: questions }, { data: records }] = await Promise.all([
    supabase.from("content_form_questions").select("id, label").eq("section", "abm"),
    itemIds.length
      ? supabase.from("content_abm_records").select("item_id, account").in("item_id", itemIds)
      : Promise.resolve({ data: [] as { item_id: string; account: string }[] }),
  ]);
  const accountIds = (questions ?? []).filter((q) => ACCOUNT_QUESTION.test(q.label)).map((q) => q.id);
  const accounts: Record<string, string[]> = {};
  for (const r of requests) {
    const names = new Map<string, string>();
    const add = (v: string) => {
      const name = v.replace(/^Other: /, "").trim();
      if (name && name !== "N/A") names.set(name.toLowerCase(), names.get(name.toLowerCase()) ?? name);
    };
    for (const id of accountIds) {
      const answer = r.abm_answers?.[id];
      for (const v of Array.isArray(answer) ? answer : answer ? answer.split(/[,;\n]/) : []) add(v);
    }
    for (const rec of records ?? []) if (rec.item_id === r.library_item_id) add(rec.account);
    accounts[r.id] = [...names.values()];
  }
  return (
    <ContentPipelineTable
      requests={requests}
      teams={teams}
      title="ABM Requests"
      description="Content requests for Account-Based Marketing."
      statusFilter
      accounts={accounts}
      summary={requestTiles(requests, "Total ABM requests")}
    />
  );
}
