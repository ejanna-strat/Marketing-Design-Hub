import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { RequestsList } from "./RequestsList";

// All content requests: Marketing only (owner, Dec 28).
export default async function AllContentRequestsPage() {
  const user = await requireUser();
  if (!user.isStaff) redirect("/content/my-requests");
  return <RequestsList mine={false} />;
}
