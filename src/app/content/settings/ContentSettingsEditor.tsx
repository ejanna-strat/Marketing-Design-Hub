"use client";

import { PlusIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ContentSettings } from "@/lib/content-data";
import { cn } from "@/lib/utils";
import { deleteAssetType, importLibrary, type ImportSummary, saveAssetType, saveContentSettings } from "../actions";

type Result = { ok: true } | { ok: false; error: string };

export function ContentSettingsEditor({
  settings,
  types,
  itemCount,
}: {
  settings: ContentSettings;
  types: { id: string; name: string; active: boolean }[];
  itemCount: number;
}) {
  const [pending, startTransition] = useTransition();
  const run = (action: () => Promise<Result>, done?: () => void, success?: string) =>
    startTransition(async () => {
      const result = await action();
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      if (success) toast.success(success);
      done?.();
    });
  const [newType, setNewType] = useState("");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold">Hub settings</h1>

      <Card>
        <CardHeader>
          <CardTitle>Requests and visibility</CardTitle>
          <CardDescription>Changes save straight away.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="revision-limit">Revision rounds per request</Label>
            <select
              id="revision-limit"
              className="h-9 w-56 rounded-md border bg-transparent px-3 text-sm"
              value={settings.revision_limit ?? ""}
              disabled={pending}
              onChange={(e) =>
                run(
                  () =>
                    saveContentSettings({
                      revision_limit: e.target.value ? Number(e.target.value) : null,
                      show_hidden_to_all: settings.show_hidden_to_all,
                    }),
                  undefined,
                  "Saved",
                )
              }
            >
              <option value="">No limit</option>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n} {n === 1 ? "round" : "rounds"}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">Used once the request workflow is built.</p>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={settings.show_hidden_to_all}
              disabled={pending}
              onCheckedChange={(c) =>
                run(
                  () =>
                    saveContentSettings({ revision_limit: settings.revision_limit, show_hidden_to_all: c === true }),
                  undefined,
                  "Saved",
                )
              }
            />
            <span>
              Show hidden items to people outside Marketing
              <span className="block text-xs text-muted-foreground">
                Off: hidden items are seen by Marketing only. On: everyone sees them, with the note &ldquo;Not publicly
                available, but can be shared externally.&rdquo;
              </span>
            </span>
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Asset types</CardTitle>
          <CardDescription>
            The choices for Asset type. Renaming one updates the items that use it; a type in use is hidden instead of
            deleted.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="divide-y rounded-lg border">
            {types.map((t) => (
              <li key={t.id} className={cn("flex flex-wrap items-center gap-3 px-3 py-2", !t.active && "opacity-60")}>
                <Input
                  defaultValue={t.name}
                  maxLength={60}
                  className="h-8 max-w-72"
                  aria-label="Asset type name"
                  onBlur={(e) => {
                    const name = e.target.value.trim();
                    if (name && name !== t.name) run(() => saveAssetType({ id: t.id, name }), undefined, "Saved");
                  }}
                />
                {!t.active && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => run(() => saveAssetType({ id: t.id, name: t.name, active: true }))}
                  >
                    Show again
                  </Button>
                )}
                {t.active && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="ml-auto text-destructive"
                    disabled={pending}
                    onClick={() => run(() => deleteAssetType(t.id))}
                  >
                    <Trash2Icon />
                    Remove
                  </Button>
                )}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={newType}
              maxLength={60}
              onChange={(e) => setNewType(e.target.value)}
              placeholder="New asset type"
              className="h-9 max-w-72"
            />
            <Button
              variant="outline"
              disabled={!newType.trim() || pending}
              onClick={() =>
                run(
                  () => saveAssetType({ name: newType }),
                  () => setNewType(""),
                )
              }
            >
              <PlusIcon />
              Add asset type
            </Button>
          </div>
        </CardContent>
      </Card>

      <ImportCard itemCount={itemCount} />
    </div>
  );
}

// Import the content sheet as a CSV (owner, Dec 28): check first, then import.
// Rows already imported are skipped, so it's safe to run again.
function ImportCard({ itemCount }: { itemCount: number }) {
  const [pending, startTransition] = useTransition();
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [done, setDone] = useState(false);

  const check = (text: string, run: boolean) =>
    startTransition(async () => {
      const result = await importLibrary(text, run);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSummary(result.summary);
      if (run) {
        setDone(true);
        toast.success(`Imported ${result.summary.newRows} items`);
      }
    });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Import from the content sheet</CardTitle>
        <CardDescription>
          Upload the content sheet saved as CSV (File → Download → Comma-separated values). The hub checks it first and
          shows what it found; nothing is added until you click Import. The library has {itemCount}{" "}
          {itemCount === 1 ? "item" : "items"} now.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
          <UploadIcon className="size-4" />
          {fileName || "Choose a CSV file"}
          <input
            type="file"
            accept=".csv,text/csv"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const text = await file.text();
              setFileName(file.name);
              setCsv(text);
              setDone(false);
              check(text, false);
            }}
          />
        </label>
        {pending && <p className="text-sm text-muted-foreground">Working…</p>}
        {summary && (
          <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm">
            <p>
              <strong>{summary.total}</strong> rows found · <strong>{summary.newRows}</strong>{" "}
              {done ? "imported" : "new"}
              {summary.alreadyIn > 0 && ` · ${summary.alreadyIn} already in the library (skipped)`}
            </p>
            <p className="text-muted-foreground">
              Of the new ones: {summary.publiclyAvailable} publicly available, {summary.hidden} hidden.
            </p>
            {summary.skipped.length > 0 && (
              <details>
                <summary className="cursor-pointer">{summary.skipped.length} rows left out</summary>
                <ul className="mt-1 list-disc pl-5 text-muted-foreground">
                  {summary.skipped.map((s) => (
                    <li key={s.line}>
                      Line {s.line}: {s.reason}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {summary.unmappedProjects.length > 0 && (
              <p className="text-muted-foreground">
                Project values with no matching tag (kept in Notes): {summary.unmappedProjects.join(", ")}
              </p>
            )}
            {!done && summary.newRows > 0 && csv && (
              <Button disabled={pending} onClick={() => check(csv, true)}>
                Import {summary.newRows} items
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
