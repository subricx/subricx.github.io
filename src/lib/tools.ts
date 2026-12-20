export type ToolId =
  | 'srt-to-vtt'
  | 'vtt-to-srt'
  | 'srt-to-sbv'
  | 'sbv-to-srt'
  | 'sbv-to-vtt'
  | 'srt-to-ass'
  | 'ass-to-srt'
  | 'ass-to-vtt'
  | 'subtitle-timing-fixer'
  | 'subtitle-cleaner'
  | 'subtitle-line-checker'
  | 'subtitle-preflight'
  | 'batch-subtitle-processor'
  | 'shorts-caption-reflow'
  | 'youtube-chapters';

import type { Format } from './subtitle/types';

export type CategoryId = 'convert' | 'timing' | 'clean' | 'check' | 'batch';

export interface ToolDef {
  id: ToolId;
  category: CategoryId;
  icon: string;
  chip: string;
  /** Chip text for the Chinese pages and OG card, when the English chip is a phrase. */
  chipZh?: string;
  related: ToolId[];
  /** Converters only: source and target format. */
  from?: Format;
  to?: Format;
}

export const TOOLS: ToolDef[] = [
  { id: 'srt-to-vtt', category: 'convert', icon: 'toVtt', chip: 'SRT → VTT', from: 'srt', to: 'vtt', related: ['vtt-to-srt', 'subtitle-line-checker', 'batch-subtitle-processor'] },
  { id: 'vtt-to-srt', category: 'convert', icon: 'toSrt', chip: 'VTT → SRT', from: 'vtt', to: 'srt', related: ['srt-to-vtt', 'subtitle-cleaner', 'batch-subtitle-processor'] },
  { id: 'srt-to-sbv', category: 'convert', icon: 'toVtt', chip: 'SRT → SBV', from: 'srt', to: 'sbv', related: ['sbv-to-srt', 'subtitle-line-checker', 'subtitle-timing-fixer'] },
  { id: 'sbv-to-srt', category: 'convert', icon: 'toSrt', chip: 'SBV → SRT', from: 'sbv', to: 'srt', related: ['srt-to-sbv', 'sbv-to-vtt', 'subtitle-cleaner'] },
  { id: 'sbv-to-vtt', category: 'convert', icon: 'toVtt', chip: 'SBV → VTT', from: 'sbv', to: 'vtt', related: ['sbv-to-srt', 'srt-to-vtt', 'subtitle-line-checker'] },
  { id: 'srt-to-ass', category: 'convert', icon: 'toVtt', chip: 'SRT → ASS', from: 'srt', to: 'ass', related: ['ass-to-srt', 'subtitle-timing-fixer', 'subtitle-cleaner'] },
  { id: 'ass-to-srt', category: 'convert', icon: 'toSrt', chip: 'ASS → SRT', from: 'ass', to: 'srt', related: ['srt-to-ass', 'ass-to-vtt', 'subtitle-cleaner'] },
  { id: 'ass-to-vtt', category: 'convert', icon: 'toVtt', chip: 'ASS → VTT', from: 'ass', to: 'vtt', related: ['ass-to-srt', 'srt-to-vtt', 'subtitle-line-checker'] },
  { id: 'subtitle-timing-fixer', category: 'timing', icon: 'timing', chip: 'SRT · VTT · SBV · ASS', related: ['subtitle-line-checker', 'subtitle-cleaner', 'batch-subtitle-processor'] },
  { id: 'subtitle-cleaner', category: 'clean', icon: 'clean', chip: 'SRT · VTT · SBV · ASS', related: ['subtitle-line-checker', 'subtitle-timing-fixer', 'vtt-to-srt'] },
  { id: 'shorts-caption-reflow', category: 'clean', icon: 'clean', chip: 'SRT · VTT', related: ['subtitle-line-checker', 'subtitle-timing-fixer', 'srt-to-vtt'] },
  { id: 'subtitle-preflight', category: 'check', icon: 'check', chip: 'SRT · VTT', related: ['subtitle-line-checker', 'shorts-caption-reflow', 'subtitle-cleaner'] },
  { id: 'subtitle-line-checker', category: 'check', icon: 'check', chip: 'SRT · VTT · SBV · ASS', related: ['subtitle-cleaner', 'subtitle-timing-fixer', 'srt-to-vtt'] },
  { id: 'youtube-chapters', category: 'check', icon: 'check', chip: 'YouTube description', chipZh: 'YouTube 简介', related: ['subtitle-cleaner', 'shorts-caption-reflow', 'subtitle-line-checker'] },
  { id: 'batch-subtitle-processor', category: 'batch', icon: 'batch', chip: 'SRT · VTT · SBV · ASS · ZIP', related: ['srt-to-vtt', 'subtitle-timing-fixer', 'subtitle-cleaner'] },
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

/**
 * The converter to offer when a file's format doesn't match the page. The page's own target comes first, so
 * someone on ASS → SRT who picks an SRT file is never sent to SRT → VTT (a target they never asked for);
 * a file already in the wanted target gets no suggestion at all. When no page takes this source into that
 * target, a page that at least takes this source is offered, and the button says what it really does.
 */
export function recommendConverter(detected: Format, target: Format, current?: string): ToolId | null {
  if (detected === target) return null;
  const usable = TOOLS.filter((t) => t.from && t.to && t.id !== current);
  return (usable.find((t) => t.from === detected && t.to === target) ?? usable.find((t) => t.from === detected))?.id ?? null;
}

/** Pages that exist in both languages, as paths without the language prefix. */
export const PAGE_PATHS = ['/', '/tools/', ...TOOLS.map((t) => `/${t.id}/`), '/privacy/', '/terms/', '/contact/', '/about/'];
