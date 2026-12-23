// A thin orange strip on top of every page of the staging site (owner, Dec
// 23), so it isn't mistaken for the live Marketing Support Hub. Vercel sets
// VERCEL_ENV: "production" for the live site, "preview" for staging and
// other test builds; nothing shows on live or on a local computer.
export function StagingStrip() {
  if (process.env.VERCEL_ENV !== "preview") return null;
  return (
    <div
      role="note"
      className="bg-orange-500 px-3 py-0.5 text-center text-xs font-medium text-white dark:bg-orange-600"
    >
      Staging: test site, not the live Marketing Support Hub
    </div>
  );
}
