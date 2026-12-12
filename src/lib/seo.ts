import { SITE_URL, SITE_NAME } from '../config/site';
import type { QA } from '../i18n/types';
import { localPath, type Lang } from '../i18n';

export const abs = (path: string) => `${SITE_URL}${path}`;
export const inLanguage = (lang: Lang) => (lang === 'zh' ? 'zh-Hans' : 'en');

export function websiteLd(lang: Lang, description: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITE_NAME,
    url: abs(localPath('/', lang)),
    description,
    inLanguage: inLanguage(lang),
  };
}

export function webAppLd(lang: Lang, path: string, name: string, description: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name,
    url: abs(localPath(path, lang)),
    description,
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript. Works in current Chrome, Safari, Firefox and Edge.',
    isAccessibleForFree: true,
    inLanguage: inLanguage(lang),
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    publisher: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.path) })),
  };
}

const plain = (s: string) => s.replace(/<[^>]+>/g, '');
export function faqLd(items: QA[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: plain(f.a) } })),
  };
}
