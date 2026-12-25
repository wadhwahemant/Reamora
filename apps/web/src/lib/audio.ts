/**
 * Decodes a base64 audio string (e.g. MP3 from Sarvam Bulbul) into a browser
 * Blob object URL for reliable HTMLAudioElement playback.
 */
export function base64ToAudioObjectUrl(base64: string, mimeType = "audio/mpeg"): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType });
  return URL.createObjectURL(blob);
}
