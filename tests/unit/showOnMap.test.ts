import { describe, expect, it, vi } from 'vitest';
import { FOCUS_METERS, FOCUS_ZOOM, applyShow, focusFirst, showRequest } from '@/data/map/showRequest';
import { AppleMapView, type AppleMapPlugin } from '@/native/appleMap';

// A-186 (cloud_47, T1): «Показати на карті» = a request on EVERY navigation; the tab's last view otherwise
describe('showRequest / applyShow (A-186 (1)-(3))', () => {
  it('reads `code` of every address that carries one; nothing else is a request', () => {
    expect(showRequest('?code=140')).toBe(140);
    expect(showRequest('?eparchy=5&code=37')).toBe(37);
    for (const s of ['', '?near=1', '?code=', '?code=abc', '?code=0', '?code=-3', '?code=1.5']) expect(showRequest(s), s).toBeNull();
  });
  it('the request selects the house, switches «поруч» OFF, drops the whole-Ukraine fit and the office card - whatever the view was', () => {
    const was = { selected: 37, nearOn: true, whole: true, placeOpen: true };
    expect(applyShow(was, 140)).toEqual({ selected: 140, nearOn: false, whole: false, placeOpen: false });
    expect(applyShow(applyShow(was, 140), 140), 'the same house twice = the same view again').toEqual({ selected: 140, nearOn: false, whole: false, placeOpen: false });
  });
  it('«квартал»: zoom 13 on our map, ~3 km across on Apple\'s', () => { expect(FOCUS_ZOOM).toBe(13); expect(FOCUS_METERS).toBe(3000); });
  it('the list fallback (A-182): the requested house first, the rest in their order', () => {
    const rows = [{ code: 1 }, { code: 2 }, { code: 3 }];
    expect(focusFirst(rows, 3).map((r) => r.code)).toEqual([3, 1, 2]);
    expect(focusFirst(rows, 1).map((r) => r.code)).toEqual([1, 2, 3]);
    expect(focusFirst(rows, 9).map((r) => r.code)).toEqual([1, 2, 3]);
    expect(focusFirst(rows, null)).toBe(rows);
  });
});

describe('Apple\'s map (A-186 (4))', () => {
  const plugin = () => {
    const calls: [string, unknown][] = [];
    const p = { calls, show: async () => { calls.push(['show', null]); return { count: 1 }; }, setRect: async () => undefined, setVisible: async () => undefined,
      setHouses: async () => ({ count: 1 }), destroy: async () => undefined, focus: async (o: unknown) => { calls.push(['focus', o]); return { found: true }; },
      addListener: async () => ({ remove: async () => undefined }) } as unknown as AppleMapPlugin & { calls: typeof calls };
    return p;
  };
  const RECT = { x: 0, y: 56, width: 390, height: 700 };
  it('a request before the native view exists is done right after its show; every later request again (the same house twice = twice)', async () => {
    const p = plugin();
    const v = new AppleMapView(p, () => RECT, vi.fn(), vi.fn(), () => false);
    await v.focus(242);
    expect(p.calls.filter(([k]) => k === 'focus')).toHaveLength(0);
    await v.start([{ code: 242, lat: 50.43, lon: 30.55, title: 'Лавра', lavra: true }], 'Відкрити картку');
    await v.focus(242);
    expect(p.calls.map(([k]) => k)).toEqual(['show', 'focus', 'focus']);
    expect(p.calls[1][1]).toEqual({ code: 242, meters: FOCUS_METERS });
  });
});
