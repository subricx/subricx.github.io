import type { Lang } from '../i18n';

export interface GuideTable {
  headers: string[];
  rows: string[][];
}

export interface GuideSection {
  h: string;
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
];

export const GUIDE_PATHS = ['/guides/', ...GUIDES.map((g) => `/guides/${g.slug}/`)];

export const getGuide = (slug: string) => GUIDES.find((g) => g.slug === slug);

export const guideContent = (g: GuideEntry, lang: Lang) => (lang === 'zh' ? g.zh : g.en);
