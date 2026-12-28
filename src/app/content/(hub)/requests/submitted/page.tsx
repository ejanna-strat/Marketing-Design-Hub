import { CheckCircle2Icon } from "lucide-react";
import Link from "next/link";
import { SpamNotice } from "@/components/SpamNotice";
import { Button } from "@/components/ui/button";

// After filing a content request (owner, Dec 28): like Creative Hub's Request
// Submitted page, with the spam-folder reminder.
export default async function ContentRequestSubmittedPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const { code } = await searchParams;
  const valid = code && /^MCR-\d{2}-\d{4}$/.test(code) ? code : null;
  return (
    <div className="mx-auto max-w-xl space-y-6 rounded-xl border bg-background p-8 text-center">
      <CheckCircle2Icon className="mx-auto size-14 text-brand" />
      <div className="space-y-2">
        <h1 className="text-2xl font-bold">Request Submitted!</h1>
        {valid && (
          <p className="text-muted-foreground">
            Your Request ID is{" "}
            <Link
              href={`/content/requests/${valid}`}
              className="font-mono font-semibold text-foreground hover:underline"
            >
              {valid}
            </Link>
          </p>
        )}
      </div>
      <div className="space-y-3 text-left text-sm leading-relaxed">
        <p>
          Please note that submitting a request does not mean it has been accepted or started. All requests are subject
          to review and approval by the Marketing team.
        </p>
        <p>
          You will receive a separate notification once the content writer confirms your request and sets the due date.
        </p>
        <p>
          You can track the status of your request anytime through <span className="font-bold">Track My Request</span>.
        </p>
      </div>
      <SpamNotice />
      <div className="flex flex-col justify-center gap-3 sm:flex-row">
        <Button asChild size="lg">
          <Link href="/content/my-requests">Track My Request</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/content/requests/new">Submit Another Request</Link>
        </Button>
      </div>
    </div>
  );
}
