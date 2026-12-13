/** Turn pasted subtitle text into a File the workspace can read; the extension follows the content. */
export function pasteToFile(text: string): File | null {
  const s = text.replace(/^\uFEFF/, '').trim();
  if (!s) return null;
  const ext = /^WEBVTT/.test(s) ? 'vtt' : /^\[Script Info\]/i.test(s) ? 'ass' : /^\d+:\d{2}:\d{2}\.\d{3},\d+:\d{2}:\d{2}\.\d{3}/m.test(s) && !/-->/.test(s) ? 'sbv' : 'srt';
  return new File([s + '\n'], `pasted.${ext}`, { type: 'text/plain' });
}
