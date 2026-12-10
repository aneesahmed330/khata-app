import { PageSkeleton } from "@/components/Skeleton";

export default function HomeLoading() {
  return <PageSkeleton width="max-w-none" stats={4} rows={6} />;
}
