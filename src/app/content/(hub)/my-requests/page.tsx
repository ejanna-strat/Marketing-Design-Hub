import { RequestsList } from "../requests/RequestsList";

// The signed-in person's own content requests (owner, Dec 28).
export default function MyContentRequestsPage() {
  return <RequestsList mine />;
}
