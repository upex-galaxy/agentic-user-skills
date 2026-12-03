// The words and colors of a change (new, changed, removed, before, after), shared by `erd` and `archDiff`.
// A change is always written as a text tag, so it reads without color.
import { detectLang } from './titles.js';

export const STATUSES = ['new', 'changed', 'removed'];
export const STATUS_COLOR = { new: 'good', changed: 'warn', removed: 'bad' };

const WORDS = {
  en: { new: 'NEW', changed: 'CHANGED', removed: 'REMOVED', before: 'Before', after: 'After' },
  es: { new: 'NUEVO', changed: 'CAMBIA', removed: 'ELIMINADO', before: 'Antes', after: 'Después' },
};

/**
 * The tag words of one piece: `o.labels` over the defaults of the language, which is `o.lang`, else the video's
 * `lang`, else detected from the video title, the texts already in the scene and the piece's own `texts`.
 */
export function changeWords(s, o, texts = []) {
  const lang = o.lang ?? s.lang ?? detectLang([s.title, ...s.items.flatMap(it => it.texts?.() ?? []), ...texts]);
  return { ...WORDS[lang === 'es' ? 'es' : 'en'], ...o.labels };
}

/** 'new' | 'changed' | 'removed' | null. `existing` (or nothing) means unchanged; any other word is a build error. */
export function statusOf(value, what) {
  if (value === undefined || value === null || value === 'existing') { return null; }
  if (!STATUSES.includes(value)) { throw new Error(`${what}: unknown status "${value}" (use ${STATUSES.join(', ')} or existing)`); }
  return value;
}
