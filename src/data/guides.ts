import type { Lang } from '../i18n';

export interface GuideTable {
  headers: string[];
  rows: string[][];
}

export interface GuideSection {
  h: string;
  p?: string[];
  list?: string[];
  /** Optional paragraphs rendered after the list (pilot locale guides only). */
  pAfter?: string[];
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
      meta: 'Fix the five errors that break SRT-to-WebVTT uploads: missing WEBVTT header, comma timestamps, UTF-8 BOM, overlapping cues and stray tags, with before/after samples.',
      h1: 'How to Fix SRT to VTT Errors for HTML5 Video and YouTube',
      summary: 'A practical checklist covering the five syntax mistakes that make players reject a converted WebVTT file, with copy-ready before/after examples.',
      readTime: '4 min read',
      updated: '20 December 2026',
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
          codeLabel: 'Before (invalid WebVTT — copied straight from SRT)',
          code: `1
00:00:01,250 --> 00:00:04,500
Welcome back, today we are fixing captions.

2
00:00:04,100 --> 00:00:07,000
Notice the comma in the timestamp and the overlap.`,
        },
        {
          h: 'Valid WebVTT output',
          codeLabel: 'After (accepted by HTML5 <track>, YouTube and Vimeo)',
          code: `WEBVTT

00:00:01.250 --> 00:00:04.100
Welcome back, today we are fixing captions.

00:00:04.100 --> 00:00:07.000
Notice the dot in the timestamp and clean handoff.`,
        },
        {
          h: 'The five errors that break uploads most often',
          table: {
            headers: ['Error', 'What it looks like', 'How to fix it'],
            rows: [
              ['Missing header', 'File starts with "1" instead of "WEBVTT"', 'Add WEBVTT on line 1 followed by one blank line.'],
              ['Comma milliseconds', '00:00:01,250 --> 00:00:04,500', 'Replace commas inside timestamps with dots (00:00:01.250).'],
              ['UTF-8 BOM', 'Invisible bytes before WEBVTT', 'Save as UTF-8 without BOM so strict parsers detect the header.'],
              ['Overlapping cues', 'Cue 2 starts before cue 1 ends', 'Trim cue 1 end time to match cue 2 start time, or run Timing Fixer.'],
              ['Unsupported styling tags', 'ASS {\\an8} or legacy <font color="...">', 'Strip non-VTT tags with Subtitle Cleaner or keep only <b>, <i>, <u>.'],
            ],
          },
        },
        {
          h: 'SRT vs WebVTT quick comparison',
          table: {
            headers: ['Feature', 'SRT (.srt)', 'WebVTT (.vtt)'],
            rows: [
              ['First line', 'Cue number (1)', 'WEBVTT header'],
              ['Millisecond separator', 'Comma (,)', 'Period (.)'],
              ['Cue identifiers', 'Required numbers', 'Optional labels or numbers'],
              ['HTML5 <track> support', 'Not natively supported', 'Required web standard'],
              ['YouTube & desktop editors', 'Widely supported', 'Supported by YouTube and modern players'],
            ],
          },
        },
        {
          h: 'Quick workflow before uploading',
          list: [
            'Convert the source file with <a href="/srt-to-vtt/">SRT to VTT</a> (or reverse with <a href="/vtt-to-srt/">VTT to SRT</a> for desktop editors).',
            'If the track contains speaker notes or stray font tags, strip them using <a href="/subtitle-cleaner/">Subtitle Cleaner</a>.',
            'Run <a href="/subtitle-preflight/">Subtitle Preflight</a> to catch zero-duration cues, overlaps and long lines before uploading to YouTube or an LMS.',
          ],
        },
      ],
    },
    zh: {
      title: 'SRT 转 VTT 常见报错怎么修：HTML5 与 YouTube 实测指南 – Subrick',
      meta: '排查 SRT 转 WebVTT 上传失败的 5 类高频报错：缺 WEBVTT 文件头、时间戳逗号、UTF-8 BOM、时间重叠与残留标签，附前后对比示例。',
      h1: 'SRT 转 VTT 常见报错怎么修（HTML5 与 YouTube）',
      summary: '直接改后缀名几乎必报错。这里整理了让播放器拒绝 WebVTT 文件的 5 个语法坑，附前后对比示例和上传前检查流程。',
      readTime: '4 分钟阅读',
      updated: '2026 年 12 月 20 日',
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
          codeLabel: '修改前（直接复制 SRT，播放器会拒绝）',
          code: `1
00:00:01,250 --> 00:00:04,500
欢迎回来，今天我们来修字幕报错。

2
00:00:04,100 --> 00:00:07,000
注意时间戳里的逗号以及上一条结尾重叠。`,
        },
        {
          h: '合规 WebVTT 输出',
          codeLabel: '修改后（HTML5、YouTube、Vimeo 均可读取）',
          code: `WEBVTT

00:00:01.250 --> 00:00:04.100
欢迎回来，今天我们来修字幕报错。

00:00:04.100 --> 00:00:07.000
毫秒改成了句点，两条字幕之间不再重叠。`,
        },
        {
          h: '导致上传失败的 5 个高频错误',
          table: {
            headers: ['错误类型', '常见表现', '修复方式'],
            rows: [
              ['缺少文件头', '第 1 行是数字 1 而不是 WEBVTT', '第 1 行补 WEBVTT，紧接着留一行空行。'],
              ['时间戳用逗号', '00:00:01,250 --> 00:00:04,500', '把时间戳里的逗号全部换成英文句点 (.)。'],
              ['UTF-8 BOM', 'WEBVTT 前面藏着不可见字节', '保存为无 BOM 的 UTF-8，避免解析器认不出文件头。'],
              ['时间轴重叠', '第 2 条开始时间早于第 1 条结束时间', '把第 1 条结束时间收短到第 2 条开始，或用时间轴修复工具处理。'],
              ['残留样式标签', 'ASS 的 {\\an8} 或旧式 <font color="...">', '用字幕清理工具去掉不兼容标签，只保留基础 <b>/<i>/<u>。'],
            ],
          },
        },
        {
          h: 'SRT 与 WebVTT 核心差异速查',
          table: {
            headers: ['对比项', 'SRT (.srt)', 'WebVTT (.vtt)'],
            rows: [
              ['首行内容', '序号（1）', '必须为 WEBVTT'],
              ['毫秒分隔符', '逗号（,）', '句点（.）'],
              ['序号要求', '必须编号', '可选'],
              ['HTML5 <track>', '浏览器不原生支持', '网页标准格式'],
              ['YouTube 与剪辑软件', '几乎全平台支持', 'YouTube 与现代网页播放器支持'],
            ],
          },
        },
        {
          h: '上传前的三步检查',
          list: [
            '用 <a href="/zh/srt-to-vtt/">SRT 转 VTT</a> 完成格式转换（剪辑软件需要 SRT 时反向用 <a href="/zh/vtt-to-srt/">VTT 转 SRT</a>）。',
            '如果字幕来自转录工具并带多余标记，先用 <a href="/zh/subtitle-cleaner/">字幕清理</a> 去掉噪音标签。',
            '最后跑一遍 <a href="/zh/subtitle-preflight/">上传前预检</a>，把零时长、重叠和过长行一次性抓出来。',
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
      title: 'Fix Subtitles Out of Sync: Constant Offset vs Frame-Rate Drift – Subrick',
      meta: 'Diagnose why captions are out of sync in 60 seconds: constant delay, 23.976 vs 25 fps progressive drift, or wrong cut—with exact timing ratios and fix steps.',
      h1: 'Subtitles Out of Sync? Tell Constant Offset Apart from Frame-Rate Drift',
      summary: 'Before shifting timestamps blindly, check three cues—start, middle and end. That single check tells you whether a fixed shift works or your file is drifting by frame rate.',
      readTime: '4 min read',
      updated: '20 December 2026',
      ctaLabel: 'Open Subtitle Timing Fixer',
      ctaToolPath: '/subtitle-timing-fixer/',
      sections: [
        {
          h: 'The 60-second diagnosis (check 3 cues)',
          p: [
            'Pick one clear spoken line near the start of the video, one near the middle, and one near the end. Write down how many seconds early or late the caption appears at each spot.',
            'Once you know the pattern, open the <a href="/subtitle-timing-fixer/">Subtitle Timing Fixer</a> to shift the entire file or rescale timing cleanly in your browser.',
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
          h: 'Common frame-rate drift numbers (per 60 minutes)',
          p: [
            'When a subtitle matches the opening dialogue perfectly and slowly falls behind or races ahead, shifting it once will only break another part of the video. Here are the exact ratios that cause gradual drift:',
          ],
          table: {
            headers: ['Subtitle FPS → Video FPS', 'Ratio', 'Drift after 60 min'],
            rows: [
              ['23.976 → 24.000', '0.9990', '3.6 s early'],
              ['24.000 → 23.976', '1.0010', '3.6 s late'],
              ['25.000 → 23.976', '1.0427', '153.8 s (~2 min 34 s) late'],
              ['23.976 → 25.000', '0.9590', '147.5 s (~2 min 28 s) early'],
            ],
          },
        },
        {
          h: 'Positive vs negative shift (do not flip the sign)',
          list: [
            '<strong>Subtitles appear too early</strong> (text shows before the actor speaks): use a <strong>positive</strong> shift (e.g. +1.2 s) to push captions later.',
            '<strong>Subtitles appear too late</strong> (actor finishes speaking before text appears): use a <strong>negative</strong> shift (e.g. -1.2 s) to pull captions earlier.',
            'If a negative shift pushes the opening cue below 00:00:00,000, clamp or remove that cue so players do not reject the file. Confirm zero negative timestamps with <a href="/subtitle-preflight/">Subtitle Preflight</a>.',
          ],
        },
      ],
    },
    zh: {
      title: '字幕不同步怎么修：区分固定偏移与帧率漂移 – Subrick',
      meta: '60 秒诊断字幕音画不同步：整段提前/延后、23.976 与 25 fps 帧率漂移，还是剪辑版本不同，附换算比例与修复步骤。',
      h1: '字幕音画不同步？先分清固定偏移还是帧率漂移',
      summary: '盲目整体平移经常修好了开头又错乱了结尾。只要抽查开头、中间、结尾 3 句台词，就能立刻判断该用哪种修法。',
      readTime: '4 分钟阅读',
      updated: '2026 年 12 月 20 日',
      ctaLabel: '打开时间轴修复工具',
      ctaToolPath: '/subtitle-timing-fixer/',
      sections: [
        {
          h: '60 秒诊断表（抽查开头、中间、结尾 3 处）',
          p: [
            '找三句吐字清晰的台词，分别记录开头、中段、结尾处字幕比声音早或晚了多少秒，对照下表直接定位原因。',
            '确认类型后，打开 <a href="/zh/subtitle-timing-fixer/">字幕时间轴修复</a> 即可在浏览器本地完成平移或缩放。',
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
          h: '常见帧率漂移换算表（按 60 分钟片长）',
          p: [
            '如果字幕开头对得很准、越往后差得越多，只做固定平移是修不好的。以下是造成渐进漂移的常见帧率比例：',
          ],
          table: {
            headers: ['字幕帧率 → 视频帧率', '缩放比例', '60 分钟后累计偏差'],
            rows: [
              ['23.976 → 24.000', '0.9990', '提前约 3.6 秒'],
              ['24.000 → 23.976', '1.0010', '延后约 3.6 秒'],
              ['25.000 → 23.976', '1.0427', '延后约 153.8 秒（2 分 34 秒）'],
              ['23.976 → 25.000', '0.9590', '提前约 147.5 秒（2 分 28 秒）'],
            ],
          },
        },
        {
          h: '正负号别填反（速记口诀）',
          list: [
            '<strong>字幕出现太早</strong>（还没说话字就出来）：填<strong>正数</strong>（如 +1.2 s），让字幕往后推。',
            '<strong>字幕出现太晚</strong>（说完了字才出来）：填<strong>负数</strong>（如 -1.2 s），让字幕往前拉。',
            '整体前移时留意首条字幕别变成负数时间（00:00:00,000 之前），导出前用 <a href="/zh/subtitle-preflight/">上传前预检</a> 复查一次。',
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
      title: 'Caption Line Length Guide for YouTube Shorts, Reels & TikTok – Subrick',
      meta: 'Practical vertical-video caption limits: characters per line, safe margins, reading speed and how to reflow desktop SRT lines into punchy 9:16 captions.',
      h1: 'Caption Line Lengths for YouTube Shorts, Reels and TikTok (9:16 Guide)',
      summary: 'Desktop 42-character lines wrap into clunky three-line blocks on a phone. Here are clean character targets, safe-zone rules and a before/after reflow example.',
      readTime: '3 min read',
      updated: '20 December 2026',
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
            ],
          },
        },
        {
          h: 'Before and after reflow example',
          codeLabel: 'Before (16:9 cue — wraps awkwardly on a phone)',
          code: `1
00:00:00,000 --> 00:00:03,800
Most creators leave forty-two character lines intact
when they repurpose long videos into vertical clips.`,
        },
        {
          h: 'After (reflowed into short vertical beats)',
          codeLabel: 'After (clean 9:16 rhythm)',
          code: `1
00:00:00,000 --> 00:00:01,900
Most creators leave
42-char lines intact

2
00:00:01,900 --> 00:00:03,800
when turning long videos
into vertical clips.`,
        },
        {
          h: 'Repurposing workflow for creators',
          list: [
            'Keep your master 16:9 SRT intact for YouTube and generate <a href="/youtube-chapters/">YouTube Chapters</a> from the same script.',
            'Run a copy through <a href="/shorts-caption-reflow/">Shorts Caption Reflow</a> tuned to 18–24 characters per line.',
            'Check dense sentences in <a href="/subtitle-line-checker/">Line Checker</a> so viewers can finish reading before the next cut.',
          ],
        },
      ],
    },
    zh: {
      title: '竖屏短视频字幕行长规范：Shorts、Reels、TikTok 排版指南 – Subrick',
      meta: '竖屏 9:16 字幕每行放几个字不挡脸？汇总横竖屏字数上限、阅读速度与断行示例，教你把横屏 SRT 一键改成紧凑短视频字幕。',
      h1: '竖屏短视频字幕行长规范（Shorts / Reels / TikTok）',
      summary: '直接把横屏 42 字符的字幕丢进 9:16 视频，很容易变成三行挤在一起还挡按钮。这里给出一份实操字数表和断行对比示例。',
      readTime: '3 分钟阅读',
      updated: '2026 年 12 月 20 日',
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
            ],
          },
        },
        {
          h: '重排前后对比示例',
          codeLabel: '重排前（横屏长行，竖屏会折成三行）',
          code: `1
00:00:00,000 --> 00:00:03,800
Most creators leave forty-two character lines intact
when they repurpose long videos into vertical clips.`,
        },
        {
          h: '重排后（紧凑竖屏节奏）',
          codeLabel: '重排后（适合 9:16 安全区）',
          code: `1
00:00:00,000 --> 00:00:01,900
Most creators leave
42-char lines intact

2
00:00:01,900 --> 00:00:03,800
when turning long videos
into vertical clips.`,
        },
        {
          h: '创作者复用工作流',
          list: [
            '横屏主版保留给 YouTube，并顺手用同一份字幕生成 <a href="/zh/youtube-chapters/">YouTube 章节</a>。',
            '复制一份丢进 <a href="/zh/shorts-caption-reflow/">短视频字幕重排</a>，目标行长设为 18–24 字符。',
            '最后用 <a href="/zh/subtitle-line-checker/">行长检查</a> 过一遍过密句子，保证切镜前能看清。',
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
      meta: 'Fix Premiere Pro’s generic error when importing an SRT: dot milliseconds, missing blank lines, zero-length or overlapping cues, legacy encodings and stale media cache, with before/after samples.',
      h1: 'Premiere Pro Won’t Import Your SRT? Fix the Generic Import Error',
      summary: 'Premiere Pro expects strict SubRip: comma milliseconds, a blank line between every cue and valid, non-overlapping times. Here is how to tell a renamed WebVTT file from a broken SRT and repair all of it in one pass.',
      readTime: '5 min read',
      updated: '22 December 2026',
      ctaLabel: 'Open Subtitle Preflight',
      ctaToolPath: '/subtitle-preflight/',
      sections: [
        {
          h: 'Why Premiere Pro shows a generic import error',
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
      meta: 'Fix YouTube Studio’s “couldn’t process file” SRT upload error: UTF-8 BOM, broken numbering, dot milliseconds, missing hours, overlaps and empty cue blocks, with a 6-point preflight table.',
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
      title: 'Zoom / Teams VTT to SRT: Remove Speaker Tags & Keep Text – Subrick',
      meta: 'Convert Zoom, Microsoft Teams, Google Meet and yt-dlp WebVTT captions to clean SRT: <v> speaker tags, <c> classes, word timestamps, cue settings and NOTE/STYLE/REGION blocks removed, spoken words kept.',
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
