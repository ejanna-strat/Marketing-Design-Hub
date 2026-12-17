"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PLANNER_TOPICS, type PlannerTopic } from "@/lib/planner-notifications";
import { setSubscription } from "../actions";

// Every email the planner sends and who gets it (owner, Dec 17): one card per
// notification with what it's about and how often, and a tick per person.
export function NotificationsEditor({
  team,
  subscribed,
}: {
  team: { id: string; name: string; email: string }[];
  // "topic:userId" for each tick.
  subscribed: string[];
}) {
  const [on, setOn] = useState(new Set(subscribed));
  const [, startTransition] = useTransition();

  function toggle(topic: PlannerTopic, id: string, value: boolean) {
    const key = `${topic}:${id}`;
    const flip = (add: boolean) =>
      setOn((s) => {
        const next = new Set(s);
        if (add) next.add(key);
        else next.delete(key);
        return next;
      });
    flip(value);
    startTransition(async () => {
      const result = await setSubscription(id, topic, value);
      if (!result.ok) {
        toast.error(result.error);
        flip(!value);
      }
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Every email the Marketing Planner sends. Tick who gets each one. All of them go out at 8AM on weekdays only;
        nothing is sent on Saturdays or Sundays.
      </p>
      {PLANNER_TOPICS.map((t) => (
        <Card key={t.topic}>
          <CardHeader>
            <CardTitle>{t.name}</CardTitle>
            <CardDescription className="space-y-1">
              <span className="block">{t.what}</span>
              <span className="block">
                <span className="font-medium text-foreground">How often:</span> {t.often}
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="zebra w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="px-3 py-2 font-medium">Name</th>
                  <th className="px-3 py-2 font-medium">Email</th>
                  <th className="px-3 py-2 text-center font-medium">Gets it</th>
                </tr>
              </thead>
              <tbody>
                {team.map((p) => (
                  <tr key={p.id} className="border-b last:border-0">
                    <td className="px-3 py-2">{p.name}</td>
                    <td className="px-3 py-2 text-muted-foreground">{p.email}</td>
                    <td className="px-3 py-2 text-center">
                      <Checkbox
                        checked={on.has(`${t.topic}:${p.id}`)}
                        onCheckedChange={(c) => toggle(t.topic, p.id, c === true)}
                        aria-label={`${t.name} for ${p.name}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
