import { describe, it, expect } from 'vitest';
import en from '../../src/i18n/en';
import zh from '../../src/i18n/zh';
import { TOOLS } from '../../src/lib/tools';
import { richText, plainText, escapeHtml } from '../../src/lib/richtext';
import { faqLd, organizationLd, websiteLd, toolListLd, LOGO_URL } from '../../src/lib/seo';
import { displayDateToIso } from '../../src/lib/dates';

const dicts = { en, zh } as const;
const words = (s: string) => s.trim().split(/\s+/).length;

describe('richText', () => {
  it('escapes HTML and turns tokens into language-prefixed links', () => {
    expect(richText('Use <font> and [[vtt-to-srt|VTT to SRT]].', 'en')).toBe('Use &lt;font&gt; and <a href="/vtt-to-srt/">VTT to SRT</a>.');
    expect(richText('[[tools|全部工具]]', 'zh')).toBe('<a href="/zh/tools/">全部工具</a>');
  });
  it('rejects unknown link targets', () => {
    expect(() => richText('[[nope|x]]', 'en')).toThrow();
  });
  it('plainText keeps only the visible link text', () => {
    expect(plainText('a [[srt-to-vtt|b]] c')).toBe('a b c');
    expect(escapeHtml(`"'&`)).toBe('&quot;&#39;&amp;');
  });
});

describe('tool page copy (SEO)', () => {
  for (const [lang, t] of Object.entries(dicts)) {
    for (const tool of TOOLS) {
      const c = t.tools[tool.id];
      it(`${lang} ${tool.id}: explanatory content, 3 steps, FAQ, links to related tools`, () => {
        expect(c.about.h.length).toBeGreaterThan(4);
        expect(c.about.p.length).toBeGreaterThanOrEqual(2);
        expect(c.how).toHaveLength(3);
        expect(c.faq.length).toBeGreaterThanOrEqual(4);
        // every paragraph renders (valid link targets) and the tool never links to itself
        const html = c.about.p.map((p) => richText(p, lang as 'en' | 'zh')).join('');
        expect(html).not.toContain(`href="${lang === 'zh' ? '/zh' : ''}/${tool.id}/"`);
        expect((html.match(/<a href=/g) ?? []).length).toBeGreaterThanOrEqual(2);
        if (lang === 'en') {
          const total = words(c.about.p.map(plainText).join(' ')) + words([c.howTitle, ...c.how.flatMap((s) => [s.t, s.d])].join(' ')) + words(c.faq.flatMap((f) => [f.q, f.a]).join(' '));
          expect(total).toBeGreaterThanOrEqual(300);
          expect(total).toBeLessThanOrEqual(500);
        }
      });
    }
    it(`${lang}: titles and descriptions are unique and within length`, () => {
      const titles = [t.home.title, t.toolsPage.title, t.privacy.title, t.terms.title, t.contact.title, t.about.title, ...TOOLS.map((x) => t.tools[x.id].title)];
      const metas = [t.home.meta, t.toolsPage.meta, t.privacy.meta, t.terms.meta, t.contact.meta, t.about.meta, ...TOOLS.map((x) => t.tools[x.id].meta)];
      expect(new Set(titles).size).toBe(titles.length);
      expect(new Set(metas).size).toBe(metas.length);
      for (const m of metas) expect(m.length).toBeLessThanOrEqual(lang === 'en' ? 180 : 100);
    });
  }
  it('Chinese titles use Chinese search phrasing', () => {
    expect(zh.tools['srt-to-vtt'].title).toContain('SRT 转 VTT 在线转换');
    expect(zh.tools['vtt-to-srt'].title).toContain('VTT 转 SRT 在线转换');
    expect(zh.tools['subtitle-timing-fixer'].title).toContain('字幕时间轴调整');
    expect(zh.tools['sbv-to-srt'].title).toContain('SBV 转 SRT');
    expect(zh.tools['ass-to-srt'].title).toContain('ASS 转 SRT 在线');
    expect(zh.tools['ass-to-srt'].meta).toContain('ASS 转 SRT 在线');
  });
  it('never claims the tools work offline', () => {
    for (const t of Object.values(dicts)) expect(JSON.stringify(t)).not.toMatch(/offline|离线|断网/i);
  });
  it('ASS → SRT / VTT copy says what styling is lost', () => {
    for (const id of ['ass-to-srt', 'ass-to-vtt'] as const) {
      expect(en.tools[id].about.p.join(' ')).toMatch(/fonts, sizes, colours/);
      expect(zh.tools[id].about.p.join(' ')).toMatch(/字体、字号、颜色/);
    }
  });
});

describe('content dates', () => {
  it('reads ISO, English and Chinese updated dates', () => {
    expect(displayDateToIso('2026-12-26')).toBe('2026-12-26');
    expect(displayDateToIso('26 December 2026')).toBe('2026-12-26');
    expect(displayDateToIso('Updated 5 March 2026')).toBe('2026-03-05');
    expect(displayDateToIso('2026 年 12 月 26 日')).toBe('2026-12-26');
    expect(displayDateToIso('最后更新：2026 年 1 月 8 日')).toBe('2026-01-08');
    expect(displayDateToIso('soon')).toBeUndefined();
    expect(displayDateToIso(undefined)).toBeUndefined();
  });
});

describe('JSON-LD builders', () => {
  it('FAQ answers match the visible (escaped) text exactly', () => {
    const qa = en.tools['vtt-to-srt'].faq;
    const ld = faqLd(qa);
    expect(ld.mainEntity.map((m) => m.acceptedAnswer.text)).toEqual(qa.map((f) => f.a));
    expect(JSON.parse(JSON.stringify(ld)).mainEntity[1].acceptedAnswer.text).toContain('<i>');
  });
  it('Organization has a logo and WebSite links to it', () => {
    const org = organizationLd();
    expect(org.logo.url).toBe(LOGO_URL);
    expect(websiteLd('zh', 'x').publisher['@id']).toBe(org['@id']);
    expect(websiteLd('zh', 'x').url).toBe('https://subrick.com/zh/');
    expect(toolListLd([{ name: 'A', path: '/a/' }]).itemListElement[0].url).toBe('https://subrick.com/a/');
  });
});
