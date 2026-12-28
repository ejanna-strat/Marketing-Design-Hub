"use client";

import { EyeIcon, EyeOffIcon, PlusIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FORM_LISTS, type FormListKey } from "@/lib/content";
import type { FormOption } from "@/lib/content-data";
import { cn } from "@/lib/utils";
import { hideFormOption, reorderFormOptions, saveFormOption, setRevisionLimit } from "@/app/content/actions";
import { DragList } from "./DragList";

type Result = { ok: true } | { ok: false; error: string };
function useRun() {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<Result>, done?: () => void, success = "Saved") =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      done?.();
    });
  return { pending, run };
}

// Hub settings → Request form (owner, Dec 28): the request form's choice
// lists. Campaign, Sub-campaign, Industry and Service are the planner's
// lists (Planner → Settings → Entry form), so they're changed there.
export function FormOptionsEditor({ options }: { options: FormOption[] }) {
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Changes show on the request form straight away. Campaign, Sub-campaign, Industry and Service use the Marketing
        Planner&apos;s lists, edited in Planner → Settings → Entry form. Drag the grip to reorder a list, or sort it
        A–Z. A choice already used on requests is hidden, not deleted, so those requests still read correctly.
      </p>
      {FORM_LISTS.map((l) => (
        <ListCard
          key={l.key}
          listKey={l.key}
          title={l.label}
          hint={l.hint}
          options={options.filter((o) => o.list_key === l.key)}
        />
      ))}
    </div>
  );
}

export function ListCard({
  listKey,
  title,
  hint,
  options,
}: {
  listKey: FormListKey;
  title: string;
  hint: string;
  options: FormOption[];
}) {
  const { pending, run } = useRun();
  const [value, setValue] = useState("");
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{hint}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <DragList
          items={options.map((o) => ({ ...o, name: o.value }))}
          save={reorderFormOptions}
          disabled={pending}
          row={(o) => (
            <div className={cn("flex flex-1 items-center gap-3", !o.active && "opacity-60")}>
              <Input
                defaultValue={o.value}
                maxLength={160}
                className="h-8 flex-1"
                aria-label="Choice"
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== o.value) run(() => saveFormOption({ id: o.id, list_key: listKey, value: v }));
                }}
              />
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => run(() => hideFormOption(o.id, !o.active))}
              >
                {o.active ? <EyeOffIcon /> : <EyeIcon />}
                {o.active ? "Hide" : "Show"}
              </Button>
            </div>
          )}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={value}
            maxLength={160}
            onChange={(e) => setValue(e.target.value)}
            placeholder="New choice"
            className="h-9 max-w-80"
          />
          <Button
            variant="outline"
            disabled={!value.trim() || pending}
            onClick={() =>
              run(
                () => saveFormOption({ list_key: listKey, value }),
                () => setValue(""),
              )
            }
          >
            <PlusIcon />
            Add choice
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// Hub settings → Revision rounds (owner, Dec 28): how many revision rounds a
// request gets, by asset type. The content writer sets the asset type when
// confirming a request (next step), so the request then follows it.
export function RevisionRoundsEditor({
  types,
}: {
  types: { id: string; name: string; active: boolean; revision_limit: number | null }[];
}) {
  const { pending, run } = useRun();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Revision rounds by asset type</CardTitle>
        <CardDescription>
          The number of revision rounds a request gets, depending on its asset type. The content writer picks the asset
          type when confirming the request. Add or rename asset types in the General tab.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="divide-y rounded-lg border">
          {types
            .filter((t) => t.active)
            .map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
                <span className="text-sm font-medium">{t.name}</span>
                <select
                  aria-label={`Revision rounds for ${t.name}`}
                  className="h-8 w-40 rounded-md border bg-transparent px-2 text-sm"
                  value={t.revision_limit ?? ""}
                  disabled={pending}
                  onChange={(e) => run(() => setRevisionLimit(t.id, e.target.value ? Number(e.target.value) : null))}
                >
                  <option value="">No limit</option>
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "round" : "rounds"}
                    </option>
                  ))}
                </select>
              </li>
            ))}
        </ul>
      </CardContent>
    </Card>
  );
}
