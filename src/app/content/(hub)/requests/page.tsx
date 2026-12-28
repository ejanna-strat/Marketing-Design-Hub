import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";

// All content requests now live in the Content Pipeline (owner, Dec 28).
export default async function ContentRequestsRedirect() {
  const user = await requireUser();
  redirect(user.isStaff ? "/content/pipeline" : "/content/my-requests");
}
