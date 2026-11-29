/* eslint-disable ts/no-explicit-any */
import { describe, expect, test } from 'bun:test';
import { createEngine, kit } from './index.js';
import { installRoughStub, makeStubCtx } from './stub-ctx.ts';
import { hologram } from './test-presets.ts';

/** A scene whose camera sits at zoom 1.03 from t = 1.5; make adds the HUD items. */
function build(make: (s: any) => void) {
  const stub = makeStubCtx(0.55);
  installRoughStub(stub.log);
  const engine = createEngine({ canvas: stub.canvas, style: hologram, spec: { title: 't', scenes: [kit.scene({ name: 'z', dur: 6, build: (s: any) => { make(s); s.camera.zoom(1.03, 1, 0.5); } })] } } as any);
  return { engine, ...stub };
}

/** The strings drawn at time t. */
const drawn = (b: ReturnType<typeof build>, t: number) => {
  b.log.length = 0;
  b.engine.render(t);
  // Text that is really visible: a fillText made while globalAlpha is above 0.
  let alpha = 1;
  const out: string[] = [];
  for (const e of b.log) {
    if (e[0] === 'set' && e[1] === 'globalAlpha') { alpha = Number(e[2]); }
    if (e[0] === 'fillText' && alpha > 0) { out.push(String(e[1])); }
  }
  return out;
};

describe('zoomFade as a zoom delta', () => {
  test('a HUD item with zoomFade 0.02 is visible at zoom 1 and gone at zoom 1.03', () => {
    const b = build((s) => {
      s.sectionTag({ id: 'tag', text: 'Etiqueta', zoomFade: 0.02 });
      s.sourceFooter({ id: 'src', text: 'Demo', zoomFade: 0.02 });
    });
    expect(drawn(b, 0.8).some(x => x.includes('Etiqueta'))).toBe(true);
    expect(drawn(b, 0.8).some(x => x.includes('Demo'))).toBe(true);
    expect(drawn(b, 3).some(x => x.includes('Etiqueta') || x.includes('Demo'))).toBe(false);
    expect(b.engine.sample(3)[0].records.find((r: any) => r.id === 'tag').zoomFade).toBe(true);
  });

  test('true keeps the old 0.15 span: still drawn, partly faded, at zoom 1.03', () => {
    const b = build((s) => { s.sectionTag({ id: 'tag', text: 'Etiqueta', zoomFade: true }); });
    expect(drawn(b, 3).some(x => x.includes('Etiqueta'))).toBe(true);
    const alphas = b.log.filter(e => e[0] === 'set' && e[1] === 'globalAlpha').map(e => Number(e[2]));
    expect(Math.min(...alphas.filter(a => a > 0))).toBeCloseTo(0.8, 1); // 1 - 0.03 / 0.15
    const h = build((s) => { s.heading({ text: 'Titulo' }); });
    expect(h.engine.sample(3)[0].records.find((r: any) => r.id === 'heading').zoomFade).toBe(true);
    expect(drawn(h, 3).length).toBeGreaterThan(0);
  });

  test('a HUD item without zoomFade never fades, and a bad value is refused', () => {
    const b = build((s) => { s.sectionTag({ id: 'tag', text: 'Etiqueta' }); });
    expect(drawn(b, 3).some(x => x.includes('Etiqueta'))).toBe(true);
    expect(b.engine.sample(3)[0].records.find((r: any) => r.id === 'tag').zoomFade).toBe(false);
    expect(() => build((s) => { s.sectionTag({ text: 'x', zoomFade: -1 }); })).toThrow('zoomFade must be true or a zoom delta above 0');
    expect(() => build((s) => { s.sectionTag({ text: 'x', zoomFade: 'yes' }); })).toThrow('zoomFade must be true');
  });
});
