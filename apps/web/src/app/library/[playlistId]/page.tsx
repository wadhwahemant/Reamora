import { Suspense } from "react";
import { PlaylistDetailView } from "@/features/library";

async function PlaylistDetailContent({
  params,
}: {
  params: Promise<{ playlistId: string }>;
}) {
  const { playlistId } = await params;
  return <PlaylistDetailView playlistId={playlistId} />;
}

export default function PlaylistDetailPage({
  params,
}: {
  params: Promise<{ playlistId: string }>;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <PlaylistDetailContent params={params} />
    </Suspense>
  );
}
