import { sortPlatforms } from "@/lib/planner";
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
  // Email and Google Chat (owner, Dec 17): any option starting with them, e.g.
  // "Email - External" or "Google Chat - A", gets the same icon.
  if (n.startsWith("email") || n.startsWith("e-mail"))
    return (
      <span className={cn(BOX, "bg-slate-600")}>
        <svg viewBox="0 0 24 24" className="size-[70%]" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      </span>
    );
  if (n.startsWith("google chat") || n.startsWith("gchat"))
    return (
      <span className={cn(BOX, "bg-white ring-1 ring-slate-200")}>
        <svg viewBox="0 0 24 24" className="size-[78%]" aria-hidden>
          <path
            fill="#4285F4"
            d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z"
          />
          <path
            fill="#34A853"
            d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z"
          />
          <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2L6.4 14z" />
          <path
            fill="#EA4335"
            d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.3 3-4.1 5.6-4.1z"
          />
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
      {/* Same order on every tile (owner, Dec 17). */}
      {sortPlatforms(names).map((n) => (
        <PlatformIcon key={n} name={n} size={size} />
      ))}
    </span>
  );
}
