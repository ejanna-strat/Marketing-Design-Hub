// Content Hub pages for everyone: home, library, items, requests.
export default function ContentHubPagesLayout({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-7xl space-y-5 px-4 pt-6 pb-10 sm:px-6">{children}</main>;
}
