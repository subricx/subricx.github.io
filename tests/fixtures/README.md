# Fixtures

All fixtures here are written for this project; none are copied from third-party files.

- `youtube-rolling.vtt`: built to match the YouTube auto-caption format (CRLF line endings): rolling two-line cues that
  repeat the previous line, " " first lines, `<00:00:00.000><c>` word timing, 10 ms bridge cues, `<i>`/`<b>`, a `[Music]`
  cue, trailing spaces, a hard line break inside a spoken line, and one line said twice on purpose.
- `youtube-auto.vtt`: a shorter sample in the same format.
- `repeated-lines.srt`: ordinary subtitles with lines said twice on purpose; the rolling clean-up must leave it alone.
- `br.srt`: `<br>` and `<br/>` inside a line — a line break that must not glue the words around it in any output.
- `markup-tags.srt`: `<i>`/`<b>`/`<u>`, a `<font>`, and caption text that only looks like markup: `a<b and c>d`,
  `<$5`, `<u1>`, `1 < 2`, plus `&amp;`/`&lt;` entities. A word must never be dropped for looking like a tag.
- `illegal-tags.vtt`: WebVTT carrying `<b class="x">`, `<i.foo>`, `<font color>` and `<span style>` — forms WebVTT
  does not define, which must be normalised or removed, never shown as caption text.
- `arrow.sbv`: an SBV caption line that contains `-->`; the file is still SBV and must convert.
