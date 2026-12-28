"use client";

import { ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { MenuTip } from "./MenuTip";

export type HubMenuChild = { label: string; value: string; count?: number };

// A left-menu item with a dropdown of views (owner, Dec 29; Creative Hub's
// Design Pipeline dropdown, for any hub): each child opens `href?param=value`.
export function HubMenuGroup({
  title,
  icon,
  href,
  param,
  count,
  plainCount = false,
  items,
}: {
  title: string;
  icon: React.ReactNode;
  href: string;
  param: string;
  count?: number;
  // A plain "(n)" instead of the red attention count (owner, Dec 29: In progress).
  plainCount?: boolean;
  items: HubMenuChild[];
}) {
  const pathname = usePathname();
  const current = useSearchParams().get(param) ?? "";
  const onPage = pathname === href;
  const [open, setOpen] = useState(onPage);
  return (
    <div>
      <div
        className={cn(
          "flex items-center rounded-lg text-sm",
          onPage
            ? "bg-brand-soft font-medium text-brand"
            : "text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Link
          href={href}
          className="group/item relative flex flex-1 items-center gap-2.5 px-3 py-2 group-data-[collapsed=true]/side:justify-center group-data-[collapsed=true]/side:px-0"
        >
          {icon}
          <span className="flex-1 group-data-[collapsed=true]/side:sr-only">{title}</span>
          {plainCount && count !== undefined && (
            <span className="text-xs group-data-[collapsed=true]/side:sr-only">({count})</span>
          )}
          {!plainCount && !!count && (
            <span className="rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums group-data-[collapsed=true]/side:sr-only">
              {count}
            </span>
          )}
          <MenuTip>{title}</MenuTip>
        </Link>
        <button
          type="button"
          aria-label={open ? `Hide ${title} views` : `Show ${title} views`}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="rounded-md p-2 hover:bg-muted group-data-[collapsed=true]/side:hidden"
        >
          <ChevronDownIcon className={cn("size-4 transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open && (
        <ul className="mt-1 ml-5 space-y-0.5 border-l pl-2 group-data-[collapsed=true]/side:hidden">
          {items.map((t) => {
            const active = onPage && current === t.value;
            return (
              <li key={t.value}>
                <Link
                  href={`${href}?${param}=${t.value}`}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center justify-between rounded-md px-2 py-1.5 text-sm",
                    active ? "font-medium text-brand" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <span className="truncate">{t.label}</span>
                  {t.count !== undefined && <span className="text-xs">({t.count})</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
