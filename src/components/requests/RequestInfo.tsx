import { CopyButton } from "@/components/CopyButton";
import { LinkifiedText } from "@/components/LinkifiedText";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPeso } from "@/lib/money";
import { answerText, type RequestDetail } from "@/lib/requests/detail";
import { PROJECT_OVERVIEW_LABEL, type QuestionSection, SECTION_TITLES } from "@/lib/requests/schema";

// General Information and Request Specifications of one request (read-only),
// in two compact columns. Used by the requester and staff request pages.
// generalActions / specsActions: e.g. the staff "Edit" buttons.
// copyApprover: copy buttons next to the requester's and approver's emails (staff).
export function RequestInfo({
  request,
  generalActions,
  specsActions,
  copyApprover = false,
}: {
  request: RequestDetail;
  generalActions?: React.ReactNode;
  specsActions?: React.ReactNode;
  copyApprover?: boolean;
}) {
  const approverIsRequester = request.final_approver_email.toLowerCase() === request.requester_email.toLowerCase();
  const approver = approverIsRequester ? (
    `${request.final_approver_name} (same as the requester)`
  ) : (
    <span className="inline-flex flex-wrap items-center gap-1">
      {request.final_approver_name} · {request.final_approver_email}
      {copyApprover && <CopyButton value={request.final_approver_email} label="Copy approver's email" />}
    </span>
  );

  // Older requests also have the overview among their specification answers;
  // it now shows under General Information instead (owner, Oct 22).
  const typeAnswers = request.answers.filter(
    (a) =>
      !a.question?.section &&
      !(request.project_overview && a.question_label_snapshot === "Project Overview and Objective"),
  );
  // Answers to the general questions every type answers (owner, Dec 14).
  const inSection = (section: QuestionSection) => request.answers.filter((a) => a.question?.section === section);
  const answerItems = (answers: typeof request.answers) =>
    answers.map((a) => (
      <Item key={a.id} label={a.question_label_snapshot} value={<LinkifiedText text={answerText(a.value)} />} wide />
    ));
  const audience = inSection("audience");
  const common = inSection("common");

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>General Information</CardTitle>
          {generalActions && <CardAction>{generalActions}</CardAction>}
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
            <Item label="Request ID" value={<span className="font-mono">{request.request_code}</span>} />
            <Item
              label="Request Date"
              value={<span title={formatDateTime(request.created_at)}>{formatDate(request.created_at)}</span>}
            />
            <Item label="Name" value={request.requester_name} />
            <Item
              label="Email"
              value={
                <span className="inline-flex flex-wrap items-center gap-1">
                  {request.requester_email}
                  {copyApprover && <CopyButton value={request.requester_email} label="Copy requester's email" />}
                </span>
              }
            />
            <Item label="Business Unit" value={request.team?.name} wide />
            <Item label="Request Title" value={request.title} wide />
            <Item
              label={PROJECT_OVERVIEW_LABEL}
              value={request.project_overview && <LinkifiedText text={request.project_overview} />}
              wide
            />
            {answerItems(inSection("overview"))}
            <Item label="First Draft Deadline" value={formatDate(request.first_draft_due)} />
            <Item label="Final Delivery Deadline" value={formatDate(request.date_needed)} />
            {answerItems(inSection("timeline"))}
            {request.tier_info && (
              <Item
                label={request.is_rush ? "Tier · Rush request" : "Tier"}
                wide
                value={
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    Tier {request.tier}: {request.tier_info.name}
                    {request.is_rush && (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">
                        RUSH
                      </span>
                    )}
                  </span>
                }
              />
            )}
            {request.is_rush && (
              <Item
                label="BU Head (rush request)"
                wide
                value={request.bu_head_name && `${request.bu_head_name} · ${request.bu_head_email}`}
              />
            )}
            <Item label="Final Approver of the Design" value={approver} wide />
            <Item
              label="Associated Deal"
              wide
              value={request.is_deal ? `${request.deal_name} · ${formatPeso(request.deal_size)}` : "None"}
            />
            <Item label="Type of Design Request" value={request.request_type?.name} />
            <Item label="Output Needed" value={request.output_needed} />
          </dl>
        </CardContent>
      </Card>

      {audience.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{SECTION_TITLES.audience}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4">{answerItems(audience)}</dl>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Request Specifications</CardTitle>
          <CardDescription>{request.request_type?.name}</CardDescription>
          {specsActions && <CardAction>{specsActions}</CardAction>}
        </CardHeader>
        <CardContent>
          {typeAnswers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No specifications were given.</p>
          ) : (
            <dl className="space-y-4">{answerItems(typeAnswers)}</dl>
          )}
        </CardContent>
      </Card>

      {common.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{SECTION_TITLES.common}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4">{answerItems(common)}</dl>
          </CardContent>
        </Card>
      )}
    </>
  );
}

export function Item({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 text-sm">{value || <span className="text-muted-foreground">—</span>}</dd>
    </div>
  );
}
