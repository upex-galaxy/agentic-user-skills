import { join } from 'node:path';
import { describe, expect, it } from 'bun:test';
import { expandHome } from './paths.ts';

describe('expandHome', () => {
  it('expands ~ and ~/ and ~\\ against the given home', () => {
    expect(expandHome('~', '/h')).toBe('/h');
    expect(expandHome('~/.mkd/spec.json', '/h')).toBe(join('/h', '.mkd', 'spec.json'));
    expect(expandHome('~\\.mkd\\spec.json', '/h')).toBe(join('/h', '.mkd\\spec.json'));
  });
  it('leaves other paths alone, including ~user and a ~ in the middle', () => {
    for (const p of ['spec.json', '/abs/~/x', '~other/x', './~/x', 'C:\\x\\~']) { expect(expandHome(p, '/h')).toBe(p); }
  });
});
