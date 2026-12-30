import { KeepAwake } from '@capacitor-community/keep-awake';
import { reportQuietly } from '@/app/crash';

/**
 * A-245 (cloud_50): THE keep-awake call of the app («Екран не гасне», A-242). The plugin is imported STATICALLY: 1.0.22 resolved a promise
 * WITH the plugin proxy, promise resolution read `.then` on it, the proxy called the native «then» -> «"KeepAwake.then()" is not
 * implemented» on every chapter (the ESLint rule in eslint.config.js now fails that pattern). A failure here is reported quietly and never
 * reaches the reader - the chapter never depends on the screen staying on.
 * A-309 (cloud_54): the plugin sets ONE flag for the whole window and two pages may use it (a chapter and a publication, both mounted in the
 * stack): the holders are COUNTED here, the native call goes only at 0 -> 1 and 1 -> 0 - the page that leaves never lets go what another holds.
 */
interface Awake { keepAwake(): Promise<void>; allowSleep(): Promise<void> }
let plugin: Awake = KeepAwake;
/** unit seam: a fake plugin (a proxy that throws on any name, as Capacitor's does) */
export const setAwakePlugin = (p: Awake): void => { plugin = p; };

let holders = 0;
/** one holder more (`true`) / less (`false`); each holder calls them in pairs (`awakeIdle`) */
export function holdScreen(on: boolean): Promise<void> {
  const was = holders;
  holders = Math.max(0, holders + (on ? 1 : -1));
  if ((was > 0) === (holders > 0)) return Promise.resolve();
  try {
    return Promise.resolve(on ? plugin.keepAwake() : plugin.allowSleep()).catch((e: unknown) => { reportQuietly(e, 'promise'); });
  } catch (e) { reportQuietly(e, 'promise'); return Promise.resolve(); }
}
