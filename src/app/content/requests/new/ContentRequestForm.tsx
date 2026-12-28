"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { UnsavedChangesGuard } from "@/components/form/UnsavedChangesGuard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CAMPAIGN_ALIGNMENT,
  CONTENT_CHANNELS,
  CONTENT_REQUEST_TYPES,
  DRAFT_FORMATS,
  isOtherAnswer,
  OTHER,
} from "@/lib/content";
import { cn } from "@/lib/utils";
import { type ContentRequestInput, submitContentRequest } from "../../actions";

// The content request form (owner, Dec 28): the writer's Google Form, plus
// who approves (Marketing Lead always; BU head when ticked; extra reviewers).
export function ContentRequestForm({
  user,
  teams,
  today,
}: {
  user: { name: string; email: string; teamId: string | null };
  teams: { id: string; name: string }[];
  today: string;
}) {
  const empty: ContentRequestInput = {
    requester_name: user.name,
    team_id: user.teamId ?? "",
    campaigns: [],
    request_type: "",
    objectives: "",
    audience: "",
    channels: [],
    draft_format: "",
    word_count: "",
    draft_link: "",
    template_link: "",
    content_references: "",
    mandatories: "",
    notes: "",
    needed_by: "",
    needs_bu_approval: false,
    bu_head_name: "",
    bu_head_email: "",
    reviewers: [],
  };
  const [initial] = useState(() => JSON.stringify(empty));
  const [v, setV] = useState(empty);
  const [errorField, setErrorField] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [submitted, setSubmitted] = useState(false);
  const dirty = !submitted && JSON.stringify(v) !== initial;
  const set = <K extends keyof ContentRequestInput>(k: K, value: ContentRequestInput[K]) => {
    setV((x) => ({ ...x, [k]: value }));
    if (errorField === k) setErrorField(null);
  };
  const box = (k: string) => cn("space-y-2 rounded-lg p-1", errorField === k && "ring-2 ring-destructive");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      setSubmitted(true);
      const result = await submitContentRequest(v);
      // Success redirects to the request page.
      if (result && !result.ok) {
        setSubmitted(false);
        toast.error(result.error);
        if (result.field) {
          setErrorField(result.field);
          document
            .querySelector(`[data-field="${result.field}"]`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    });
  }

  const longText = (k: keyof ContentRequestInput, label: string, help?: string, rows = 3) => (
    <div data-field={k} className={box(k)}>
      <Label htmlFor={k}>
        {label} <span className="text-destructive">*</span>
      </Label>
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
      <Textarea
        id={k}
        rows={rows}
        maxLength={5000}
        value={v[k] as string}
        onChange={(e) => set(k, e.target.value as never)}
      />
    </div>
  );
  const shortText = (k: keyof ContentRequestInput, label: string, help?: string) => (
    <div data-field={k} className={box(k)}>
      <Label htmlFor={k}>
        {label} <span className="text-destructive">*</span>
      </Label>
      {help && <p className="text-xs text-muted-foreground">{help}</p>}
      <Input id={k} maxLength={1000} value={v[k] as string} onChange={(e) => set(k, e.target.value as never)} />
    </div>
  );

  return (
    <form onSubmit={submit} noValidate className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <h1 className="text-xl font-semibold">Marketing Content Request</h1>
        <p className="text-sm text-muted-foreground">
          Tell the content writer what you need. The person who submits the request is the main point of contact for it.
          Fields marked <span className="text-destructive">*</span> are required; type N/A where something doesn&apos;t
          apply.
        </p>
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          Draft for review: the fields follow the current Google Form so they can be checked. Social media captions
          aren&apos;t requested here; they go through the Marketing Planner.
        </p>
      </div>

      <Card className="overflow-visible">
        <CardHeader>
          <CardTitle>About you</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div data-field="requester_name" className={box("requester_name")}>
            <Label htmlFor="requester_name">
              Name <span className="text-destructive">*</span>
            </Label>
            <Input
              id="requester_name"
              maxLength={120}
              value={v.requester_name}
              onChange={(e) => set("requester_name", e.target.value)}
            />
          </div>
          <div className="space-y-2 p-1">
            <Label>Email</Label>
            <Input value={user.email} disabled />
          </div>
          <div data-field="team_id" className={cn(box("team_id"), "sm:col-span-2")}>
            <Label htmlFor="team_id">
              Business Unit <span className="text-destructive">*</span>
            </Label>
            <select
              id="team_id"
              className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              value={v.team_id}
              onChange={(e) => set("team_id", e.target.value)}
            >
              <option value="">Choose…</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-visible">
        <CardHeader>
          <CardTitle>Your request</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div data-field="campaigns" className={box("campaigns")}>
            <Label>
              Campaign alignment <span className="text-destructive">*</span>
            </Label>
            <p className="text-xs text-muted-foreground">Tick all that apply.</p>
            <Choices options={CAMPAIGN_ALIGNMENT} value={v.campaigns} onChange={(x) => set("campaigns", x)} multiple />
          </div>
          <div data-field="request_type" className={box("request_type")}>
            <Label>
              What&apos;s your request? <span className="text-destructive">*</span>
            </Label>
            <Choices
              options={CONTENT_REQUEST_TYPES}
              value={v.request_type ? [v.request_type] : []}
              onChange={(x) => set("request_type", x[0] ?? "")}
            />
          </div>
          {longText("objectives", "What are your objectives? What is this for?")}
          {longText("audience", "Who is the audience?", undefined, 2)}
          <div data-field="channels" className={box("channels")}>
            <Label>
              Channel/s where the content will be released <span className="text-destructive">*</span>
            </Label>
            <p className="text-xs text-muted-foreground">Tick all that apply.</p>
            <Choices options={CONTENT_CHANNELS} value={v.channels} onChange={(x) => set("channels", x)} multiple />
          </div>
          <div data-field="draft_format" className={box("draft_format")}>
            <Label>
              What&apos;s the expected format of the draft? <span className="text-destructive">*</span>
            </Label>
            <Choices
              options={DRAFT_FORMATS}
              value={v.draft_format ? [v.draft_format] : []}
              onChange={(x) => set("draft_format", x[0] ?? "")}
            />
          </div>
          {shortText("word_count", "Any word or character count requirements or limitations?", "Type N/A if none.")}
          {shortText("draft_link", "Link to draft for review", "Type N/A if you're requesting new content.")}
          {shortText("template_link", "Link to template, if any", "Type N/A if none.")}
          {longText("content_references", "Content peg or references")}
          {longText("mandatories", "Any mandatories, dos and don'ts?", "Type N/A if none.")}
          {longText("notes", "Additional notes", "Give as much context to the project or request as possible.", 4)}
          <div data-field="needed_by" className={cn(box("needed_by"), "max-w-56")}>
            <Label htmlFor="needed_by">
              When do you need this by? <span className="text-destructive">*</span>
            </Label>
            <Input
              id="needed_by"
              type="date"
              min={today}
              value={v.needed_by}
              onChange={(e) => set("needed_by", e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-visible">
        <CardHeader>
          <CardTitle>Approval</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Every request is approved by the Marketing Lead. Tick below if your BU head also needs to approve it; the
            Marketing Lead can change this.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={v.needs_bu_approval} onCheckedChange={(c) => set("needs_bu_approval", c === true)} />
            Needs BU approval
          </label>
          {v.needs_bu_approval && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div data-field="bu_head_name" className={box("bu_head_name")}>
                <Label htmlFor="bu_head_name">
                  BU head&apos;s name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="bu_head_name"
                  maxLength={120}
                  value={v.bu_head_name}
                  onChange={(e) => set("bu_head_name", e.target.value)}
                />
              </div>
              <div data-field="bu_head_email" className={box("bu_head_email")}>
                <Label htmlFor="bu_head_email">
                  BU head&apos;s email <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="bu_head_email"
                  type="email"
                  maxLength={254}
                  value={v.bu_head_email}
                  onChange={(e) => set("bu_head_email", e.target.value)}
                />
              </div>
            </div>
          )}
          <div data-field="reviewers" className={box("reviewers")}>
            <Label>Other reviewers (optional)</Label>
            <p className="text-xs text-muted-foreground">People who also need to review the content.</p>
            {v.reviewers.map((r, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  value={r.name}
                  maxLength={120}
                  placeholder="Name"
                  aria-label={`Reviewer ${i + 1} name`}
                  onChange={(e) =>
                    set(
                      "reviewers",
                      v.reviewers.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)),
                    )
                  }
                />
                <Input
                  value={r.email}
                  type="email"
                  maxLength={254}
                  placeholder="Email"
                  aria-label={`Reviewer ${i + 1} email`}
                  onChange={(e) =>
                    set(
                      "reviewers",
                      v.reviewers.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)),
                    )
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove reviewer"
                  onClick={() =>
                    set(
                      "reviewers",
                      v.reviewers.filter((_, j) => j !== i),
                    )
                  }
                >
                  <XIcon />
                </Button>
              </div>
            ))}
            {v.reviewers.length < 10 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => set("reviewers", [...v.reviewers, { name: "", email: "" }])}
              >
                <PlusIcon />
                Add reviewer
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={pending}>
          Submit request
        </Button>
      </div>
      <UnsavedChangesGuard active={dirty} description="Your request hasn't been submitted yet." />
    </form>
  );
}

// Tick boxes or one-choice buttons, with "Other: ___" (like the Google Form).
function Choices({
  options,
  value,
  onChange,
  multiple = false,
}: {
  options: string[];
  value: string[];
  onChange: (v: string[]) => void;
  multiple?: boolean;
}) {
  const other = value.find(isOtherAnswer);
  const toggle = (o: string, on: boolean) =>
    multiple ? onChange(on ? [...value, o] : value.filter((x) => x !== o)) : onChange(on ? [o] : []);
  return (
    <div className="space-y-2">
      <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o} className="flex items-center gap-2 text-sm">
            {multiple ? (
              <Checkbox checked={value.includes(o)} onCheckedChange={(c) => toggle(o, c === true)} />
            ) : (
              <input
                type="radio"
                className="size-4 accent-[var(--brand)]"
                checked={value.includes(o)}
                onChange={() => toggle(o, true)}
              />
            )}
            {o}
          </label>
        ))}
        <label className="flex items-center gap-2 text-sm">
          {multiple ? (
            <Checkbox
              checked={other !== undefined}
              onCheckedChange={(c) => onChange(c === true ? [...value, OTHER] : value.filter((x) => !isOtherAnswer(x)))}
            />
          ) : (
            <input
              type="radio"
              className="size-4 accent-[var(--brand)]"
              checked={other !== undefined}
              onChange={() => onChange([OTHER])}
            />
          )}
          Other
        </label>
      </div>
      {other !== undefined && (
        <Input
          value={other.slice(OTHER.length)}
          maxLength={150}
          placeholder="Type it in"
          aria-label="Other"
          onChange={(e) => onChange(value.map((x) => (isOtherAnswer(x) ? OTHER + e.target.value : x)))}
        />
      )}
    </div>
  );
}
