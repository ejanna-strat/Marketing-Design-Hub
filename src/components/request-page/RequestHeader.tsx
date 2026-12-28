// The top of a request page, shared by every hub (owner, Dec 29: one look
// across hubs; taken from Creative Hub's staff request page): the request ID
// (with tags beside it), the title, a line under it, and actions on the right.
export function RequestHeader({
  code,
  codeExtra,
  title,
  subtitle,
  actions,
}: {
  // Optional: library items have no ID, only tags (codeExtra).
  code?: string;
  codeExtra?: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    // The title shrinks and wraps so the buttons stay on the right (owner,
    // Dec 29); full-width action bars (basis-full) still take their own line.
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1 basis-80 space-y-1">
        {(code || codeExtra) && (
          <p className="flex flex-wrap items-center gap-2 font-mono text-sm text-muted-foreground">
            {code}
            {codeExtra}
          </p>
        )}
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}
