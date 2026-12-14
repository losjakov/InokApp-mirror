import { KeepAwake } from '@capacitor-community/keep-awake';
import { reportQuietly } from '@/app/crash';

/**
 * A-245 (cloud_50): THE keep-awake call of the app («Екран не гасне», A-242). The plugin is imported STATICALLY: 1.0.22 resolved a promise
 * WITH the plugin proxy, promise resolution read `.then` on it, the proxy called the native «then» -> «"KeepAwake.then()" is not
 * implemented» on every chapter (the ESLint rule in eslint.config.js now fails that pattern). A failure here is reported quietly and never
 * reaches the reader - the chapter never depends on the screen staying on.
 */
interface Awake { keepAwake(): Promise<void>; allowSleep(): Promise<void> }
let plugin: Awake = KeepAwake;
/** unit seam: a fake plugin (a proxy that throws on any name, as Capacitor's does) */
export const setAwakePlugin = (p: Awake): void => { plugin = p; };

export function holdScreen(on: boolean): Promise<void> {
  try {
    return Promise.resolve(on ? plugin.keepAwake() : plugin.allowSleep()).catch((e: unknown) => { reportQuietly(e, 'promise'); });
  } catch (e) { reportQuietly(e, 'promise'); return Promise.resolve(); }
}
