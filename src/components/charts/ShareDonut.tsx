"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import type { Share } from "./palette";

// Donut showing each category's share; the table beside it is the legend.
// total: the number in the middle and the base of the hover %, when it isn't
// the sum of the slices (a question with several answers per entry).
export function ShareDonut({
  data,
  unit = "requests",
  total: given,
}: {
  data: (Share & { color: string })[];
  unit?: string;
  total?: number;
}) {
  const total = given ?? data.reduce((n, d) => n + d.value, 0);
  return (
    <div className="relative mx-auto size-44 shrink-0" aria-hidden>
      {/* The total sits under the chart so the hover pop-up covers it, not the other way round. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold">{total}</span>
        <span className="text-xs text-muted-foreground">{unit}</span>
      </div>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="label"
            innerRadius="62%"
            // A little inside the box so the edge isn't clipped.
            outerRadius="94%"
            paddingAngle={data.length > 1 ? 2 : 0}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((d) => (
              <Cell key={d.label} fill={d.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(v, name) => [`${v} ${unit} (${Math.round((Number(v) / total) * 100)}%)`, name]}
            contentStyle={{
              borderRadius: 8,
              borderColor: "var(--border)",
              backgroundColor: "var(--popover)",
              color: "var(--popover-foreground)",
              fontSize: 13,
              whiteSpace: "nowrap",
            }}
            wrapperStyle={{ zIndex: 10 }}
            allowEscapeViewBox={{ x: true, y: true }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
