/** Site languages: the two full bilingual locales (en, zh) plus the four pilot guide locales. */
export type FullLang = 'en' | 'zh';
export type PilotLocale = 'ja' | 'es' | 'fr' | 'de';
export type SiteLang = FullLang | PilotLocale;

export interface LanguageDef {
  code: SiteLang;
  /** Value for <html lang> and hreflang. */
  htmlLang: string;
  hreflang: string;
  /** Native name shown in the language menu. */
  label: string;
  ogLocale: string;
  /** Standalone pilot guide path for locales that do not have the full site yet. */
  pilotPath?: string;
}

export const LANGUAGES: LanguageDef[] = [
  { code: 'en', htmlLang: 'en', hreflang: 'en', label: 'English', ogLocale: 'en_US' },
  { code: 'zh', htmlLang: 'zh-Hans', hreflang: 'zh-Hans', label: '中文', ogLocale: 'zh_CN' },
  { code: 'ja', htmlLang: 'ja', hreflang: 'ja', label: '日本語', ogLocale: 'ja_JP', pilotPath: '/ja/guides/srt-mojibake-shift-jis-utf-8/' },
  { code: 'es', htmlLang: 'es', hreflang: 'es', label: 'Español', ogLocale: 'es_ES', pilotPath: '/es/guides/subtitulos-srt-acentos-error-youtube/' },
  { code: 'fr', htmlLang: 'fr', hreflang: 'fr', label: 'Français', ogLocale: 'fr_FR', pilotPath: '/fr/guides/sous-titres-accents-casses-srt-utf-8/' },
  { code: 'de', htmlLang: 'de', hreflang: 'de', label: 'Deutsch', ogLocale: 'de_DE', pilotPath: '/de/guides/srt-umlaute-fehler-utf-8/' },
];

export const PILOT_LOCALES: PilotLocale[] = ['ja', 'es', 'fr', 'de'];

export const localeDef = (code: SiteLang): LanguageDef => LANGUAGES.find((l) => l.code === code)!;

/** Accessible name / tooltip of the icon-only language menu trigger, in the page's own language. */
export const MENU_LABEL: Record<SiteLang, string> = {
  en: 'Choose language',
  zh: '选择语言',
  ja: '言語を選択',
  es: 'Elegir idioma',
  fr: 'Choisir la langue',
  de: 'Sprache wählen',
};

/** Native chrome strings for the standalone pilot guide layout. */
export interface LocaleChrome {
  brandHome: string;
  skip: string;
  breadcrumb: string;
  footerNote: string;
  footerPrivacy: string;
  footerContact: string;
  footerGuidesEn: string;
  footerGuidesZh: string;
  pilotLinksLabel: string;
}

export const LOCALE_CHROME: Record<PilotLocale, LocaleChrome> = {
  ja: {
    brandHome: 'ホーム',
    skip: '本文へスキップ',
    breadcrumb: 'パンくずリスト',
    footerNote: 'すべての処理はブラウザ内で完結し、ファイルはアップロードされません。',
    footerPrivacy: 'プライバシーポリシー（英語）',
    footerContact: 'お問い合わせ（英語）',
    footerGuidesEn: '英語の字幕ガイド',
    footerGuidesZh: '中国語の字幕ガイド',
    pilotLinksLabel: '他の言語のガイド（パイロット版）',
  },
  es: {
    brandHome: 'Inicio',
    skip: 'Saltar al contenido',
    breadcrumb: 'Ruta de navegación',
    footerNote: 'Todo se procesa en tu navegador. Ningún archivo se sube a un servidor.',
    footerPrivacy: 'Privacidad (en inglés)',
    footerContact: 'Contacto (en inglés)',
    footerGuidesEn: 'Guías en inglés',
    footerGuidesZh: 'Guías en chino',
    pilotLinksLabel: 'Guías en otros idiomas (piloto)',
  },
  fr: {
    brandHome: 'Accueil',
    skip: 'Aller au contenu',
    breadcrumb: 'Fil d’Ariane',
    footerNote: 'Tout est traité dans votre navigateur. Aucun fichier n’est envoyé sur un serveur.',
    footerPrivacy: 'Confidentialité (en anglais)',
    footerContact: 'Contact (en anglais)',
    footerGuidesEn: 'Guides en anglais',
    footerGuidesZh: 'Guides en chinois',
    pilotLinksLabel: 'Guides dans d’autres langues (pilote)',
  },
  de: {
    brandHome: 'Startseite',
    skip: 'Zum Inhalt springen',
    breadcrumb: 'Brotkrümelnavigation',
    footerNote: 'Alles wird in Ihrem Browser verarbeitet. Keine Datei wird hochgeladen.',
    footerPrivacy: 'Datenschutz (englisch)',
    footerContact: 'Kontakt (englisch)',
    footerGuidesEn: 'Englische Anleitungen',
    footerGuidesZh: 'Chinesische Anleitungen',
    pilotLinksLabel: 'Anleitungen in anderen Sprachen (Pilot)',
  },
};
