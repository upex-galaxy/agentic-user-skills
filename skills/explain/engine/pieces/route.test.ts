/* eslint-disable ts/no-explicit-any */
import { describe, expect, test } from 'bun:test';
import { crossingCount, partialPath, placeRouteLabels, routeLinks, segmentHits, segmentsOf } from './route.js';

const box = (x: number, y: number) => ({ x, y, w: 200, h: 100 });
const grown = (r: any, d: number) => ({ x: r.x - d, y: r.y - d, w: r.w + d * 2, h: r.h + d * 2 });

/** No segment enters a box, and none comes within `keep` px of a box it does not start from. */
function expectClear(boxes: any, links: any[], routes: any[], keep = 12) {
  routes.forEach((r, i) => {
    expect(r).not.toBeNull();
    for (const seg of segmentsOf(r.pts)) {
      for (const [id, rect] of Object.entries(boxes)) {
        const own = id === links[i].from || id === links[i].to;
        expect(segmentHits(seg, own ? rect : grown(rect, keep))).toBe(false);
      }
    }
    for (let k = 1; k < r.pts.length; k++) {
      const [dx, dy] = [r.pts[k][0] - r.pts[k - 1][0], r.pts[k][1] - r.pts[k - 1][1]];
      expect(Math.min(Math.abs(dx), Math.abs(dy))).toBeLessThan(0.5);
    }
  });
}

describe('routeLinks', () => {
  test('two boxes that face each other get one straight line', () => {
    const boxes = { a: box(0, 0), b: box(500, 30) };
    const [r] = routeLinks(boxes, [{ from: 'a', to: 'b' }]);
    expect(r.pts).toHaveLength(2);
    expect(r.fromSide).toBe('right');
    expect(r.toSide).toBe('left');
  });

  test('a link goes around a box standing between its ends', () => {
    const boxes = { a: box(0, 200), mid: box(400, 200), b: box(800, 200) };
    const links = [{ from: 'a', to: 'b' }];
    expectClear(boxes, links, routeLinks(boxes, links));
  });

  test('a busy grid is routed without entering or grazing any box, and without two lines sharing a stretch', () => {
    const boxes = Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => [`n${i}`, box((i % 3) * 380, Math.floor(i / 3) * 220)]));
    const links = [['n0', 'n8'], ['n2', 'n6'], ['n0', 'n2'], ['n3', 'n5'], ['n1', 'n7'], ['n4', 'n0'], ['n4', 'n8']].map(([from, to]) => ({ from, to }));
    const routes = routeLinks(boxes, links);
    expectClear(boxes, links, routes);
    const segs = routes.map((r: any) => segmentsOf(r.pts));
    for (let i = 0; i < segs.length; i++) {
      for (let j = i + 1; j < segs.length; j++) {
        for (const a of segs[i]) {
          for (const b of segs[j]) {
            const shared = a.horiz === b.horiz && Math.abs(a.c - b.c) < 3 && Math.min(a.b, b.b) - Math.max(a.a, b.a) > 8;
            expect(shared).toBe(false);
          }
        }
      }
    }
  });

  test('no segment runs along a rail', () => {
    const boxes = { a: box(40, 40), b: box(640, 340) };
    const rails = [{ horiz: true, c: 240, a: 0, b: 900 }, { horiz: false, c: 440, a: 0, b: 500 }];
    const [r] = routeLinks(boxes, [{ from: 'a', to: 'b' }], { rails });
    for (const seg of segmentsOf(r.pts)) {
      for (const rail of rails) {
        expect(seg.horiz === rail.horiz && Math.abs(seg.c - rail.c) < 8 && Math.min(seg.b, rail.b) - Math.max(seg.a, rail.a) > 1).toBe(false);
      }
    }
  });

  test('a box linked to itself gets a loop outside it', () => {
    const boxes = { a: box(300, 300) };
    const links = [{ from: 'a', to: 'a' }];
    const routes = routeLinks(boxes, links);
    expectClear(boxes, links, routes);
    expect(routes[0].pts.length).toBeGreaterThan(3);
  });
});

describe('labels and paths', () => {
  test('labels stay off the boxes and off each other', () => {
    const boxes = { a: box(0, 0), b: box(600, 0), c: box(0, 400), d: box(600, 400) };
    const links = [['a', 'b'], ['a', 'd'], ['c', 'd'], ['b', 'c']].map(([from, to]) => ({ from, to }));
    const paths = routeLinks(boxes, links).map((r: any) => r.pts);
    const sizes = links.map(() => ({ w: 150, h: 40 }));
    const { centers, misses } = placeRouteLabels(paths, sizes, { blocked: Object.values(boxes), bounds: { x: -100, y: -100, w: 1000, h: 700 } });
    expect(misses).toBe(0);
    const rects = centers.map((c: any) => ({ x: c[0] - 75, y: c[1] - 20, w: 150, h: 40 }));
    const hit = (p: any, q: any) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
    rects.forEach((r: any, i: number) => {
      for (const b of Object.values(boxes)) { expect(hit(r, b)).toBe(false); }
      for (const other of rects.slice(i + 1)) { expect(hit(r, other)).toBe(false); }
    });
  });

  test('crossings are counted and a partial path stops where asked', () => {
    expect(crossingCount([[0, 5], [10, 5]], [[5, 0], [5, 10]])).toBe(1);
    expect(crossingCount([[0, 5], [10, 5]], [[0, 8], [10, 8]])).toBe(0);
    expect(partialPath([[0, 0], [10, 0], [10, 10]], 0.75)).toEqual([[0, 0], [10, 0], [10, 5]]);
  });
});
