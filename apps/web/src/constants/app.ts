export const APP_NAME = "Reamora";
export const APP_TAGLINE = "Listen to more. Remember more.";

export const IS_MOCK_MODE = process.env.NEXT_PUBLIC_USE_MOCK_SERVICES !== "false";

export const DEFAULT_PLAYBACK_SPEED = 1.0;
export const PLAYBACK_SPEED_OPTIONS = [0.75, 1.0, 1.25, 1.5, 1.75, 2.0] as const;

export const SUPPORTED_UPLOAD_EXTENSIONS = [".pdf"] as const;
export const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
