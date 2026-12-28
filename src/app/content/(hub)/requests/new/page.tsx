import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadFormProps } from "../form-props";
import { ContentRequestForm } from "./ContentRequestForm";

// New content request (owner, Dec 28): the content writer's Google Form plus
// Request Title, Campaign / Sub-campaign, Asset type, Industry and Service.
export default async function NewContentRequestPage() {
  const user = await requireUser();
  const supabase = await createClient();
  return <ContentRequestForm {...await loadFormProps(user, supabase)} />;
}
