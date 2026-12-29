ALTER TABLE "visual_scenes"
ADD COLUMN "source_segment_ids" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];
