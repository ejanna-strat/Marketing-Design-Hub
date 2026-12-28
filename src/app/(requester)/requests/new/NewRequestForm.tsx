"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { format, parseISO } from "date-fns";
import { CalendarIcon, InfoIcon, LightbulbIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { type Control, Controller, type Resolver, useForm } from "react-hook-form";
import { toast } from "sonner";
import { SpamNotice } from "@/components/SpamNotice";
import { type Approver, ApproverNameInput } from "@/components/form/ApproverNameInput";
import { DynamicQuestion } from "@/components/form/DynamicQuestion";
import { ReadyChecklist } from "@/components/form/ReadyChecklist";
import { TierGuide } from "@/components/form/TierGuide";
import { UnsavedChangesGuard } from "@/components/form/UnsavedChangesGuard";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { links } from "@/config/links";
import { FaqAnswer, FaqInlineText } from "@/components/FaqAnswer";
import type { FixedFields, FixedKey } from "@/lib/requests/fixed-fields";
import { formatDate, todayInManila } from "@/lib/dates";
import { digitsOnly } from "@/lib/money";
import {
  buildRequestSchema,
  estimatedTier,
  type FormQuestion,
  type QuestionSection,
  type RequestFormValues,
  requestIsRush,
  SECTION_TITLES,
} from "@/lib/requests/schema";
import { requestFingerprint, unchangedFields } from "@/lib/requests/form-values";
import { RUSH_NOTE, type Tier, type TierMapping, tierLabel } from "@/lib/tiers";
import { cn } from "@/lib/utils";
import { updateMyRequest } from "../../my-requests/[code]/edit/actions";
import { submitRequest } from "./actions";

type Option = { id: string; name: string };
type TeamOption = Option & { is_marketing: boolean };

// The New Design Request form, in the order of the Brand & Creatives Creative
// Brief (owner, Dec 14). With `edit`, the same form edits one of the
// requester's own requests (before it is accepted); the type is fixed.
export function NewRequestForm({
  user,
  teams,
  requestTypes,
  questions,
  tiers,
  mapping,
  offDays = [],
  fixed,
  edit,
  recentApprovers = [],
  recentBuHeads = [],
  prefill,
  socialPost,
  contentRequest,
  copyOf,
}: {
  user: { name: string; email: string; teamId: string | null };
  teams: TeamOption[];
  requestTypes: Option[];
  // Every type's own questions plus the general ones (with a section).
  questions: FormQuestion[];
  tiers: Tier[];
  mapping: TierMapping[];
  // Greyed-out holidays ahead: the RUSH check skips them (owner, Dec 21).
  offDays?: string[];
  // The fixed fields' wording (Hub settings → Request form, owner Dec 15).
  fixed: FixedFields;
  edit?: { requestId: string; code: string; values: RequestFormValues };
  // The requester's last 5 approvers, suggested under Approver Name.
  recentApprovers?: Approver[];
  // The BU Heads they named before (owner, Dec 16), suggested under BU Head Name.
  recentBuHeads?: Approver[];
  // Filed from a Social Media Planner post (owner, Dec 16).
  prefill?: Partial<RequestFormValues>;
  socialPost?: { id: string; title: string; date: string | null };
  // Filed from a Content Hub request (owner, Dec 29): links back to it.
  contentRequest?: { id: string; code: string; title: string };
  // Duplicate request (owner, Dec 23): the request it was copied from and
  // what it looked like (requestFingerprint).
  copyOf?: { code: string; fingerprint: string; values: RequestFormValues };
}) {
  const today = useMemo(() => todayInManila(), []);
  const help = (key: FixedKey) => (fixed[key].help ? <FaqInlineText text={fixed[key].help!} /> : undefined);

  const { questionsByType, general } = useMemo(() => {
    const byType = new Map<string, FormQuestion[]>();
    const bySection = new Map<QuestionSection, FormQuestion[]>();
    for (const q of questions) {
      if (q.section) bySection.set(q.section, [...(bySection.get(q.section) ?? []), q]);
      else byType.set(q.requestTypeId, [...(byType.get(q.requestTypeId) ?? []), q]);
    }
    return { questionsByType: byType, general: bySection };
  }, [questions]);
  const generalQuestions = useMemo(() => questions.filter((q) => q.section), [questions]);
  const marketingTeamIds = useMemo(() => teams.filter((t) => t.is_marketing).map((t) => t.id), [teams]);

  // The rules depend on the chosen type, so build the schema at check time.
  const resolver = useCallback<Resolver<RequestFormValues>>(
    (values, context, options) =>
      zodResolver(
        buildRequestSchema([...(questionsByType.get(values.request_type_id) ?? []), ...generalQuestions], today, {
          keepDate: edit?.values.date_needed,
          keepFirstDraft: edit?.values.first_draft_due || undefined,
          tiers,
          mapping,
          offDays,
          requireAck: !edit,
          marketingTeamIds,
        }),
      )(values, context, options) as ReturnType<Resolver<RequestFormValues>>,
    [questionsByType, generalQuestions, today, edit, tiers, mapping, offDays, marketingTeamIds],
  );

  const {
    control,
    register,
    handleSubmit,
    watch,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<RequestFormValues>({
    resolver,
    defaultValues: edit?.values ?? {
      requester_name: user.name,
      title: "",
      project_overview: "",
      team_id: teams.some((t) => t.id === user.teamId) ? user.teamId! : "",
      request_type_id: "",
      date_needed: "",
      first_draft_due: "",
      final_approver: "myself",
      approver_name: "",
      approver_email: "",
      // Required Yes / No (owner, Oct 21): no answer until the requester picks one.
      is_deal: "" as never,
      deal_name: "",
      deal_size: "",
      bu_head_name: "",
      bu_head_email: "",
      acknowledged: false,
      answers: {},
      ...prefill,
    },
  });

  const formRef = useRef<HTMLFormElement>(null);
  const typeId = watch("request_type_id");
  const approver = watch("final_approver");
  const isDeal = watch("is_deal") === "yes";
  const answers = watch("answers");
  const firstDraftDue = watch("first_draft_due");
  const dateNeeded = watch("date_needed");
  const typeQuestions = questionsByType.get(typeId) ?? [];
  const typeName = requestTypes.find((t) => t.id === typeId)?.name;
  const answerErrors = errors.answers as Record<string, { message?: string }> | undefined;
  // A copy can't be submitted until at least one detail changes (owner, Dec 23).
  const sameAsCopy = !!copyOf && requestFingerprint(watch(), questions, user.email) === copyOf.fingerprint;
  // Details still the same as the original are highlighted (not as errors)
  // so the requester checks they're still accurate (owner, Dec 23).
  const unchanged = useMemo(() => new Set<string>(), []);
  const sameNow = copyOf ? unchangedFields(copyOf.values, watch()) : unchanged;

  // The estimated tier and RUSH, live (owner, Dec 14). The database works
  // them out again when the request is saved.
  const progress = { request_type_id: typeId, answers, first_draft_due: firstDraftDue, date_needed: dateNeeded };
  const tier = estimatedTier(progress, questions, tiers, mapping);
  const off = useMemo(() => new Set(offDays), [offDays]);
  const rush = requestIsRush(progress, questions, tiers, mapping, today, off);
  // Marketing's own requests are still RUSH, but need no BU Head (owner, Dec 14).
  const fromMarketing = marketingTeamIds.includes(watch("team_id"));
  // Only what's on the form right now: this type's answers, and the
  // approver / deal / BU Head boxes only while they show.
  const hidden = new Set([
    ...(approver === "other" ? [] : ["approver_name", "approver_email"]),
    ...(isDeal ? [] : ["deal_name", "deal_size"]),
    ...(rush && !fromMarketing ? [] : ["bu_head_name", "bu_head_email"]),
  ]);
  const shownSame = [...sameNow].filter((k) =>
    k.startsWith("answer:")
      ? questions.some((q) => `answer:${q.id}` === k && (q.section || q.requestTypeId === typeId))
      : !hidden.has(k),
  );

  const sectionQuestions = (section: QuestionSection) => (
    <QuestionList questions={general.get(section) ?? []} control={control} errors={answerErrors} />
  );

  const onSubmit = handleSubmit(
    async (values) => {
      const result = edit
        ? await updateMyRequest(edit.requestId, values)
        : await submitRequest(values, socialPost?.id, contentRequest?.id);
      if (result?.error) toast.error(result.error);
    },
    (errs) => {
      // Name the acknowledgement when it's what is missing, so the red-field
      // message isn't mistaken for the amber "same as the original" highlights.
      const others = Object.keys(errs).filter((k) => k !== "acknowledged").length;
      toast.error(
        !errs.acknowledged
          ? "Please fill in the fields marked in red."
          : others === 0
            ? "Please agree to the Requester Acknowledgement."
            : "Please fill in the fields marked in red and agree to the Requester Acknowledgement.",
      );
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>("[aria-invalid=true]")
          ?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
    },
  );

  return (
    <div className="mx-auto max-w-3xl lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-8">
      <UnchangedContext.Provider value={copyOf ? { keys: sameNow, code: copyOf.code } : null}>
        <form ref={formRef} onSubmit={onSubmit} noValidate autoComplete="off" className="min-w-0 space-y-6">
          {edit ? (
            <UnsavedChangesGuard active={isDirty && !isSubmitting} onSave={() => formRef.current?.requestSubmit()} />
          ) : (
            <UnsavedChangesGuard
              active={isDirty && !isSubmitting}
              title="Leave this request?"
              description="You haven't submitted your request yet. If you leave now, what you've filled in will be lost."
              stayLabel="Continue filling out my request"
              leaveLabel="Leave without submitting"
            />
          )}
          {copyOf && (
            <p
              className={cn(
                "rounded-xl border p-4 text-sm",
                sameAsCopy
                  ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
                  : "border-brand/30 bg-brand-soft",
              )}
            >
              {sameAsCopy ? (
                <>
                  This is a copy of <span className="font-semibold">{copyOf.code}</span> with the same details. Please
                  review and update the necessary details before submitting.
                </>
              ) : (
                <>
                  Copied from <span className="font-semibold">{copyOf.code}</span>. Please review every detail before
                  submitting. Details still the same as the original are highlighted.
                </>
              )}
            </p>
          )}
          {contentRequest && (
            <p className="rounded-xl border border-brand/30 bg-brand-soft p-4 text-sm">
              Filing the design for content request{" "}
              <span className="font-mono font-semibold">{contentRequest.code}</span>{" "}
              <span className="font-semibold">{contentRequest.title}</span>. Once submitted, this design request links
              to it and you go back to the Content Pipeline.
            </p>
          )}
          {socialPost && (
            <p className="rounded-xl border border-brand/30 bg-brand-soft p-4 text-sm">
              Filing for the planner post <span className="font-semibold">{socialPost.title}</span>
              {socialPost.date && <> ({formatDate(socialPost.date)})</>}. Once submitted, this request links to the post
              and you go back to the planner.
            </p>
          )}
          {edit ? (
            <div className="space-y-3">
              <div className="space-y-1">
                <p className="font-mono text-sm text-muted-foreground">{edit.code}</p>
                <h1 className="text-2xl font-bold">Edit Request</h1>
              </div>
              <p className="rounded-xl border border-brand/20 bg-brand-soft/60 p-4 text-sm leading-relaxed">
                You can edit your request until it is accepted by the reviewer. The type of design request can&apos;t be
                changed. If you need a different type, please cancel this request and file a new design request.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <h1 className="text-2xl font-bold">New Design Request</h1>
              <p className="text-muted-foreground">Marketing Design Request Form</p>
            </div>
          )}

          {!edit && (
            <div className="space-y-3 rounded-xl border border-brand/20 bg-brand-soft/60 p-5 text-sm leading-relaxed">
              <p className="font-medium">Welcome to the Marketing Team’s Design Request Form!</p>
              <p>
                Please allow us one working day to acknowledge receipt of your request. If you do not receive a response
                within this time, please follow up with <span className="font-bold">Jerome Casupanan</span> via Google
                Chat or email at{" "}
                <a className="font-medium text-brand underline" href="mailto:jerome.casupanan@stratpoint.com">
                  jerome.casupanan@stratpoint.com
                </a>
                .
              </p>
              <p>
                <span className="font-medium">Please note:</span> All requests are subject to review and approval.
                Submission does not mean work has started. Your request will only be considered in progress once you
                receive confirmation from one of our designers.
              </p>
              <p>Thank you!</p>
              <div className="space-y-1 border-t border-brand/20 pt-3">
                <p className="flex gap-2 font-medium">
                  <InfoIcon className="mt-0.5 size-4 shrink-0 text-brand" />
                  Please submit a separate request for each design type.
                </p>
                <p className="flex gap-2 font-medium">
                  <InfoIcon className="mt-0.5 size-4 shrink-0 text-brand" />
                  Every field is required. If a question doesn&apos;t apply, tick Not applicable.
                </p>
                <p className="flex gap-2 font-medium">
                  <InfoIcon className="mt-0.5 size-4 shrink-0 text-brand" />
                  <span>
                    Reminder: Please review our <SlaLink /> to set expectations for request turnaround times.
                  </span>
                </p>
              </div>
            </div>
          )}
          {/* So the emails aren't missed (owner, Dec 28). */}
          {!edit && <SpamNotice />}

          {/* On phones and tablets the checklist sits here, folded. */}
          <ReadyChecklist className="lg:hidden" />

          {/* overflow-visible: the Approver Name suggestions hang below the card's edge (Dec 16). */}
          <Card className="overflow-visible">
            <CardHeader>
              <CardTitle>Requester and Approval</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label={fixed.requester_name.label}
                  help={help("requester_name")}
                  htmlFor="requester_name"
                  required
                  error={errors.requester_name?.message}
                >
                  <Input
                    id="requester_name"
                    autoComplete="name"
                    aria-invalid={!!errors.requester_name || undefined}
                    {...register("requester_name")}
                  />
                </Field>
                <Field label={fixed.email.label} help={help("email")} htmlFor="email" required>
                  <Input id="email" value={user.email} readOnly disabled />
                </Field>
              </div>

              <Field
                label={fixed.team_id.label}
                help={help("team_id")}
                htmlFor="team_id"
                required
                error={errors.team_id?.message}
              >
                <Controller
                  control={control}
                  name="team_id"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="team_id" className="w-full" aria-invalid={!!errors.team_id || undefined}>
                        <SelectValue placeholder="Select your business unit" />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {teams.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>

              <Field
                label={fixed.final_approver.label}
                htmlFor="final_approver"
                required
                help={help("final_approver")}
                error={errors.final_approver?.message}
              >
                <Controller
                  control={control}
                  name="final_approver"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="final_approver" className="w-full sm:w-80">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        <SelectItem value="myself">{fixed.final_approver.options.myself}</SelectItem>
                        <SelectItem value="other">{fixed.final_approver.options.other}</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
              {approver === "other" && (
                <div className="grid gap-5 rounded-lg border bg-muted/40 p-4 sm:grid-cols-2">
                  <Field
                    label={fixed.approver_name.label}
                    help={help("approver_name")}
                    htmlFor="approver_name"
                    required
                    error={errors.approver_name?.message}
                  >
                    <Controller
                      control={control}
                      name="approver_name"
                      render={({ field }) => (
                        <ApproverNameInput
                          id="approver_name"
                          value={field.value}
                          onChange={field.onChange}
                          recent={recentApprovers}
                          invalid={!!errors.approver_name}
                          onPick={(a) => {
                            const opts = { shouldDirty: true, shouldValidate: true };
                            setValue("approver_name", a.name, opts);
                            setValue("approver_email", a.email, opts);
                          }}
                        />
                      )}
                    />
                  </Field>
                  <Field
                    label={fixed.approver_email.label}
                    help={help("approver_email")}
                    htmlFor="approver_email"
                    required
                    error={errors.approver_email?.message}
                  >
                    <Input
                      id="approver_email"
                      type="email"
                      aria-invalid={!!errors.approver_email || undefined}
                      {...register("approver_email")}
                    />
                  </Field>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{SECTION_TITLES.overview}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <Field
                label={fixed.title.label}
                htmlFor="title"
                required
                help={help("title")}
                error={errors.title?.message}
              >
                <Input id="title" aria-invalid={!!errors.title || undefined} {...register("title")} />
              </Field>

              <Field
                label={fixed.project_overview.label}
                htmlFor="project_overview"
                required
                help={help("project_overview")}
                error={errors.project_overview?.message}
              >
                <Textarea
                  id="project_overview"
                  rows={4}
                  aria-invalid={!!errors.project_overview || undefined}
                  {...register("project_overview")}
                />
              </Field>

              {sectionQuestions("overview")}

              <div className="space-y-3">
                <Field
                  label={fixed.is_deal.label}
                  htmlFor="is_deal"
                  required
                  help={help("is_deal")}
                  error={errors.is_deal?.message}
                >
                  <Controller
                    control={control}
                    name="is_deal"
                    render={({ field }) => (
                      <RadioGroup
                        id="is_deal"
                        value={field.value}
                        onValueChange={field.onChange}
                        className="flex gap-6"
                        aria-invalid={!!errors.is_deal || undefined}
                      >
                        {(["yes", "no"] as const).map((v) => (
                          <div key={v} className="flex items-center gap-2">
                            <RadioGroupItem id={`is_deal-${v}`} value={v} />
                            <Label htmlFor={`is_deal-${v}`} className="font-normal">
                              {fixed.is_deal.options[v]}
                            </Label>
                          </div>
                        ))}
                      </RadioGroup>
                    )}
                  />
                </Field>
                {isDeal && (
                  <div className="grid gap-5 rounded-lg border bg-muted/40 p-4 sm:grid-cols-2">
                    <Field
                      label={fixed.deal_name.label}
                      help={help("deal_name")}
                      htmlFor="deal_name"
                      required
                      error={errors.deal_name?.message}
                    >
                      <Input id="deal_name" aria-invalid={!!errors.deal_name || undefined} {...register("deal_name")} />
                    </Field>
                    <Field
                      label={fixed.deal_size.label}
                      help={help("deal_size")}
                      htmlFor="deal_size"
                      required
                      error={errors.deal_size?.message}
                    >
                      <Controller
                        control={control}
                        name="deal_size"
                        render={({ field }) => (
                          <div className="relative">
                            <span className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">
                              ₱
                            </span>
                            <Input
                              id="deal_size"
                              inputMode="numeric"
                              placeholder="1,250,000"
                              className="pl-6"
                              aria-invalid={!!errors.deal_size || undefined}
                              value={field.value ? Number(field.value).toLocaleString("en-PH") : ""}
                              onChange={(e) => field.onChange(digitsOnly(e.target.value).slice(0, 15))}
                            />
                          </div>
                        )}
                      />
                    </Field>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Type of Design Request</CardTitle>
            </CardHeader>
            <CardContent>
              <Field
                label={fixed.request_type_id.label}
                help={help("request_type_id")}
                htmlFor="request_type_id"
                required
                error={errors.request_type_id?.message}
              >
                <Controller
                  control={control}
                  name="request_type_id"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      disabled={!!edit}
                      onValueChange={(v) => {
                        field.onChange(v);
                        clearErrors("answers");
                      }}
                    >
                      <SelectTrigger
                        id="request_type_id"
                        className="w-full"
                        aria-invalid={!!errors.request_type_id || undefined}
                      >
                        <SelectValue placeholder="Select the type of design request" />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {requestTypes.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                {/* The type can't change on an edit (owner, Oct 21). */}
                {edit && (
                  <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                    <InfoIcon className="mt-0.5 size-4 shrink-0" />
                    The type of design request can&apos;t be changed. To change it, please cancel this request and file
                    a new design request.
                  </p>
                )}
              </Field>
            </CardContent>
          </Card>

          {typeName && (
            <Card>
              <CardHeader>
                <CardTitle>Request Specifications</CardTitle>
                <CardDescription>{typeName}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <QuestionList questions={typeQuestions} control={control} errors={answerErrors} />
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{SECTION_TITLES.audience}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">{sectionQuestions("audience")}</CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{SECTION_TITLES.common}</CardTitle>
              <CardDescription>For every type of request.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">{sectionQuestions("common")}</CardContent>
          </Card>

          <Card className="overflow-visible">
            <CardHeader>
              <CardTitle>{SECTION_TITLES.timeline}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <EstimatedTier tier={tier} tiers={tiers} />

              {/* Two deadlines (owner, Nov 26): the First Draft Deadline, then
                the Final Delivery Deadline (stored as date_needed), which keeps the SLA link. */}
              <div className="grid gap-5 sm:grid-cols-2">
                <Field
                  label={fixed.first_draft_due.label}
                  htmlFor="first_draft_due"
                  required
                  help={help("first_draft_due")}
                  error={errors.first_draft_due?.message}
                >
                  <Controller
                    control={control}
                    name="first_draft_due"
                    render={({ field }) => (
                      <DateInput
                        id="first_draft_due"
                        value={field.value}
                        onChange={field.onChange}
                        invalid={!!errors.first_draft_due}
                        today={today}
                        latest={dateNeeded || undefined}
                      />
                    )}
                  />
                </Field>
                <Field
                  label={fixed.date_needed.label}
                  htmlFor="date_needed"
                  required
                  help={help("date_needed")}
                  error={errors.date_needed?.message}
                >
                  <Controller
                    control={control}
                    name="date_needed"
                    render={({ field }) => (
                      <DateInput
                        id="date_needed"
                        value={field.value}
                        onChange={field.onChange}
                        invalid={!!errors.date_needed}
                        today={today}
                        earliest={firstDraftDue || undefined}
                      />
                    )}
                  />
                </Field>
              </div>

              {rush && tier && (
                <div className="space-y-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm dark:border-amber-700 dark:bg-amber-950/40">
                  <div className="flex gap-2.5">
                    <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div className="space-y-1.5 leading-relaxed">
                      <p className="font-semibold">This will be a RUSH request</p>
                      <p>
                        Your deadlines are shorter than the usual turnaround for {tierLabel(tier)} (1st draft in{" "}
                        {tier.first_draft_days} and final delivery in {tier.final_days} working days).
                      </p>
                      {/* Marketing's own requests skip the BU Head, but the form
                        doesn't say so (Lead Designer, Dec 22). */}
                      {fromMarketing ? (
                        <p>Fulfilling a rush request means we must pause another active request.</p>
                      ) : (
                        <p>{RUSH_NOTE} You can still submit it.</p>
                      )}
                    </div>
                  </div>
                  {!fromMarketing && (
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field
                        label={fixed.bu_head_name.label}
                        help={help("bu_head_name")}
                        htmlFor="bu_head_name"
                        required
                        error={errors.bu_head_name?.message}
                      >
                        <Controller
                          control={control}
                          name="bu_head_name"
                          render={({ field }) => (
                            <ApproverNameInput
                              id="bu_head_name"
                              heading="Recent BU Heads"
                              inputClassName="bg-background"
                              value={field.value ?? ""}
                              onChange={field.onChange}
                              recent={recentBuHeads}
                              invalid={!!errors.bu_head_name}
                              onPick={(a) => {
                                const opts = { shouldDirty: true, shouldValidate: true };
                                setValue("bu_head_name", a.name, opts);
                                setValue("bu_head_email", a.email, opts);
                              }}
                            />
                          )}
                        />
                      </Field>
                      <Field
                        label={fixed.bu_head_email.label}
                        help={help("bu_head_email")}
                        htmlFor="bu_head_email"
                        required
                        error={errors.bu_head_email?.message}
                      >
                        <Input
                          id="bu_head_email"
                          type="email"
                          className="bg-background"
                          aria-invalid={!!errors.bu_head_email || undefined}
                          {...register("bu_head_email")}
                        />
                      </Field>
                    </div>
                  )}
                </div>
              )}

              {sectionQuestions("timeline")}

              <p className="flex gap-2 text-sm text-muted-foreground">
                <InfoIcon className="mt-0.5 size-4 shrink-0" />
                The turnaround clock starts once your request is complete and accepted by the team.
              </p>
            </CardContent>
          </Card>

          {!edit && (
            <Card>
              <CardHeader>
                <CardTitle>Requester Acknowledgement</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-sm leading-relaxed">
                {fixed.acknowledgement.help && <FaqAnswer text={fixed.acknowledgement.help} numbered />}
                <div className="space-y-2">
                  <Controller
                    control={control}
                    name="acknowledged"
                    render={({ field }) => (
                      <div className="flex items-start gap-2.5">
                        <Checkbox
                          id="acknowledged"
                          checked={field.value}
                          onCheckedChange={(on) => field.onChange(on === true)}
                          aria-invalid={!!errors.acknowledged || undefined}
                          className="mt-0.5"
                        />
                        <Label htmlFor="acknowledged" className="leading-snug">
                          {fixed.acknowledgement.label}
                          <span className="text-destructive" aria-hidden>
                            {" "}
                            *
                          </span>
                        </Label>
                      </div>
                    )}
                  />
                  {errors.acknowledged && <p className="text-sm text-destructive">{errors.acknowledged.message}</p>}
                </div>
              </CardContent>
            </Card>
          )}

          {!edit && (
            <div className="flex gap-3 rounded-xl border bg-background p-4 text-sm leading-relaxed">
              <LightbulbIcon className="mt-0.5 size-4 shrink-0 text-amber-500" aria-hidden />
              <p>
                <span className="font-medium">Need to make changes after submitting?</span> You can edit your request
                details anytime before the request is accepted by the reviewer. Just go to{" "}
                <Link href="/my-requests" className="font-bold text-brand hover:underline">
                  Track My Request
                </Link>
                .
              </p>
            </div>
          )}

          {copyOf && shownSame.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
              <p className="min-w-0 flex-1">
                <span className="font-semibold">Please review your entry.</span> The {shownSame.length} highlighted{" "}
                {shownSame.length === 1 ? "detail is" : "details are"} the same as {copyOf.code} and weren&apos;t
                updated. Please make sure {shownSame.length === 1 ? "it's" : "they're"} still accurate.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  document
                    .querySelector<HTMLElement>("[data-unchanged]")
                    ?.scrollIntoView({ behavior: "smooth", block: "center" })
                }
              >
                Show me
              </Button>
            </div>
          )}

          <div className="flex items-center justify-end gap-3">
            <p className="text-sm text-muted-foreground">
              <span className="text-destructive">*</span> Required
            </p>
            {edit && (
              <Button asChild variant="outline" size="lg">
                <Link href={`/my-requests/${edit.code}`}>Cancel</Link>
              </Button>
            )}
            <Button
              type="submit"
              size="lg"
              disabled={isSubmitting || (!!edit && !isDirty) || sameAsCopy}
              title={
                edit && !isDirty
                  ? "No changes to save yet"
                  : sameAsCopy
                    ? "Change at least one detail of the copy first"
                    : undefined
              }
            >
              {edit ? (isSubmitting ? "Saving…" : "Save changes") : isSubmitting ? "Submitting…" : "Submit Request"}
            </Button>
          </div>
        </form>
      </UnchangedContext.Provider>

      {/* On wide screens the checklist stays beside the form, open. */}
      <aside className="sticky top-[calc(5rem+var(--strip-h))] hidden lg:block">
        <ReadyChecklist open />
      </aside>
    </div>
  );
}

// Questions from form_questions (a type's or a general section's).
function QuestionList({
  questions,
  control,
  errors,
}: {
  questions: FormQuestion[];
  control: Control<RequestFormValues>;
  errors?: Record<string, { message?: string }>;
}) {
  return questions.map((q) => (
    <Controller
      key={q.id}
      control={control}
      name={`answers.${q.id}`}
      render={({ field }) => (
        <SameAsCopy name={`answer:${q.id}`}>
          <DynamicQuestion question={q} value={field.value} onChange={field.onChange} error={errors?.[q.id]?.message} />
        </SameAsCopy>
      )}
    />
  ));
}

// The tier the form estimates from the type and Output Needed answer, with
// the ⓘ tier table. The team confirms the tier on Accept.
function EstimatedTier({ tier, tiers }: { tier: Tier | undefined; tiers: Tier[] }) {
  return (
    <div className="space-y-1 rounded-lg border bg-muted/40 p-4 text-sm">
      <div className="flex items-center gap-1">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Estimated tier</p>
        <TierGuide tiers={tiers} />
      </div>
      {tier ? (
        <>
          <p className="font-medium">{tierLabel(tier)}</p>
          <p className="text-muted-foreground">
            Usually 1st draft in {tier.first_draft_days} and final delivery in {tier.final_days} working days, with up
            to {tier.revision_rounds} revision round{tier.revision_rounds === 1 ? "" : "s"}. The team confirms the tier
            when it accepts your request.
          </p>
        </>
      ) : (
        <p className="text-muted-foreground">
          Choose the type of design request and its output needed to see the estimated tier.
        </p>
      )}
    </div>
  );
}

// A date picker for the deadlines: no past dates, and the First Draft
// Deadline can't be after the Final Delivery Deadline (and the other way round).
function DateInput({
  id,
  value,
  onChange,
  invalid,
  today,
  earliest,
  latest,
}: {
  id: string;
  value: string;
  onChange: (date: string) => void;
  invalid: boolean;
  today: string;
  earliest?: string;
  latest?: string;
}) {
  const [open, setOpen] = useState(false);
  const from = earliest && earliest > today ? earliest : today;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          className="w-full justify-start font-normal"
          aria-invalid={invalid || undefined}
        >
          <CalendarIcon className="text-muted-foreground" />
          {value ? formatDate(value) : <span className="text-muted-foreground">Pick a date</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value ? parseISO(value) : undefined}
          defaultMonth={value ? parseISO(value) : parseISO(from)}
          disabled={[{ before: parseISO(from) }, ...(latest ? [{ after: parseISO(latest) }] : [])]}
          onSelect={(d) => {
            if (!d) return;
            onChange(format(d, "yyyy-MM-dd"));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

function Field({
  label,
  htmlFor,
  required,
  help,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  help?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <SameAsCopy name={htmlFor}>
      <div className="space-y-2">
        <Label htmlFor={htmlFor}>
          {label}
          {required && (
            <span className="text-destructive" aria-hidden>
              {" "}
              *
            </span>
          )}
        </Label>
        {help && <p className="text-sm text-muted-foreground">{help}</p>}
        {children}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    </SameAsCopy>
  );
}

// Duplicate request (owner, Dec 23): which details are still the same as the
// request the form was copied from.
const UnchangedContext = createContext<{ keys: Set<string>; code: string } | null>(null);

// A soft amber highlight (not an error) with a small tag on a detail of a
// copy that's still the same as the original. In a copy the box is always
// there and only its colour and tag change: swapping the wrapper in and out
// redrew the field and dropped the cursor after the first letter (owner,
// Dec 23).
function SameAsCopy({ name, children }: { name: string; children: React.ReactNode }) {
  const copy = useContext(UnchangedContext);
  if (!copy) return <>{children}</>;
  const same = copy.keys.has(name);
  return (
    <div
      data-unchanged={same || undefined}
      className={cn(
        "-mx-3 space-y-1.5 rounded-lg px-3 py-2.5 ring-1 transition-colors",
        same ? "bg-amber-50/80 ring-amber-200 dark:bg-amber-950/25 dark:ring-amber-800/60" : "ring-transparent",
      )}
    >
      {same && (
        <p className="text-xs font-medium text-amber-800 dark:text-amber-300">Same as {copy.code}: please check</p>
      )}
      {children}
    </div>
  );
}

// "SLAs", linked to the Marketing Hub service-level agreement page.
function SlaLink() {
  return (
    <a
      href={links.designSlas}
      target="_blank"
      rel="noreferrer"
      className="font-medium text-brand underline underline-offset-2"
    >
      SLAs
    </a>
  );
}
