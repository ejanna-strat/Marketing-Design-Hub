"use client";

import { PlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { UnsavedChangesGuard } from "@/components/form/UnsavedChangesGuard";
import { SpamNotice } from "@/components/SpamNotice";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { type ContentQuestion, isOtherAnswer, NA, OTHER } from "@/lib/content";
import { cn } from "@/lib/utils";
import { type ContentRequestInput, submitContentRequest, updateContentRequest } from "@/app/content/actions";

// A planner list (Campaign, Sub-campaign, Industry, Service) with its settings.
export type PlannerList = {
  label: string;
  options: string[];
  parents: Record<string, string>;
  allowOther: boolean;
  allowNa: boolean;
};

// The content request form (owner, Dec 28): the writer's Google Form, plus
// Request Title, Campaign / Sub-campaign with remarks, Industry and Service,
// and who approves (Marketing Lead always; BU head when ticked; reviewers).
export function ContentRequestForm({
  user,
  teams,
  today,
  lists,
  planner,
  assetTypes,
  edit,
  abm,
  canInitiate = false,
  pastReviewers = [],
}: {
  user: { name: string; email: string; teamId: string | null };
  teams: { id: string; name: string }[];
  today: string;
  lists: { channels: string[]; draftFormats: string[] };
  planner: { campaign: PlannerList; subCampaign: PlannerList; industry: PlannerList; service: PlannerList };
  // Asset types this person may pick, with their revision rounds (null = no limit).
  assetTypes: { name: string; rounds: number | null }[];
  // Editing a saved request (owner, Dec 29): its code, values and where to go back.
  edit?: { code: string; values: ContentRequestInput; back: string; from: "pipeline" | "mine" };
  // The Account-Based Marketing section (owner, Dec 29): shown when Hub
  // settings has it on (or the request already has ABM details).
  abm: { show: boolean; questions: ContentQuestion[] };
  // Content writers can file their own content as Marketing initiated (owner, Dec 29).
  canInitiate?: boolean;
  // Reviewers on the person's earlier requests (owner, Dec 29), newest first.
  pastReviewers?: { name: string; email: string }[];
}) {
  const empty: ContentRequestInput = edit?.values ?? {
    requester_name: user.name,
    team_id: user.teamId ?? "",
    title: "",
    campaign: "",
    sub_campaign: "",
    campaign_notes: "",
    asset_type: "",
    objectives: "",
    audience: "",
    industry: "",
    services: [],
    channels: [],
    draft_format: "",
    word_count: "",
    draft_link: "",
    template_link: "",
    content_references: "",
    mandatories: "",
    notes: "",
    needed_by: "",
    needs_bu_approval: true,
    bu_head_name: "",
    bu_head_email: "",
    reviewers: [],
    is_deal: "",
    deal_name: "",
    deal_size: "",
    is_abm: "",
    abm_answers: {},
    marketing_initiated: false,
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
  const campaignChosen = !!v.campaign && !(isOtherAnswer(v.campaign) && !v.campaign.slice(OTHER.length).trim());
  const subOptions = campaignChosen
    ? planner.subCampaign.options.filter(
        (o) => !planner.subCampaign.parents[o] || planner.subCampaign.parents[o] === v.campaign,
      )
    : [];
  const box = (k: string) => cn("space-y-2 rounded-lg p-1", errorField === k && "ring-2 ring-destructive");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      setSubmitted(true);
      const result = edit ? await updateContentRequest(edit.code, v, edit.from) : await submitContentRequest(v);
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
        <h1 className="text-xl font-semibold">{edit ? `Edit ${edit.code}` : "Marketing Content Request"}</h1>
        <p className="text-sm text-muted-foreground">
          Tell the content writer what you need. The person who submits the request is the main point of contact for it.
          Fields marked <span className="text-destructive">*</span> are required; type N/A where something doesn&apos;t
          apply.
        </p>
        <SpamNotice />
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
          {canInitiate && (
            <label className="flex items-start gap-3 rounded-lg border bg-muted/30 p-3 sm:col-span-2">
              <Checkbox
                className="mt-0.5"
                checked={v.marketing_initiated}
                onCheckedChange={(c) => set("marketing_initiated", c === true)}
              />
              <span className="space-y-0.5">
                <span className="block text-sm font-medium">Marketing initiated</span>
                <span className="block text-xs text-muted-foreground">
                  Tick this for content Marketing is creating on its own, with no one requesting it. The request then
                  shows as Marketing initiated instead of &ldquo;Requested by&rdquo;.
                </span>
              </span>
            </label>
          )}
        </CardContent>
      </Card>

      <Card className="overflow-visible">
        <CardHeader>
          <CardTitle>Your request</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {shortText("title", "Request Title", 'A short name for what you need, e.g. "Blog: AI in banking".')}
          <div className="grid gap-4 sm:grid-cols-2">
            <div data-field="campaign" className={box("campaign")}>
              <Label htmlFor="campaign">
                {planner.campaign.label} <span className="text-destructive">*</span>
              </Label>
              <PickOne
                id="campaign"
                list={planner.campaign}
                options={planner.campaign.options}
                value={v.campaign}
                onChange={(x) => {
                  set("campaign", x);
                  // A sub-campaign belongs to its campaign.
                  setV((cur) => ({ ...cur, campaign: x, sub_campaign: "" }));
                }}
              />
            </div>
            <div data-field="sub_campaign" className={box("sub_campaign")}>
              <Label htmlFor="sub_campaign">
                {planner.subCampaign.label}
                {subOptions.length > 0 && <span className="text-destructive"> *</span>}
              </Label>
              <PickOne
                id="sub_campaign"
                list={planner.subCampaign}
                options={subOptions}
                value={v.sub_campaign}
                onChange={(x) => set("sub_campaign", x)}
                waitingFor={campaignChosen ? undefined : planner.campaign.label}
              />
            </div>
          </div>
          <div data-field="campaign_notes" className={box("campaign_notes")}>
            <Label htmlFor="campaign_notes">Campaign remarks or notes (optional)</Label>
            <p className="text-xs text-muted-foreground">For example the event name or award name.</p>
            <Textarea
              id="campaign_notes"
              rows={2}
              maxLength={1000}
              value={v.campaign_notes}
              onChange={(e) => set("campaign_notes", e.target.value)}
            />
          </div>
          <div data-field="is_deal" className={box("is_deal")}>
            <Label>
              Is this request associated with a deal? <span className="text-destructive">*</span>
            </Label>
            <YesNo value={v.is_deal} onChange={(x) => set("is_deal", x)} name="is_deal" />
          </div>
          {v.is_deal === "yes" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div data-field="deal_name" className={box("deal_name")}>
                <Label htmlFor="deal_name">
                  Deal Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="deal_name"
                  maxLength={200}
                  value={v.deal_name}
                  onChange={(e) => set("deal_name", e.target.value)}
                />
              </div>
              <div data-field="deal_size" className={box("deal_size")}>
                <Label htmlFor="deal_size">
                  Deal Size (whole pesos) <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="deal_size"
                  inputMode="numeric"
                  maxLength={20}
                  value={v.deal_size}
                  // Commas while typing (owner, Dec 29): 1000000 → 1,000,000.
                  onChange={(e) => {
                    const digits = e.target.value
                      .replace(/\D/g, "")
                      .replace(/^0+(?=\d)/, "")
                      .slice(0, 15);
                    set("deal_size", digits ? Number(digits).toLocaleString("en-US") : "");
                  }}
                  placeholder="e.g. 1,500,000"
                />
              </div>
            </div>
          )}
          <div data-field="asset_type" className={cn(box("asset_type"), "max-w-md")}>
            <Label htmlFor="asset_type">
              Asset type <span className="text-destructive">*</span>
            </Label>
            <select
              id="asset_type"
              className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              value={v.asset_type}
              onChange={(e) => set("asset_type", e.target.value)}
            >
              <option value="">Choose…</option>
              {assetTypes.map((t) => (
                <option key={t.name} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
            {v.asset_type && (
              <p className="text-xs text-muted-foreground">
                {(() => {
                  const r = assetTypes.find((t) => t.name === v.asset_type)?.rounds;
                  return r
                    ? `Includes up to ${r} revision ${r === 1 ? "round" : "rounds"}.`
                    : "No set limit on revision rounds.";
                })()}
              </p>
            )}
          </div>
          {longText("objectives", "Purpose and objective", "What is this content for, and what should it achieve?")}
          {longText("audience", "Target audience", undefined, 2)}
          <div className="grid gap-4 sm:grid-cols-2">
            <div data-field="industry" className={box("industry")}>
              <Label htmlFor="industry">
                {planner.industry.label} <span className="text-destructive">*</span>
              </Label>
              <PickOne
                id="industry"
                list={planner.industry}
                options={planner.industry.options}
                value={v.industry}
                onChange={(x) => set("industry", x)}
              />
            </div>
            <div data-field="services" className={box("services")}>
              <Label>
                {planner.service.label} <span className="text-destructive">*</span>
              </Label>
              <p className="text-xs text-muted-foreground">Tick all that apply.</p>
              <Choices
                options={planner.service.options}
                value={v.services}
                onChange={(x) => set("services", x)}
                multiple
                allowOther={planner.service.allowOther}
                allowNa={planner.service.allowNa}
              />
            </div>
          </div>
          <div data-field="channels" className={box("channels")}>
            <Label>
              Channel/s where the content will be released <span className="text-destructive">*</span>
            </Label>
            <p className="text-xs text-muted-foreground">Tick all that apply.</p>
            <Choices options={lists.channels} value={v.channels} onChange={(x) => set("channels", x)} multiple />
          </div>
          <div data-field="draft_format" className={box("draft_format")}>
            <Label>
              What&apos;s the expected format of the draft? <span className="text-destructive">*</span>
            </Label>
            <Choices
              options={lists.draftFormats}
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

      {abm.show && (
        <Card className="overflow-visible">
          <CardHeader>
            <CardTitle>Account-Based Marketing</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div data-field="is_abm" className={box("is_abm")}>
              <Label>
                Is this content requested for Account-Based Marketing (ABM)? <span className="text-destructive">*</span>
              </Label>
              <YesNo value={v.is_abm} onChange={(x) => set("is_abm", x)} name="is_abm" />
            </div>
            {v.is_abm === "yes" &&
              abm.questions.map((q) => {
                const value = v.abm_answers[q.id];
                const setAnswer = (x: string | string[]) => set("abm_answers", { ...v.abm_answers, [q.id]: x });
                const k = `abm:${q.id}`;
                return (
                  <div key={q.id} data-field={k} className={box(k)}>
                    <Label htmlFor={k}>
                      {q.label} {q.required && <span className="text-destructive">*</span>}
                    </Label>
                    {q.help_text && <p className="text-xs text-muted-foreground">{q.help_text}</p>}
                    {q.field_type === "long_text" ? (
                      <Textarea
                        id={k}
                        rows={3}
                        maxLength={5000}
                        value={(value as string) ?? ""}
                        onChange={(e) => setAnswer(e.target.value)}
                      />
                    ) : q.field_type === "multi_select" || q.field_type === "single_select" ? (
                      <Choices
                        options={q.options}
                        value={Array.isArray(value) ? value : value ? [value] : []}
                        onChange={(x) => setAnswer(q.field_type === "multi_select" ? x : (x[0] ?? ""))}
                        multiple={q.field_type === "multi_select"}
                        allowOther={q.allow_other}
                      />
                    ) : (
                      <Input
                        id={k}
                        type={q.field_type === "date" ? "date" : "text"}
                        maxLength={q.field_type === "url" ? 1000 : 300}
                        placeholder={q.field_type === "url" ? "https://…" : undefined}
                        className={q.field_type === "date" ? "max-w-56" : undefined}
                        value={(value as string) ?? ""}
                        onChange={(e) => setAnswer(e.target.value)}
                      />
                    )}
                  </div>
                );
              })}
          </CardContent>
        </Card>
      )}

      {/* Approval is its own section (owner, Dec 29). */}
      <Card className="overflow-visible">
        <CardHeader>
          <CardTitle>Approval</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Every request is approved by the Marketing Lead. Add your BU head too, or tick &ldquo;BU approval not
            needed&rdquo;; the Marketing Lead can change this.
          </p>
          {/* BU head first; a tick when it isn't needed (owner, Dec 29). */}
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
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={!v.needs_bu_approval} onCheckedChange={(c) => set("needs_bu_approval", c !== true)} />
            BU approval not needed
          </label>
          <div data-field="reviewers" className={box("reviewers")}>
            <Label>Other reviewers (optional)</Label>
            <p className="text-xs text-muted-foreground">People who also need to review the content.</p>
            {/* Reviewers from your earlier requests, one click to add (owner, Dec 29). */}
            {(() => {
              const added = new Set(v.reviewers.map((r) => r.email.trim().toLowerCase()));
              const left = pastReviewers.filter((p) => !added.has(p.email.toLowerCase()));
              if (!left.length || v.reviewers.length >= 10) return null;
              return (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-muted-foreground">Recent:</span>
                  {left.map((p) => (
                    <button
                      key={p.email}
                      type="button"
                      title={p.email}
                      onClick={() => {
                        const rest = v.reviewers.filter((r) => r.name.trim() || r.email.trim());
                        set("reviewers", [...rest, { name: p.name, email: p.email }]);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border bg-muted/50 px-2.5 py-0.5 text-xs hover:border-brand hover:bg-brand-soft hover:text-brand"
                    >
                      <PlusIcon className="size-3" />
                      {p.name}
                    </button>
                  ))}
                </div>
              );
            })()}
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

      <div className="flex justify-end gap-2">
        {edit && (
          <Button asChild type="button" size="lg" variant="outline">
            <Link href={edit.back}>Cancel</Link>
          </Button>
        )}
        <Button type="submit" size="lg" disabled={pending}>
          {edit ? "Save changes" : "Submit request"}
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
  allowOther = true,
  allowNa = false,
}: {
  options: string[];
  value: string[];
  onChange: (v: string[]) => void;
  multiple?: boolean;
  allowOther?: boolean;
  allowNa?: boolean;
}) {
  const other = value.find(isOtherAnswer);
  const na = value.includes(NA);
  const toggle = (o: string, on: boolean) =>
    multiple
      ? onChange(on ? [...value.filter((x) => x !== NA), o] : value.filter((x) => x !== o))
      : onChange(on ? [o] : []);
  return (
    <div className="space-y-2">
      <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o} className="flex items-center gap-2 text-sm">
            {multiple ? (
              <Checkbox checked={value.includes(o)} disabled={na} onCheckedChange={(c) => toggle(o, c === true)} />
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
        {allowOther && (
          <label className="flex items-center gap-2 text-sm">
            {multiple ? (
              <Checkbox
                checked={other !== undefined}
                disabled={na}
                onCheckedChange={(c) =>
                  onChange(c === true ? [...value, OTHER] : value.filter((x) => !isOtherAnswer(x) && x !== NA))
                }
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
        )}
        {allowNa && multiple && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={na} onCheckedChange={(c) => onChange(c === true ? [NA] : [])} />
            Not applicable
          </label>
        )}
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

// One answer from a planner list: a dropdown with Other… and Not applicable
// when the list allows them. A connected list (Sub-campaign) waits for its
// parent, Other included (owner, Dec 28).
function PickOne({
  id,
  list,
  options,
  value,
  onChange,
  waitingFor,
}: {
  id: string;
  list: PlannerList;
  options: string[];
  value: string;
  onChange: (v: string) => void;
  waitingFor?: string;
}) {
  const other = isOtherAnswer(value);
  return (
    <div className="space-y-2">
      <select
        id={id}
        disabled={!!waitingFor || (options.length === 0 && !list.allowOther)}
        className="h-9 w-full min-w-0 rounded-md border bg-transparent px-3 text-sm disabled:opacity-60"
        value={other ? "__other__" : value}
        onChange={(e) => onChange(e.target.value === "__other__" ? OTHER : e.target.value)}
      >
        <option value="">
          {waitingFor
            ? `Choose ${waitingFor} first`
            : options.length || list.allowOther
              ? "Choose…"
              : "None for this campaign"}
        </option>
        {options.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
        {list.allowOther && !waitingFor && <option value="__other__">Other…</option>}
        {list.allowNa && !waitingFor && <option value={NA}>Not applicable</option>}
      </select>
      {other && (
        <Input
          value={value.slice(OTHER.length)}
          maxLength={150}
          placeholder="Type it in"
          aria-label={`${list.label}: other`}
          onChange={(e) => onChange(OTHER + e.target.value)}
        />
      )}
    </div>
  );
}

// Yes / No buttons (deal and ABM questions).
function YesNo({ value, onChange, name }: { value: string; onChange: (v: "yes" | "no") => void; name: string }) {
  return (
    <div className="flex gap-4" role="radiogroup" aria-label={name}>
      {(["yes", "no"] as const).map((o) => (
        <label key={o} className="flex items-center gap-2 text-sm">
          <input
            type="radio"
            name={name}
            className="size-4 accent-[var(--brand)]"
            checked={value === o}
            onChange={() => onChange(o)}
          />
          {o === "yes" ? "Yes" : "No"}
        </label>
      ))}
    </div>
  );
}
