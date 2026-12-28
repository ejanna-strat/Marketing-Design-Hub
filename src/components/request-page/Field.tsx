// One label + value in a request page grid (Creative Hub's look): small
// uppercase label over the value, "—" when empty. `wide` spans two columns.
export function Field({ label, value, wide }: { label: string; value: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 text-sm">{value || <span className="text-muted-foreground">—</span>}</dd>
    </div>
  );
}
