import { describe, expect, it } from 'vitest';
import { parseSubtitle, processFile, encodeUtf8 } from '../../src/lib/subtitle';

const srt = (t: string) => `1\n00:00:01,000 --> 00:00:02,000\nA\n\n2\n${t}\nB\n\n3\n00:00:05,000 --> 00:00:06,000\nC\n`;

describe('timestamps that were not carried', () => {
  it('reads ,1000 ms as the next second and reports the line', () => {
    const { doc } = parseSubtitle(srt('00:01:21,1000 --> 00:01:24,690'), { fileName: 'a.srt' });
    expect(doc.cues).toHaveLength(3);
    expect(doc.cues[1].start).toBe(82000);
    expect(doc.skipped).toHaveLength(0);
    expect(doc.repaired).toEqual([{ line: 6, code: 'time_carry' }]);
  });

  it('reads 60 seconds and 60 minutes as carried', () => {
    expect(parseSubtitle(srt('00:00:60,000 --> 00:01:02,000'), { fileName: 'a.srt' }).doc.cues[1].start).toBe(60000);
    expect(parseSubtitle(srt('00:60:00,000 --> 01:00:02,000'), { fileName: 'a.srt' }).doc.cues[1].start).toBe(3600000);
  });

  it('still skips real garbage such as 61 seconds or 1500 ms', () => {
    for (const t of ['00:00:61,000 --> 00:01:02,000', '00:00:01,1500 --> 00:00:02,000']) {
      const { doc } = parseSubtitle(srt(t), { fileName: 'a.srt' });
      expect(doc.cues).toHaveLength(2);
      expect(doc.skipped[0].code).toBe('bad_timing');
    }
  });

  it('writes the carried time correctly and warns, keeping every cue', () => {
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(srt('00:01:21,1000 --> 00:01:24,690')) }, { kind: 'convert', to: 'vtt' });
    expect(r.output).toContain('00:01:22.000 --> 00:01:24.690');
    expect(r.output).not.toContain('1000');
    expect(r.warnings.map((w) => w.code)).toEqual(['warn.carry']);
  });

  it('VTT and SBV accept the same carry', () => {
    const vtt = parseSubtitle('WEBVTT\n\n00:00:01.1000 --> 00:00:03.000\nHi\n', { fileName: 'a.vtt' }).doc;
    expect(vtt.cues[0].start).toBe(2000);
    expect(vtt.repaired).toHaveLength(1);
    const sbv = parseSubtitle('0:00:01.1000,0:00:03.000\nHi\n', { fileName: 'a.sbv' }).doc;
    expect(sbv.cues[0].start).toBe(2000);
    expect(sbv.repaired).toHaveLength(1);
  });

  it('names the reason for skipped blocks and that they are not in the output', () => {
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(srt('00:00:61,000 --> 00:01:02,000')) }, { kind: 'convert', to: 'vtt' });
    expect(r.warnings[0]).toEqual({ code: 'warn.skipped.timing', params: { count: 1, lines: '6' } });
  });
});

describe('SRT to VTT drops tags WebVTT does not support', () => {
  it('removes <font>, keeps <i>, and says how many', () => {
    const src = '1\n00:00:01,000 --> 00:00:02,000\n<font color="#fff">Hi</font> <i>there</i>\n';
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(src) }, { kind: 'convert', to: 'vtt' });
    expect(r.output).toContain('Hi <i>there</i>');
    expect(r.output).not.toContain('font');
    expect(r.notes).toContainEqual({ code: 'note.vttTags', params: { count: 1 } });
  });

  const toVttOut = (text: string) =>
    processFile({ name: 'a.srt', bytes: encodeUtf8(`1\n00:00:01,000 --> 00:00:02,000\n${text}\n`) }, { kind: 'convert', to: 'vtt' });

  it('keeps valid WebVTT tags: voice, class, classed italics, ruby, lang', () => {
    const text = '<v Alice>Hi</v> <c.loud>there</c> <i.italic>world</i> <ruby>漢<rt>kan</rt></ruby> <lang en-US>ok</lang> <v.a.b Bob>x';
    const r = toVttOut(text);
    expect(r.output).toContain(text);
    expect(r.notes.find((n) => n.code === 'note.vttTags')).toBeUndefined();
  });

  it('never leaves an orphan closing tag', () => {
    const r = toVttOut('<i.italic>world</i> <font size="20">big</font> <b>bold</b>');
    expect(r.output).toContain('<i.italic>world</i> big <b>bold</b>');
    const body = (r.output ?? '').split('\n').slice(2).join('\n');
    for (const tag of ['i', 'b', 'u', 'c', 'v', 'ruby', 'rt', 'lang']) {
      const opens = (body.match(new RegExp(`<${tag}(?=[.\\s>])`, 'g')) ?? []).length;
      const closes = (body.match(new RegExp(`</${tag}>`, 'g')) ?? []).length;
      expect(closes, tag).toBeLessThanOrEqual(opens);
    }
  });

  it('drops a closer whose opener was not VTT (HTML attributes, bare <lang>)', () => {
    const r = toVttOut('<b class="x">bold</b> <lang>no</lang> <i>ok</i> </u>stray');
    expect(r.output).toContain('bold no <i>ok</i> stray');
  });

  it('drops known non-VTT tags and ASS overrides, lowercases SRT <I>, keeps unknown ones as text', () => {
    const r = toVttOut('{\\an8}<I>Up</I> <br>x <span class="a">y</span> <u1>z</u1>');
    expect(r.output).toContain('<i>Up</i>\nx y &lt;u1&gt;z&lt;/u1&gt;');
    // {\an8} and <span> removed; <br> became a line break, <u1> stayed as text (PR #11 keeps it).
    expect(r.notes).toContainEqual({ code: 'note.vttTags', params: { count: 2 } });
  });
});

describe('a removed tag next to <br> must not end the cue', () => {
  const vttOf = (text: string) =>
    processFile({ name: 'a.srt', bytes: encodeUtf8(`1\n00:00:01,000 --> 00:00:02,000\n${text}\n`) }, { kind: 'convert', to: 'vtt' }).output;
  const expected = (want: string) => `WEBVTT\n\n00:00:01.000 --> 00:00:02.000\n${want}\n`;

  it('keeps the text when a tag-only line is removed before the break', () => {
    expect(vttOf('{\\an8}<br>x')).toBe(expected('x'));
    expect(vttOf('<font color="red"><br>x</font>')).toBe(expected('x'));
    expect(vttOf('<span><br>x</span>')).toBe(expected('x'));
  });

  it('keeps both parts when the removed tag sits between two breaks', () => {
    expect(vttOf('a<br><font color="red"><br>b</font>')).toBe(expected('a\nb'));
    expect(vttOf('a<br><span class="x"><br>b</span>')).toBe(expected('a\nb'));
    expect(vttOf('{\\an8}<br><span></span><br>x')).toBe(expected('x'));
  });

  it('leaves an existing blank line from a removed tag fixed too (no <br> involved)', () => {
    expect(vttOf('{\\an8}\nline1')).toBe(expected('line1'));
  });
});

describe('rolling captions whose bridge cue carries both lines', () => {
  it('collapses to one cue per line with default options', () => {
    const lines = ['Alpha one', 'Beta two', 'Gamma three', 'Delta four'];
    let t = 0;
    const cues: string[] = [];
    const ts = (ms: number) => `00:00:${String(Math.floor(ms / 1000)).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`;
    lines.forEach((l, i) => {
      cues.push(`${ts(t)} --> ${ts(t + 2000)}\n${l}`);
      t += 2000;
      if (lines[i + 1]) { cues.push(`${ts(t)} --> ${ts(t + 10)}\n${l}\n${lines[i + 1]}`); t += 30; }
    });
    const srt = cues.map((c, i) => `${i + 1}\n${c}`).join('\n\n') + '\n';
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(srt) }, { kind: 'clean', options: { removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false, collapseRolling: true, renumber: true } });
    expect(r.cueCount).toBe(4);
  });

  it('keeps a line really said twice (no 10 ms bridge)', () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,000\nNo\n\n2\n00:00:02,500 --> 00:00:03,500\nNo\n';
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(srt) }, { kind: 'clean', options: { removeTags: true, extraSpaces: true, removeEmpty: true, removeDuplicates: false, collapseRolling: true, renumber: true } });
    expect(r.cueCount).toBe(2);
  });
});

describe('small fixes from the round-2 test', () => {
  it('removes the space before Chinese punctuation', async () => {
    const { normalizeSpaces } = await import('../../src/lib/subtitle');
    expect(normalizeSpaces('之后 ，我们（ 先 ）走 。 Hello , world').text).toBe('之后，我们（先）走。 Hello , world');
  });
  it('diagnosis counts an overlap with a cue whose end is broken, as the fix does', async () => {
    const { diagnoseTiming, applyTiming } = await import('../../src/lib/subtitle');
    const srt = '1\n00:00:01,000 --> 00:00:04,000\nA\n\n2\n00:00:02,000 --> 00:00:01,500\nB\n\n3\n00:00:05,000 --> 00:00:06,000\nC\n';
    const doc = parseSubtitle(srt, { fileName: 'a.srt' }).doc;
    const d = diagnoseTiming(doc);
    const r = applyTiming(doc, { fixInvalid: true, fixOverlaps: true });
    expect(d.overlaps.length).toBe(r.changes.overlapsFixed);
  });
});

describe('timing fixer reports cues it could not lengthen', () => {
  it('warns when the next cue blocks the minimum duration', () => {
    const srt = '1\n00:00:01,000 --> 00:00:01,200\nA\n\n2\n00:00:01,400 --> 00:00:03,000\nB\n';
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(srt) }, { kind: 'timing', options: { fixInvalid: true, fixOverlaps: true, duration: { minMs: 833, maxMs: 7000 } } });
    expect(r.warnings).toContainEqual({ code: 'warn.stillShort', params: { count: 1 } });
  });
});

describe('follow-ups to PR #6', () => {
  it('warns when a carried time leaves a cue that ends no later than it starts', () => {
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(srt('1:00:00,1000 --> 1:00:01,000')) }, { kind: 'convert', to: 'vtt' });
    expect(r.output).toContain('01:00:01.000 --> 01:00:01.000');
    expect(r.warnings.find((w) => w.code === 'warn.carryZero')).toEqual({ code: 'warn.carryZero', params: { count: 1, lines: '6' } });
  });

  it('does not warn when the carried cue still has a length', () => {
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(srt('00:01:21,1000 --> 00:01:24,690')) }, { kind: 'convert', to: 'vtt' });
    expect(r.warnings.some((w) => w.code === 'warn.carryZero')).toBe(false);
  });

  it('turns <br> into a line break in VTT without leaving blank lines or counting it as removed', () => {
    const src = '1\n00:00:01,000 --> 00:00:02,000\nHello<br>world <BR/> again<br><br>\n';
    const r = processFile({ name: 'a.srt', bytes: encodeUtf8(src) }, { kind: 'convert', to: 'vtt' });
    expect(r.output).toContain('00:00:01.000 --> 00:00:02.000\nHello\nworld\nagain\n');
    expect(r.notes.some((n) => n.code === 'note.vttTags')).toBe(false);
  });
});
