import { getCurrentUser } from "@/lib/auth";
import { toTemplateCsv } from "@/lib/content-import";

// The Content Hub's batch-upload CSV template (owner, Dec 28): the column
// headings only. Marketing only.
export async function GET() {
  const user = await getCurrentUser();
  if (!user?.isStaff) return new Response("Not allowed", { status: 403 });
  return new Response("\uFEFF" + toTemplateCsv([]), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="Content Hub - batch upload template.csv"',
      "Cache-Control": "no-store",
    },
  });
}
