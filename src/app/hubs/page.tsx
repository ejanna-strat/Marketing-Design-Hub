import { ArrowRightIcon, CalendarDaysIcon, ConstructionIcon, PaletteIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { AnnouncementBanner } from "@/components/announcements/AnnouncementBanner";
import { AnnouncementsPanel } from "@/components/announcements/AnnouncementsPanel";
import { SuiteHeader } from "@/components/shell/SuiteHeader";
import { Button } from "@/components/ui/button";
import { theme } from "@/config/theme";
import { ANNOUNCEMENT_COLUMNS, byPriority, MAX_IN_BANNER, toAnnouncement } from "@/lib/announcements";
import { requireUser } from "@/lib/auth";
import { todayInManila } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";

// The Marketing Support Hub's front door (owner, Nov 13): everyone lands here
// after signing in and picks a hub. Creative Hub is the design-request app;
// a generic "Coming soon" card stands in for the next hub. Old links and email buttons still open
// their page directly. Announcements (owner, Nov 20) show here only, so they
// don't get in the way of work screens.

export default async function HubsPage() {
  const user = await requireUser();
  const firstName = user.fullName.split(" ")[0];

  // Live announcements, highest priority first, then newest. The banner takes up to 3.
  const today = todayInManila();
  const supabase = await createClient();
  const { data } = await supabase
    .from("announcements")
    .select(ANNOUNCEMENT_COLUMNS)
    .lte("starts_on", today)
    .or(`ends_on.is.null,ends_on.gte.${today}`)
    .order("starts_on", { ascending: false })
    .order("created_at", { ascending: false });
  const announcements = (data ?? []).map(toAnnouncement).sort(byPriority);
  const banner = announcements.filter((a) => a.inBanner).slice(0, MAX_IN_BANNER);

  return (
    <div className="min-h-screen bg-brand-soft/40">
      <SuiteHeader user={user}>
        {(announcements.length > 0 || user.canPostAnnouncements) && (
          <AnnouncementsPanel items={announcements} canPost={user.canPostAnnouncements} today={today} />
        )}
        {user.canOpenSettings && (
          <Button asChild variant="ghost" size="icon" aria-label="Settings" title="Settings">
            <Link href="/settings">
              <SettingsIcon />
            </Link>
          </Button>
        )}
      </SuiteHeader>
      {banner.length > 0 && <AnnouncementBanner items={banner} />}

      <main className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6">
        <div className="space-y-2 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand">
            {firstName ? `Hi, ${firstName}` : "Stratpoint Marketing"}
          </p>
          <h1 className="font-brand text-3xl font-bold text-brand">Where would you like to go?</h1>
          <p className="text-muted-foreground">Pick a space to get started.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Link
            href="/"
            className="group flex flex-col gap-3 rounded-xl border bg-background p-6 shadow-sm transition hover:border-brand hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand"
          >
            <span className="flex size-11 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <PaletteIcon className="size-6" aria-hidden />
            </span>
            <span className="font-brand text-xl font-bold text-brand">{theme.appName}</span>
            <span className="flex-1 text-sm text-muted-foreground">
              Design requests: decks, social media, event materials and more. File a request and track it to delivery.
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-brand">
              Open {theme.appName}
              <ArrowRightIcon className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
            </span>
          </Link>

          {/* Marketing Planner (was Social Media Planner; renamed by the owner Dec 17): Marketing team only. */}
          {user.isStaff && (
            <Link
              href="/planner"
              className="group flex flex-col gap-3 rounded-xl border bg-background p-6 shadow-sm transition hover:border-brand hover:shadow-md focus-visible:outline-2 focus-visible:outline-brand"
            >
              <span className="flex size-11 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <CalendarDaysIcon className="size-6" aria-hidden />
              </span>
              <span className="flex items-center gap-2">
                <span className="font-brand text-xl font-bold text-brand">Marketing Planner</span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground uppercase">
                  Team only
                </span>
              </span>
              <span className="flex-1 text-sm text-muted-foreground">
                Plan the team&apos;s social media posts, announcements and emails, events and holidays by month or week,
                keep ideas in one place and follow each entry&apos;s design request.
              </span>
              <span className="inline-flex items-center gap-1 text-sm font-medium text-brand">
                Open the planner
                <ArrowRightIcon className="size-4 transition group-hover:translate-x-0.5" aria-hidden />
              </span>
            </Link>
          )}

          {/* The "Coming soon" card stays for everyone (owner, Dec 16): it's
              for the next hub (Content Hub). */}
          <>
            {/* A generic placeholder for the next hub (owner, Nov 14): no name,
                so nothing is announced before it's ready. */}
            <div
              aria-disabled="true"
              className="relative flex flex-col gap-3 overflow-hidden rounded-xl border border-dashed border-amber-300 bg-amber-50 p-6 pt-8 text-amber-950/70 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100/70"
            >
              <span
                aria-hidden
                className="absolute inset-x-0 top-0 h-2 bg-[repeating-linear-gradient(135deg,#fbbf24_0_12px,#1f2937_12px_24px)] opacity-80"
              />
              {/* The construction icon sits in the tag, not as a hub icon, so it
                  doesn't hint at what the new hub is (owner, Nov 14). */}
              <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-amber-200/70 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                <ConstructionIcon className="size-3.5" aria-hidden />
                Coming soon
              </span>
              <span className="font-brand text-xl font-bold text-amber-950/80 dark:text-amber-50/90">
                Something new is on the way
              </span>
              <span className="flex-1 text-sm">
                We&apos;re building more ways for the Marketing team to support you. Stay tuned!
              </span>
            </div>
          </>
        </div>
      </main>
    </div>
  );
}
