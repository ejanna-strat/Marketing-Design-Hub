import { ChevronDownIcon, FilePlus2Icon, LibraryIcon, ListChecksIcon, MessageSquareHeartIcon } from "lucide-react";
import Link from "next/link";
import { FaqAnswer } from "@/components/FaqAnswer";
import { SpamNotice } from "@/components/SpamNotice";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

const actions: { href?: string; title: string; description: string; icon: typeof LibraryIcon }[] = [
  {
    href: "/content/library",
    title: "Content Library",
    description: "Find published marketing content and copy its link.",
    icon: LibraryIcon,
  },
  {
    href: "/content/requests/new",
    title: "New Content Request",
    description: "Tell the content writer what you need.",
    icon: FilePlus2Icon,
  },
  {
    href: "/content/my-requests",
    title: "Track My Request",
    description: "See the status of the content requests you filed.",
    icon: ListChecksIcon,
  },
  {
    href: "/content/library",
    title: "Share Feedback",
    description:
      "Open completed content in the Library and rate its content, design and (for your requests) the process.",
    icon: MessageSquareHeartIcon,
  },
];

// Content Hub home (owner, Dec 28): like Creative Hub's, a card per thing to
// do and the hub's own FAQs at the bottom.
export default async function ContentHomePage() {
  const user = await requireUser();
  const supabase = await createClient();
  const { data: faqs } = await supabase
    .from("faqs")
    .select("id, question, answer")
    .eq("visible", true)
    .eq("hub", "content")
    .order("position");
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="mx-auto max-w-4xl space-y-10 py-6">
      <div className="space-y-3 text-center">
        <p className="text-xs font-semibold tracking-widest text-brand uppercase">
          {firstName ? `Hi, ${firstName}` : "Stratpoint Marketing"}
        </p>
        <h1 className="font-brand text-3xl font-bold text-brand sm:text-4xl">Content Hub</h1>
        <p className="mx-auto max-w-xl text-muted-foreground">
          One place to find Stratpoint&apos;s marketing content, request new content, and track your requests.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {actions.map(({ href, title, description, icon: Icon }) => {
          const body = (
            <>
              <span
                className={cn(
                  "flex size-11 shrink-0 items-center justify-center rounded-xl",
                  href ? "bg-brand text-white" : "bg-muted text-muted-foreground",
                )}
              >
                <Icon className="size-5" />
              </span>
              <span className="space-y-1">
                <span className="flex items-center gap-2 font-semibold">
                  {title}
                  {!href && <Badge variant="secondary">Coming soon</Badge>}
                </span>
                <span className="block text-sm text-muted-foreground">{description}</span>
              </span>
            </>
          );
          const base = "flex items-start gap-4 rounded-xl border bg-background p-5 text-left";
          return href ? (
            <Link
              key={title}
              href={href}
              className={cn(
                base,
                "transition-colors outline-none hover:border-brand hover:bg-brand-soft/40 focus-visible:ring-3 focus-visible:ring-ring/50",
              )}
            >
              {body}
            </Link>
          ) : (
            <div key={title} aria-disabled className={cn(base, "cursor-not-allowed opacity-60")}>
              {body}
            </div>
          );
        })}
      </div>

      <SpamNotice />

      <section aria-labelledby="faq-heading" className="space-y-4">
        <h2 id="faq-heading" className="text-center text-xl font-bold">
          Frequently Asked Questions
        </h2>
        {faqs && faqs.length > 0 ? (
          <div className="divide-y rounded-xl border bg-background">
            {faqs.map((f) => (
              <details key={f.id} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium outline-none hover:text-brand focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                  {f.question}
                  <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                </summary>
                <div className="px-5 pb-5 text-sm leading-relaxed text-muted-foreground">
                  <FaqAnswer text={f.answer} />
                </div>
              </details>
            ))}
          </div>
        ) : (
          user.isStaff && (
            <p className="text-center text-sm text-muted-foreground">
              No FAQs yet. Add them in{" "}
              <Link href="/content/settings" className="text-brand hover:underline">
                Hub settings
              </Link>
              .
            </p>
          )
        )}
      </section>
    </div>
  );
}
