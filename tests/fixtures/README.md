# Fixtures

All fixtures here are written for this project; none are copied from third-party files.

- `youtube-rolling.vtt`: built to match the YouTube auto-caption format (CRLF line endings): rolling two-line cues that
  repeat the previous line, " " first lines, `<00:00:00.000><c>` word timing, 10 ms bridge cues, `<i>`/`<b>`, a `[Music]`
  cue, trailing spaces, a hard line break inside a spoken line, and one line said twice on purpose.
- `youtube-auto.vtt`: a shorter sample in the same format.
- `repeated-lines.srt`: ordinary subtitles with lines said twice on purpose; the rolling clean-up must leave it alone.
