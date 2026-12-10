import { PageSkeleton } from "@/components/Skeleton";

export default function InsightsLoading() {
  return <PageSkeleton width="max-w-none" stats={3} rows={5} />;
}
