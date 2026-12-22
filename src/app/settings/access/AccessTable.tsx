"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { ACCESS_AREAS, ACCESS_LABELS, type AccessArea } from "@/lib/access";
import { setAccess } from "./actions";

// id: their account, or null if they haven't signed in yet (ticking needs one).
export type AccessRow = {
  id: string | null;
  name: string;
  email: string;
  roles: string[];
  isSuperAdmin: boolean;
  areas: AccessArea[];
};

export function AccessTable({ rows, canEdit, myId }: { rows: AccessRow[]; canEdit: boolean; myId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  function toggle(row: AccessRow, area: AccessArea, on: boolean) {
    if (!row.id) return;
    const userId = row.id;
    setBusy(`${userId}:${area}`);
    startTransition(async () => {
      const result = await setAccess({ userId, area, on });
      setBusy(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const what = ACCESS_LABELS[area].label;
      toast.success(on ? `${row.name} can now edit ${what}` : `${row.name} can no longer edit ${what}`);
      router.refresh();
    });
  }

  return (
    <div className="overflow-x-auto rounded-xl border bg-background">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b bg-muted/40 text-left">
            <th className="px-4 py-3 font-medium">Person</th>
            {ACCESS_AREAS.map((a) => (
              <th key={a} className="px-3 py-3 text-center font-medium">
                <span className="block">{ACCESS_LABELS[a].label}</span>
                <span className="block text-xs font-normal text-muted-foreground">{ACCESS_LABELS[a].help}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.length === 0 && (
            <tr>
              <td colSpan={ACCESS_AREAS.length + 1} className="p-8 text-center text-muted-foreground">
                No one on the Marketing team yet. Add people in Members first.
              </td>
            </tr>
          )}
          {rows.map((row) => (
            <tr key={row.email}>
              <td className="px-4 py-3 align-top">
                <span className="font-medium">
                  {row.name}
                  {row.id === myId && <span className="text-muted-foreground"> (you)</span>}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {row.roles.join(", ")}
                  {row.isSuperAdmin
                    ? " · always has access"
                    : !row.id
                      ? " · can be ticked after they sign in for the first time"
                      : ""}
                </span>
              </td>
              {ACCESS_AREAS.map((a) => {
                const checked = row.isSuperAdmin || row.areas.includes(a);
                return (
                  <td key={a} className="px-3 py-3 text-center align-middle">
                    <Checkbox
                      aria-label={`${row.name}: ${ACCESS_LABELS[a].label}`}
                      checked={checked}
                      disabled={!canEdit || row.isSuperAdmin || !row.id || (pending && busy === `${row.id}:${a}`)}
                      onCheckedChange={(on) => toggle(row, a, on === true)}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
