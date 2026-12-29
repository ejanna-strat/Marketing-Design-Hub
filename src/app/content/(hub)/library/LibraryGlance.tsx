import { type BarDatum, BarList } from "@/components/charts/BarList";
import { SummaryBox, shareOf } from "@/components/SummaryBox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type ContentItem, itemYear } from "@/lib/content";
import { ExpandableBars } from "./ExpandableBars";

// Library → At a glance (owner, Dec 29): what content is available, for
// everyone who can see the library. Every name and bar opens All content
// filtered to it (e.g. Service = AI).
export function LibraryGlance({ items }: { items: ContentItem[] }) {
  const count = (values: (i: ContentItem) => (string | null)[], key: string, sortByName = false): BarDatum[] => {
    const counts = new Map<string, number>();
    for (const i of items)
      for (const v of new Set(values(i).filter((x): x is string => !!x))) counts.set(v, (counts.get(v) ?? 0) + 1);
    return [...counts.entries()]
      .sort((a, b) => (sortByName ? b[0].localeCompare(a[0]) : b[1] - a[1] || a[0].localeCompare(b[0])))
      .map(([label, value]) => ({ label, value, href: `/content/library?${key}=${encodeURIComponent(label)}` }));
  };
  const services = count((i) => i.services, "service");
  const assets = count((i) => [i.asset_type], "asset");
  const industries = count((i) => [i.industry], "industry");
  const years = count((i) => [itemYear(i) ? String(itemYear(i)) : null], "year", true);
  const open = items.filter((i) => i.publicly_available).length;

  const card = (title: string, description: string, data: BarDatum[]) => (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <BarList data={data} unit="items" total={items.length} emptyText="Nothing tagged yet." />
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryBox title="Content in the library" value={items.length} lines={["Completed and not archived"]} />
        <SummaryBox
          title="Publicly available"
          value={open}
          rate={shareOf(open, items.length)}
          lines={["% of the library"]}
        />
        <SummaryBox title="Asset types" value={assets.length} lines={["Kinds of content we have"]} />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        {card("By service", "One item can count under several services.", services)}
        {card("By asset type", "What kind of content it is.", assets)}
        {/* Top 5 industries, with an arrow for the rest (owner, Dec 29). */}
        <Card>
          <CardHeader>
            <CardTitle>By industry</CardTitle>
            <CardDescription>The industry each item is for.</CardDescription>
          </CardHeader>
          <CardContent>
            <ExpandableBars data={industries} total={items.length} unit="items" shown={5} more="more industries" />
          </CardContent>
        </Card>
        {/* The latest 3 years, with an arrow for the rest (owner, Dec 29). */}
        <Card>
          <CardHeader>
            <CardTitle>By year</CardTitle>
            <CardDescription>When it was published.</CardDescription>
          </CardHeader>
          <CardContent>
            <ExpandableBars data={years} total={items.length} unit="items" more="earlier years" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
