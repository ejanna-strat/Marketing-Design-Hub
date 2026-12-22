// The settings a Super Admin can tick per person in Settings → Access
// (owner, Dec 15). Super Admins always have all of them. The database checks
// the same list (setting_access, has_setting_access()).
export const ACCESS_AREAS = ["request_form", "tiers", "faqs", "announcements"] as const;
export type AccessArea = (typeof ACCESS_AREAS)[number];

export const ACCESS_LABELS: Record<AccessArea, { label: string; help: string }> = {
  request_form: { label: "Request form", help: "Edit the request form's questions and types of request" },
  tiers: { label: "Tiers", help: "Edit the tiers and which tier each output is" },
  faqs: { label: "Requester FAQs", help: "Edit the FAQs on the Creative Hub home page" },
  announcements: { label: "Announcements", help: "Post announcements on the main page" },
};
