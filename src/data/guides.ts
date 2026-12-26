import type { Lang } from '../i18n';

export interface GuideTable {
  headers: string[];
  rows: string[][];
}

export interface GuideFigure {
  /** Public path of the image under /images/guides/. */
  src: string;
  width: number;
  height: number;
  alt: string;
  caption: string;
  /** Portrait phone screenshot: stays narrower than a full-width diagram. */
  narrow?: boolean;
}

export interface GuideSection {
  h: string;
  figure?: GuideFigure;
  p?: string[];
  list?: string[];
  codeLabel?: string;
  code?: string;
  table?: GuideTable;
}

export interface GuideContent {
  title: string;
  meta: string;
  h1: string;
  summary: string;
  readTime: string;
  updated: string;
  sections: GuideSection[];
  ctaLabel: string;
  ctaToolPath: string;
}

export interface GuideEntry {
  slug: string;
  category: 'convert' | 'timing' | 'workflow';
  published: string;
  relatedTools: string[];
  en: GuideContent;
  zh: GuideContent;
}

export const GUIDES: GuideEntry[] = [
  {
    slug: 'fix-srt-to-vtt-youtube-errors',
    category: 'convert',
    published: '2026-12-20',
    relatedTools: ['srt-to-vtt', 'vtt-to-srt', 'subtitle-preflight'],
    en: {
      title: 'How to Fix SRT to VTT Errors for HTML5 & YouTube – Subrick',
      meta: 'Fix the errors that break SRT to WebVTT uploads: missing WEBVTT header, comma timestamps, UTF-8 BOM, overlaps and stray tags, with before/after samples.',
      h1: 'How to Fix SRT to VTT Errors for HTML5 Video and YouTube',
      summary: 'A practical checklist covering the mistakes that make browsers, players and uploaders reject a converted WebVTT file, with copy-ready before/after examples and fixes.',
      readTime: '8 min read',
      updated: '26 December 2026',
      ctaLabel: 'Open SRT to VTT Converter',
      ctaToolPath: '/srt-to-vtt/',
      sections: [
        {
          h: 'Why a renamed .srt file fails as .vtt',
          p: [
            'SubRip (.srt) and WebVTT (.vtt) look almost identical in a text editor, so many editors simply rename the file extension. HTML5 <code>&lt;track&gt;</code> elements, course platforms and strict uploaders immediately reject renamed files because WebVTT requires a header line and dot-separated milliseconds.',
            'If you want a clean conversion without touching syntax by hand, run the file through the <a href="/srt-to-vtt/">SRT to VTT converter</a>, then verify the result with <a href="/subtitle-preflight/">Subtitle Preflight</a> before publishing.',
          ],
        },
        {
          h: 'Before and after: a broken SRT cue vs valid WebVTT',
          figure: {
            src: '/images/guides/srt-vs-vtt-diff.webp',
            width: 1440,
            height: 1035,
            alt: 'SRT cue numbered 1 with comma milliseconds, converted to WebVTT with a WEBVTT header line and dot milliseconds.',
            caption: 'Why renaming fails: SRT starts with a cue number and comma milliseconds, while WebVTT needs a WEBVTT header line and dot milliseconds.',
          },
          codeLabel: 'Before (invalid WebVTT — copied straight from SRT)',
          code: `1\n00:00:01,250 --> 00:00:04,500\nWelcome back, today we are fixing captions.\n\n2\n00:00:04,100 --> 00:00:07,000\nNotice the comma in the timestamp and the overlap.`,
        },
        {
          h: 'Valid WebVTT output',
          figure: {
            src: '/images/guides/srt-to-vtt-output-en.webp',
            width: 1074,
            height: 1683,
            narrow: true,
            alt: 'Subrick’s SRT to VTT converter reporting Converted 3 cues and 0 warnings, with the output file starting with WEBVTT and dot-separated timestamps.',
            caption: 'The SRT to VTT converter on a 3-cue test file: WEBVTT on line 1, dot milliseconds, commas inside the sentences untouched, 0 warnings.',
          },
          codeLabel: 'After (accepted by HTML5 <track>, YouTube and Vimeo)',
          code: `WEBVTT\n\n00:00:01.250 --> 00:00:04.100\nWelcome back, today we are fixing captions.\n\n00:00:04.100 --> 00:00:07.000\nNotice the dot in the timestamp and clean handoff.`,
        },
        {
          h: 'What the error actually looks like',
          p: [
            'The message depends on where you play or upload the file, and some places fail without showing any message at all. These are the behaviours you are most likely to meet:',
          ],
          list: [
            '<strong>HTML5 &lt;track&gt; in Chrome, Edge and Safari:</strong> the captions simply never appear. Chrome rarely shows a dialog; a file that has the WEBVTT line but keeps commas in its timestamps can load with zero cues. Open DevTools (F12) and read the Console, then confirm that captions really show on the video.',
            '<strong>Firefox:</strong> its built-in WebVTT parser reports the problem with messages such as "Malformed WebVTT signature." when the WEBVTT line is missing, or "Malformed timestamp: …" when a time uses a comma or has the wrong number of millisecond digits.',
            '<strong>Video.js and other JavaScript players:</strong> the same wording often appears as a console warning ("Malformed WebVTT signature.") while the player keeps running with an empty caption track.',
            '<strong>YouTube Studio:</strong> a subtitle file that fails validation usually surfaces as "Couldn’t process file" rather than a line number. The common causes are listed in our guide to <a href="/guides/youtube-srt-upload-couldnt-process-fix/">YouTube SRT upload errors</a>.',
            '<strong>Course platforms and CMS uploaders:</strong> many accept .vtt only for HTML5 video and either reject the file outright or show an empty track. Some forms still ask for SRT — in that case use <a href="/vtt-to-srt/">VTT to SRT</a>.',
          ],
        },
        {
          h: 'The five errors that break uploads most often',
          table: {
            headers: ['Error', 'What it looks like', 'How to fix it'],
            rows: [
              ['Missing header', 'File starts with "1" instead of "WEBVTT"', 'Add WEBVTT on line 1 followed by one blank line.'],
              ['Comma milliseconds', '00:00:01,250 --> 00:00:04,500', 'Replace commas inside timestamps with dots (00:00:01.250).'],
              ['UTF-8 BOM', 'Invisible bytes before WEBVTT', 'Browsers tolerate a BOM, but some uploaders read it as part of line 1. Save as UTF-8 without BOM.'],
              ['Overlapping cues', 'Cue 2 starts before cue 1 ends', 'Trim cue 1’s end time to cue 2’s start time, or repair overlaps with the Timing Fixer.'],
              ['Unsupported styling tags', 'ASS {\\\\an8} or legacy <font color="...">', 'Strip non-VTT tags with Subtitle Cleaner or keep only <b>, <i>, <u>.'],
            ],
          },
        },
        {
          h: 'Fix a WebVTT file by hand in 6 steps',
          list: [
            'Open the file in a plain-text editor such as VS Code, Notepad++ or TextEdit in plain-text mode. Word processors add hidden formatting and curly quotes that break the syntax.',
            'Make WEBVTT the very first line, with nothing before it, then leave one empty line.',
            'Change every comma inside a timestamp to a dot: 00:00:01,250 becomes 00:00:01.250. Commas in the subtitle text itself stay as they are.',
            'Check that each cue ends after it starts and no later than the next cue starts. If cue 1 ends at 00:00:04.500 and cue 2 starts at 00:00:04.100, trim cue 1 to 00:00:04.100.',
            'Remove tags WebVTT does not render, such as &lt;font color="..."&gt; or ASS overrides like <code>{\\\\an8}</code>. Keep &lt;b&gt;, &lt;i&gt; and &lt;u&gt; if you want simple styling.',
            'Save as UTF-8 without a byte order mark (BOM). In VS Code the status bar shows "UTF-8 with BOM" when the file has one; use "Save with Encoding" and pick UTF-8.',
          ],
        },
        {
          h: 'How to spot a BOM, and why some files have one',
          p: [
            'A byte order mark is an invisible marker (the bytes EF BB BF) that some Windows editors, spreadsheet exports and translation tools place at the start of a UTF-8 file. The WebVTT format allows a BOM in its header and recent Chrome builds read it fine, but plenty of upload validators and older players treat it as text before WEBVTT — which is exactly the "missing header" rejection this guide is about. YouTube’s help page asks for plain UTF-8 for SRT and SBV uploads, so saving without a BOM is the setting that works everywhere.',
            'To inspect the first bytes in a terminal, run <code>head -c 3 file.vtt | xxd</code>. If you see <code>efbbbf</code> at the start, the file has a BOM; re-saving with the right encoding removes it. A quick browser check is to open the <a href="/srt-to-vtt/">SRT to VTT converter</a>: its output is always UTF-8 without a BOM.',
          ],
        },
        {
          h: 'SRT vs WebVTT quick comparison',
          table: {
            headers: ['Feature', 'SRT (.srt)', 'WebVTT (.vtt)'],
            rows: [
              ['First line', 'Cue number (1)', 'WEBVTT header'],
              ['Millisecond separator', 'Comma (,)', 'Period (.)'],
              ['Cue identifiers', 'Required numbers', 'Optional labels or numbers'],
              ['Cue settings (line, position, align)', 'Not supported', 'Supported after the timing line'],
              ['NOTE, STYLE and REGION blocks', 'Not supported', 'Supported (STYLE before the first cue)'],
              ['HTML5 <track> support', 'Not natively supported', 'Required web standard'],
              ['YouTube & desktop editors', 'Widely supported', 'Supported by YouTube and modern players'],
            ],
          },
        },
        {
          h: 'Cue settings and blocks: the VTT extras worth knowing',
          p: [
            'WebVTT can express things SRT cannot. After the timing line a cue may carry settings such as <code>line:0</code> (top), <code>position:10%</code> or <code>align:start</code>. A <code>NOTE</code> block is a comment for reviewers, and a <code>STYLE</code> block can hold CSS for <code>::cue</code> — but every STYLE block must come before the first cue. Browsers understand these features; YouTube Help describes its WebVTT support as an initial implementation where positioning works and styling is limited.',
            'If your source is an .ass file with top-positioned signs, convert it straight to WebVTT with <a href="/ass-to-vtt/">ASS to VTT</a> rather than going through SRT first, because SRT has no field for cue settings and they would be lost on the way. Going the other way, the <a href="/subtitle-timing-fixer/">Subtitle Timing Fixer</a> can repair overlaps before you convert: the SRT to VTT converter copies every time exactly as it is and does not trim them.',
          ],
        },
        {
          h: 'Quick workflow before uploading',
          list: [
            'Convert the source file with <a href="/srt-to-vtt/">SRT to VTT</a> (or reverse with <a href="/vtt-to-srt/">VTT to SRT</a> for desktop editors).',
            'If the track contains speaker notes or stray font tags, strip them using <a href="/subtitle-cleaner/">Subtitle Cleaner</a>.',
            'If cues overlap or end before they start, repair them with <a href="/subtitle-timing-fixer/">Subtitle Timing Fixer</a>.',
            'Run <a href="/subtitle-preflight/">Subtitle Preflight</a> to catch zero-duration cues, overlaps and long lines before uploading to YouTube or an LMS.',
          ],
        },
        {
          h: 'Frequently asked questions',
          list: [
            '<strong>Can I just rename .srt to .vtt?</strong> No. Renaming leaves the cue numbers, the commas and the missing WEBVTT line in place. Convert the file or follow the six steps above.',
            '<strong>Does YouTube accept .vtt caption files?</strong> Yes. YouTube Help lists WebVTT (.vtt) as a supported advanced format alongside SRT and SBV. It says positioning is supported but styling is limited, so plain &lt;b&gt;/&lt;i&gt;/&lt;u&gt; markup is safer on YouTube than STYLE blocks.',
            '<strong>Why did my track load but show no captions?</strong> A file with a WEBVTT line but commas in its timestamps can fire a load event and still contain zero cues. Check that timestamps use dots and that every cue has a non-zero length.',
            '<strong>Are overlapping cues invalid in WebVTT?</strong> The format itself allows overlapping cues for subtitles (not for chapter tracks), but many players show only one cue at a time and upload validators flag overlaps, so trimming is the safe choice.',
            '<strong>How do I convert a whole folder at once?</strong> Use the <a href="/batch-subtitle-processor/">batch subtitle processor</a>, which converts up to 50 files per run on your device.',
          ],
        },
        {
          h: 'Related guides',
          list: [
            '<a href="/guides/fix-subtitle-out-of-sync-offset-drift/">Subtitles out of sync: offset vs frame-rate drift</a> — when the converted file is valid but captions appear at the wrong moment.',
            '<a href="/guides/shorts-reels-tiktok-caption-line-length/">Caption line lengths for Shorts, Reels and TikTok</a> — when the file is meant for vertical video instead of a 16:9 player.',
          ],
        },
      ],
    },
    zh: {
      title: 'SRT 转 VTT 常见报错怎么修：HTML5 与 YouTube 实测指南 – Subrick',
      meta: '排查 SRT 转 WebVTT 上传失败的 5 类高频报错：缺 WEBVTT 文件头、时间戳逗号、UTF-8 BOM、时间重叠与残留标签，附前后对比示例。',
      h1: 'SRT 转 VTT 常见报错怎么修（HTML5 与 YouTube）',
      summary: '直接改后缀名几乎必报错。这里整理了让浏览器、播放器和上传框拒绝 WebVTT 文件的语法坑，附前后对比示例、手工修复步骤和常见问题。',
      readTime: '8 分钟阅读',
      updated: '2026 年 12 月 26 日',
      ctaLabel: '打开 SRT 转 VTT 工具',
      ctaToolPath: '/srt-to-vtt/',
      sections: [
        {
          h: '为什么直接把 .srt 改名成 .vtt 会失败',
          p: [
            'SRT 和 WebVTT 用记事本打开长得几乎一样，很多人会直接改扩展名。但 HTML5 <code>&lt;track&gt;</code> 标签、课程平台和严格的上传器会直接拒绝：WebVTT 强制要求文件第一行必须是 WEBVTT，且毫秒分隔符必须是英文句点而不是逗号。',
            '不想手改语法，直接丢进 <a href="/zh/srt-to-vtt/">SRT 转 VTT 转换器</a>，导出后再用 <a href="/zh/subtitle-preflight/">上传前预检</a> 扫一遍即可。',
          ],
        },
        {
          h: '前后对比：报错源文件 vs 合规 WebVTT',
          figure: {
            src: '/images/guides/srt-vs-vtt-diff.webp',
            width: 1440,
            height: 1035,
            alt: 'SRT 字幕以序号 1 开头、毫秒前用逗号；转成 WebVTT 后首行是 WEBVTT，毫秒改用句点。',
            caption: '为什么直接改后缀会失败：SRT 以序号开头、毫秒前是逗号；WebVTT 必须有 WEBVTT 文件头，毫秒用句点。',
          },
          codeLabel: '修改前（直接复制 SRT，播放器会拒绝）',
          code: `1\n00:00:01,250 --> 00:00:04,500\n欢迎回来，今天我们来修字幕报错。\n\n2\n00:00:04,100 --> 00:00:07,000\n注意时间戳里的逗号以及上一条结尾重叠。`,
        },
        {
          h: '合规 WebVTT 输出',
          figure: {
            src: '/images/guides/srt-to-vtt-output-zh.webp',
            width: 1074,
            height: 1563,
            narrow: true,
            alt: 'Subrick 的 SRT 转 VTT 工具显示“已转换 3 条字幕”、提醒 0，输出文件首行是 WEBVTT 并使用句点毫秒。',
            caption: '用一条 3 句的中文字幕实测 SRT 转 VTT：输出首行 WEBVTT、毫秒改为句点，正文里的逗号保持不动，提醒 0 条。',
          },
          codeLabel: '修改后（HTML5、YouTube、Vimeo 均可读取）',
          code: `WEBVTT\n\n00:00:01.250 --> 00:00:04.100\n欢迎回来，今天我们来修字幕报错。\n\n00:00:04.100 --> 00:00:07.000\n毫秒改成了句点，两条字幕之间不再重叠。`,
        },
        {
          h: '报错长什么样：不同环境的表现',
          p: [
            '同一个文件放在浏览器、播放器或上传框里，报错方式并不相同，有些环境甚至完全不提示。以下是最常碰到的情况：',
          ],
          list: [
            '<strong>Chrome、Edge、Safari 里的 HTML5 &lt;track&gt;：</strong>字幕直接不显示，通常连弹窗都没有。如果文件补了 WEBVTT 行但时间戳还是逗号，轨道可能「加载成功」却一条字幕也没有。按 F12 打开开发者工具看 Console 里的提示，再回视频确认字幕是否真的出现。',
            '<strong>Firefox：</strong>内置 WebVTT 解析器会给出报错原文，例如缺少 WEBVTT 行时的 "Malformed WebVTT signature."，或时间戳用逗号、毫秒位数不对时的 "Malformed timestamp: …"。',
            '<strong>Video.js 等 JavaScript 播放器：</strong>控制台里常见 "Malformed WebVTT signature." 这类解析警告，播放器照常运行，只是字幕轨是空的。',
            '<strong>YouTube Studio：</strong>字幕文件校验失败时通常只显示 "Couldn’t process file"，不会告诉你哪一行有问题。常见原因和对应修法见 <a href="/zh/guides/youtube-srt-upload-couldnt-process-fix/">YouTube 字幕上传报错排查</a>。',
            '<strong>课程平台和 CMS 上传框：</strong>很多平台只把 .vtt 用在 HTML5 播放器上，文件不合格会直接拒绝或显示空字幕轨。有些表单仍然只收 SRT，这种情况用 <a href="/zh/vtt-to-srt/">VTT 转 SRT</a> 转回去。',
          ],
        },
        {
          h: '导致上传失败的 5 个高频错误',
          table: {
            headers: ['错误类型', '常见表现', '修复方式'],
            rows: [
              ['缺少文件头', '第 1 行是数字 1 而不是 WEBVTT', '第 1 行补 WEBVTT，紧接着留一行空行。'],
              ['时间戳用逗号', '00:00:01,250 --> 00:00:04,500', '把时间戳里的逗号全部换成英文句点 (.)。'],
              ['UTF-8 BOM', 'WEBVTT 前面藏着不可见字节', '浏览器能容忍 BOM，但部分上传器会把它当成第 1 行的内容；存成无 BOM 的 UTF-8。'],
              ['时间轴重叠', '第 2 条开始时间早于第 1 条结束时间', '把第 1 条结束时间收短到第 2 条开始，或用时间轴修复工具处理。'],
              ['残留样式标签', 'ASS 的 {\\\\an8} 或旧式 <font color="...">', '用字幕清理工具去掉不兼容标签，只保留基础 <b>/<i>/<u>。'],
            ],
          },
        },
        {
          h: '手工修好一个 VTT 文件：6 步',
          list: [
            '用 VS Code、Notepad++ 或纯文本模式的「文本编辑」打开文件。Word 这类富文本编辑器会偷偷塞进格式和弯引号，把语法弄坏。',
            '第一行必须是 WEBVTT，前面不能有任何字符，紧跟着留一个空行。',
            '把时间戳里的逗号全部改成英文句点：00:00:01,250 变成 00:00:01.250。字幕正文里的逗号不用动。',
            '每条字幕的结束时间要晚于开始时间，也不能比下一条的开始时间晚。比如第 1 条结束在 00:00:04.500、第 2 条开始于 00:00:04.100，就把第 1 条结束改成 00:00:04.100。',
            '删掉 WebVTT 不认的标签，例如 &lt;font color="..."&gt; 或 <code>{\\\\an8}</code> 这样的 ASS 样式码；想保留简单样式，只留 &lt;b&gt;、&lt;i&gt;、&lt;u&gt;。',
            '存成无 BOM 的 UTF-8。VS Code 状态栏会显示「UTF-8 with BOM」，点「通过编码保存」选 UTF-8 即可。',
          ],
        },
        {
          h: '怎么检查有没有 BOM',
          p: [
            'BOM 是文件开头 3 个看不见的字节（EF BB BF），Windows 记事本、表格导出的文本和一些翻译工具爱加。WebVTT 规范本身允许文件头带 BOM，新版 Chrome 也能读；但不少上传校验器和老播放器会把 BOM 当成 WEBVTT 前面的文字，于是报「缺少文件头」。YouTube 帮助页也明确要求 SRT、SBV 文件是纯 UTF-8，所以统一存无 BOM 最稳。',
            '在终端里可以运行 <code>head -c 3 file.vtt | xxd</code> 看前三个字节，开头出现 <code>efbbbf</code> 就是有 BOM，重新用正确编码保存即可。也可以直接丢进 <a href="/zh/srt-to-vtt/">SRT 转 VTT 转换器</a>：它输出的文件固定是无 BOM 的 UTF-8。',
          ],
        },
        {
          h: 'SRT 与 WebVTT 核心差异速查',
          table: {
            headers: ['对比项', 'SRT (.srt)', 'WebVTT (.vtt)'],
            rows: [
              ['首行内容', '序号（1）', '必须为 WEBVTT'],
              ['毫秒分隔符', '逗号（,）', '句点（.）'],
              ['序号要求', '必须编号', '可选'],
              ['位置设置（line、position、align）', '不支持', '支持，写在时间行后面'],
              ['NOTE、STYLE、REGION 块', '不支持', '支持（STYLE 必须在第一条字幕之前）'],
              ['HTML5 <track>', '浏览器不原生支持', '网页标准格式'],
              ['YouTube 与剪辑软件', '几乎全平台支持', 'YouTube 与现代网页播放器支持'],
            ],
          },
        },
        {
          h: 'VTT 独有的设置项值得知道',
          p: [
            'WebVTT 能表达 SRT 做不到的东西。时间行后面可以跟 <code>line:0</code>（置顶）、<code>position:10%</code>、<code>align:start</code> 这类设置；<code>NOTE</code> 块是写给审校看的注释；<code>STYLE</code> 块可以放针对 <code>::cue</code> 的 CSS，但所有 STYLE 块都必须放在第一条字幕之前。浏览器认识这些特性；YouTube 帮助页则把它的 WebVTT 支持描述为初期实现，定位可用、样式支持有限。',
            '如果原始文件是 .ass，而且带置顶的招牌字幕，请直接用 <a href="/zh/ass-to-vtt/">ASS 转 VTT</a> 转成 WebVTT，不要先转 SRT：SRT 没有位置设置字段，经过 SRT 这些信息会丢失。反过来，如果源文件的时间轴有重叠，先用 <a href="/zh/subtitle-timing-fixer/">时间轴修复</a> 修好再转：SRT 转 VTT 转换器会原样保留每一条时间，不会自动裁掉重叠。',
          ],
        },
        {
          h: '上传前的检查流程',
          list: [
            '用 <a href="/zh/srt-to-vtt/">SRT 转 VTT</a> 完成格式转换（剪辑软件需要 SRT 时反向用 <a href="/zh/vtt-to-srt/">VTT 转 SRT</a>）。',
            '如果字幕来自转录工具并带多余标记，先用 <a href="/zh/subtitle-cleaner/">字幕清理</a> 去掉噪音标签。',
            '时间重叠或结束时间早于开始时间，先用 <a href="/zh/subtitle-timing-fixer/">时间轴修复</a> 修好。',
            '最后跑一遍 <a href="/zh/subtitle-preflight/">上传前预检</a>，把零时长、重叠和过长行一次性抓出来。',
          ],
        },
        {
          h: '常见问题（FAQ）',
          list: [
            '<strong>直接把 .srt 后缀改成 .vtt 行不行？</strong>不行。改名不会补上 WEBVTT 行，也不会把时间戳里的逗号变成句点、去掉序号。请用转换器，或者按上面的 6 步手工改。',
            '<strong>YouTube 接受 .vtt 字幕文件吗？</strong>接受。YouTube 帮助页把 WebVTT (.vtt) 列为支持的高级字幕格式之一，和 SRT、SBV 并列。页面说明它支持定位、样式能力有限，所以在 YouTube 上用 &lt;b&gt;/&lt;i&gt;/&lt;u&gt; 这种简单标记比 STYLE 块更稳妥。',
            '<strong>为什么轨道加载了却一条字幕都不显示？</strong>文件里补了 WEBVTT 行、时间戳却还是逗号时，浏览器可能触发加载成功，但实际解析出 0 条字幕。检查时间戳是不是句点、每条字幕时长是不是大于 0。',
            '<strong>WebVTT 里时间重叠算不算格式错误？</strong>规范本身允许字幕（非章节轨）时间重叠，但很多播放器同一时刻只显示一条，上传校验器也会标记重叠，所以裁掉最稳妥。',
            '<strong>想一次转整个文件夹怎么办？</strong>用 <a href="/zh/batch-subtitle-processor/">字幕批量处理</a>，一次最多处理 50 个文件，全部在本机完成。',
          ],
        },
        {
          h: '相关指南',
          list: [
            '<a href="/zh/guides/fix-subtitle-out-of-sync-offset-drift/">字幕不同步：区分固定偏移与帧率漂移</a>——文件格式没问题，但字幕出现的时间点不对时看这篇。',
            '<a href="/zh/guides/shorts-reels-tiktok-caption-line-length/">竖屏短视频字幕行长规范</a>——给 Shorts、Reels、TikTok 做字幕而不是 16:9 网页播放器时看这篇。',
          ],
        },
      ],
    },
  },
  {
    slug: 'fix-subtitle-out-of-sync-offset-drift',
    category: 'timing',
    published: '2026-12-20',
    relatedTools: ['subtitle-timing-fixer', 'subtitle-preflight'],
    en: {
      title: 'Subtitles Out of Sync? Fix Offset vs Frame Rate – Subrick',
      meta: 'Diagnose out-of-sync captions: a constant offset, 23.976 vs 25 fps frame-rate drift, or a different cut — with exact timing ratios and step-by-step fixes.',
      h1: 'Subtitles Out of Sync? Tell Constant Offset Apart from Frame-Rate Drift',
      summary: 'Before shifting timestamps blindly, check three cues—start, middle and end. That single check tells you whether a fixed shift works or your file is drifting by frame rate.',
      readTime: '8 min read',
      updated: '26 December 2026',
      ctaLabel: 'Open Subtitle Timing Fixer',
      ctaToolPath: '/subtitle-timing-fixer/',
      sections: [
        {
          h: 'The 60-second diagnosis (check 3 cues)',
          figure: {
            src: '/images/guides/offset-vs-drift-timeline.webp',
            width: 1440,
            height: 842,
            alt: 'Chart of subtitle lag over ten minutes: the blue OFFSET line stays flat at +2.0 s at 0:00, 5:00 and 10:00, while the red DRIFT line rises from 0 s at 0:00 to +12.8 s at 5:00 and +25.6 s at 10:00 (23.976 to 25 fps, ×1.0427).',
            caption: 'A constant offset is the same gap at 0:00, 5:00 and 10:00, so one shift fixes every cue. Frame-rate drift grows along the video (+12.8 s at 5 min, +25.6 s at 10 min for 25 → 23.976 fps), so a single shift only lines up one point.',
          },
          p: [
            'Pick one clear spoken line near the start of the video, one near the middle, and one near the end. Write down how many seconds early or late the caption appears at each spot.',
            'Once you know the pattern, a fixed offset is a one-number fix in the <a href="/subtitle-timing-fixer/">Subtitle Timing Fixer</a>. Frame-rate drift cannot be repaired with one offset, because the gap grows along the video; the sections below show how to rescale those timestamps.',
          ],
          table: {
            headers: ['Problem type', 'Start / Middle / End gap', 'Root cause', 'Right fix'],
            rows: [
              ['Constant offset', '+1.5 s / +1.5 s / +1.5 s', 'Trimmed intro, extra logo or ad slate', 'Shift every cue by one fixed offset (-1.5 s).'],
              ['Progressive drift', '0 s / +2.1 s / +4.3 s', '25 fps (PAL) vs 23.976 fps (film) mismatch', 'Rescale timestamps by the frame-rate ratio.'],
              ['Jump at one scene', '0 s / 0 s / +8.0 s', 'Different edit or removed break mid-video', 'Shift only cues from that timestamp onward.'],
            ],
          },
        },
        {
          h: 'How to measure the gap at each cue',
          list: [
            'Open the video in a player that shows the current time to the millisecond, or step through it frame by frame.',
            'Pause on the first frame where a clear phrase starts and note the video time, for example 00:00:12.400. Find the same caption in your subtitle file: its start time might be 00:00:13.900. The difference is +1.5 s, so the caption appears 1.5 s late (after the speech).',
            'Repeat near the middle and near the end. Keep the wording consistent: “late” means the caption appears after the speech, “early” means the text shows before anyone speaks.',
            'Compare the three numbers: identical gaps mean a constant offset, a gap that grows steadily means frame-rate drift, and one sudden jump means a different cut or an inserted segment.',
          ],
        },
        {
          h: 'Worked example 1: a constant offset',
          figure: {
            src: '/images/guides/timing-fixer-result-en.webp',
            width: 1074,
            height: 2190,
            narrow: true,
            alt: 'Subrick’s Subtitle Timing Fixer after shifting 5 cues 8 seconds earlier: Applied 5 timing changes, Changes 5, Warnings 0, and the first two cues at 00:00:02,000 and 00:00:05,600 with changed times highlighted in blue.',
            caption: 'A 5-cue test file shifted 8 seconds earlier in the Subtitle Timing Fixer: the first cue at 00:00:10,000 becomes 00:00:02,000. Every changed time is highlighted in blue before you download.',
          },
          p: [
            'A common case: the subtitle file was made for the full stream with an 8-second intro, and the version you are captioning starts straight at the talk. Every cue is 8 seconds late. You measure +8.0 s at the start, +8.0 s in the middle and +8.0 s at the end, so you move everything 8 seconds earlier.',
            'Open the <a href="/subtitle-timing-fixer/">Subtitle Timing Fixer</a>, drop the file and choose the shift direction and amount. The field accepts seconds (8), milliseconds (8000ms) or a timestamp (00:00:08,000). A cue at 00:00:10,000 becomes 00:00:02,000; a cue at 00:00:12,000 becomes 00:00:04,000. Every changed time is highlighted before you download.',
          ],
          list: [
            '<strong>Subtitles appear too early</strong> (text shows before the actor speaks): shift later with a positive value, e.g. +1.2 s.',
            '<strong>Subtitles appear too late</strong> (the actor finishes before the text appears): shift earlier, e.g. 1.2 s earlier (a signed −1.2 s).',
            'If shifting earlier pushes the opening cue below 00:00:00,000, the fixer clamps a start that crosses zero to 0:00.0 and drops any cue that ends at or before zero, so glance at the first lines of the preview and remove leftovers if needed.',
          ],
        },
        {
          h: 'Worked example 2: frame-rate drift (23.976 vs 25 fps)',
          p: [
            'A subtitle file made for a 25 fps PAL broadcast played against a 23.976 fps film transfer drifts by about 4.3%: after one hour the caption is roughly 153.8 seconds late (2 min 34 s), and after ten minutes about 25.6 seconds late. Shifting once only moves where the error starts.',
            'The rule is: new time = old time × (source frame rate ÷ target frame rate). For subtitles made for 25 fps that must match a 23.976 fps video, multiply by 25 ÷ 23.976 = 1.04271. A cue at 00:10:00,000 (600 s) becomes 600 × 1.04271 = 625.626 s, or 00:10:25.626. A cue at 00:50:00,000 (3000 s) becomes 3128.13 s, or 00:52:08.130.',
            'Going the other way — a 23.976 fps subtitle file used on a 25 fps timeline — multiply by 23.976 ÷ 25 = 0.95904. The same 00:10:00,000 cue becomes 575.424 s, or 00:09:35.424.',
          ],
          table: {
            headers: ['Subtitle timeline → video timeline', 'Multiply timestamps by', 'Drift after 10 min', 'Drift after 60 min'],
            rows: [
              ['23.976 → 24.000', '1.0010', '+0.6 s', '+3.6 s late'],
              ['24.000 → 23.976', '0.9990', '−0.6 s', '−3.6 s early'],
              ['25.000 → 23.976', '1.0427', '+25.6 s', '+153.8 s (2 min 34 s) late'],
              ['23.976 → 25.000', '0.9590', '−24.6 s', '−147.5 s (2 min 28 s) early'],
              ['29.970 → 25.000', '0.8342', '−99.5 s', '−597 s (nearly 10 min) early'],
            ],
          },
        },
        {
          h: 'How to rescale timestamps step by step',
          p: [
            'The Subrick Timing Fixer applies a fixed shift, repairs overlaps and limits cue durations; it does not multiply every timestamp by a ratio. When your file has frame-rate drift, rescale it first with a spreadsheet and then use the fixer for a final nudge.',
          ],
          list: [
            'Convert each timestamp to milliseconds: hours × 3,600,000 + minutes × 60,000 + seconds × 1000 + milliseconds. For example, 00:10:00,000 is 600,000 ms.',
            'Multiply by the ratio from the table above and round to the nearest millisecond. 600,000 × 1.04271 = 625,626 ms.',
            'Convert the result back to HH:MM:SS,mmm: 625,626 ms is 00:10:25,626. Repeat for every start and end time.',
            'Paste the rescaled cues back into the subtitle file, then open it in the <a href="/subtitle-timing-fixer/">Timing Fixer</a> for any remaining small shift and overlap repair.',
            'Some desktop subtitle editors also offer a time-stretch or speed-scale command; its name and availability differ by app and version, so check the timing menu and keep a backup of the original file.',
          ],
        },
        {
          h: 'How to find your video’s frame rate',
          list: [
            'MediaInfo (free) lists the frame rate on the video track, for example 23.976 or 25.000.',
            'With ffprobe: <code>ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of default=nw=1 video.mp4</code> prints a fraction such as <code>24000/1001</code> (23.976) or <code>25/1</code>.',
            'In an editor, the sequence or project settings show the timebase: 23.976, 24, 25, 29.97 or 30.',
            'Phone recordings and streamed files can use a variable frame rate. Confirm the rate on a desktop copy of the original file before trusting a ratio.',
          ],
        },
        {
          h: 'Jump at one cut: split and shift',
          list: [
            'If the gap is 0 s through the first half and +8 s after one scene, the subtitle file belongs to a different edit — an ad break or an introduction was removed in one of the versions.',
            'Find the first cue after the cut. Split the file there in a text editor: keep the cues before the cut in one file and the rest in a second file.',
            'Shift only the second file by the measured amount in the Timing Fixer, then paste the two parts back together in order.',
            'Check that the last cue of the first part does not overlap the first cue of the second, then run Subtitle Preflight.',
          ],
        },
        {
          h: 'After the fix: a 4-point check',
          list: [
            'Check the same three cues again: start, middle and end.',
            'Confirm no cue starts before 00:00:00,000 or ends before it starts. The fixer removes cues pushed entirely before zero and clamps starts at 0:00.0, so look at the first lines.',
            'Repair overlaps: the fixer trims the earlier cue to end 1 ms before the next begins (the gap is adjustable).',
            'Check reading speed with <a href="/subtitle-line-checker/">Line Checker</a>, or run <a href="/subtitle-preflight/">Subtitle Preflight</a> to catch overlaps, zero durations, long lines and CPS in one pass.',
          ],
        },
        {
          h: 'When the file is fine and the player is not',
          list: [
            'If audio is late only through a TV soundbar or Bluetooth headphones, the delay is in playback, not in the subtitle file. Check the TV’s audio-delay or A/V-sync setting first.',
            'If one player is off while the desktop file is right, that player may be applying its own offset. Test the same file in a second player before retiming anything.',
          ],
        },
        {
          h: 'Frequently asked questions',
          list: [
            '<strong>My subtitles are 2 seconds late everywhere. Do I enter +2 or −2?</strong> If the caption appears after the speech, it must move earlier: choose the “earlier” direction and enter 2 (or 2000ms). If the text appears before the voice, move it later. The fixer takes a positive amount and a direction.',
            '<strong>Can I fix frame-rate drift with a single shift?</strong> No. One offset lines up a single moment and leaves the rest wrong, because the error grows evenly along the video. Rescale first, then fine-tune with a small shift.',
            '<strong>Which ratio do I use for 25 fps to 23.976 fps?</strong> Multiply old timestamps by 25 ÷ 23.976 = 1.04271. For 23.976 to 25, multiply by 23.976 ÷ 25 = 0.95904. The table above lists the common pairs.',
            '<strong>Why does drift look like about 4%?</strong> Because 25 ÷ 23.976 = 1.0427, a 4.27% speed difference. Over ten minutes that adds up to about 25.6 seconds, and over an hour about 153.8 seconds.',
            '<strong>Does Subrick rescale timestamps?</strong> The current Subrick timing tools apply a fixed shift and repair overlaps, invalid times and odd durations; they do not multiply timestamps by a ratio. Use the spreadsheet steps above for drift, then the Timing Fixer for the last small adjustment.',
          ],
        },
        {
          h: 'Related guides',
          list: [
            '<a href="/guides/fix-srt-to-vtt-youtube-errors/">How to fix SRT to VTT errors</a> — if the file is rejected by a player or upload form before timing even matters.',
            '<a href="/guides/youtube-srt-upload-couldnt-process-fix/">YouTube SRT upload “couldn’t process file” fix</a> — when YouTube Studio refuses the retimed file.',
            '<a href="/guides/shorts-reels-tiktok-caption-line-length/">Caption line lengths for Shorts, Reels and TikTok</a> — when you are about to reflow the corrected file for vertical video.',
          ],
        },
      ],
    },
    zh: {
      title: '字幕不同步怎么修：区分固定偏移与帧率漂移 – Subrick',
      meta: '60 秒诊断字幕音画不同步：整段提前/延后、23.976 与 25 fps 帧率漂移，还是剪辑版本不同，附换算比例与修复步骤。',
      h1: '字幕音画不同步？先分清固定偏移还是帧率漂移',
      summary: '盲目整体平移经常修好了开头又错乱了结尾。只要抽查开头、中间、结尾 3 句台词，就能立刻判断该用哪种修法。',
      readTime: '8 分钟阅读',
      updated: '2026 年 12 月 26 日',
      ctaLabel: '打开时间轴修复工具',
      ctaToolPath: '/subtitle-timing-fixer/',
      sections: [
        {
          h: '60 秒诊断表（抽查开头、中间、结尾 3 处）',
          figure: {
            src: '/images/guides/offset-vs-drift-timeline.webp',
            width: 1440,
            height: 842,
            alt: '字幕偏差随片长变化的示意图：蓝色固定偏移线在 0:00、5:00、10:00 三处都停在 +2.0 秒；红色帧率漂移线从 0 秒升到 5:00 的 +12.8 秒和 10:00 的 +25.6 秒（23.976 与 25 fps，×1.0427）。',
            caption: '固定偏移在 0:00、5:00、10:00 三处偏差都一样（+2.0 秒），平移一次就能全部对齐；帧率漂移越往后越大（5 分钟 +12.8 秒、10 分钟 +25.6 秒），只平移一次只能对上一个点。',
          },
          p: [
            '找三句吐字清晰的台词，分别记录开头、中段、结尾处字幕比声音早或晚了多少秒，对照下表直接定位原因。',
            '确认是固定偏移后，打开 <a href="/zh/subtitle-timing-fixer/">字幕时间轴修复</a> 填一个数就能整体平移。帧率漂移只靠一次平移是修不好的，因为偏差会随片长越拉越大，下面会讲怎么按比例缩放时间戳。',
          ],
          table: {
            headers: ['故障类型', '开头 / 中段 / 结尾偏差', '常见原因', '正确修法'],
            rows: [
              ['固定偏移', '+1.5 s / +1.5 s / +1.5 s', '开头剪掉片头、多了 logo 或广告垫片', '整体平移一个固定值（-1.5 s）。'],
              ['渐进漂移', '0 s / +2.1 s / +4.3 s', '25 fps（PAL）与 23.976 fps 帧率不一致', '按帧率比例缩放全部时间戳。'],
              ['某处突然跳偏', '0 s / 0 s / +8.0 s', '中段剪辑版本不同或插播片段', '从出错那一句开始做分段平移。'],
            ],
          },
        },
        {
          h: '每一步怎么量：记录偏差的方法',
          list: [
            '用能显示到毫秒的播放器打开视频，或者逐帧前后翻看。',
            '停在一句清晰台词刚开口的那一帧，记下视频当前时间，例如 00:00:12.400；再到字幕文件里找同一句的开始时间，比如是 00:00:13.900。两者相差 +1.5 秒，说明字幕比人声晚了 1.5 秒（出现在说话之后）。',
            '在片中和片尾各重复一次。全程保持同一个口径：「晚」指字幕出现在说话之后，「早」指话还没开口字就出来了。',
            '比较三个数字：偏差处处相同是固定偏移；偏差一路变大是帧率漂移；某一处突然跳一大截是剪辑版本不同或中间插了片段。',
          ],
        },
        {
          h: '算例一：固定偏移怎么修',
          figure: {
            src: '/images/guides/timing-fixer-result-zh.webp',
            width: 1074,
            height: 2190,
            narrow: true,
            alt: 'Subrick 时间轴修复工具中文界面实测：把 5 条字幕整体提前 8 秒后显示“已应用 5 处时间轴修改”，字幕条数 5、修改 5、提醒 0，前两条字幕的开头和结束时间以蓝色标出，分别为 00:00:02,000–00:00:05,400 和 00:00:05,600–00:00:09,000。',
            caption: '用一条 5 句的测试字幕整体提前 8 秒：原先 00:00:10,000 的第一句变成 00:00:02,000，下载前每条改过的时间都以蓝色高亮。',
          },
          p: [
            '最常见的场景：字幕文件是照着带 8 秒片头的完整直播做的，而你手头这一版直接从正片开始。于是每句字幕都晚了 8 秒：开头 +8.0 s、中段 +8.0 s、结尾 +8.0 s，那就整体往前挪 8 秒。',
            '打开 <a href="/zh/subtitle-timing-fixer/">字幕时间轴修复</a>，把文件拖进去，选方向和数值。输入框认秒（8）、毫秒（8000ms）和时间码（00:00:08,000）。原来 00:00:10,000 的那句会变成 00:00:02,000，00:00:12,000 的变成 00:00:04,000。下载前每一条改过的时间都会高亮显示。',
          ],
          list: [
            '<strong>字幕出现太早</strong>（还没说话字就出来）：往「延后」方向填正数，如 +1.2 s。',
            '<strong>字幕出现太晚</strong>（说完了字才出来）：往「提前」方向填，如提前 1.2 秒（也就是 −1.2 s）。',
            '往前移得太多时，开头几句可能被推到 00:00:00,000 之前。工具会把跨过零点的开始时间压到 0:00.0，把整条都在零点之前的字幕删掉，所以下载前看一眼预览最前面几条。',
          ],
        },
        {
          h: '算例二：帧率漂移（23.976 与 25 fps）',
          p: [
            '照着 25 fps PAL 电视版做的字幕，放到 23.976 fps 的电影版上，偏差大约是 4.3%：一小时会晚 153.8 秒（2 分 34 秒），十分钟时就已晚了约 25.6 秒。这时候只挪一次，只能对齐开头那一句。',
            '换算是：新时间 = 旧时间 ×（源帧率 ÷ 目标帧率）。25 fps 的字幕配 23.976 fps 视频，就乘 25 ÷ 23.976 = 1.04271。原来 00:10:00,000（600 秒）的台词变成 600 × 1.04271 = 625.626 秒，即 00:10:25.626；原来 00:50:00,000（3000 秒）的变成 3128.13 秒，即 00:52:08.130。',
            '反方向：23.976 fps 的字幕放到 25 fps 时间线上，乘 23.976 ÷ 25 = 0.95904。同样 00:10:00,000 的台词变成 575.424 秒，即 00:09:35.424。',
          ],
          table: {
            headers: ['字幕时间线 → 视频时间线', '时间戳乘以', '10 分钟后偏差', '60 分钟后偏差'],
            rows: [
              ['23.976 → 24.000', '1.0010', '+0.6 秒', '晚约 3.6 秒'],
              ['24.000 → 23.976', '0.9990', '−0.6 秒', '早约 3.6 秒'],
              ['25.000 → 23.976', '1.0427', '+25.6 秒', '晚约 153.8 秒（2 分 34 秒）'],
              ['23.976 → 25.000', '0.9590', '−24.6 秒', '早约 147.5 秒（2 分 28 秒）'],
              ['29.970 → 25.000', '0.8342', '−99.5 秒', '早约 597 秒（近 10 分钟）'],
            ],
          },
        },
        {
          h: '帧率漂移怎么处理：按比例缩放的步骤',
          p: [
            'Subrick 的「时间轴修复」做的是整体平移、修重叠和限制时长，不会把所有时间戳乘以一个比例。遇到帧率漂移，请先用表格软件把时间戳缩放好，再用时间轴修复做最后的微调。',
          ],
          list: [
            '把每条时间戳换成毫秒：时 × 3,600,000 + 分 × 60,000 + 秒 × 1000 + 毫秒。例如 00:10:00,000 就是 600,000 毫秒。',
            '乘以表中的比例，四舍五入到毫秒。600,000 × 1.04271 = 625,626 毫秒。',
            '再换回 时:分:秒,毫秒 格式：625,626 毫秒就是 00:10:25,626。每条的开始时间和结束时间都要算。',
            '把缩放后的字幕贴回文件，再用 <a href="/zh/subtitle-timing-fixer/">时间轴修复</a> 处理剩下的小偏差和重叠。',
            '部分桌面字幕编辑器自带「时间拉伸 / 速度缩放」功能，名字和有没有这个功能因软件与版本而异，用之前先备份原文件。',
          ],
        },
        {
          h: '怎么查视频的帧率',
          list: [
            '免费工具 MediaInfo 会在视频轨上直接列出帧率，例如 23.976 或 25.000。',
            '用 ffprobe：<code>ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate -of default=nw=1 video.mp4</code>，会输出像 <code>24000/1001</code>（即 23.976）或 <code>25/1</code> 这样的分数。',
            '在剪辑软件里看序列 / 项目设置的时间基准：23.976、24、25、29.97 或 30。',
            '手机录制和网络串流的文件可能是可变帧率。用比例换算之前，先在电脑上用原始文件的副本确认帧率。',
          ],
        },
        {
          h: '某处突然跳偏：分段平移',
          list: [
            '如果前半段偏差是 0、过了某个镜头突然变成 +8 秒，说明字幕对应的是另一个剪辑版本，比如其中一版删掉了广告断点或片头。',
            '找到断面之后的第一条字幕，用文本编辑器把文件一分为二：断面之前的存成一个文件，之后的存成第二个文件。',
            '只把第二个文件放进时间轴修复，按量到的偏差平移，然后按顺序把两段拼回去。',
            '确认前一段的最后一条不会和后一段的第一条重叠，再跑一遍上传前预检。',
          ],
        },
        {
          h: '修完后的 4 项复查',
          list: [
            '再抽查同样的三处：开头、中段、结尾。',
            '确认没有早于 00:00:00,000 的开始时间，也没有结束早于开始的字幕。工具会删掉整条被推到零点之前的字幕、把跨过零点的开始时间压到 0:00.0，所以看一眼最前面的几条。',
            '修重叠：时间轴修复会把前一条的结束时间裁到下一条开始前 1 毫秒（间隔可调）。',
            '用 <a href="/zh/subtitle-line-checker/">行长检查</a> 看过长行，或者用 <a href="/zh/subtitle-preflight/">上传前预检</a> 一次查出重叠、零时长、行长和阅读速度问题。',
          ],
        },
        {
          h: '文件没问题、是播放设备的问题',
          list: [
            '如果只有接电视回音壁或蓝牙耳机时声音偏晚，那是播放链路的延迟，不是字幕文件的问题，先查电视的音频延迟 / 音画同步设置。',
            '如果同一个文件电脑上正常、只有某个播放器偏，可能是播放器自己带了偏移，先换一个播放器对照，再决定要不要改文件。',
          ],
        },
        {
          h: '常见问题（FAQ）',
          list: [
            '<strong>字幕整段都晚了 2 秒，该填 +2 还是 −2？</strong>字幕出现在说话之后，就要往「提前」方向移：选提前，填 2（或 2000ms）。字先于人声出现，才往「延后」方向填。输入框填正数，方向单独选。',
            '<strong>帧率漂移能不能靠一次平移修好？</strong>不能。一次平移只能对齐某一个时刻，其他地方还是错的，因为误差是随片长均匀增大的。要先按比例缩放，再用小幅平移微调。',
            '<strong>25 fps 转 23.976 fps 乘哪个数？</strong>旧时间戳乘 25 ÷ 23.976 = 1.04271；反方向 23.976 转 25 则乘 23.976 ÷ 25 = 0.95904。常见组合都列在上面的表里。',
            '<strong>为什么说漂移大约是 4%？</strong>因为 25 ÷ 23.976 = 1.0427，速度差是 4.27%。十分钟就累积成约 25.6 秒，一小时约 153.8 秒。',
            '<strong>Subrick 能自动按比例缩放吗？</strong>目前站内的时间工具是整体平移、修重叠、修无效时间和限制时长，并不做按比例缩放。漂移请按上面的表格步骤缩放，再用时间轴修复做最后微调。',
          ],
        },
        {
          h: '相关指南',
          list: [
            '<a href="/zh/guides/fix-srt-to-vtt-youtube-errors/">SRT 转 VTT 常见报错怎么修</a>——文件在播放器或上传框就被拒收，还没轮到时间问题。',
            '<a href="/zh/guides/youtube-srt-upload-couldnt-process-fix/">YouTube 字幕上传提示 Couldn’t Process File 怎么修</a>——修完时间轴后 YouTube Studio 仍不收文件时看这篇。',
            '<a href="/zh/guides/shorts-reels-tiktok-caption-line-length/">竖屏短视频字幕行长规范</a>——调好同步后要把字幕重排给竖屏视频时看这篇。',
          ],
        },
      ],
    },
  },
  {
    slug: 'shorts-reels-tiktok-caption-line-length',
    category: 'workflow',
    published: '2026-12-20',
    relatedTools: ['shorts-caption-reflow', 'subtitle-line-checker', 'youtube-chapters'],
    en: {
      title: 'Caption Line Length for Shorts, Reels & TikTok – Subrick',
      meta: 'Split SRT or VTT subtitles into 1–3 or 3–4 word captions for Shorts, Reels and TikTok. Times are estimated from each cue. Free, runs in your browser.',
      h1: 'Caption Line Lengths for YouTube Shorts, Reels and TikTok (9:16 Guide)',
      summary: 'Desktop 42-character lines wrap into clunky three-line blocks on a phone. Here are clean character targets, safe-zone rules and a before/after reflow example.',
      readTime: '7 min read',
      updated: '26 December 2026',
      ctaLabel: 'Open Shorts Caption Reflow',
      ctaToolPath: '/shorts-caption-reflow/',
      sections: [
        {
          h: 'Why 16:9 subtitles look broken on vertical video',
          p: [
            'Standard YouTube and broadcast captions target up to 42 characters per line because viewers watch on wide screens. Drop that exact SRT file into a 9:16 edit and words slam against the right-hand like/share buttons or wrap onto three cramped lines over your face.',
            'Use <a href="/shorts-caption-reflow/">Shorts Caption Reflow</a> to re-break long horizontal cues into short vertical beats, then confirm reading speed with <a href="/subtitle-line-checker/">Line Checker</a>.',
          ],
        },
        {
          h: 'Recommended limits by format',
          table: {
            headers: ['Format', 'Target chars / line', 'Max lines', 'Comfort CPS'],
            rows: [
              ['YouTube (16:9)', '38–42', '2', '15–17 chars/sec'],
              ['YouTube Shorts (9:16)', '18–24', '2 (or 1 punchy)', '16–20 chars/sec'],
              ['Instagram Reels (9:16)', '18–22', '2', '16–20 chars/sec'],
              ['TikTok (9:16)', '16–22', '2', '16–20 chars/sec'],
              ['Chinese / Japanese / Korean (9:16)', '8–12 characters', '1–2', 'see the CPS ceilings below'],
            ],
          },
        },
        {
          h: 'What the app interface covers: safe zones on a 1080×1920 frame',
          figure: {
            src: '/images/guides/vertical-safe-zones.webp',
            width: 1350,
            height: 866,
            alt: 'A 9:16 phone frame with red app-interface zones (288 px top, 672 px bottom, 48 px left, 192 px right) around a green caption safe zone, beside a table of TikTok, Reels and Shorts margin numbers.',
            caption: 'Shorts safe zone on a 1080×1920 frame (Google Ads Help numbers: 288 px top, 672 px bottom, 48 px left, 192 px right), with the TikTok and Reels margins in the table beside it.',
          },
          p: [
            'Captions sit on top of the picture, and every vertical app draws its own interface over the edges. The published ad safe-zone guides are the clearest numbers available, and organic posts use a very similar layout. On a 1080×1920 canvas they come out as follows:',
          ],
          table: {
            headers: ['Platform', 'Top margin', 'Bottom margin', 'Left', 'Right'],
            rows: [
              ['TikTok (in-feed template)', '~240 px', '~660 px', '~120 px', '~300 px (action rail)'],
              ['Instagram Reels (Meta Ads Guide)', '14% ≈ 269 px', '35% ≈ 672 px', '6% ≈ 65 px', '6% ≈ 65 px + button column'],
              ['YouTube Shorts (Google Ads Help)', '288 px', '672 px', '48 px', '192 px'],
            ],
          },
          list: [
            'Meta publishes its Reels margins as percentages of the frame: keep at least 14% at the top, 35% at the bottom and 6% on each side clear of text and logos.',
            'Google’s vertical-video safe-zone diagram for Shorts gives pixels on a 1080×1920 frame: 288 px top, 672 px bottom, 48 px left and 192 px right.',
            'TikTok’s in-feed template marks roughly 240 px at the top, 660 px at the bottom and a 300 px action rail on the right; its width and position vary with the placement and the length of the post caption.',
            'The apps change their layouts, and a long post caption pushes the bottom block higher. Treat these numbers as a starting guide and preview the upload inside the app before publishing.',
          ],
        },
        {
          h: 'Where to place vertical captions',
          list: [
            'The most reliable band is the centre or slightly below it: above the bottom caption block and to the left of the right-hand buttons.',
            'Keep a two-line caption within the narrower width left beside the action rail. On Shorts the 192 px right margin leaves about 840 px of usable width at 1080 px wide; 18–24 characters per line fit comfortably there in a bold font.',
            'If you place a title or caption near the top, stay below the top margin — the app puts its tabs and search icon there.',
            'Short, one-line phrases read best on a phone; split longer thoughts instead of shrinking the font.',
          ],
        },
        {
          h: 'Before and after reflow example',
          codeLabel: 'Before (16:9 cue — wraps awkwardly on a phone)',
          code: `1\n00:00:00,000 --> 00:00:03,800\nMost creators leave forty-two character lines intact\nwhen they repurpose long videos into vertical clips.`,
        },
        {
          h: 'After (reflowed into short vertical beats)',
          figure: {
            src: '/images/guides/shorts-reflow-output-en.webp',
            width: 1074,
            height: 1950,
            narrow: true,
            alt: 'Shorts Caption Reflow result for a 2-cue test file: 9 captions ready, with the first two captions timed 00:00:00,000 to 00:00:01,086 and 00:00:01,086 to 00:00:02,088, reading Most creators leave forty-two and character lines intact when.',
            caption: 'Shorts Caption Reflow splits a 2-cue test file into 9 short captions. Each caption takes a share of the original cue’s time (caption 1: 1.086 s, caption 2: 1.002 s) — an estimate, as the note below the options explains.',
          },
          codeLabel: 'After (clean 9:16 rhythm)',
          code: `1\n00:00:00,000 --> 00:00:01,900\nMost creators leave\n42-char lines intact\n\n2\n00:00:01,900 --> 00:00:03,800\nwhen turning long videos\ninto vertical clips.`,
        },
        {
          h: 'How the reflow tool shares time (and why it is an estimate)',
          p: [
            'Shorts Caption Reflow splits each cue into 1–3 word captions, 3–4 word captions or your own word and character limits. It knows when the original cue starts and ends, not when each word is spoken, so it divides the cue’s duration between the pieces in proportion to their text length.',
            'For example, a 3.8-second cue split into three pieces of 24, 20 and 18 visible characters gets roughly 1.47 s, 1.23 s and 1.10 s in that order. A cue that is too short gets fewer, slightly longer captions, and no caption is given zero or negative duration. Chinese, Japanese and Korean text is split by character rather than by space, and a break at punctuation is preferred.',
            'The result is usually within a fraction of a second of the speech, but a fast line can land slightly early or late. Check a few captions in your editor, or adjust them there if exact word timing matters.',
          ],
        },
        {
          h: 'Reading speed: the CPS calculation with examples',
          p: [
            'Reading speed is measured in characters per second (CPS): visible characters ÷ on-screen seconds. YouTube publishes no CPS standard; the presets in Subrick come from the ceilings Netflix publishes for its own timed-text deliveries — 20 CPS for adult English, 17 for children’s English, 9 for Simplified Chinese, 12 for Korean and 4 for Japanese. They are a useful reference on any platform.',
          ],
          list: [
            '<strong>Comfortable:</strong> a 42-character captioned line on screen for 3.5 seconds is 12 CPS — well inside every ceiling.',
            '<strong>Too fast:</strong> two 22-character lines (44 characters) on screen for 1.8 seconds is 24.4 CPS, above the 20 CPS English ceiling. Split the cue into shorter pieces or give each caption more time.',
            '<strong>CJK:</strong> 12 Chinese characters on screen for 1.5 seconds is 8 CPS, inside the 9 CPS Chinese ceiling.',
            'The <a href="/subtitle-line-checker/">Line Checker</a> shows characters per line and lines per cue; <a href="/subtitle-preflight/">Subtitle Preflight</a> adds CPS checks against the presets above.',
          ],
        },
        {
          h: 'Character counting for Chinese, Japanese and Korean',
          p: [
            'The first table’s 16–24 character targets are for space-separated Latin scripts. For CJK text, count characters: each Han character, kana or hangul syllable counts as one. On vertical video 8–12 characters per line is a practical target at a bold caption size, broken at punctuation where possible. For horizontal desktop subtitles Chinese is often capped around 16 characters per line (the Line Checker default suggestion); vertical captions need to be shorter because the text is drawn much larger relative to the frame.',
            'In Shorts Caption Reflow, a limit of 4 means four characters per caption for CJK text, so use a custom limit (for example 10–12) and check the split in the preview.',
          ],
        },
        {
          h: 'Which caption type are you making?',
          list: [
            '<strong>Burned-in captions:</strong> the editor draws them into the video. The line-length and safe-zone rules in this guide apply directly. Most mobile editors import an SRT file and turn each cue into styled text; menu names differ by app and version.',
            '<strong>Platform caption tracks:</strong> YouTube Studio accepts subtitle files (SRT or VTT) for a Short as it does for any video, and viewers turn them on with the player’s CC button. Auto captions on long-form videos and Shorts are generated by YouTube and can be reviewed and corrected in Studio.',
            '<strong>Instagram and TikTok captions:</strong> as of late 2026 these apps generate captions inside the app rather than reading an uploaded SRT, so creators usually burn captions into the video for Reels and TikTok. App features change, so check the current upload screen.',
            '<strong>Karaoke / word-by-word captions:</strong> one to three words timed to each spoken word need word-level timing from an editor or speech tool. A reflowed SRT only shares the original cue’s time and is an estimate.',
          ],
        },
        {
          h: 'Repurposing workflow for creators',
          list: [
            'Keep your master 16:9 SRT intact for YouTube and generate <a href="/youtube-chapters/">YouTube Chapters</a> from the same script.',
            'Fix sync on the master first with <a href="/subtitle-timing-fixer/">Subtitle Timing Fixer</a>; reflowing a file with drift just makes the captions move too.',
            'Run a copy through <a href="/shorts-caption-reflow/">Shorts Caption Reflow</a> tuned to 18–24 characters per line (or 8–12 for CJK).',
            'Check dense sentences in <a href="/subtitle-line-checker/">Line Checker</a> and test the result on a phone-sized preview before exporting.',
          ],
        },
        {
          h: 'Common mistakes to avoid',
          list: [
            'Keeping 42-character lines because they fit on your editing monitor. Check the vertical preview on a phone-sized canvas.',
            'Letting captions collide with the right-hand buttons: on a 1080×1920 TikTok template the action rail takes about 300 px on the right, and Shorts reserves 192 px.',
            'Forgetting that a 16:9 SRT may have three lines in a cue. Run the Line Checker first and fix cues over two lines before you reflow.',
            'Ignoring reading speed. Ten words crammed into 1.2 seconds reads as a flash, no matter how short it looks.',
          ],
        },
        {
          h: 'Frequently asked questions',
          list: [
            '<strong>Which words-per-caption setting should I use?</strong> 1–3 words suits fast music, dance or meme edits; 3–4 words suits talking-head videos and tutorials. For CJK text use a character limit such as 8–12 instead of words.',
            '<strong>Do Shorts, Reels and TikTok accept SRT uploads?</strong> YouTube Studio accepts subtitle files for Shorts through the normal Subtitles page. Instagram and TikTok captions are made in their apps or burned into the video; they do not take an SRT upload.',
            '<strong>How many characters per line for Chinese vertical subtitles?</strong> Aim for 8–12 characters per line, one or two lines. For horizontal subtitles the common suggestion is about 16 characters per line.',
            '<strong>Are the caption times accurate to each word?</strong> No. Each cue’s time is shared between its captions by text length and is labelled as an estimate. Check the result in your editor.',
            '<strong>Which output format should I download?</strong> SRT for most video editors and mobile editing apps; VTT for web players and HTML5 video.',
          ],
        },
        {
          h: 'Related guides',
          list: [
            '<a href="/guides/fix-subtitle-out-of-sync-offset-drift/">Subtitles out of sync: offset vs frame-rate drift</a> — repair sync before you split captions for vertical video.',
            '<a href="/guides/fix-srt-to-vtt-youtube-errors/">How to fix SRT to VTT errors</a> — when you need a .vtt file for an online player instead of SRT.',
          ],
        },
      ],
    },
    zh: {
      title: '竖屏短视频字幕行长规范：Shorts、Reels、TikTok 排版指南 – Subrick',
      meta: '竖屏 9:16 字幕每行放几个字不挡脸？汇总横竖屏字数上限、阅读速度与断行示例，教你把横屏 SRT 一键改成紧凑短视频字幕。',
      h1: '竖屏短视频字幕行长规范（Shorts / Reels / TikTok）',
      summary: '直接把横屏 42 字符的字幕丢进 9:16 视频，很容易变成三行挤在一起还挡按钮。这里给出一份实操字数表、安全区和断行对比示例。',
      readTime: '7 分钟阅读',
      updated: '2026 年 12 月 26 日',
      ctaLabel: '打开短视频字幕重排',
      ctaToolPath: '/shorts-caption-reflow/',
      sections: [
        {
          h: '为什么横屏字幕放到竖屏里会显得拥挤',
          p: [
            '横屏 16:9 视频常见每行 38–42 英文字符；直接搬到手机竖屏 9:16 后，文字不仅容易压到右侧点赞/评论区，还会自动折成三行遮住画面主体。',
            '用 <a href="/zh/shorts-caption-reflow/">短视频字幕重排</a> 可以把长句自动拆成节奏紧凑的短拍，再用 <a href="/zh/subtitle-line-checker/">行长检查</a> 排查阅读速度是否过快。',
          ],
        },
        {
          h: '不同平台建议行长与行数',
          table: {
            headers: ['格式/平台', '每行建议字符数（英文）', '最多行数', '舒适阅读速度'],
            rows: [
              ['YouTube 横屏（16:9）', '38–42', '2 行', '15–17 字符/秒'],
              ['YouTube Shorts（9:16）', '18–24', '2 行（推荐 1 行短句）', '16–20 字符/秒'],
              ['Instagram Reels（9:16）', '18–22', '2 行', '16–20 字符/秒'],
              ['TikTok（9:16）', '16–22', '2 行', '16–20 字符/秒'],
              ['中 / 日 / 韩文（9:16）', '8–12 个汉字', '1–2 行', '见下方阅读速度上限'],
            ],
          },
        },
        {
          h: 'App 界面会盖住哪里：1080×1920 安全区',
          figure: {
            src: '/images/guides/vertical-safe-zones.webp',
            width: 1350,
            height: 866,
            alt: '9:16 竖屏安全区示意图：手机画面四周用红色标出 App 界面遮挡区（顶部 288 px、底部 672 px、左侧 48 px、右侧 192 px），中间绿色为字幕安全区；右侧表格列出 TikTok、Reels、Shorts 的边距数字。',
            caption: '1080×1920 画面上 Shorts 的安全区（Google Ads 帮助的数字：顶部 288 px、底部 672 px、左 48 px、右 192 px），右侧表格对比 TikTok、Reels、Shorts 三家的边距。',
          },
          p: [
            '字幕压在画面上，而每个竖屏 App 都会在画面边缘画自己的界面。各家公开的「广告安全区」是能拿到的最具体数字，自然流量帖子的布局也差不多。换算到 1080×1920 画布：',
          ],
          table: {
            headers: ['平台', '顶部留空', '底部留空', '左侧', '右侧'],
            rows: [
              ['TikTok（信息流模板）', '约 240 px', '约 660 px', '约 120 px', '约 300 px（右侧按钮栏）'],
              ['Instagram Reels（Meta 广告指南）', '14% ≈ 269 px', '35% ≈ 672 px', '6% ≈ 65 px', '6% ≈ 65 px，另加按钮列'],
              ['YouTube Shorts（Google Ads 帮助）', '288 px', '672 px', '48 px', '192 px'],
            ],
          },
          list: [
            'Meta 给 Reels 的边距是按画面百分比写的：顶部至少留 14%、底部 35%、左右各 6% 不放文字和 logo。',
            'Google 给 Shorts 的竖屏安全区图按 1080×1920 给出像素：顶部 288 px、底部 672 px、左 48 px、右 192 px。',
            'TikTok 信息流模板在顶部标了约 240 px、底部约 660 px，右侧按钮栏约 300 px；按钮栏的宽度和位置会随投放位置和文案长度变化。',
            '各家界面会改版，帖子文案很长时底部区域还会往上长。把上面的数字当起点，发布前一定在 App 里预览一遍。',
          ],
        },
        {
          h: '竖屏字幕放哪儿最稳',
          list: [
            '最稳的位置是画面正中或略偏下：在底部文案区之上、右侧按钮列左边。',
            '两行字幕要收在按钮列左侧剩下的宽度里。Short 在 1080 px 宽时右侧留掉 192 px，可用宽度约 840 px，字号加粗时每行 18–24 个英文字符放得下。',
            '标题或字幕放得靠上时，要躲开顶部留空，那里是 App 的标签栏和搜索图标。',
            '手机上看，一行短句最舒服；句子长就拆开，不要靠缩小字号硬塞。',
          ],
        },
        {
          h: '重排前后对比示例',
          codeLabel: '重排前（横屏长行，竖屏会折成三行）',
          code: `1\n00:00:00,000 --> 00:00:03,800\nMost creators leave forty-two character lines intact\nwhen they repurpose long videos into vertical clips.`,
        },
        {
          h: '重排后（紧凑竖屏节奏）',
          figure: {
            src: '/images/guides/shorts-reflow-output-zh.webp',
            width: 1074,
            height: 1950,
            narrow: true,
            alt: '短视频字幕重排中文界面对一条 2 句测试字幕的结果：显示“已切成 9 个短句”、2 条字幕 → 9 个短句、字幕条数 9，前两条时间为 00:00:00,000 到 00:00:01,086 和 00:00:01,086 到 00:00:02,088，文字分别是 Most creators leave forty-two 和 character lines intact when。',
            caption: '短视频字幕重排把一条 2 句的测试字幕拆成 9 条短字幕：每条按文字长度分摊原字幕时间（第 1 条 1.086 秒，第 2 条 1.002 秒），属于估算。',
          },
          codeLabel: '重排后（适合 9:16 安全区）',
          code: `1\n00:00:00,000 --> 00:00:01,900\nMost creators leave\n42-char lines intact\n\n2\n00:00:01,900 --> 00:00:03,800\nwhen turning long videos\ninto vertical clips.`,
        },
        {
          h: '重排工具怎么分摊时间（为什么只是估算）',
          p: [
            '短视频字幕重排可以把每条字幕拆成「1–3 个词」「3–4 个词」或自定义的字数和字符上限。工具只知道原来那条字幕的开始和结束时间，并不知道每个词什么时候说出来，所以按文字长度比例把这段时间分给各个小字幕。',
            '举个例子：一条 3.8 秒的字幕拆成 24、20、18 个可见字符的三段，分别大约分到 1.47 秒、1.23 秒、1.10 秒。太短放不下所有小字幕的条目会自动合并成更少、稍长的几条，不会出现零时长或负时长。中文、日文、韩文按字拆而不是按空格拆，优先在标点处断开。',
            '拆分后的时间通常和实际说话相差不到一秒，但语速快的句子可能略早或略晚。在意逐词卡点的话，导入剪辑软件后再抽查几条微调。',
          ],
        },
        {
          h: '阅读速度：CPS 怎么算（附算例）',
          p: [
            '阅读速度用每秒字符数（CPS）衡量：可见字符数 ÷ 在屏时长（秒）。YouTube 没有公开 CPS 标准；Subrick 里的预设来自 Netflix 对自己交付字幕的上限：英文成人 20 CPS、英文儿童 17、简体中文 9、韩文 12、日文 4。放在任何平台上都可以当参考线。',
          ],
          list: [
            '<strong>舒适：</strong>一行 42 个字符停 3.5 秒，约 12 CPS，远低于各种上限。',
            '<strong>太快：</strong>两行各 22 个字符（共 44 个）只停 1.8 秒，就是 24.4 CPS，超过英文 20 CPS 上限。把这条拆短，或者让每条多停一会儿。',
            '<strong>中日韩文：</strong>12 个汉字停 1.5 秒是 8 CPS，在中文 9 CPS 上限之内。',
            '<a href="/zh/subtitle-line-checker/">行长检查</a> 显示每行字符数和每条行数；<a href="/zh/subtitle-preflight/">上传前预检</a> 会按上面的预设检查 CPS。',
          ],
        },
        {
          h: '中文、日文、韩文怎么数行长',
          p: [
            '第一张表的 16–24 个字符是对空格分词的语言说的。中日韩文按字数算：每个汉字、假名、谚文音节都算 1 个字。竖屏视频用加粗字幕时，每行 8–12 个字比较合适，尽量在标点处断行。横屏桌面字幕一般建议中文每行不超过 16 个字（行长检查的内置提示）；竖屏字幕要更短，因为字相对画面画得更大。',
            '在短视频字幕重排里，限制填 4 对中日韩文的意思是每条字幕 4 个字，所以要选自定义上限（例如 10–12），然后到预览里检查拆分结果。',
          ],
        },
        {
          h: '你要做的是哪种字幕？',
          list: [
            '<strong>烧进画面的字幕：</strong>由剪辑软件直接画在视频里，本指南的字数规则和安全区都直接用得上。多数手机剪辑 App 支持导入 SRT 文件并把每条字幕变成可调样式，菜单名字因 App 和版本而异。',
            '<strong>平台字幕轨：</strong>YouTube Studio 可以像给普通视频加字幕一样，给 Short 上传 SRT 或 VTT 字幕文件，观众在播放器里打开 CC 才看到。长视频和 Shorts 的自动字幕由 YouTube 生成，可以在 Studio 里检查修改。',
            '<strong>Instagram 与 TikTok 字幕：</strong>截至 2026 年底，这两个 App 是在 App 内生成字幕，不读取上传的 SRT，所以创作者通常把字幕烧进视频再发 Reels 和 TikTok。App 功能会变，上传前看一下当前界面。',
            '<strong>逐词卡点字幕：</strong>每 1–3 个词跟着说话出现的卡拉 OK 式字幕，需要剪辑软件或语音工具的逐词时间轴。重排出来的 SRT 只是按长度分摊原字幕时间，属于估算。',
          ],
        },
        {
          h: '创作者复用工作流',
          list: [
            '横屏主版保留给 YouTube，并顺手用同一份字幕生成 <a href="/zh/youtube-chapters/">YouTube 章节</a>。',
            '先在主版上用 <a href="/zh/subtitle-timing-fixer/">时间轴修复</a> 调好同步；带漂移的文件拿去重排，字幕只会越拆越偏。',
            '复制一份丢进 <a href="/zh/shorts-caption-reflow/">短视频字幕重排</a>，目标行长设为 18–24 字符（中日韩文 8–12 字）。',
            '最后用 <a href="/zh/subtitle-line-checker/">行长检查</a> 过一遍过密句子，导出前在手机尺寸预览里看效果。',
          ],
        },
        {
          h: '常见错误',
          list: [
            '看着电脑剪辑界面觉得 42 字符一行没问题——一定放到手机尺寸的竖屏预览里看。',
            '字幕压到右侧按钮：1080×1920 的 TikTok 模板右侧按钮栏约占 300 px，Shorts 右侧留 192 px。',
            '忘了横屏 SRT 可能有一条三行的字幕。重排前先用行长检查把超过两行的条目修掉。',
            '不管阅读速度。十个词挤进 1.2 秒，看着再短也是闪一下。',
          ],
        },
        {
          h: '常见问题（FAQ）',
          list: [
            '<strong>每条字幕设几个词合适？</strong>节奏快的音乐、舞蹈、梗图视频用 1–3 个词；口播和教程用 3–4 个词。中日韩文改用字符数上限，例如 8–12 个字。',
            '<strong>Shorts、Reels、TikTok 能直接上传 SRT 吗？</strong>YouTube Studio 可以在常规的「字幕」页面给 Short 上传字幕文件。Instagram 和 TikTok 的字幕是在 App 里生成或烧进视频的，不接受 SRT 上传。',
            '<strong>中文竖屏字幕每行几个字？</strong>每行 8–12 个字，一或两行。横屏字幕一般建议每行 16 个字左右。',
            '<strong>拆分后的时间是逐词精确的吗？</strong>不是。每条字幕的时长按文字长度分给各个小字幕，属于估算，导入剪辑软件后要抽查。',
            '<strong>下载 SRT 还是 VTT？</strong>多数剪辑软件和手机剪辑 App 用 SRT；网页播放器和 HTML5 视频用 VTT。',
          ],
        },
        {
          h: '相关指南',
          list: [
            '<a href="/zh/guides/fix-subtitle-out-of-sync-offset-drift/">字幕不同步：区分固定偏移与帧率漂移</a>——把字幕拆给竖屏之前，先把同步修好。',
            '<a href="/zh/guides/fix-srt-to-vtt-youtube-errors/">SRT 转 VTT 常见报错怎么修</a>——网页播放器要 .vtt 而不是 SRT 时看这篇。',
          ],
        },
      ],
    },
  },
  {
    slug: 'premiere-pro-srt-import-errors',
    category: 'convert',
    published: '2026-12-22',
    relatedTools: ['subtitle-preflight', 'subtitle-cleaner', 'vtt-to-srt'],
    en: {
      title: 'Premiere Pro SRT Import Error: “Generic Error” Fix – Subrick',
      meta: 'Fix Premiere Pro’s generic error when importing an SRT: dot milliseconds, missing blank lines, zero-length cues, overlaps, old encodings and stale cache.',
      h1: 'Premiere Pro Won’t Import Your SRT? Fix the Generic Import Error',
      summary: 'Premiere Pro expects strict SubRip: comma milliseconds, a blank line between every cue and valid, non-overlapping times. Here is how to tell a renamed WebVTT file from a broken SRT and repair all of it in one pass.',
      readTime: '5 min read',
      updated: '22 December 2026',
      ctaLabel: 'Open Subtitle Preflight',
      ctaToolPath: '/subtitle-preflight/',
      sections: [
        {
          h: 'Why Premiere Pro shows a generic import error',
          figure: {
            src: '/images/guides/premiere-import-flow.webp',
            width: 1496,
            height: 1369,
            alt: 'Flowchart from Premiere Pro’s generic import error: check line 1 — WEBVTT goes through VTT to SRT, a cue number goes straight to Subtitle Preflight, which repairs comma milliseconds, missing blank lines, zero-length or reversed cues and the UTF-8 BOM before importing.',
            caption: 'The Premiere Pro import fix on one page: check line 1, convert a WebVTT file with VTT to SRT, then run Subtitle Preflight — it repairs comma milliseconds, blank lines between cues, zero-length or reversed cues and the BOM in one pass.',
          },
          p: [
            'When Premiere Pro refuses an <code>.srt</code> with “the importer reported a generic error”, the wording is not about your video or your language: it means Premiere could not parse the subtitle file. In practice the file is almost always either WebVTT renamed to <code>.srt</code>, an SRT with missing blank lines between cues, or an SRT whose timestamps break Premiere’s strict reader.',
            'Check line 1 first. If it starts with <code>WEBVTT</code>, the file is WebVTT, not SubRip, even when its name ends in <code>.srt</code>; convert it with <a href="/vtt-to-srt/">VTT to SRT</a>. If line 1 is a cue number, the file is SRT and <a href="/subtitle-preflight/">Subtitle Preflight</a> can repair its blank lines, timing and encoding in one pass.',
          ],
        },
        {
          h: 'Before and after: an SRT Premiere Pro rejects',
          codeLabel: 'Before (dot milliseconds, missing blank line, zero-length and reversed cues)',
          code: `1
00:00:01.250 --> 00:00:04.500
Mañana ágil, café über.
2
00:00:04.000 --> 00:00:07.000
Welcome to the Premiere Pro edit.

3
00:00:08.000 --> 00:00:08.000
This cue has zero duration.

4
00:00:12.000 --> 00:00:10.000
And this one ends before it starts.`,
        },
        {
          h: 'After Subtitle Preflight: import-ready SRT',
          figure: {
            src: '/images/guides/premiere-preflight-output-en.webp',
            width: 1074,
            height: 2630,
            narrow: true,
            alt: 'Subrick’s Subtitle Preflight on the 4-cue broken SRT: Ready to download, 4 cues in → 4 out, highest 17.5 CPS, 0 errors, 3 applied changes (2 cues that ended before they started repaired, 1 overlap trimmed), and before/after diffs for cue 1 (ending at 00:00:03,999) and cue 3 (00:00:08,000 → 00:00:10,000).',
            caption: 'Subtitle Preflight on the 4-cue file from above: 0 errors, 3 applied changes, accents in Mañana ágil, café über kept, cue 1 trimmed to 00:00:03,999 and the zero-length cue 3 repaired to 00:00:08,000 → 00:00:10,000.',
          },
          codeLabel: 'After (exact Subtitle Preflight output: comma milliseconds, blank lines, repaired timing, UTF-8)',
          code: `1
00:00:01,250 --> 00:00:03,999
Mañana ágil, café über.

2
00:00:04,000 --> 00:00:07,000
Welcome to the Premiere Pro edit.

3
00:00:08,000 --> 00:00:10,000
This cue has zero duration.

4
00:00:12,000 --> 00:00:14,000
And this one ends before it starts.`,
        },
        {
          h: 'Symptom, cause and fix',
          table: {
            headers: ['Symptom in Premiere Pro', 'Likely cause in the file', 'Fix'],
            rows: [
              ['Generic import error on a file named .srt', 'Milliseconds use a dot (00:00:05.000), or line 1 starts with WEBVTT', 'If line 1 is WEBVTT, convert with VTT to SRT. Otherwise run Subtitle Preflight, which writes SRT timestamps with commas.'],
              ['Only the first few captions import (half the file)', 'No blank line between cues, so the next cue number and timecode are read as text inside the previous cue', 'Subtitle Preflight starts a new cue at the next timing line and puts a blank line between every cue.'],
              ['Import stops on one cue, or Premiere drops it', 'Zero-length cue (end time equals start) or reversed cue (end earlier than start)', 'Subtitle Preflight repairs invalid cues: it gives them up to 2 seconds, stopping 1 ms before the next cue, and reports any with no room to fix.'],
              ['Two lines flash together or one disappears', 'Overlapping timestamps: Premiere merges adjacent captions when cue 2 starts before cue 1 ends', 'Subtitle Preflight trims cue 1 to end 1 ms before cue 2 starts, or use the Timing Fixer to choose another gap.'],
              ['Accents turn into Ã¡, Ã± or question marks', 'The file was saved in a legacy encoding such as Windows-1252 instead of UTF-8', 'Subtitle Preflight reads UTF-8, UTF-16 with BOM and common legacy encodings, warns when it had to fall back, and writes UTF-8 without BOM.'],
              ['The same broken file returns after re-importing', 'Premiere keeps a cached copy of a previous import with the same file name', 'Rename the file before importing again, or clear Premiere’s media cache.'],
            ],
          },
        },
        {
          h: 'Premiere Pro import checklist',
          list: [
            'Check line 1: if it starts with <code>WEBVTT</code>, convert with <a href="/vtt-to-srt/">VTT to SRT</a>; do not just rename the extension.',
            'Run <a href="/subtitle-preflight/">Subtitle Preflight</a> on the .srt. It fixes blank lines, dot timestamps, reversed and zero-length cues and overlaps, and downloads a UTF-8 file in the same format.',
            'Leave “Merge short fragments” off if Premiere must keep your exact cue breaks; by default Preflight joins neighbouring cues within 300 ms when the combined text still fits the line limits.',
            'Use <a href="/subtitle-cleaner/">Subtitle Cleaner</a> when you only want to strip <code>&lt;font&gt;</code> tags, double spaces and empty cues without any timing repair.',
            'Rename the file before re-importing so Premiere does not reuse its cached copy.',
            'Confirm the result is saved as .srt with UTF-8 encoding, then import it as a caption track in Premiere Pro.',
          ],
        },
      ],
    },
    zh: {
      title: 'Premiere Pro 导入 SRT 报错：Generic Error 怎么修 – Subrick',
      meta: 'Premiere Pro 导入 SRT 字幕报 generic error？逐项排查句点毫秒、缺空行、零时长/倒置时间码、时间重叠、非 UTF-8 编码和媒体缓存，附修复前后对比。',
      h1: 'Premiere Pro 导入 SRT 报错？修好 Generic Error 的完整指南',
      summary: 'Premiere Pro 只认严格的 SubRip：逗号毫秒、每条字幕之间有空行、每条时间码有效且不重叠。这里教你先分清“改了后缀的 WebVTT”和“坏掉的 SRT”，再一次性修好。',
      readTime: '5 分钟阅读',
      updated: '2026 年 12 月 22 日',
      ctaLabel: '打开字幕预检',
      ctaToolPath: '/subtitle-preflight/',
      sections: [
        {
          h: '为什么 Premiere Pro 会报 generic import error',
          figure: {
            src: '/images/guides/premiere-import-flow.webp',
            width: 1496,
            height: 1369,
            alt: 'Premiere Pro 导入报错排查流程图：报 generic import error 时先看第 1 行，是 WEBVTT 就走 VTT 转 SRT，是序号就交给字幕预检，一次修好逗号毫秒、缺空行、零时长/倒置时间码和 UTF-8 BOM，再导入 Premiere Pro。',
            caption: '一张图看懂 Premiere Pro 导入报错的修法：先看第 1 行，WEBVTT 文件走 VTT 转 SRT，普通 SRT 交给字幕预检，一次修好逗号毫秒、空行、零时长或倒置的时间码和 BOM。',
          },
          p: [
            'Premiere Pro 导入 <code>.srt</code> 时提示 “the importer reported a generic error”，不是你视频或语言的问题，而是它读不懂字幕文件结构。最常见的原因有三类：把 WebVTT 文件直接改名成了 <code>.srt</code>；SRT 两条字幕之间少了空行；或者时间码不符合 Premiere 的严格格式。',
            '先看第 1 行。如果以 <code>WEBVTT</code> 开头，那它其实是 WebVTT 而不是 SubRip，哪怕扩展名是 <code>.srt</code>，请用 <a href="/zh/vtt-to-srt/">VTT 转 SRT</a> 转换。如果第 1 行是序号，那就是 SRT，可以直接丢进 <a href="/zh/subtitle-preflight/">字幕预检</a>，一次修好空行、时间码和编码。',
          ],
        },
        {
          h: '前后对比：Premiere Pro 拒绝导入的 SRT',
          codeLabel: '修改前（句点毫秒、缺空行、零时长和倒置时间码）',
          code: `1
00:00:01.250 --> 00:00:04.500
欢迎回到本期剪辑教程。
2
00:00:04.000 --> 00:00:07.000
今天来修 Premiere 导入 SRT 的报错。

3
00:00:08.000 --> 00:00:08.000
这条字幕时长为零。

4
00:00:12.000 --> 00:00:10.000
这条结束时间早于开始时间。`,
        },
        {
          h: '经过字幕预检后的可导入 SRT',
          figure: {
            src: '/images/guides/premiere-preflight-output-zh.webp',
            width: 1074,
            height: 3035,
            narrow: true,
            alt: 'Subrick 字幕预检中文界面处理这条 4 句坏 SRT 的结果：无错误 · 1 条建议、4 条 → 4 条 · 最高 8.3 CPS、字幕条数 4、错误 0、建议 1、已修改 3（修复 2 条结束早于开始的字幕、裁剪 1 处重叠），建议提示第 2 条第 1 行 25 个字符超过上限 16，并对比第 1 句（结束改为 00:00:03,999）和第 3 句（00:00:08,000 → 00:00:10,000）。',
            caption: '用上面那条 4 句坏 SRT 实测字幕预检：错误 0，已修改 3 处——第 1 句结束收到 00:00:03,999，零时长的第 3 句修成 00:00:08,000 → 00:00:10,000；中文第 2 句一行 25 字超过 16 字上限，另给 1 条建议。',
          },
          codeLabel: '修改后（字幕预检实际输出：逗号毫秒、空行补齐、时间轴修复、UTF-8）',
          code: `1
00:00:01,250 --> 00:00:03,999
欢迎回到本期剪辑教程。

2
00:00:04,000 --> 00:00:07,000
今天来修 Premiere 导入 SRT 的报错。

3
00:00:08,000 --> 00:00:10,000
这条字幕时长为零。

4
00:00:12,000 --> 00:00:14,000
这条结束时间早于开始时间。`,
        },
        {
          h: '症状、原因与修法对照',
          table: {
            headers: ['Premiere Pro 的表现', '文件里可能的原因', '修法'],
            rows: [
              ['名为 .srt 却报 generic error', '毫秒前用了句点（00:00:05.000），或第 1 行是 WEBVTT', '第 1 行是 WEBVTT 就用 VTT 转 SRT；否则跑字幕预检，它会按 SRT 规范把毫秒改回逗号。'],
              ['只导入前几条字幕，后面的全没了', '两条字幕之间缺空行，下一条的序号和时间码被当成上一条的正文', '字幕预检会在下一条时间码处切分新字幕，并在每条之间补上空行。'],
              ['导入卡在某一条字幕或直接丢条', '零时长（结束时间等于开始时间）或倒置（结束早于开始）', '字幕预检会修复无效字幕（最多补 2 秒，且停在下一条开始前 1 毫秒），实在没空间修的会单独报告。'],
              ['两条字幕闪在一起或有一条消失', '时间戳重叠：下一条开始时上一条还没结束，Premiere 可能合并相邻字幕', '字幕预检会把前一条结束时间收到下一条开始前 1 毫秒；想改间隔可以用时间轴修复。'],
              ['重音字母变成 Ã¡、Ã± 或问号', '文件用了 Windows-1252 等旧编码保存，而不是 UTF-8', '字幕预检能读 UTF-8、带 BOM 的 UTF-16 和常见旧编码，回退时会提示，并统一输出无 BOM 的 UTF-8。'],
              ['重新导入后还是同一个坏文件', 'Premiere 缓存了同名文件的旧导入结果', '导入前改个文件名，或清理 Premiere 的媒体缓存。'],
            ],
          },
        },
        {
          h: 'Premiere Pro 导入前检查清单',
          list: [
            '看第 1 行：以 <code>WEBVTT</code> 开头就用 <a href="/zh/vtt-to-srt/">VTT 转 SRT</a> 转换，不要只改扩展名。',
            '把 .srt 交给 <a href="/zh/subtitle-preflight/">字幕预检</a>：一次修好缺空行、句点时间码、零时长/倒置和重叠，按原格式导出 UTF-8 文件。',
            '如果要求字幕断行和原来完全一致，关闭「合并短片段」；预检默认会把间隔 300 毫秒以内、合并后仍符合行宽与行数上限的相邻短句并成一条。',
            '只想清理 <code>&lt;font&gt;</code> 标签、多余空格和空字幕、不想动时间轴时，用 <a href="/zh/subtitle-cleaner/">字幕清理</a>。',
            '再次导入前先改文件名，避免 Premiere 直接复用旧缓存。',
            '确认导出文件是 .srt 且编码为 UTF-8，再作为字幕轨导入 Premiere Pro。',
          ],
        },
      ],
    },
  },
  {
    slug: 'youtube-srt-upload-couldnt-process-fix',
    category: 'workflow',
    published: '2026-12-22',
    relatedTools: ['subtitle-preflight', 'subtitle-cleaner', 'subtitle-timing-fixer'],
    en: {
      title: 'YouTube SRT Upload “Couldn’t Process File” Fix – Subrick',
      meta: 'Fix YouTube Studio’s “couldn’t process file” SRT error: UTF-8 BOM, broken numbers, dot milliseconds, missing hours, overlaps, empty cues, plus a checklist.',
      h1: 'YouTube Subtitle Upload Says “Couldn’t Process File”? Fix Your SRT',
      summary: 'YouTube Studio rejects most SRT files for six repeatable reasons. Check the table and examples below, or run Subtitle Preflight once. This guide covers the upload rejection itself, not HTML5 WebVTT playback.',
      readTime: '5 min read',
      updated: '22 December 2026',
      ctaLabel: 'Run Subtitle Preflight',
      ctaToolPath: '/subtitle-preflight/',
      sections: [
        {
          h: 'What the upload error is really telling you',
          p: [
            'When YouTube Studio answers “Couldn’t process file” or “Subtitle file is invalid”, it stopped reading the file before looking at your words. The usual cause is a small syntax break: a UTF-8 BOM, a missing blank line, a cue number that repeats or skips, a dot instead of a comma before the milliseconds, a timecode without hours, or a cue whose times overlap or run backwards.',
            'This is a structural check, not a language limit: UTF-8 text in any language is accepted when the SRT is valid. If you actually need a .vtt file for an HTML5 <code>&lt;track&gt;</code> player, that is a different problem; see <a href="/guides/fix-srt-to-vtt-youtube-errors/">How to fix SRT to VTT errors for HTML5 video and YouTube</a>. This guide is about YouTube Studio refusing an .srt upload.',
          ],
        },
        {
          h: 'Before and after: an SRT that fails vs one that passes',
          codeLabel: 'Before (rejected: missing-hour and dot timecodes, repeated cue number, glued cues, font tag, empty cue, overlap, reversed cue)',
          code: `1
00:00.000 --> 00:02.000
Welcome to the channel.
1
00:02.000 --> 00:05,000
Today we fix caption uploads.

3
00:00:04,000 --> 00:00:06,000
<font color="red">This cue overlaps.</font>

4
00:00:07,000 --> 00:00:05,000
This cue ends before it starts.

5
00:00:08,000 --> 00:00:09,000

6
00:00:09,000 --> 00:00:11,000
Welcome back to the upload checklist.`,
        },
        {
          h: 'After Subtitle Preflight: a clean SRT YouTube Studio accepts',
          figure: {
            src: '/images/guides/preflight-errors-en.webp',
            width: 1074,
            height: 2660,
            narrow: true,
            alt: 'Subrick’s Subtitle Preflight on the rejected 6-cue YouTube SRT: Ready to download, 6 cues in → 5 out, 0 errors, 6 applied changes (removed 2 tags, fixed 1 extra space, removed 1 empty cue, repaired 1 cue that ended before it started, trimmed 1 overlap), and before/after diffs for cue 2 and the font tag in cue 3.',
            caption: 'Subtitle Preflight on the rejected 6-cue SRT from above: 6 cues in, 5 out, 0 errors, 6 applied changes — the empty cue and font tag are gone, the reversed cue is repaired and the overlap is trimmed.',
          },
          codeLabel: 'After (exact Subtitle Preflight output: padded hours, comma milliseconds, blank lines, renumbered cues, no empty cue)',
          code: `1
00:00:00,000 --> 00:00:02,000
Welcome to the channel.

2
00:00:02,000 --> 00:00:03,999
Today we fix caption uploads.

3
00:00:04,000 --> 00:00:06,000
This cue overlaps.

4
00:00:07,000 --> 00:00:08,999
This cue ends before it starts.

5
00:00:09,000 --> 00:00:11,000
Welcome back to the upload checklist.`,
        },
        {
          h: 'The 6-point YouTube SRT preflight table',
          figure: {
            src: '/images/guides/youtube-upload-checklist.webp',
            width: 1435,
            height: 987,
            alt: 'Five-step YouTube SRT upload checklist: line 1 must be a cue number (a WEBVTT file goes through VTT to SRT), save as UTF-8 without BOM, one blank line with cues numbered 1 2 3, timestamps written as 00:00:05,000, and cue timing 00:00:07,000 to 00:00:08,999 instead of ending before it starts; Subtitle Preflight fixes all five.',
            caption: 'The five checks YouTube Studio makes before it reads your words: file type, UTF-8 without BOM, blank lines and numbering, timestamp syntax, and cue timing. Subtitle Preflight repairs all five in one run.',
          },
          table: {
            headers: ['Check', 'Common failure', 'What passes and how Subrick fixes it'],
            rows: [
              ['File type and encoding', 'Plain text renamed from .txt or .rtf, WebVTT renamed to .srt, a UTF-8 BOM or legacy bytes', 'Strict SubRip saved as UTF-8 without BOM. Subtitle Preflight strips the BOM, reads common legacy encodings and warns when it falls back. If line 1 is WEBVTT, convert the file with VTT to SRT first.'],
              ['Blank lines between cues', 'No blank line between two cues, so the next cue number becomes part of the caption text', 'One blank line between every cue. Subtitle Preflight re-splits glued cues and writes the blank lines back.'],
              ['Cue numbering', 'Repeated, skipped or missing cue numbers', 'Numbers run 1, 2, 3… in order. Subtitle Preflight renumbers every cue in the downloaded SRT.'],
              ['Timestamp syntax', 'Dot before milliseconds (00:00:05.000), missing hours (00:05,000) or mixed separators', 'HH:MM:SS,mmm --> HH:MM:SS,mmm. Subtitle Preflight accepts dots and omitted hours on input and writes the padded SRT format with commas.'],
              ['Cue timing', 'Overlaps, zero-length cues and cues that end before they start', 'Every cue ends after it starts and before the next cue starts. Subtitle Preflight trims overlaps to a 1 ms gap and repairs invalid cues; anything with no room is reported as an error.'],
              ['Cue blocks and markup', 'Empty numbered blocks, <font> tags, ASS {\\an8} codes or stray <v>/<c> markup', 'No empty cues and no tags SRT players do not show. Subtitle Preflight removes them, keeps <i>, <b> and <u>, and counts what it removed.'],
            ],
          },
        },
        {
          h: 'Fixing the file with Subrick before you upload',
          list: [
            'Run the .srt through <a href="/subtitle-preflight/">Subtitle Preflight</a>. On default settings it strips the BOM, repairs dot or missing-hour timecodes, re-splits glued cues, renumbers them, removes empty cues and tags SRT players do not show, trims overlaps to a 1 ms gap and repairs reversed times, and lists every change it made.',
            'If you only want text cleanup with timing untouched, use <a href="/subtitle-cleaner/">Subtitle Cleaner</a>: it removes tags players do not show (keeping <code>&lt;i&gt;</code>, <code>&lt;b&gt;</code> and <code>&lt;u&gt;</code>), tidies spaces, drops empty cues and renumbers, while times stay the same unless you turn on duplicate merging.',
            'If the words are fine and only the timing is broken, use the <a href="/subtitle-timing-fixer/">Subtitle Timing Fixer</a> to repair invalid cues and trim overlaps without cleaning tags.',
            'If line 1 is actually WEBVTT, the file is not SubRip; convert it with <a href="/vtt-to-srt/">VTT to SRT</a> first, then preflight the SRT.',
          ],
        },
      ],
    },
    zh: {
      title: 'YouTube 字幕上传提示 “Couldn’t Process File” 怎么修 – Subrick',
      meta: 'YouTube Studio 上传 SRT 提示 couldn’t process file 或字幕文件无效？排查 UTF-8 BOM、序号错乱、句点毫秒、缺小时、时间重叠与空字幕块，附 6 项上传前预检表和修复前后示例。',
      h1: 'YouTube 上传 SRT 报错 “Couldn’t Process File”？这样修',
      summary: 'YouTube Studio 拒绝 SRT 上传，大多逃不出 6 个可重复的原因。对照下面的表格和前后示例，或直接跑一遍字幕预检。本文只讲上传被拒的问题，不涉及 HTML5 网页播放器的 WebVTT 播放。',
      readTime: '5 分钟阅读',
      updated: '2026 年 12 月 22 日',
      ctaLabel: '打开字幕预检',
      ctaToolPath: '/subtitle-preflight/',
      sections: [
        {
          h: '这个报错到底在说什么',
          p: [
            'YouTube Studio 返回 “Couldn’t process file” 或“字幕文件无效”时，通常是还没读到文字就因为文件结构不合格中止了。常见触发点都很小：UTF-8 BOM、缺空行、序号重复或跳号、毫秒前用了句点、时间码没写小时，或者时间戳重叠、倒置。',
            '这是格式检查，不是语言限制：只要 SRT 合规，任何语言的 UTF-8 文本都能上传。如果你要的是给 HTML5 <code>&lt;track&gt;</code> 播放器用的 .vtt 文件，那是另一回事，请看 <a href="/zh/guides/fix-srt-to-vtt-youtube-errors/">SRT 转 VTT 常见报错怎么修</a>。本文只讲 YouTube Studio 拒绝 .srt 上传的情况。',
          ],
        },
        {
          h: '前后对比：被拒的 SRT 和能通过的 SRT',
          codeLabel: '修改前（会触发报错：缺小时与句点时间码、序号重复、缺空行、font 标签、空字幕、重叠、倒置）',
          code: `1
00:00.000 --> 00:02.000
欢迎来到本频道。
1
00:02.000 --> 00:05,000
今天来修字幕上传报错。

3
00:00:04,000 --> 00:00:06,000
<font color="red">这条字幕和上一条重叠。</font>

4
00:00:07,000 --> 00:00:05,000
这条字幕结束早于开始。

5
00:00:08,000 --> 00:00:09,000

6
00:00:09,000 --> 00:00:11,000
欢迎回到上传前检查清单。`,
        },
        {
          h: '上传后通过预检的干净 SRT',
          figure: {
            src: '/images/guides/preflight-errors-zh.webp',
            width: 1074,
            height: 3115,
            narrow: true,
            alt: 'Subrick 字幕预检中文界面处理被拒的 6 句 YouTube SRT 的结果：可以下载了、6 条 → 5 条 · 最高 6 CPS、字幕条数 5、错误 0、建议 0、已修改 6（删除 2 个标签、修正 1 处多余空格、删除 1 条空字幕、修复 1 条结束早于开始的字幕、裁剪 1 处重叠），并对比第 2 句（结束改为 00:00:03,999）和第 3 句去掉 font 标签。',
            caption: '用上面那条被拒的 6 句 SRT 实测字幕预检：6 条进 5 条出，错误 0，已修改 6 处——空字幕和 font 标签被清掉，倒置的时间修好，重叠被裁剪。',
          },
          codeLabel: '修改后（字幕预检实际输出：小时补齐、逗号毫秒、空行齐全、重新编号、去掉空字幕）',
          code: `1
00:00:00,000 --> 00:00:02,000
欢迎来到本频道。

2
00:00:02,000 --> 00:00:03,999
今天来修字幕上传报错。

3
00:00:04,000 --> 00:00:06,000
这条字幕和上一条重叠。

4
00:00:07,000 --> 00:00:08,999
这条字幕结束早于开始。

5
00:00:09,000 --> 00:00:11,000
欢迎回到上传前检查清单。`,
        },
        {
          h: 'YouTube SRT 上传前 6 项预检表',
          figure: {
            src: '/images/guides/youtube-upload-checklist.webp',
            width: 1435,
            height: 987,
            alt: 'YouTube SRT 上传前 5 步检查图：第 1 行必须是序号（WEBVTT 文件先走 VTT 转 SRT）、存成无 BOM 的 UTF-8、每条之间留空行且序号连续 1 2 3、时间码写成 00:00:05,000、结束时间不能早于开始时间（应为 00:00:07,000 到 00:00:08,999）；字幕预检一次全部修好。',
            caption: 'YouTube Studio 读文字之前会先过的 5 道格式检查：文件类型、无 BOM 的 UTF-8、空行与序号、时间码格式、时间轴。字幕预检一次全部修好。',
          },
          table: {
            headers: ['检查项', '常见不合格情况', '合格标准与 Subrick 的修法'],
            rows: [
              ['文件类型与编码', '纯文本只是改了 .txt/.rtf 后缀、WebVTT 改名成 .srt、带 UTF-8 BOM 或旧编码字节', '必须是 UTF-8 无 BOM 的 SubRip。字幕预检会去掉 BOM、读取常见旧编码，回退时给出提示。若第 1 行是 WEBVTT，请先用 VTT 转 SRT 转换。'],
              ['字幕之间的空行', '两条字幕之间没有空行，下一条的序号和时间码被当成正文', '每条字幕之间留一个空行。字幕预检会在下一条时间码处切开粘连字幕，并补回空行。'],
              ['序号', '序号重复、跳号或缺失', '按 1、2、3… 顺序连续编号。字幕预检会在导出的 SRT 里全部重新编号。'],
              ['时间码格式', '毫秒前是句点（00:00:05.000）、缺小时（00:05,000）或混用分隔符', '格式必须是 HH:MM:SS,mmm --> HH:MM:SS,mmm。字幕预检能读入句点和省略小时，再按标准格式补齐小时并改成逗号。'],
              ['时间轴', '重叠、零时长，以及结束早于开始的字幕', '每条字幕都要晚于开始时间结束，并在下一条开始前结束。字幕预检把重叠收到 1 毫秒间隔、修复无效字幕，实在没空间修的会作为错误报告。'],
              ['字幕块与标记', '空的序号块、<font> 标签、ASS {\\an8} 代码或残留的 <v>/<c> 标记', '不能留空字幕，也不留 SRT 播放器不显示的标签。字幕预检会清掉它们，保留 <i>、<b>、<u>，并逐项计数。'],
            ],
          },
        },
        {
          h: '上传前用 Subrick 修好文件',
          list: [
            '把 .srt 交给 <a href="/zh/subtitle-preflight/">字幕预检</a>。默认设置会去掉 BOM、修复句点或省略小时的时间码、切开粘连字幕并重新编号、删除空字幕和 SRT 不显示的标签、把重叠收到 1 毫秒间隔、修复倒置时间，并列出每一处改动。',
            '只想整理文字、不动时间轴时用 <a href="/zh/subtitle-cleaner/">字幕清理</a>：去掉 <code>&lt;font&gt;</code> 等标签（保留 <code>&lt;i&gt;</code>、<code>&lt;b&gt;</code>、<code>&lt;u&gt;</code>）、整理空格、删除空字幕并重新编号；除非打开“合并重复字幕”，否则时间轴不变。',
            '文字没问题、只是时间轴损坏时，用 <a href="/zh/subtitle-timing-fixer/">字幕时间轴修复</a> 修复无效字幕和重叠，不需要动标签。',
            '如果第 1 行其实是 WEBVTT，说明它不是 SRT，先用 <a href="/zh/vtt-to-srt/">VTT 转 SRT</a> 转换，再对得到的 SRT 跑预检。',
          ],
        },
      ],
    },
  },
  {
    slug: 'zoom-teams-vtt-to-srt-remove-speaker-tags',
    category: 'convert',
    published: '2026-12-22',
    relatedTools: ['vtt-to-srt', 'subtitle-cleaner', 'subtitle-line-checker'],
    en: {
      title: 'Zoom / Teams VTT to SRT: Remove Speaker Tags – Subrick',
      meta: 'Zoom, Teams, Meet and yt-dlp WebVTT to clean SRT: speaker tags, class tags, word timestamps and NOTE/STYLE blocks removed, spoken words kept.',
      h1: 'Convert Zoom, Teams and Meet VTT to SRT and Remove Speaker Tags',
      summary: 'Meeting-platform WebVTT files carry voice tags, word-level timestamps and layout blocks that SRT cannot hold. Here is exactly what Subrick removes, what stays, and a before/after example you can check word for word.',
      readTime: '5 min read',
      updated: '22 December 2026',
      ctaLabel: 'Open VTT to SRT Converter',
      ctaToolPath: '/vtt-to-srt/',
      sections: [
        {
          h: 'What a Zoom, Teams, Meet or yt-dlp VTT file contains',
          p: [
            'A WebVTT file exported from Zoom, Microsoft Teams or Google Meet, or downloaded with yt-dlp, wraps speech in tags the platform uses: <code>&lt;v Speaker Name&gt;</code> opens a voice span and <code>&lt;/v&gt;</code> closes it, <code>&lt;c&gt;</code> marks a class-styled word, word-level timestamps such as <code>&lt;00:00:05.000&gt;</code> sit between words, cue settings like <code>align:start position:0%</code> follow the timing line, and NOTE, STYLE and REGION blocks carry layout instructions.',
            'SRT has no place for any of them: in an .srt file they show up as literal text in some players or make upload forms reject the file. <a href="/vtt-to-srt/">VTT to SRT</a> strips them and keeps the spoken words.',
          ],
        },
        {
          h: 'Before and after: Zoom-style WebVTT converted to SRT',
          codeLabel: 'Before (WebVTT with NOTE, STYLE, REGION blocks, cue settings, <v> speakers, <c> classes and a word timestamp)',
          code: `WEBVTT

NOTE This caption file was generated by Zoom

STYLE
::cue {
  color: yellow;
}

REGION
id:ra
width:40%

1
00:00:01.000 --> 00:00:04.000 align:start position:0%
<v Ana García>Good morning, everyone.</v>

2
00:00:04.200 --> 00:00:07.500 align:start position:0%
<v Luis>Thanks, <00:00:05.000><c>Ana</c>. <00:00:05.600><c>We</c> start now.</v>`,
        },
        {
          h: 'After VTT to SRT: clean SRT with only the spoken words',
          figure: {
            src: '/images/guides/vtt-to-srt-output-en.webp',
            width: 1074,
            height: 1815,
            narrow: true,
            alt: 'Subrick’s VTT to SRT converter result for a Zoom-style WebVTT: Converted 2 cues, 0 warnings, a note that 4 position settings, 1 STYLE block, 1 NOTE block, 1 REGION block and 10 voice, class or unsupported tags were removed, and the clean SRT output with only Good morning, everyone. and Thanks, Ana. We start now.',
            caption: 'VTT to SRT on the Zoom-style sample from above: the NOTE, STYLE and REGION blocks, cue settings, speaker tags and word timestamps are removed, and the SRT output keeps only the spoken words.',
          },
          codeLabel: 'After (cue settings, blocks and tags removed; words kept)',
          code: `1
00:00:01,000 --> 00:00:04,000
Good morning, everyone.

2
00:00:04,200 --> 00:00:07,500
Thanks, Ana. We start now.`,
        },
        {
          h: 'What VTT to SRT removes and what it keeps',
          table: {
            headers: ['WebVTT element', 'In the SRT', 'Why'],
            rows: [
              ['<v Speaker Name> and </v>', 'Removed; the words inside stay', 'SRT has no voice tag. The speaker name is not written into the text.'],
              ['<c> and <c.class>', 'Removed; the words inside stay', 'Class styling has no SRT equivalent.'],
              ['<00:00:05.000> word timestamps', 'Removed', 'SRT stores timing per cue only, not per word.'],
              ['Cue settings (align:start position:0%)', 'Removed and counted', 'SRT timing lines cannot carry position or alignment.'],
              ['NOTE, STYLE and REGION blocks', 'Removed and counted', 'SRT has no layout or stylesheet blocks.'],
              ['<i>, <b>, <u>', 'Kept as plain tags', 'SRT players display basic italic, bold and underline; classes and attributes are dropped.'],
              ['<font color="…">', 'Kept', 'The one colour tag SRT players render.'],
              ['Plain words, line breaks and entities', 'Kept', '<br> becomes a line break; &, < and > are decoded to text.'],
            ],
          },
        },
        {
          h: 'Rolling duplicate lines in yt-dlp and auto-caption VTT files',
          p: [
            'Some WebVTT files, especially YouTube auto-captions downloaded with yt-dlp, repeat the previous line at the top of every cue and add a short bridge cue in between. A naive conversion leaves every sentence twice. Before converting, Subrick checks for that pattern: at least three cues, and in at least 30% of cues the first line repeats the previous cue’s last line. When it matches, it removes the repeated line and bridge cues (50 ms or less) and strips the now-stale word timestamps and <code>&lt;c&gt;</code> tags with them. A normal meeting file that does not show the pattern is left as written.',
            'If repeated lines survive in another file, tick “Remove duplicate cues” in <a href="/subtitle-cleaner/">Subtitle Cleaner</a>: it merges consecutive cues with identical text into one cue spanning both times. It is off by default because repetition can be intentional.',
          ],
        },
        {
          h: 'Clean-up workflow after converting',
          list: [
            'Convert the meeting .vtt with <a href="/vtt-to-srt/">VTT to SRT</a>; the result page lists how many cue settings, STYLE/NOTE/REGION blocks and tags were removed.',
            'Check readability with <a href="/subtitle-line-checker/">Line Checker</a> (42 characters per line and 2 lines per cue by default; 16 characters per line is a common Chinese limit).',
            'Remove leftover tags, double spaces or repeated cues with <a href="/subtitle-cleaner/">Subtitle Cleaner</a>; it shows every change before you download and leaves plain text alone.',
            'Need WebVTT for a website instead? Go back with <a href="/srt-to-vtt/">SRT to VTT</a>.',
          ],
        },
      ],
    },
    zh: {
      title: 'Zoom / Teams VTT 转 SRT：去掉说话人标签 – Subrick',
      meta: '把 Zoom、Microsoft Teams、Google Meet 和 yt-dlp 的 WebVTT 字幕转成干净的 SRT：去掉 <v> 说话人标签、<c> 分词标签、逐词时间戳、位置设置和 NOTE/STYLE/REGION 块，保留全部台词。',
      h1: 'Zoom / Teams / Meet 的 VTT 转 SRT：去掉说话人标签',
      summary: '会议平台导出的 WebVTT 里有大量 SRT 存不下的内容：说话人标签、逐词时间戳、位置设置和布局块。这里逐项说明 Subrick 会删掉什么、保留什么，并附一份可以逐词核对的前后对比。',
      readTime: '5 分钟阅读',
      updated: '2026 年 12 月 22 日',
      ctaLabel: '打开 VTT 转 SRT 工具',
      ctaToolPath: '/vtt-to-srt/',
      sections: [
        {
          h: 'Zoom、Teams、Meet 或 yt-dlp 的 VTT 里有什么',
          p: [
            '从 Zoom、Microsoft Teams 或 Google Meet 导出的 WebVTT，或者用 yt-dlp 下载的字幕，会用平台专属标签包住台词：<code>&lt;v 说话人&gt;</code> 开始一段语音、<code>&lt;/v&gt;</code> 结束，<code>&lt;c&gt;</code> 标记带样式的词，<code>&lt;00:00:05.000&gt;</code> 这样的逐词时间戳夹在词之间，<code>align:start position:0%</code> 这类位置设置跟在时间行后面，另有 NOTE、STYLE、REGION 块记录布局信息。',
            'SRT 完全存不下这些内容：放在 .srt 里，有的播放器会把它们当文字显示，有的上传表单会直接拒绝。用 <a href="/zh/vtt-to-srt/">VTT 转 SRT</a> 可以把它们去掉，只留下说出来的话。',
          ],
        },
        {
          h: '前后对比：会议 WebVTT 转成 SRT',
          codeLabel: '修改前（带 NOTE、STYLE、REGION 块、位置设置、<v> 说话人、<c> 分词和逐词时间戳的 WebVTT）',
          code: `WEBVTT

NOTE This caption file was generated by Zoom

STYLE
::cue {
  color: yellow;
}

REGION
id:ra
width:40%

1
00:00:01.000 --> 00:00:04.000 align:start position:0%
<v 安娜>大家早上好。</v>

2
00:00:04.200 --> 00:00:07.500 align:start position:0%
<v 路易斯>谢谢，<00:00:05.000><c>安娜</c>。<00:00:05.600><c>我们</c>开始吧。</v>`,
        },
        {
          h: '转换后的干净 SRT',
          figure: {
            src: '/images/guides/vtt-to-srt-output-zh.webp',
            width: 1074,
            height: 1815,
            narrow: true,
            alt: 'Subrick VTT 转 SRT 工具中文界面处理 Zoom 风格 WebVTT 的结果：已转换 2 条字幕、字幕条数 2、提醒 0，并提示 SRT 不支持的内容已去掉：4 个位置设置、1 个 STYLE 块、1 个 NOTE 块、1 个 REGION 块、10 个说话人、类或不支持的标签，输出只剩“大家早上好。”和“谢谢，安娜。我们开始吧。”两句干净台词。',
            caption: '用上面那条 Zoom 风格的 WebVTT 实测 VTT 转 SRT：NOTE、STYLE、REGION 块、位置设置、说话人标签和逐词时间戳都被删掉，输出的 SRT 只剩说出来的台词。',
          },
          codeLabel: '修改后（位置设置、布局块和标签已删除，台词完整保留）',
          code: `1
00:00:01,000 --> 00:00:04,000
大家早上好。

2
00:00:04,200 --> 00:00:07,500
谢谢，安娜。我们开始吧。`,
        },
        {
          h: 'VTT 转 SRT 会删掉什么、保留什么',
          table: {
            headers: ['WebVTT 元素', '在 SRT 里', '原因'],
            rows: [
              ['<v 说话人> 和 </v>', '删除，里面的文字保留', 'SRT 没有语音标签，说话人名字不会写进正文。'],
              ['<c> 和 <c.class>', '删除，里面的文字保留', 'SRT 没有对应的样式类。'],
              ['<00:00:05.000> 逐词时间戳', '删除', 'SRT 只有每条字幕的起止时间，没有逐词时间。'],
              ['位置设置（align:start position:0%）', '删除并计数', 'SRT 时间行不能携带位置和对齐信息。'],
              ['NOTE、STYLE、REGION 块', '删除并计数', 'SRT 没有布局或样式表块。'],
              ['<i>、<b>、<u>', '保留为纯标签', 'SRT 播放器支持基础斜体、粗体、下划线；类和属性会被去掉。'],
              ['<font color="…">', '保留', 'SRT 播放器唯一普遍显示的颜色标签。'],
              ['正文文字、换行和实体', '保留', '<br> 变成换行；&、<、> 会解码成文字。'],
            ],
          },
        },
        {
          h: 'yt-dlp 与自动字幕的滚动重复行',
          p: [
            '有些 WebVTT（尤其是 yt-dlp 下载的 YouTube 自动字幕）会在每条字幕开头重复上一行，中间还夹着不超过 50 毫秒的过渡字幕。直接转换会让每句话都出现两遍。转换前，Subrick 会先检测这种规律：至少 3 条字幕，且 30% 以上的字幕首行重复了上一条的末行。命中后会删掉重复行和过渡字幕，并一起清掉已经失效的逐词时间戳和 <code>&lt;c&gt;</code> 标签；普通会议字幕不符合这个规律就按原样处理。',
            '如果其他文件转换后仍有重复行，可以在 <a href="/zh/subtitle-cleaner/">字幕清理</a> 里勾选“合并重复字幕”，把相邻且文字相同的字幕合并成一条并沿用两条的时间范围。该项默认关闭，因为重复有时是故意的。',
          ],
        },
        {
          h: '转换后的清理流程',
          list: [
            '先用 <a href="/zh/vtt-to-srt/">VTT 转 SRT</a> 转换会议 .vtt，结果页会列出删掉了多少位置设置、STYLE/NOTE/REGION 块和标签。',
            '用 <a href="/zh/subtitle-line-checker/">行长检查</a> 看可读性：默认每行 42 个字符、每条最多 2 行；中文字幕常用每行 16 个字。',
            '残留标签、连续空格或重复字幕，用 <a href="/zh/subtitle-cleaner/">字幕清理</a> 收尾；它在同语言同格式下处理，下载前会列出每一处改动。',
            '如果最终是给网页播放器用，再用 <a href="/zh/srt-to-vtt/">SRT 转 VTT</a> 转回去。',
          ],
        },
      ],
    },
  },
];

export const GUIDE_PATHS = ['/guides/', ...GUIDES.map((g) => `/guides/${g.slug}/`)];

export const getGuide = (slug: string) => GUIDES.find((g) => g.slug === slug);

export const guideContent = (g: GuideEntry, lang: Lang) => (lang === 'zh' ? g.zh : g.en);
