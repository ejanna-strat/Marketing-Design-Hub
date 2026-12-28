"use client";

import { format, parseISO } from "date-fns";
import { PencilIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { useLeaveGuard } from "@/components/form/UnsavedChangesGuard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ABM_CHANNELS, abmChannelLabel, type AbmRecord } from "@/lib/content";
import { type AbmInput, deleteAbm, saveAbm } from "@/app/content/actions";

// Account-Based Marketing (owner, Dec 28): each record is one use of this
// content for one account, with one or more stakeholders. Grouped by account.
// Marketing and Sales only; Sales edit their own records.
export function AbmSection({
  itemId,
  records,
  accounts,
  me,
  isStaff,
}: {
  itemId: string;
  records: AbmRecord[];
  accounts: string[];
  me: string;
  isStaff: boolean;
}) {
  const [editing, setEditing] = useState<AbmRecord | "new" | null>(null);
  const [pending, startTransition] = useTransition();
  const groups = new Map<string, AbmRecord[]>();
  for (const r of records) groups.set(r.account, [...(groups.get(r.account) ?? []), r]);
  const people = (list: AbmRecord[]) =>
    new Set(list.flatMap((r) => r.stakeholders.map((s) => s.role.toLowerCase()).filter(Boolean))).size;

  return (
    <section className="space-y-3 rounded-xl border p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Account-Based Marketing</h2>
          <p className="text-sm text-muted-foreground">
            {records.length
              ? `Used for ${groups.size} ${groups.size === 1 ? "account" : "accounts"}, ${records.length} ${records.length === 1 ? "time" : "times"}. Visible to Marketing and Sales only.`
              : "Where this content was used and who it was sent to. Visible to Marketing and Sales only."}
          </p>
        </div>
        <Button variant="outline" onClick={() => setEditing("new")}>
          <PlusIcon />
          Add record
        </Button>
      </div>
      {records.length === 0 && (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
          No records yet.
        </p>
      )}
      {[...groups].map(([account, list]) => (
        <div key={account} className="rounded-lg border">
          <div className="flex flex-wrap items-baseline gap-2 border-b bg-muted/40 px-3 py-2">
            <span className="font-medium">{account}</span>
            <span className="text-xs text-muted-foreground">
              {list.length} {list.length === 1 ? "use" : "uses"} · {people(list)}{" "}
              {people(list) === 1 ? "stakeholder role" : "stakeholder roles"}
            </span>
          </div>
          <ul className="divide-y">
            {list.map((r) => {
              const mine = isStaff || r.created_by === me;
              return (
                <li key={r.id} className="flex flex-wrap items-start gap-3 px-3 py-2.5 text-sm">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span>{r.used_on ? format(parseISO(r.used_on), "MMM d, yyyy") : "Date not set"}</span>
                      <span>{r.channels.map(abmChannelLabel).join(", ")}</span>
                      {r.sent_by && <span>Sent by {r.sent_by}</span>}
                    </p>
                    {r.stakeholders.some((s) => s.role) && (
                      <p>
                        <span className="text-muted-foreground">Stakeholder roles: </span>
                        {r.stakeholders
                          .map((s) => s.role)
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    )}
                    {r.notes && <p className="whitespace-pre-line text-muted-foreground">{r.notes}</p>}
                  </div>
                  {mine && (
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        aria-label="Edit record"
                        onClick={() => setEditing(r)}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8 text-destructive"
                        aria-label="Delete record"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            if (!window.confirm("Delete this record?")) return;
                            const result = await deleteAbm(r.id);
                            if (!result.ok) toast.error(result.error);
                          })
                        }
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {editing && (
        <AbmDialog
          key={editing === "new" ? "new" : editing.id}
          itemId={itemId}
          record={editing === "new" ? null : editing}
          accounts={accounts}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}

function AbmDialog({
  itemId,
  record,
  accounts,
  onClose,
}: {
  itemId: string;
  record: AbmRecord | null;
  accounts: string[];
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const start = (): AbmInput => ({
    id: record?.id,
    item_id: itemId,
    account: record?.account ?? "",
    stakeholders: record?.stakeholders.some((s) => s.role)
      ? record.stakeholders.filter((s) => s.role).map((s) => ({ role: s.role }))
      : [{ role: "" }],
    channels: record?.channels ?? [],
    used_on: record?.used_on ?? "",
    sent_by: record?.sent_by ?? "",
    notes: record?.notes ?? "",
  });
  const [initial] = useState(() => JSON.stringify(start()));
  const [v, setV] = useState<AbmInput>(start);
  const dirty = JSON.stringify(v) !== initial;
  const { tryClose, guard } = useLeaveGuard({ dirty, onClose, onSave: () => formRef.current?.requestSubmit() });
  const setRole = (i: number, role: string) =>
    setV((x) => ({ ...x, stakeholders: x.stakeholders.map((s, j) => (j === i ? { role } : s)) }));
  // The Account list comes from Hub settings; a record's older account stays pickable.
  const accountChoices = v.account && !accounts.includes(v.account) ? [v.account, ...accounts] : accounts;

  return (
    <Dialog open onOpenChange={(o) => !o && tryClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{record ? "Edit record" : "Add record"}</DialogTitle>
          <DialogDescription>One record per account. For another account, add another record.</DialogDescription>
        </DialogHeader>
        <form
          ref={formRef}
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const result = await saveAbm(v);
              if (!result.ok) {
                toast.error(result.error);
                return;
              }
              toast.success("Saved");
              onClose();
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="abm-account">Account</Label>
            <select
              id="abm-account"
              autoFocus
              className="h-9 w-full rounded-md border bg-transparent px-3 text-sm"
              value={v.account}
              onChange={(e) => setV({ ...v, account: e.target.value })}
            >
              <option value="" disabled>
                {accounts.length ? "Choose the account" : "No accounts yet (Hub settings → Account-Based Marketing)"}
              </option>
              {accountChoices.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Stakeholder role(s)</legend>
            {v.stakeholders.map((s, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  value={s.role}
                  maxLength={120}
                  onChange={(e) => setRole(i, e.target.value)}
                  placeholder="Role, e.g. CTO"
                  aria-label={`Stakeholder ${i + 1} role`}
                />
                {v.stakeholders.length > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove stakeholder"
                    onClick={() => setV({ ...v, stakeholders: v.stakeholders.filter((_, j) => j !== i) })}
                  >
                    <XIcon />
                  </Button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setV({ ...v, stakeholders: [...v.stakeholders, { role: "" }] })}
            >
              <PlusIcon />
              Add role
            </Button>
          </fieldset>
          {/* Several places on the same date (owner, Dec 29). */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Where it was used</legend>
            <p className="text-xs text-muted-foreground">Tick all that apply on the same date.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {ABM_CHANNELS.map((c) => (
                <label key={c.value} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={v.channels.includes(c.value)}
                    onCheckedChange={(on) =>
                      setV({
                        ...v,
                        channels: on ? [...v.channels, c.value] : v.channels.filter((x) => x !== c.value),
                      })
                    }
                  />
                  {c.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="abm-date">Date sent or used</Label>
              <Input
                id="abm-date"
                type="date"
                value={v.used_on}
                onChange={(e) => setV({ ...v, used_on: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="abm-sender">Sent by</Label>
            <Input
              id="abm-sender"
              value={v.sent_by}
              maxLength={120}
              onChange={(e) => setV({ ...v, sent_by: e.target.value })}
              placeholder="Name of the sender"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="abm-notes">Notes (optional)</Label>
            <Textarea
              id="abm-notes"
              rows={3}
              maxLength={2000}
              value={v.notes}
              onChange={(e) => setV({ ...v, notes: e.target.value })}
              placeholder="A follow-up or the response"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={tryClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !dirty || !v.account.trim() || !v.channels.length}>
              Save
            </Button>
          </DialogFooter>
        </form>
        {guard}
      </DialogContent>
    </Dialog>
  );
}
