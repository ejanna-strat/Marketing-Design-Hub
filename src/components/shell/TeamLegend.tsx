import { teamDot } from "./team-tab";

// "● Marketing only" beside the top tabs, shown only to Marketing (owner, Dec 28).
export function TeamLegend() {
  return (
    <span
      className="hidden shrink-0 items-center text-xs whitespace-nowrap text-violet-700 lg:inline-flex dark:text-violet-300"
      title="Tabs in violet are visible to the Marketing team only"
    >
      <span className={teamDot} aria-hidden />
      Marketing only
    </span>
  );
}
