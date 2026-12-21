import type { CategoryId, ToolId } from '../lib/tools';

export interface QA { q: string; a: string }
export interface Step { t: string; d: string }
export interface Section { h: string; p: string[] }

export interface ToolCopy {
  name: string;
  card: string;
  title: string;
  meta: string;
  h1: string;
  desc: string;
  emptyTitle: string;
  emptyBody: string;
  /** Explanatory copy shown below the tool. Paragraphs may contain [[tool-id|link text]] or [[tools|link text]]. */
  about: Section;
  /** Heading for the 3-step how-to, e.g. "How to convert SRT to VTT in 3 steps". */
  howTitle: string;
  how: Step[];
  faq: QA[];
}

export interface Dict {
  lang: 'en' | 'zh';
  htmlLang: string;
  hreflang: string;
  ogLocale: string;
  prefix: '' | '/zh';
  site: { name: string; privacyLine: string };
  nav: {
    skip: string; home: string; allTools: string; openMenu: string; closeMenu: string; expandMenu: string; collapseMenu: string;
    mainNav: string; tabBar: string; switchLabel: string; switchAria: string; privacy: string; about: string; terms: string; contact: string; guides: string;
    tabs: { home: string; convert: string; timing: string; clean: string; tools: string };
  };
  categories: Record<CategoryId, { name: string; long: string; intro: string }>;
  tools: Record<ToolId, ToolCopy>;
  home: {
    title: string; meta: string; h1: string; sub: string; ctaPrimary: string; ctaSecondary: string;
    trust: Step[]; toolsHeading: string; viewAll: string; howHeading: string; how: Step[]; faqHeading: string; faq: QA[];
  };
  toolsPage: { title: string; meta: string; h1: string; count: string; shown: string; shown_one: string; filterLabel: string; filterPlaceholder: string; empty: string; clear: string; jump: string };
  privacy: { title: string; meta: string; h1: string; updated: string; sections: Section[] };
  terms: { title: string; meta: string; h1: string; updated: string; sections: Section[] };
  contact: { title: string; meta: string; h1: string; updated: string; sections: Section[] };
  about: { title: string; meta: string; h1: string; sections: Section[] };
  feedback: {
    button: string; prompt: string; title: string; intro: string;
    messageLabel: string; messagePlaceholder: string; emailLabel: string; emailPlaceholder: string;
    submit: string; cancel: string; success: string; error: string; fallback: string;
  };
  notFound: { title: string; h1: string; body: string; description: string; home: string; tools: string };
  /** Static pages for old short addresses: 200 + meta refresh on GitHub Pages, never a server redirect. */
  redirect: { title: string; h1: string; body: string; cta: string };
  common: {
    tools: string; related: string; howItWorks: string; faq: string; breadcrumb: string; footerNote: string;
    footerTools: string; footerSite: string; ad: string; noscript: string; info: string;
    allToolsLink: string; ogTagline: string; ogImageAlt: string;
  };
  ui: Record<string, string>;
}
