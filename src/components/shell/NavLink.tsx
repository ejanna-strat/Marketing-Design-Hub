"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// A navigation link that is highlighted while you're on its page.
export function NavLink({
  href,
  exact = false,
  className,
  activeClassName,
  title,
  except: skip = [],
  also = [],
  children,
}: {
  href: string;
  exact?: boolean;
  className?: string;
  activeClassName?: string;
  // Shown on hover (e.g. when the menu is shrunk to icons).
  title?: string;
  // Paths under href that belong to another link (not highlighted here).
  except?: string[];
  // Other paths that highlight this link too (e.g. a hub's Marketing pages).
  also?: string[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const under = (p: string) => pathname === p || pathname.startsWith(`${p}/`);
  const active = ((exact ? pathname === href : under(href)) || also.some(under)) && !skip.some(under);
  return (
    <Link
      href={href}
      title={title}
      aria-current={active ? "page" : undefined}
      className={cn(className, active && activeClassName)}
    >
      {children}
    </Link>
  );
}
