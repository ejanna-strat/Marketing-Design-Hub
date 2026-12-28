import { HourglassIcon, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const TONES = {
  brand: { box: "border-brand/40 bg-brand-soft", dot: "bg-brand" },
  red: { box: "border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950/40", dot: "bg-red-600" },
  amber: { box: "border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/40", dot: "bg-amber-500" },
} as const;

// "It's your turn" bar that spans the request page under the title, with the
// buttons on the right (Creative Hub, owner Oct 22; shared by every hub,
// owner Dec 29). Put it above the two columns, not inside them.
export function ActionBanner({
  tone = "brand",
  icon: Icon = HourglassIcon,
  title,
  hint,
  children,
}: {
  tone?: keyof typeof TONES;
  icon?: LucideIcon;
  title: React.ReactNode;
  hint?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const t = TONES[tone];
  return (
    <div
      role="region"
      aria-label="Action needed"
      className={cn("flex basis-full flex-wrap items-center justify-between gap-4 rounded-xl border-2 p-4", t.box)}
    >
      <div className="flex items-start gap-3">
        <span className={cn("mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full text-white", t.dot)}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div>
          <p className="font-semibold">{title}</p>
          {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}
