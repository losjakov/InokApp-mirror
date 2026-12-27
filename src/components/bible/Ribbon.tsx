/** cloud_51 T10 (A-264): THE ribbon (colour is never the only sign: the name is in the sheet and spoken); its colour = `--bm-<n>`
 *  (bible.css: >= 3:1 on white / sepia, the lighter set on the dark grounds) */
export function Ribbon({ c, s = 24, fill = true }: { c: number | 'cur'; s?: number; fill?: boolean }) {
  return (
    <svg className={`bm-rib${c === 'cur' ? '' : ` bm-rib--${c}`}`} width={s} height={s} viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M7 3h10a1 1 0 0 1 1 1v17l-6-4.6L6 21V4a1 1 0 0 1 1-1z" /></svg>
  );
}
