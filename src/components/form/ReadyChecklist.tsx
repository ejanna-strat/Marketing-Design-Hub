import { ChevronDownIcon, ClipboardCheckIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// The Creative Brief's Definition of Ready (owner, Dec 14), as a reminder
// beside the New Design Request form. Nothing to tick: the required fields
// are the check, and requests that aren't ready may be returned.
const ITEMS = [
  "Copy and content are final and approved (no pending edits)",
  "All source assets (logos, images, data, files) are linked and accessible",
  "Specifications are documented (dimensions, platform, print or vendor specs)",
  "The Final Approver is named and aware of the request",
  "Your deadlines allow for the tier turnaround (see Timeline)",
  "For decks: outline and messaging are complete and signed off",
  "For videos: script and storyboard are complete and signed off",
  "For physical items: vendor mechanical specs are attached",
  "All links are shared with access for the Marketing Brand Team",
];

export function ReadyChecklist({ open, className }: { open?: boolean; className?: string }) {
  return (
    <details open={open} className={cn("group rounded-xl border bg-background text-sm", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 font-medium [&::-webkit-details-marker]:hidden">
        <ClipboardCheckIcon className="size-4 shrink-0 text-brand" aria-hidden />
        <span className="flex-1">Before you submit</span>
        <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-3 border-t px-4 pt-3 pb-4 leading-relaxed">
        <p className="text-muted-foreground">
          Your request enters the design queue only when it&apos;s ready. Please check that:
        </p>
        <ul className="space-y-2">
          {ITEMS.map((item) => (
            <li key={item} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
              <span>{item}</span>
            </li>
          ))}
        </ul>
        <p className="text-muted-foreground">
          Tick <span className="font-medium text-foreground">Not applicable</span> for anything that doesn&apos;t apply.
          Requests that aren&apos;t ready may be returned to you.
        </p>
      </div>
    </details>
  );
}
