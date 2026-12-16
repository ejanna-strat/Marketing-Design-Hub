import { cn } from "@/lib/utils";

// Small platform badges for the Social Media Planner (owner, Dec 16): the
// platform's colour and a simple mark instead of its name. Drawn here, so no
// icon package is needed. Unknown platforms show their first letter.

const BOX = "inline-flex shrink-0 items-center justify-center rounded-[4px] text-white";

function Glyph({ name }: { name: string }) {
  const n = name.toLowerCase();
  if (n.includes("facebook"))
    return (
      <span className={cn(BOX, "bg-[#1877f2] font-bold")} style={{ fontSize: "0.8em" }}>
        f
      </span>
    );
  if (n.includes("linkedin"))
    return (
      <span className={cn(BOX, "bg-[#0a66c2] font-bold")} style={{ fontSize: "0.62em" }}>
        in
      </span>
    );
  if (n.includes("instagram"))
    return (
      <span className={cn(BOX, "bg-[linear-gradient(45deg,#feda75,#fa7e1e,#d62976,#962fbf,#4f5bd5)]")}>
        <svg viewBox="0 0 24 24" className="size-[70%]" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      </span>
    );
  if (n.includes("twitter") || n === "x" || n.startsWith("x "))
    return (
      <span className={cn(BOX, "bg-black font-bold")} style={{ fontSize: "0.68em" }}>
        X
      </span>
    );
  if (n.includes("tiktok"))
    return (
      <span className={cn(BOX, "bg-black")}>
        <svg viewBox="0 0 24 24" className="size-[70%]" fill="currentColor" aria-hidden>
          <path d="M14 3h3a4 4 0 0 0 4 4v3a7 7 0 0 1-4-1.3V15a6 6 0 1 1-6-6v3.2a2.8 2.8 0 1 0 3 2.8V3z" />
        </svg>
      </span>
    );
  if (n.includes("youtube"))
    return (
      <span className={cn(BOX, "bg-[#ff0000]")}>
        <svg viewBox="0 0 24 24" className="size-[60%]" fill="currentColor" aria-hidden>
          <path d="M8 5v14l11-7z" />
        </svg>
      </span>
    );
  return (
    <span className={cn(BOX, "bg-slate-500 font-bold")} style={{ fontSize: "0.65em" }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function PlatformIcon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      title={name}
      aria-label={name}
      role="img"
      className={cn("inline-flex [&>span]:size-full", className)}
      style={{ width: size, height: size, fontSize: size }}
    >
      <Glyph name={name} />
    </span>
  );
}

export function PlatformIcons({ names, size = 16 }: { names: string[]; size?: number }) {
  if (names.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {names.map((n) => (
        <PlatformIcon key={n} name={n} size={size} />
      ))}
    </span>
  );
}
