import { format, parseISO } from "date-fns";
import { ArchiveIcon, EyeOffIcon } from "lucide-react";
import { notFound } from "next/navigation";
import { BackToList } from "@/components/data-table/ListMemory";
import { Field, RequestHeader } from "@/components/request-page";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireStaff } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { type ContentFeedback, HIDDEN_NOTE } from "@/lib/content";
import { forViewer, loadAbm, loadItem, loadLists } from "@/lib/content-data";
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
  const [saved, lists] = await Promise.all([loadItem(supabase, id), loadLists(supabase)]);
  if (!saved) notFound();
  const item = forViewer(saved, user.isStaff);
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

  const back = item.stage === "completed" ? "/content/library" : "/content/in-progress/library";
  const tag = "rounded-md px-2 py-0.5 font-sans text-xs font-medium";

  // Laid out like the request pages (owner, Dec 29): shared header, then
  // cards with label-over-value grids.
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <BackToList
        fallbackHref={back}
        fallbackLabel={item.stage === "completed" ? "Library" : "In progress"}
        within={back}
      />
      <RequestHeader
        codeExtra={
          <>
            <span className={cn(tag, "bg-muted text-foreground")}>
              {item.stage === "completed" ? "Library" : "In progress"}
            </span>
            {item.publicly_available && (
              <span className={cn(tag, "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200")}>
                Publicly available
              </span>
            )}
          </>
        }
        title={item.title}
        subtitle={[item.asset_type, item.campaign].filter(Boolean).join(" · ") || undefined}
        actions={<ItemActions item={item} lists={lists} />}
      />

      {item.archived_at && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <ArchiveIcon className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong>Archived {format(parseISO(item.archived_at), "MMM d, yyyy")}.</strong> Only Marketing can see it.
            Restore it to bring it back to the {item.stage === "completed" ? "Library" : "In progress list"}.
          </span>
        </p>
      )}
      {item.hidden && (
        <p className="flex items-start gap-2 rounded-lg border border-slate-300 bg-slate-100 px-3 py-2 text-sm text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
          <EyeOffIcon className="mt-0.5 size-4 shrink-0" />
          <span>
            <strong>Hidden.</strong> {HIDDEN_NOTE}
          </span>
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Service" value={item.services.join(", ")} />
            <Field label="Asset type" value={item.asset_type} />
            <Field label="Industry" value={item.industry} />
            <Field
              label="Published"
              value={item.published_on ? format(parseISO(item.published_on), "MMM d, yyyy") : item.published_year}
            />
            <Field label="Campaign" value={item.campaign} />
            <Field label="Format" value={item.format} />
            <Field label="Client" value={item.client} />
            <Field label="Partner" value={item.partner} />
            {item.event_name && <Field label="Event name" value={item.event_name} />}
            {item.award_name && <Field label="Award name" value={item.award_name} />}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Links</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-5">
            <Field
              label="Website link"
              value={item.page_link && <LinkCell url={item.page_link} label="website link" full />}
            />
            {/* YouTube next to the website link (owner, Dec 29). */}
            <Field
              label="YouTube link"
              value={item.youtube_link && <LinkCell url={item.youtube_link} label="YouTube link" full />}
            />
            <Field
              label="Final material"
              value={item.final_link && <LinkCell url={item.final_link} label="final material link" full />}
            />
            {/* Marketing only (owner, Dec 29). */}
            {user.isStaff && (
              <Field
                label="Editable file"
                value={item.editable_link && <LinkCell url={item.editable_link} label="editable file link" full />}
              />
            )}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>People and notes</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <Field label="Writer" value={item.writer} />
            <Field label="Approver(s)" value={item.approvers} />
            <Field label="Notes" wide value={item.notes && <span className="whitespace-pre-line">{item.notes}</span>} />
          </dl>
        </CardContent>
      </Card>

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
