"use client";

import { EyeIcon, EyeOffIcon, PencilIcon, PlusIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  type QuestionInput,
  reorderAbmQuestions,
  saveAbmQuestion,
  setAbmQuestionActive,
  setAbmSectionShown,
} from "@/app/content/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { type ContentQuestion, QUESTION_TYPES } from "@/lib/content";
import { cn } from "@/lib/utils";
import { DragList } from "./DragList";

type Result = { ok: true } | { ok: false; error: string };

// Hub settings → Account-Based Marketing (owner, Dec 29): whether the request
// form shows the ABM section, and its questions (add, edit, hide, reorder).
// Requests that already have ABM details keep showing them.
export function AbmSettings({ shown, questions }: { shown: boolean; questions: ContentQuestion[] }) {
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState<ContentQuestion | "new" | null>(null);
  const run = (action: () => Promise<Result>, success = "Saved") =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) toast.error(result.error);
      else toast.success(success);
    });
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>On the request form</CardTitle>
          <CardDescription>
            Off: the request form no longer asks about Account-Based Marketing. Requests that already have ABM details
            still show them.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={shown}
              disabled={pending}
              onCheckedChange={(c) => run(() => setAbmSectionShown(c === true))}
            />
            Show the Account-Based Marketing section on the request form
          </label>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <CardTitle>ABM questions</CardTitle>
            <CardDescription>
              Asked when the requester answers Yes to &ldquo;Is this content requested for Account-Based
              Marketing?&rdquo;. Drag to reorder. A hidden question stops being asked; saved answers stay.
            </CardDescription>
          </div>
          <Button onClick={() => setEditing("new")}>
            <PlusIcon />
            Add question
          </Button>
        </CardHeader>
        <CardContent>
          <DragList
            items={questions.map((q) => ({ ...q, name: q.label }))}
            save={reorderAbmQuestions}
            disabled={pending}
            row={(q) => (
              <div className={cn("flex flex-1 flex-wrap items-center gap-3", !q.active && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    {q.label}
                    {q.required && <span className="text-destructive"> *</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {QUESTION_TYPES[q.field_type]}
                    {q.options.length > 0 && ` · ${q.options.join(", ")}`}
                    {q.allow_other && " · Other"}
                    {!q.active && " · Hidden"}
                  </p>
                </div>
                <Button variant="ghost" size="sm" onClick={() => setEditing(q)}>
                  <PencilIcon />
                  Edit
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={pending}
                  onClick={() => run(() => setAbmQuestionActive(q.id, !q.active))}
                >
                  {q.active ? <EyeOffIcon /> : <EyeIcon />}
                  {q.active ? "Hide" : "Show"}
                </Button>
              </div>
            )}
          />
        </CardContent>
      </Card>
      {editing && (
        <QuestionDialog
          key={editing === "new" ? "new" : editing.id}
          question={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function QuestionDialog({ question, onClose }: { question: ContentQuestion | null; onClose: () => void }) {
  const [pending, startTransition] = useTransition();
  const [v, setV] = useState<QuestionInput>({
    id: question?.id,
    label: question?.label ?? "",
    help_text: question?.help_text ?? "",
    field_type: question?.field_type ?? "short_text",
    options: question?.options ?? [],
    allow_other: question?.allow_other ?? false,
    required: question?.required ?? true,
  });
  const [optionsText, setOptionsText] = useState((question?.options ?? []).join("\n"));
  const choice = v.field_type === "single_select" || v.field_type === "multi_select";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{question ? "Edit question" : "Add question"}</DialogTitle>
          <DialogDescription>Shown in the Account-Based Marketing section of the request form.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="q-label">Question</Label>
            <Input
              id="q-label"
              maxLength={300}
              value={v.label}
              onChange={(e) => setV({ ...v, label: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="q-help">Help text (optional)</Label>
            <Input
              id="q-help"
              maxLength={1000}
              value={v.help_text}
              onChange={(e) => setV({ ...v, help_text: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="q-type">Answer type</Label>
            <select
              id="q-type"
              className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              value={v.field_type}
              onChange={(e) => setV({ ...v, field_type: e.target.value as QuestionInput["field_type"] })}
            >
              {Object.entries(QUESTION_TYPES).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          {choice && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="q-options">Choices (one per line)</Label>
                <Textarea
                  id="q-options"
                  rows={5}
                  value={optionsText}
                  onChange={(e) => setOptionsText(e.target.value)}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={v.allow_other} onCheckedChange={(c) => setV({ ...v, allow_other: c === true })} />
                Allow &ldquo;Other&rdquo; with a typed answer
              </label>
            </>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={v.required} onCheckedChange={(c) => setV({ ...v, required: c === true })} />
            Required
          </label>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={pending || !v.label.trim()}
            onClick={() =>
              startTransition(async () => {
                const result = await saveAbmQuestion({ ...v, options: optionsText.split("\n") });
                if (!result.ok) {
                  toast.error(result.error);
                  return;
                }
                toast.success("Saved");
                onClose();
              })
            }
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
