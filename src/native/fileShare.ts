import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './platform';
import { isUserCancel } from '@/app/userCancel';
import { toBase64 } from '@/data/repo/castLine';

/**
 * R-72 (cloud_47, T10; InokSite 597 (4) «Да, через «Поділитися»»): a file the site made (the chronicle's .pdf / .docx) handed to the system's
 * share sheet - the app writes it ONLY into its own CACHE folder (never the person's folders, no storage permission); the person saves it,
 * sends it to Telegram, by mail - the system's own choice. The browser build downloads it. A cancel of the sheet is silent.
 */
export type FileSink = (o: { bytes: Uint8Array; name: string; mime: string; title: string }) => Promise<'shared' | 'cancel'>;
export const CACHE_DIR = 'shared';
const native: FileSink = async ({ bytes, name, title }) => {
  const { uri } = await Filesystem.writeFile({ path: `${CACHE_DIR}/${name}`, data: toBase64(bytes), directory: Directory.Cache, recursive: true });
  try { await Share.share({ title, files: [uri], dialogTitle: title }); return 'shared'; } catch (e) { if (isUserCancel(e)) return 'cancel'; throw e; }
};
const web: FileSink = async ({ bytes, name, mime }) => {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'shared';
};
let sink: FileSink | null = null;
/** test seam (unit): the device's sink replaced */
export const _setFileSink = (s: FileSink | null): void => { sink = s; };
export const shareFile = (o: Parameters<FileSink>[0]): ReturnType<FileSink> => (sink ?? (isNative() ? native : web))(o);
