// The red RUSH tag beside a Request ID (owner, Dec 14): Pipeline, Pendings
// and the request page.
export function RushTag() {
  return (
    <span
      title="RUSH: a deadline is sooner than this tier's turnaround"
      className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] leading-none font-bold tracking-wide text-white"
    >
      RUSH
    </span>
  );
}
