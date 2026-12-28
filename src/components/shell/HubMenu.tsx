import type { LucideIcon } from "lucide-react";
import { type HubMenuChild, HubMenuGroup } from "./HubMenuGroup";
import { MenuTip } from "./MenuTip";
import { NavLink } from "./NavLink";

export type HubMenuItem = {
  title: string;
  icon: LucideIcon;
  href?: string;
  exact?: boolean;
  count?: number;
  // A dropdown of views (owner, Dec 29): children open href?param=value.
  group?: { param: string; items: HubMenuChild[]; plainCount?: boolean };
};

// Collapsed menu (icons only): labels hide, icons centre. Same look as
// Creative Hub's Marketing team menu (StaffMenu); items without a link show
// as "Soon".
const itemClass =
  "group/item relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm group-data-[collapsed=true]/side:justify-center group-data-[collapsed=true]/side:px-0";
const labelClass = "group-data-[collapsed=true]/side:sr-only";

// A hub's Marketing team menu, inside <Sidebar> (owner, Dec 28: every hub's
// Marketing pages get Creative Hub's left menu).
export function HubMenu({ items }: { items: HubMenuItem[] }) {
  return (
    <>
      {items.map((item) =>
        item.href && item.group ? (
          <HubMenuGroup
            key={item.title}
            title={item.title}
            icon={<item.icon className="size-4 shrink-0" />}
            href={item.href}
            param={item.group.param}
            count={item.count}
            plainCount={item.group.plainCount}
            items={item.group.items}
          />
        ) : item.href ? (
          <NavLink
            key={item.title}
            href={item.href}
            exact={item.exact}
            className={`${itemClass} text-muted-foreground hover:bg-muted hover:text-foreground`}
            activeClassName="bg-brand-soft font-medium text-brand hover:bg-brand-soft hover:text-brand"
          >
            <item.icon className="size-4 shrink-0" />
            <span className={`flex-1 ${labelClass}`}>{item.title}</span>
            {!!item.count && (
              <span
                className={`rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums ${labelClass}`}
              >
                {item.count}
              </span>
            )}
            <MenuTip>{item.title}</MenuTip>
          </NavLink>
        ) : (
          <div key={item.title} aria-disabled className={`${itemClass} cursor-not-allowed text-muted-foreground/60`}>
            <MenuTip>{item.title} (coming soon)</MenuTip>
            <item.icon className="size-4 shrink-0" />
            <span className={`flex-1 ${labelClass}`}>{item.title}</span>
            <span className={`text-[10px] tracking-wide uppercase ${labelClass}`}>Soon</span>
          </div>
        ),
      )}
    </>
  );
}
