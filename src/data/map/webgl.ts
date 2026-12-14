/** A-254: a test context is released at once (a probe per mini-map kept a live context until the GC - WebKit's limit and memory) */
const free = (g: WebGLRenderingContext | null) => { try { g?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* already gone */ } };
/** WebGL present? (no MapLibre import: the mini-map's shell decides its stub before the lazy map chunk loads) */
export function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const g = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    free(g);
    return !!g;
  } catch {
    return false;
  }
}

/** A-183 (6): which GL the device offers - the WebGL VERSION + RENDERER of a test context (≤ 120 chars), «none» without one; the error
 *  report of a map GL failure carries it so the site sees which GPUs fail */
export function glInfo(): string {
  try {
    const c = document.createElement('canvas');
    const g = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    if (!g) return 'none';
    const v = `${String(g.getParameter(g.VERSION))} / ${String(g.getParameter(g.RENDERER))}`.slice(0, 120);
    free(g);
    return v;
  } catch { return 'none'; }
}
