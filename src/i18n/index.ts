import en from './en';
import zh from './zh';
import type { Dict } from './types';
export type { Dict } from './types';

export type Lang = 'en' | 'zh';
export const dicts: Record<Lang, Dict> = { en, zh };
export const getDict = (lang: Lang) => dicts[lang];

export { format } from './format';

/** Path for a page in a language: localPath('/srt-to-vtt/', 'zh') -> '/zh/srt-to-vtt/'. */
export const localPath = (path: string, lang: Lang) => (lang === 'zh' ? `/zh${path}` : path);
