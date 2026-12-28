// Content Hub pages for everyone: home, library, items, requests. Full width
// like Creative Hub's tables (owner, Dec 29: the library's titles had too
// little room); narrower pages set their own max width.
export default function ContentHubPagesLayout({ children }: { children: React.ReactNode }) {
  return <main className="w-full space-y-5 px-4 pt-6 pb-10 sm:px-6">{children}</main>;
}
