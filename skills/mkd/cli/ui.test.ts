/**
 * Tests for single functions of the browser script. `ui/app.js` is one closure
 * served verbatim, so each test lifts the functions it needs out of the source
 * and runs them against stand-ins for the few page objects they touch.
 */

import { describe, expect, it } from 'bun:test';
import APP_JS from './ui/app.js' with { type: 'text' };

/** The source text of a named top-level function of app.js. */
function sourceOf(name: string): string {
  const found = new RegExp(`^ {2}function ${name}\\([\\s\\S]*?^ {2}\\}$`, 'm').exec(APP_JS);
  if (!found) {
    throw new Error(`app.js has no function ${name}`);
  }
  return found[0];
}

/** The named top-level functions of app.js, closed over the given globals. */
function lift(names: string[], globals: Record<string, unknown>): Record<string, (...args: unknown[]) => unknown> {
  const source = names.map(sourceOf).join('\n');
  // The functions only exist as text inside the served script.
  // eslint-disable-next-line no-new-func, ts/no-implied-eval
  const build = new Function(...Object.keys(globals), `${source}\nreturn { ${names.join(', ')} };`) as (...args: unknown[]) => Record<string, (...args: unknown[]) => unknown>;
  return build(...Object.values(globals));
}

describe('a remote picture that fails to load', () => {
  function broken(inShot: boolean, video = false) {
    const log: string[] = [];
    const shot = {
      querySelector: () => (video ? {} : null),
      replaceChildren: (chip: { className: string, textContent: string }) => log.push(`${chip.className}: ${chip.textContent}`),
    };
    const img = {
      closest: (selector: string) => (inShot && selector === '.mkd-opt__shot' ? shot : null),
      remove: () => log.push('removed'),
    };
    const { dropBrokenImage } = lift(['dropBrokenImage'], { el: (_tag: string, className: string) => ({ className, textContent: '' }) });
    dropBrokenImage(img);
    return log;
  }

  it('is removed', () => {
    expect(broken(false)).toEqual(['removed']);
  });

  it('leaves a labelled chip in a large option preview instead of an empty box', () => {
    expect(broken(true)).toEqual(['mkd-opt__chip: Image not available']);
    expect(broken(true, true)).toEqual(['mkd-opt__chip: Video preview not available']);
  });
});

describe('a picture that fails inside the viewer', () => {
  function fake(tag: string, className: string, attrs: Record<string, string> = {}) {
    const node = {
      tag,
      className,
      attrs,
      textContent: '',
      children: [] as unknown[],
      append: (...kids: unknown[]) => node.children.push(...kids),
      appendChild: (kid: unknown) => node.children.push(kid),
    };
    return node;
  }

  it('shows a labelled box, turns the zoom tools off and keeps focus', () => {
    const log: unknown[] = [];
    const classes = new Set(['is-image', 'is-zoomed']);
    const viewer = { pic: {} as unknown, vector: null };
    let stage: ReturnType<typeof fake> | undefined;
    const { showBrokenPicture } = lift(['showBrokenPicture', 'clearZoom'], {
      el: fake,
      viewer,
      heldViewerFocus: () => 'held',
      keepViewerFocus: (held: string) => log.push(`keep ${held}`),
      setZoomTools: (on: boolean) => log.push(`zoom ${on}`),
      lightbox: { classList: { remove: (...names: string[]) => names.forEach(name => classes.delete(name)) } },
      lightboxBody: { replaceChildren: (node: ReturnType<typeof fake>) => {
        stage = node;
      } },
    });
    showBrokenPicture({ alt: 'Signups chart' });
    const box = stage?.children[0] as ReturnType<typeof fake>;
    expect(box.className).toBe('mkd-media__missing');
    expect(box.attrs['aria-label']).toBe('This picture could not be loaded: Signups chart');
    expect((box.children as ReturnType<typeof fake>[]).map(kid => kid.textContent)).toEqual(['This picture could not be loaded', 'Signups chart']);
    expect(viewer.pic).toBeNull();
    expect(classes.size).toBe(0);
    expect(log).toEqual(['zoom false', 'keep held']);
  });

  it('keeps a failed card picture under a label, so the viewer can still try it', () => {
    const log: string[] = [];
    const zoom = { prepend: (note: { textContent: string }) => log.push(note.textContent) };
    const img = {
      closest: (selector: string) => (selector === '.mkd-media__zoom' ? zoom : null),
      classList: { add: (name: string) => log.push(name) },
      remove: () => log.push('removed'),
    };
    const { dropBrokenImage } = lift(['dropBrokenImage'], { el: fake });
    dropBrokenImage(img);
    expect(log).toEqual(['is-broken', 'Image not available']);
  });
});

describe('pending items confirmation', () => {
  function ask(answered: number, total: number): string {
    const confirmBody = { textContent: '' };
    const { requestSend } = lift(['requestSend'], {
      isConfirmOpen: () => false,
      submitting: false,
      canSubmit: false,
      items: [],
      computeStats: () => ({ total, answered, skipped: 0 }),
      performSend: () => {},
      spec: {},
      confirmBody,
      confirmDialog: { showModal: () => {} },
    });
    requestSend();
    return confirmBody.textContent;
  }
  const opening = (answered: number, total: number): string => ask(answered, total).split(' no answer')[0];

  it('agrees the noun with the total and the verb with the pending count', () => {
    expect(opening(1, 2)).toBe('1 of 2 items has');
    expect(opening(0, 2)).toBe('2 of 2 items have');
    expect(opening(0, 1)).toBe('1 of 1 item has');
  });

  it('keeps the rest of the message in the number of the pending items', () => {
    expect(ask(1, 2)).toEndWith(' yet. It will go back as "pending". Use "Copy JSON" anyway, or review it first?');
    expect(ask(0, 2)).toEndWith(' yet. They will go back as "pending". Use "Copy JSON" anyway, or review them first?');
  });
});

describe('deck keys while focus is inside a carousel', () => {
  const { carouselOwnsKey } = lift(['carouselOwnsKey'], {});
  const target = (inCarousel: boolean) => ({ closest: (selector: string) => (inCarousel && selector === '.mkd-carousel' ? {} : null) });

  it('leaves only the arrow keys to the carousel', () => {
    for (const key of ['ArrowLeft', 'ArrowRight']) {
      expect(carouselOwnsKey({ key, target: target(true) })).toBe(true);
    }
    for (const key of ['v', 'V', 's', '1', '?', 'Enter', 'Escape']) {
      expect(carouselOwnsKey({ key, target: target(true) })).toBe(false);
    }
  });

  it('claims nothing outside a carousel', () => {
    expect(carouselOwnsKey({ key: 'ArrowRight', target: target(false) })).toBe(false);
    expect(carouselOwnsKey({ key: 'ArrowRight', target: null })).toBe(false);
  });

  it('is the only carousel guard of the deck key handler', () => {
    const body = sourceOf('wireGlobals');
    expect(body).toContain('if (carouselOwnsKey(event)) {');
    expect(body).not.toContain('.mkd-carousel');
  });
});

describe('pooled pictures', () => {
  function node(attrs: Record<string, string>) {
    return {
      attrs,
      getAttribute: (name: string) => attrs[name] ?? null,
      setAttribute: (name: string, value: string) => {
        attrs[name] = value;
      },
    };
  }

  it('fills image sources and video posters, inside templates too', () => {
    const img = node({ 'data-mkd-src': 'm0' });
    const video = node({ 'data-mkd-poster': 'm0' });
    const nested = node({ 'data-mkd-poster': 'm1' });
    const root = (found: Record<string, unknown[]>) => ({ querySelectorAll: (selector: string) => found[selector] ?? [] });
    const template = { content: root({ 'video[data-mkd-poster]': [nested] }) };
    const { hydratePool } = lift(['hydratePool'], { mediaPool: { m0: 'data:image/png;base64,AA', m1: 'data:image/png;base64,BB' } });
    hydratePool(root({ 'img[data-mkd-src]': [img], 'video[data-mkd-poster]': [video], 'template': [template] }));
    expect(img.attrs.src).toBe('data:image/png;base64,AA');
    expect(video.attrs.poster).toBe('data:image/png;base64,AA');
    expect(nested.attrs.poster).toBe('data:image/png;base64,BB');
  });
});

describe('diagrams in the viewer', () => {
  function stage(width: number, height: number) {
    const classes = new Set<string>();
    const log: unknown[] = [];
    const viewer = { pic: null as unknown, vector: null, scale: 1, fit: 1, x: 0, y: 0 };
    const control = () => ({ disabled: false });
    const size = { width, height };
    const fns = lift(['stageSize', 'clearZoom', 'picSize', 'fitScale', 'centerImage', 'refit', 'clampPan', 'applyTransform', 'minScale', 'maxScale', 'zoomTo', 'fitImage', 'diagramSize', 'adoptDiagram'], {
      viewer,
      lightbox: { classList: {
        add: (...names: string[]) => names.forEach(name => classes.add(name)),
        remove: (...names: string[]) => names.forEach(name => classes.delete(name)),
        toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
      } },
      lightboxBody: {
        get clientWidth() { return size.width; },
        get clientHeight() { return size.height; },
        replaceChildren: () => log.push('moved to the stage'),
      },
      lbActual: null,
      lbZoomIn: control(),
      lbZoomOut: control(),
      heldViewerFocus: () => null,
      keepViewerFocus: () => {},
      setZoomTools: (on: boolean) => log.push(`zoom ${on}`),
    });
    return { viewer, classes, log, size, fns };
  }

  function figure(w: number, h: number) {
    const svg = { viewBox: { baseVal: { width: w, height: h } }, style: {} as Record<string, string> };
    return { svg, style: {} as Record<string, string>, classList: { add: () => {} }, querySelector: () => svg };
  }

  it('fits a small diagram to the screen, past the 4x limit of a picture', () => {
    const s = stage(1280, 640);
    const fig = figure(160, 64);
    s.fns.adoptDiagram(fig);
    expect(s.viewer.scale).toBe(8);
    expect([s.viewer.x, s.viewer.y]).toEqual([0, 64]);
    expect(fig.style.transform).toBe('translate(0px, 64px) scale(8)');
    expect([fig.svg.style.width, fig.svg.style.height, fig.svg.style.maxWidth]).toEqual(['160px', '64px', 'none']);
    expect([...s.classes].sort()).toEqual(['is-diagram', 'is-zoomable']);
    expect(s.log).toEqual(['moved to the stage', 'zoom true']);
  });

  it('zooms like a picture and keeps the zoom when the theme redraws it', () => {
    const s = stage(1280, 640);
    const fig = figure(160, 64);
    s.fns.adoptDiagram(fig);
    s.fns.zoomTo(16);
    expect(s.classes.has('is-zoomed')).toBe(true);
    s.fns.adoptDiagram(fig);
    expect(s.viewer.scale).toBe(16);
    expect(s.log).toEqual(['moved to the stage', 'zoom true']);
  });

  it('leaves a figure without a drawn, sized SVG as it is', () => {
    const s = stage(390, 600);
    s.fns.adoptDiagram({ querySelector: () => null });
    s.fns.adoptDiagram(figure(0, 0));
    expect(s.viewer.pic).toBeNull();
    expect(s.log).toEqual([]);
  });

  it('keeps Mermaid strict and loaded the same way', () => {
    expect(APP_JS).toContain('mermaid.initialize({ startOnLoad: false, securityLevel: \'strict\'');
  });
});

describe('viewer focus', () => {
  function stage() {
    const focused: string[] = [];
    const control = (name: string) => ({
      name,
      disabled: false,
      isConnected: true,
      shown: true,
      getClientRects() {
        return this.shown ? [{}] : [];
      },
      focus() {
        focused.push(this.name);
      },
    });
    const nodes = {
      lbPrev: control('prev'),
      lbNext: control('next'),
      lbZoomIn: control('zoomIn'),
      lbZoomOut: control('zoomOut'),
      lightboxBody: control('stage'),
    };
    const { keepViewerFocus } = lift(['isFocusable', 'keepViewerFocus'], { ...nodes, isLightboxOpen: () => true });
    return { ...nodes, control, focused, keep: keepViewerFocus };
  }

  it('leaves focus alone on a live control', () => {
    const s = stage();
    s.keep(s.lbNext);
    expect(s.focused).toEqual([]);
  });

  it('moves from a disabled arrow or zoom button to its counterpart', () => {
    const s = stage();
    for (const node of [s.lbNext, s.lbPrev, s.lbZoomIn, s.lbZoomOut]) {
      node.disabled = true;
      s.keep(node);
      node.disabled = false;
    }
    expect(s.focused).toEqual(['prev', 'next', 'zoomOut', 'zoomIn']);
  });

  it('falls back to the stage: counterpart dead too, control hidden, or removed', () => {
    const s = stage();
    s.lbZoomIn.disabled = true;
    s.lbZoomOut.disabled = true;
    s.keep(s.lbZoomIn);
    const original = s.control('original');
    original.shown = false;
    s.keep(original);
    const link = s.control('link in a slide');
    link.isConnected = false;
    s.keep(link);
    const choose = s.control('choose');
    choose.disabled = true;
    s.keep(choose);
    expect(s.focused).toEqual(['stage', 'stage', 'stage', 'stage']);
  });

  it('is applied wherever the viewer disables, hides or removes controls', () => {
    for (const name of ['showSlide', 'applyTransform']) {
      const body = sourceOf(name);
      expect(body).toContain('const held = heldViewerFocus();');
      expect(body).toContain('keepViewerFocus(held);');
    }
  });
});
