import { format, parseISO } from "date-fns";
import { ArrowLeftIcon, EyeOffIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { type ContentFeedback, HIDDEN_NOTE } from "@/lib/content";
import { loadAbm, loadItem, loadLists } from "@/lib/content-data";
import { createClient } from "@/lib/supabase/server";
import { LinkCell } from "@/app/content/LibraryTable";
import { AbmSection } from "./AbmSection";
import { FeedbackSection } from "./FeedbackSection";
import { ItemActions } from "./ItemActions";

// One library item (owner, Dec 28): its details, links with Copy buttons, and
// the Account-Based Marketing records (Marketing and Sales only).
export default async function ContentItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireStaff();
  const supabase = await createClient();
  const [item, lists] = await Promise.all([loadItem(supabase, id), loadLists(supabase)]);
  if (!item) notFound();
  const showAbm = user.isStaff || user.isSales;
  const [abm, { data: feedback }] = await Promise.all([
    showAbm ? loadAbm(supabase, id) : Promise.resolve([]),
    supabase
      .from("content_feedback")
      .select("id, user_id, content_rating, design_rating, process_rating, comments, created_at")
      .eq("item_id", id)
      .order("created_at", { ascending: false }),
  ]);
  const ratings = (feedback ?? []) as ContentFeedback[];

  const row = (label: string, body: React.ReactNode) => (
    <div className="grid gap-1 py-2 sm:grid-cols-[11rem_1fr] sm:gap-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm break-words">{body ?? "—"}</dd>
    </div>
  );
  const back = item.stage === "completed" ? "/content/library" : "/content/in-progress";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={back} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeftIcon className="size-4" />
        Back to {item.stage === "completed" ? "Library" : "In progress"}
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-semibold">{item.title}</h1>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="rounded bg-muted px-1.5 py-0.5 font-medium">
              {item.stage === "completed" ? "Library" : "In progress"}
            </span>
            {item.publicly_available && (
              <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200">
                Publicly available
              </span>
            )}
          </div>
        </div>
        <ItemActions item={item} lists={lists} />
      </div>

      {item.hidden && (
        <p className="flex items-start gap-2 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
          <EyeOffIcon className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong>Hidden.</strong> {HIDDEN_NOTE}
          </span>
        </p>
      )}

      <section className="rounded-xl border px-4 py-2">
        <dl className="divide-y">
          {row("Service", item.services.join(", ") || null)}
          {row("Asset type", item.asset_type)}
          {row("Industry", item.industry)}
          {row(
            "Published",
            item.published_on ? format(parseISO(item.published_on), "MMM d, yyyy") : item.published_year,
          )}
          {row("Page link", <LinkCell url={item.page_link} label="page link" full />)}
          {row("Final material", <LinkCell url={item.final_link} label="final material link" full />)}
          {row("Editable file", <LinkCell url={item.editable_link} label="editable file link" full />)}
          {row("Campaign", item.campaign)}
          {row("Client", item.client)}
          {row("Partner", item.partner)}
          {row("Format", item.format)}
          {item.event_name && row("Event name", item.event_name)}
          {item.award_name && row("Award name", item.award_name)}
          {row("Writer", item.writer)}
          {row("Approver(s)", item.approvers)}
          {row("Notes", item.notes ? <span className="whitespace-pre-line">{item.notes}</span> : null)}
        </dl>
      </section>
      <FeedbackSection
        itemId={item.id}
        completed={item.stage === "completed"}
        mine={ratings.find((f) => f.user_id === user.id) ?? null}
        all={user.isStaff ? ratings : []}
        isStaff={user.isStaff}
      />

      {showAbm && (
        <AbmSection itemId={item.id} records={abm} accounts={lists.accounts} me={user.id} isStaff={user.isStaff} />
      )}
    </div>
  );
}
