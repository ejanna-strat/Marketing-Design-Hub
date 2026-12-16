"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { setSubscription } from "../actions";

// Who gets the planner's reminder emails (owner, Dec 16). Built on a general
// "subscriptions" list, so other reminders can get their own column later.
export function RemindersEditor({
  team,
  subscribed,
}: {
  team: { id: string; name: string; email: string }[];
  subscribed: string[];
}) {
  const router = useRouter();
  const [on, setOn] = useState(new Set(subscribed));
  const [, startTransition] = useTransition();

  function toggle(id: string, value: boolean) {
    setOn((s) => {
      const next = new Set(s);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });
    startTransition(async () => {
      const result = await setSubscription(id, "planner_reminders", value);
      if (!result.ok) {
        toast.error(result.error);
        setOn(new Set(subscribed));
        return;
      }
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Email reminders</CardTitle>
        <CardDescription>
          Every weekday at 8AM, ticked people get one email listing posts going out in the next 3 days that are still
          Planned (not yet scheduled) or still Placeholders. It repeats daily until each post is scheduled, published,
          moved to a later date or deleted.
        </CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="zebra w-full text-sm">
          <thead>
            <tr className="border-b text-left text-muted-foreground">
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Email</th>
              <th className="px-3 py-2 text-center font-medium">Planner reminders</th>
            </tr>
          </thead>
          <tbody>
            {team.map((p) => (
              <tr key={p.id} className="border-b last:border-0">
                <td className="px-3 py-2">{p.name}</td>
                <td className="px-3 py-2 text-muted-foreground">{p.email}</td>
                <td className="px-3 py-2 text-center">
                  <Checkbox
                    checked={on.has(p.id)}
                    onCheckedChange={(c) => toggle(p.id, c === true)}
                    aria-label={`Planner reminders for ${p.name}`}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
