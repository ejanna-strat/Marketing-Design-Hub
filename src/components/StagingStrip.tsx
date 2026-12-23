// A thin orange strip pinned to the top of every page of the staging site
// (owner, Dec 23), so it isn't mistaken for the live Marketing Support Hub.
// Vercel sets VERCEL_ENV: "production" for the live site, "preview" for
// staging and other test builds; nothing shows on live or on a local computer.
// While it shows, the root layout sets --strip-h to its height and every
// sticky bar sits that much lower, so nothing hides under it.
export const IS_STAGING = process.env.VERCEL_ENV === "preview";
export const STRIP_HEIGHT = "1.25rem";

export function StagingStrip() {
  if (!IS_STAGING) return null;
  return (
    <div
      role="note"
      style={{ height: STRIP_HEIGHT }}
      className="sticky top-0 z-50 flex items-center justify-center bg-orange-500 px-3 text-xs font-medium text-white dark:bg-orange-600"
    >
      Staging: test site, not the live Marketing Support Hub
    </div>
  );
}
