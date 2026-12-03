import { chatbubblesOutline, linkOutline, logoFacebook, logoInstagram, logoTiktok, logoX, logoYoutube } from 'ionicons/icons';
import { logoTelegram } from '@/components/icons';

/** R-68 (cloud_47, T7): THE logo of a social network (the export's `network`); anything else = the neutral link */
export const NETWORK_ICON: Record<string, string> = { telegram: logoTelegram, facebook: logoFacebook, instagram: logoInstagram, youtube: logoYoutube,
  tiktok: logoTiktok, x: logoX, viber: chatbubblesOutline, link: linkOutline };
export const networkIcon = (n: string): string => NETWORK_ICON[n] ?? linkOutline;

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
