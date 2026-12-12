export type ToolId =
  | 'srt-to-vtt'
  | 'vtt-to-srt'
  | 'subtitle-timing-fixer'
  | 'subtitle-cleaner'
  | 'subtitle-line-checker'
  | 'batch-subtitle-processor';

export type CategoryId = 'convert' | 'timing' | 'clean' | 'check' | 'batch';

export interface ToolDef {
  id: ToolId;
  category: CategoryId;
  icon: string;
  chip: string;
  related: ToolId[];
}

export const TOOLS: ToolDef[] = [
  { id: 'srt-to-vtt', category: 'convert', icon: 'toVtt', chip: 'SRT → VTT', related: ['vtt-to-srt', 'subtitle-line-checker', 'batch-subtitle-processor'] },
  { id: 'vtt-to-srt', category: 'convert', icon: 'toSrt', chip: 'VTT → SRT', related: ['srt-to-vtt', 'subtitle-cleaner', 'batch-subtitle-processor'] },
  { id: 'subtitle-timing-fixer', category: 'timing', icon: 'timing', chip: 'SRT · VTT', related: ['subtitle-line-checker', 'subtitle-cleaner', 'batch-subtitle-processor'] },
  { id: 'subtitle-cleaner', category: 'clean', icon: 'clean', chip: 'SRT · VTT', related: ['subtitle-line-checker', 'subtitle-timing-fixer', 'vtt-to-srt'] },
  { id: 'subtitle-line-checker', category: 'check', icon: 'check', chip: 'SRT · VTT', related: ['subtitle-cleaner', 'subtitle-timing-fixer', 'srt-to-vtt'] },
  { id: 'batch-subtitle-processor', category: 'batch', icon: 'batch', chip: 'SRT · VTT · ZIP', related: ['srt-to-vtt', 'subtitle-timing-fixer', 'subtitle-cleaner'] },
];

export const CATEGORIES: { id: CategoryId; icon: string }[] = [
  { id: 'convert', icon: 'convert' },
  { id: 'timing', icon: 'timing' },
  { id: 'clean', icon: 'clean' },
  { id: 'check', icon: 'check' },
  { id: 'batch', icon: 'batch' },
];

export const toolById = (id: ToolId) => TOOLS.find((t) => t.id === id)!;
export const toolsIn = (c: CategoryId) => TOOLS.filter((t) => t.category === c);

/** Pages that exist in both languages, as paths without the language prefix. */
export const PAGE_PATHS = ['/', '/tools/', ...TOOLS.map((t) => `/${t.id}/`), '/privacy/', '/about/'];
