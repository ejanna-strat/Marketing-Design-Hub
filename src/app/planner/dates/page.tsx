import { todayInManila } from "@/lib/dates";
import { loadCategories, loadDates } from "@/lib/planner-data";
import { createClient } from "@/lib/supabase/server";
import { DatesList } from "./DatesList";

// Events and special days (owner, Dec 23): one list for the year, January to
// December, with a header per month. Yearly dates repeat in every year.
// ?year=YYYY (defaults to this year).
export default async function PlannerDatesPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const { year: y } = await searchParams;
  const today = todayInManila();
  const year = y && /^\d{4}$/.test(y) && Number(y) >= 2000 && Number(y) <= 2100 ? y : today.slice(0, 4);
  const supabase = await createClient();
  const [dates, categories] = await Promise.all([loadDates(supabase), loadCategories(supabase)]);
  return <DatesList year={year} today={today} dates={dates} categories={categories} />;
}
