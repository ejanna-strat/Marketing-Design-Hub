"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { UnsavedChangesGuard } from "@/components/form/UnsavedChangesGuard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Tier, TierMapping } from "@/lib/tiers";
import { saveTierMapping, saveTiers } from "./actions";

export type TypeOptions = { id: string; name: string; question: string | null; options: string[] };

type TierDraft = Omit<Tier, "first_draft_days" | "final_days" | "revision_rounds" | "wip_points"> & {
  first_draft_days: string;
  final_days: string;
  revision_rounds: string;
  wip_points: string;
};

const toDraft = (t: Tier): TierDraft => ({
  ...t,
  first_draft_days: String(t.first_draft_days),
  final_days: String(t.final_days),
  revision_rounds: String(t.revision_rounds),
  wip_points: String(t.wip_points),
});

const key = (typeId: string, option: string) => `${typeId}|${option}`;

export function TiersManager({
  tiers,
  mapping,
  types,
  canEdit,
}: {
  tiers: Tier[];
  mapping: TierMapping[];
  types: TypeOptions[];
  canEdit: boolean;
}) {
  return (
    <>
      <TiersTable tiers={tiers} canEdit={canEdit} />
      <MappingTable tiers={tiers} mapping={mapping} types={types} canEdit={canEdit} />
    </>
  );
}

function TiersTable({ tiers, canEdit }: { tiers: Tier[]; canEdit: boolean }) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const initial = useMemo(() => tiers.map(toDraft), [tiers]);
  const [rows, setRows] = useState(initial);
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial);

  const set = (id: number, field: keyof TierDraft, value: string) =>
    setRows((all) => all.map((r) => (r.id === id ? { ...r, [field]: value } : r)));

  const save = () =>
    startSaving(async () => {
      const result = await saveTiers(
        rows.map((r) => ({
          id: r.id,
          name: r.name,
          deliverables: r.deliverables,
          first_draft_days: Number(r.first_draft_days),
          final_days: Number(r.final_days),
          revision_rounds: Number(r.revision_rounds),
          wip_points: Number(r.wip_points),
        })),
      );
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Tiers saved");
      router.refresh();
    });

  const num = (r: TierDraft, field: "first_draft_days" | "final_days" | "wip_points", label: string) => (
    <Input
      type="number"
      inputMode="numeric"
      min={1}
      max={field === "wip_points" ? 10 : 60}
      aria-label={`${label}, Tier ${r.id}`}
      className="w-20"
      value={r[field]}
      disabled={!canEdit}
      onChange={(e) => set(r.id, field, e.target.value)}
    />
  );

  return (
    <Card>
      <UnsavedChangesGuard
        active={dirty && !saving}
        onSave={save}
        description="You've changed the tiers but haven't saved them yet."
      />
      <CardHeader>
        <CardTitle>Tiers</CardTitle>
        <CardDescription>
          Turnaround in working days (Monday to Friday, not counting the holidays greyed out in Marketing Planner).
          Revision rounds are the rounds after the 1st draft; V4 is the last review round. WIP points count toward a
          designer&apos;s workload.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <table className="zebra w-full text-sm">
            <thead>
              <tr className="border-b text-left text-muted-foreground">
                <th className="px-2 py-2 font-medium">Tier</th>
                <th className="px-2 py-2 font-medium">Name and typical deliverables</th>
                <th className="px-2 py-2 font-medium whitespace-nowrap">1st draft (days)</th>
                <th className="px-2 py-2 font-medium whitespace-nowrap">Final delivery (days)</th>
                <th className="px-2 py-2 font-medium whitespace-nowrap">Revision rounds</th>
                <th className="px-2 py-2 font-medium whitespace-nowrap">WIP points</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b align-top last:border-0">
                  <td className="px-2 py-2 font-medium whitespace-nowrap">Tier {r.id}</td>
                  <td className="min-w-64 space-y-2 px-2 py-2">
                    <Input
                      aria-label={`Name, Tier ${r.id}`}
                      value={r.name}
                      disabled={!canEdit}
                      onChange={(e) => set(r.id, "name", e.target.value)}
                    />
                    <Textarea
                      aria-label={`Typical deliverables, Tier ${r.id}`}
                      rows={2}
                      value={r.deliverables}
                      disabled={!canEdit}
                      onChange={(e) => set(r.id, "deliverables", e.target.value)}
                    />
                  </td>
                  <td className="px-2 py-2">{num(r, "first_draft_days", "First draft days")}</td>
                  <td className="px-2 py-2">{num(r, "final_days", "Final delivery days")}</td>
                  <td className="px-2 py-2">
                    <Select
                      value={r.revision_rounds}
                      disabled={!canEdit}
                      onValueChange={(v) => set(r.id, "revision_rounds", v)}
                    >
                      <SelectTrigger className="w-20" aria-label={`Revision rounds, Tier ${r.id}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent position="popper">
                        {["0", "1", "2", "3"].map((n) => (
                          <SelectItem key={n} value={n}>
                            {n}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </td>
                  <td className="px-2 py-2">{num(r, "wip_points", "WIP points")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {canEdit ? (
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={!dirty || saving} onClick={() => setRows(initial)}>
              Undo changes
            </Button>
            <Button disabled={!dirty || saving} onClick={save}>
              {saving ? "Saving…" : "Save tiers"}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Designers, Lead Designers and Super Admins can edit the tiers.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function MappingTable({
  tiers,
  mapping,
  types,
  canEdit,
}: {
  tiers: Tier[];
  mapping: TierMapping[];
  types: TypeOptions[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const initial = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of mapping) map[key(m.request_type_id, m.option)] = String(m.tier);
    return map;
  }, [mapping]);
  const [values, setValues] = useState(initial);
  const changed = Object.keys(values).filter((k) => values[k] !== initial[k]);

  const save = () =>
    startSaving(async () => {
      const result = await saveTierMapping(
        changed.map((k) => {
          const [typeId, ...rest] = k.split("|");
          return { request_type_id: typeId!, option: rest.join("|"), tier: Number(values[k]) };
        }),
      );
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Tier mapping saved");
      router.refresh();
    });

  const tierSelect = (typeId: string, option: string, label: string) => {
    const k = key(typeId, option);
    return (
      <Select
        value={values[k] ?? ""}
        disabled={!canEdit}
        onValueChange={(v) => setValues((all) => ({ ...all, [k]: v }))}
      >
        <SelectTrigger className="w-full sm:w-64" aria-label={`Tier for ${label}`}>
          <SelectValue placeholder="Choose a tier" />
        </SelectTrigger>
        <SelectContent position="popper">
          {tiers.map((t) => (
            <SelectItem key={t.id} value={String(t.id)}>
              Tier {t.id}: {t.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  };

  return (
    <Card>
      <UnsavedChangesGuard
        active={changed.length > 0 && !saving}
        onSave={save}
        description="You've changed the tier mapping but haven't saved it yet."
      />
      <CardHeader>
        <CardTitle>Tier mapping</CardTitle>
        <CardDescription>
          The tier for each Output Needed answer. &ldquo;Other or not listed&rdquo; is used when the requester types
          their own answer. The team can still change a request&apos;s tier when accepting it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {types.map((t) => (
          <section key={t.id} className="space-y-2">
            <h2 className="font-medium">
              {t.name}
              {t.question && <span className="font-normal text-muted-foreground"> · {t.question}</span>}
            </h2>
            <div className="divide-y rounded-lg border">
              {[...t.options, ""].map((option) => {
                const label = option || (t.options.length ? "Other or not listed" : "Any material");
                return (
                  <div
                    key={option}
                    className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <span className={option ? "text-sm" : "text-sm text-muted-foreground italic"}>{label}</span>
                    {tierSelect(t.id, option, `${t.name}, ${label}`)}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
        {canEdit && (
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={!changed.length || saving} onClick={() => setValues(initial)}>
              Undo changes
            </Button>
            <Button disabled={!changed.length || saving} onClick={save}>
              {saving ? "Saving…" : `Save tier mapping${changed.length ? ` (${changed.length})` : ""}`}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
