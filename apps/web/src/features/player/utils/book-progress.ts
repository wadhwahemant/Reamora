import type { BookNarrationSegment } from "@/lib/book-parser";

export interface BookProgressIndex {
  cumulativeEndChars: number[];
  weights: number[];
  totalChars: number;
}

export function buildBookProgressIndex(
  segments: BookNarrationSegment[],
  skippedIndices?: Set<number>
): BookProgressIndex {
  const weights: number[] = [];
  const cumulativeEndChars: number[] = [];
  let running = 0;

  for (let i = 0; i < segments.length; i++) {
    const isSkipped = skippedIndices?.has(i) ?? false;
    const w = isSkipped ? 0 : Math.max(1, segments[i].text.trim().length);
    running += w;
    weights.push(w);
    cumulativeEndChars.push(running);
  }

  return {
    cumulativeEndChars,
    weights,
    totalChars: running,
  };
}

export function computeBookProgressPercentage(
  index: BookProgressIndex,
  segmentIndex: number,
  segmentCurrentTime = 0,
  segmentDuration = 0
): number {
  if (index.totalChars <= 0 || index.weights.length === 0) return 0;

  const clampedIdx = Math.min(Math.max(0, segmentIndex), index.weights.length - 1);
  const startChars = clampedIdx > 0 ? index.cumulativeEndChars[clampedIdx - 1] : 0;
  const segWeight = index.weights[clampedIdx];

  const hasAudioProgress =
    Number.isFinite(segmentDuration) &&
    segmentDuration > 0 &&
    Number.isFinite(segmentCurrentTime) &&
    segmentCurrentTime > 0;

  const segFraction = hasAudioProgress
    ? Math.min(1, Math.max(0, segmentCurrentTime / segmentDuration))
    : 0;

  const completed = startChars + segWeight * segFraction;
  return Math.min(100, Math.max(0, (completed / index.totalChars) * 100));
}

export function findSegmentIndexForPercentage(
  index: BookProgressIndex,
  percentage: number,
  skippedIndices?: Set<number>
): number {
  if (index.weights.length === 0 || index.totalChars <= 0) return 0;
  const clampedPct = Math.min(100, Math.max(0, percentage));

  if (clampedPct >= 100) {
    for (let i = index.weights.length - 1; i >= 0; i--) {
      if (!skippedIndices?.has(i)) return i;
    }
    return index.weights.length - 1;
  }

  if (clampedPct <= 0) {
    for (let i = 0; i < index.weights.length; i++) {
      if (!skippedIndices?.has(i)) return i;
    }
    return 0;
  }

  const targetChars = (clampedPct / 100) * index.totalChars;
  for (let i = 0; i < index.cumulativeEndChars.length; i++) {
    if (!skippedIndices?.has(i) && targetChars <= index.cumulativeEndChars[i]) {
      return i;
    }
  }

  for (let i = index.weights.length - 1; i >= 0; i--) {
    if (!skippedIndices?.has(i)) return i;
  }
  return index.weights.length - 1;
}
