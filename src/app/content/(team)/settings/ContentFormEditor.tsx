"use client";

import { ExternalLinkIcon, InfoIcon, ListIcon, LockIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { saveContentWording } from "@/app/content/actions";
import { useLeaveGuard } from "@/components/form/UnsavedChangesGuard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ContentQuestion, FormListKey } from "@/lib/content";
import type { FormOption } from "@/lib/content-data";
import {
  CONTENT_FIELDS,
  CONTENT_FORM_SECTIONS,
  type ContentFieldDef,
  type ContentFormSection,
  type Wording,
} from "@/lib/content-fields";
import { cn } from "@/lib/utils";
import { AbmSettings } from "./AbmSettings";
import { ListCard } from "./RequestSettings";

const REMINDERS = [
  "Every question the app relies on is listed here. You can change its wording (name and description), not remove it.",
  "Changes show on the request form as soon as you save. Old requests keep their answers.",
  "Campaign, Sub-campaign, Industry and Service are the Marketing Planner's fields: reword them and change their choices in Planner → Settings → Entry form.",
  "Choices that are already used are hidden, not deleted, so old requests still read correctly.",
];

// Hub settings → Request form (owner, Dec 29, like Creative Hub's pic 1):
// the form's sections on the left, every question in the section on the
// right, so the whole form can be tweaked from one place.
export function ContentFormEditor({
  wording,
  planner,
  options,
  assetTypes,
  abm,
}: {
  wording: Wording;
  // Planner fields: their label and number of choices.
  planner: Record<string, { label: string; options: number }>;
  options: FormOption[];
  assetTypes: number;
  abm: { shown: boolean; questions: ContentQuestion[] };
}) {
  const [section, setSection] = useState<ContentFormSection>("about");
  const [editing, setEditing] = useState<ContentFieldDef | null>(null);
  const [choices, setChoices] = useState<string | null>(null);
  const fields = CONTENT_FIELDS.filter((f) => f.section === section);
  const title = CONTENT_FORM_SECTIONS.find((s) => s.key === section)?.title ?? "";
  const label = (f: ContentFieldDef) =>
    f.kind === "planner" ? (planner[f.source ?? ""]?.label ?? f.label) : (wording[f.key]?.label ?? f.label);
  const count = (s: ContentFormSection) =>
    CONTENT_FIELDS.filter((f) => f.section === s && f.kind !== "note").length +
    (s === "abm" ? abm.questions.filter((q) => q.active).length : 0);

  return (
    <div className="space-y-6">
      <section className="space-y-2 rounded-xl border border-brand/30 bg-brand-soft/40 p-4 text-sm">
        <h2 className="flex items-center gap-2 font-semibold">
          <InfoIcon className="size-4 text-brand" />
          Before you edit
        </h2>
        <ul className="space-y-1.5">
          {REMINDERS.map((r) => (
            <li key={r} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Form sections" className="space-y-1">
          <p className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Sections</p>
          {CONTENT_FORM_SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                setSection(s.key);
                setChoices(null);
              }}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm",
                section === s.key ? "bg-brand-soft font-medium text-brand" : "hover:bg-muted",
              )}
            >
              {s.title}
              <span className="text-xs text-muted-foreground tabular-nums">{count(s.key)}</span>
            </button>
          ))}
        </nav>

        <div className="min-w-0 space-y-4">
          <div>
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground">Every question in this part of the form, in order.</p>
          </div>
          <ul className="divide-y rounded-xl border bg-muted/30">
            {fields.map((f) => {
              const w = wording[f.key];
              const listOptions = f.kind === "list" ? options.filter((o) => o.list_key === f.source) : [];
              return (
                <li key={f.key} className="space-y-3 p-4">
                  <div className="flex items-start gap-2">
                    <LockIcon className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="font-medium">
                        {label(f)}
                        {f.optional && <span className="font-normal text-muted-foreground"> (optional)</span>}
                      </p>
                      {f.kind !== "planner" && w?.help && (
                        <p className="line-clamp-2 text-sm text-muted-foreground">{w.help}</p>
                      )}
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="outline">
                          <LockIcon />
                          {f.kind === "note" ? "Text on the form" : "Fixed"}
                        </Badge>
                        {f.kind === "planner" && (
                          <Badge variant="outline">
                            Planner field · {planner[f.source ?? ""]?.options ?? 0} choices
                          </Badge>
                        )}
                        {f.kind === "list" && (
                          <Badge variant="outline">{listOptions.filter((o) => o.active).length} choices + Other</Badge>
                        )}
                        {f.kind === "asset" && <Badge variant="outline">{assetTypes} asset types</Badge>}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {f.kind === "list" && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setChoices(choices === f.key ? null : f.key)}
                        >
                          <ListIcon />
                          {choices === f.key ? "Close choices" : "Edit choices"}
                        </Button>
                      )}
                      {f.kind === "asset" && (
                        <Button asChild variant="outline" size="sm">
                          <Link href="/content/settings">
                            <ListIcon />
                            Asset types
                          </Link>
                        </Button>
                      )}
                      {f.kind === "planner" ? (
                        <Button asChild variant="ghost" size="sm">
                          <Link href="/planner/settings">
                            Planner settings
                            <ExternalLinkIcon />
                          </Link>
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit "${label(f)}"`}
                          onClick={() => setEditing(f)}
                        >
                          <PencilIcon />
                        </Button>
                      )}
                    </div>
                  </div>
                  {choices === f.key && f.kind === "list" && (
                    <ListCard
                      listKey={f.source as FormListKey}
                      title="Choices"
                      hint="Drag the grip to reorder, or sort A–Z."
                      options={listOptions}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          {section === "abm" && <AbmSettings shown={abm.shown} questions={abm.questions} />}
        </div>
      </div>
      {editing && <WordingDialog field={editing} wording={wording} onClose={() => setEditing(null)} />}
    </div>
  );
}

function WordingDialog({ field, wording, onClose }: { field: ContentFieldDef; wording: Wording; onClose: () => void }) {
  const start = wording[field.key] ?? { label: field.label, help: field.help };
  const [label, setLabel] = useState(start.label);
  const [help, setHelp] = useState(start.help);
  const [pending, startTransition] = useTransition();
  const dirty = label !== start.label || help !== start.help;
  const note = field.kind === "note";
  const save = () =>
    startTransition(async () => {
      const result = await saveContentWording(field.key, note ? field.label : label, help);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Saved");
      onClose();
    });
  const { tryClose, guard } = useLeaveGuard({ dirty, onClose, onSave: save });
  const isDefault = label === field.label && help === field.help;
  return (
    <Dialog open onOpenChange={(o) => !o && tryClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{note ? field.label : "Edit question wording"}</DialogTitle>
          <DialogDescription>
            {note
              ? "This text shows on the form. Changes show as soon as you save."
              : "The app uses this question, so only its wording can change. Changes show on the form as soon as you save."}
          </DialogDescription>
        </DialogHeader>
        {!note && (
          <div className="space-y-1.5">
            <Label htmlFor="wording-label">Question</Label>
            <Input id="wording-label" maxLength={300} value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="wording-help">{note ? "Text" : "Description (optional)"}</Label>
          <Textarea
            id="wording-help"
            rows={4}
            maxLength={1000}
            value={help}
            onChange={(e) => setHelp(e.target.value)}
          />
          {!note && <p className="text-xs text-muted-foreground">Shown in grey under the question.</p>}
        </div>
        <DialogFooter className="gap-2 sm:justify-between">
          <Button
            variant="ghost"
            disabled={isDefault}
            onClick={() => {
              setLabel(field.label);
              setHelp(field.help);
            }}
          >
            Back to the original wording
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={tryClose}>
              Cancel
            </Button>
            <Button disabled={pending || !dirty || (!note && !label.trim())} onClick={save}>
              Save
            </Button>
          </div>
        </DialogFooter>
        {guard}
      </DialogContent>
    </Dialog>
  );
}
