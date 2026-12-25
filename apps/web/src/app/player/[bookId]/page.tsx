import { Suspense } from "react";
import { BookPlayerView } from "@/features/player";

async function BookPlayerContent({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const { bookId } = await params;
  return <BookPlayerView bookId={bookId} />;
}

export default function BookPlayerPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <BookPlayerContent params={params} />
    </Suspense>
  );
}
