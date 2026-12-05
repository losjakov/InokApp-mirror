import { chatbubblesOutline, linkOutline, logoFacebook, logoInstagram, logoTiktok, logoX, logoYoutube } from 'ionicons/icons';
import { logoTelegram } from '@/components/icons';

/** R-68 (cloud_47, T7): THE logo of a social network (the export's `network`); anything else = the neutral link */
export const NETWORK_ICON: Record<string, string> = { telegram: logoTelegram, facebook: logoFacebook, instagram: logoInstagram, youtube: logoYoutube,
  tiktok: logoTiktok, x: logoX, viber: chatbubblesOutline, link: linkOutline };
export const networkIcon = (n: string): string => NETWORK_ICON[n] ?? linkOutline;
/** A-198 (2): THE networks' own names (never translated) - the labelled buttons' bold line when a `label` carries no name of its own */
export const NETWORK_NAME: Record<string, string> = { telegram: 'Telegram', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', viber: 'Viber', x: 'X' };

/** R-68 / R-76: a stored social list (`social_json` of an eparchy or a house) -> THE items of `SocialLinks`; a broken value = none */
export function socialItems(json: string | null | undefined): { id: string; url: string; label: string; icon: string }[] {
  try {
    const v = JSON.parse(json || '[]') as { network?: string; url?: string; label?: string }[];
    return (Array.isArray(v) ? v : []).filter((x) => x && typeof x.url === 'string').map((x) => {
      const n = typeof x.network === 'string' ? x.network : 'link';
      return { id: n, url: x.url!, label: x.label || NETWORK_NAME[n] || x.url!, icon: networkIcon(n) };
    });
  } catch { return []; }
}
/** A-198 (1): a `label` «Facebook — zimnemonastyr» -> the bold name + the handle under it; no « — » = the name only */
export function splitLabel(label: string): { name: string; handle: string | null } {
  const i = label.indexOf(' — ');
  return i < 0 ? { name: label, handle: null } : { name: label.slice(0, i), handle: label.slice(i + 3) || null };
}

/**
 * A-120 (1): THE addresses of inok.info's pages in the social networks (one source, A-15) - the owner's three, in his order. The names are
 * the networks' own (the same in uk / ru / en, never translated); `icon` = a filled vector logo (ionicons / Simple Icons, currentColor).
 */
export const SOCIAL_LINKS = [
  { id: 'telegram', name: 'Telegram', url: 'https://t.me/inokinfo', icon: NETWORK_ICON.telegram },
  { id: 'facebook', name: 'Facebook', url: 'https://www.facebook.com/inok.info', icon: NETWORK_ICON.facebook },
  { id: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/inok.info/', icon: NETWORK_ICON.instagram },
] as const;
export type SocialId = (typeof SOCIAL_LINKS)[number]['id'];
