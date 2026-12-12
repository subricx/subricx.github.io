/** Single place for site-wide settings. */
export const SITE_URL = 'https://subrick.com';
export const SITE_NAME = 'Subrick';

/**
 * Google AdSense. Ads render only when ADS_ENABLED is true AND ADSENSE_CLIENT is set
 * (e.g. "ca-pub-1234567890123456"). Add public/ads.txt only once a publisher id exists.
 */
export const ADS_ENABLED = false;
export const ADSENSE_CLIENT = '';
/** Optional ad unit ids per placement; empty means auto ads markup only. */
export const AD_SLOTS: Record<string, string> = { 'below-workspace': '', content: '' };

export const adsActive = () => ADS_ENABLED && ADSENSE_CLIENT.trim() !== '';
