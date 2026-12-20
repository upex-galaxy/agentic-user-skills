// The form catalog: which drawing a topic wants, chosen by the shape of the information. Forms sit beside the narrative
// presets (`--preset` is the order of the screens, a form is what the screens draw). `guide` routes a sentence to a form.

export interface Form {
  name: string
  /** The question the page answers: the whole rubric is this column. */
  question: string
  components: string[]
  preset: string
  look: string
  /** Starting page, relative to the skill folder. */
  example: string
  /** Lowercase words and phrases (English and Spanish, no accents) that point at the form. */
  keywords: string[]
}

export const FORMS: Form[] = [
  {
    name: 'flow',
    question: 'What moves through which parts?',
    components: ['flow', 'token', 'walk'],
    preset: 'system',
    look: 'developer',
    example: 'examples/forms/flow.page.js',
    keywords: ['request', 'flow', 'pipeline', 'data flow', 'passes through', 'goes through', 'queue', 'message', 'event', 'handoff', 'journey', 'route', 'path of', 'peticion', 'flujo', 'recorrido', 'cola', 'mensaje', 'pasa por', 'viaja'],
  },
  {
    name: 'steps',
    question: 'What does a person do, in order?',
    components: ['steps', 'evaluate', 'check'],
    preset: 'procedure',
    look: 'executive',
    example: 'examples/forms/steps.page.js',
    keywords: ['how to', 'step', 'steps', 'procedure', 'checklist', 'runbook', 'playbook', 'guide', 'tutorial', 'rollback', 'deploy', 'onboarding', 'process', 'method', 'workflow', 'paso', 'pasos', 'procedimiento', 'como hacer', 'metodo', 'proceso', 'instructivo', 'receta'],
  },
  {
    name: 'map',
    question: 'What are the parts of one whole?',
    components: ['map', 'layers', 'focus'],
    preset: 'system',
    look: 'mentor',
    example: 'examples/forms/map.page.js',
    keywords: ['overview', 'landscape', 'areas', 'parts of', 'territory', 'ecosystem', 'platform', 'teams', 'domains', 'modules', 'what is in', 'mapa', 'panorama', 'areas de', 'partes de', 'ecosistema', 'plataforma', 'equipos', 'dominios', 'modulos'],
  },
  {
    name: 'comparison',
    question: 'Which option is better?',
    components: ['compare', 'matrix', 'counter'],
    preset: 'pitch',
    look: 'executive',
    example: 'examples/forms/comparison.page.js',
    keywords: [' vs ', 'versus', 'compare', 'comparison', 'which one', 'choose', 'choice', 'trade-off', 'tradeoff', 'pros and cons', 'option', 'options', 'alternative', 'decision', 'build or buy', 'comparar', 'comparacion', 'cual elegir', 'elegir', 'opcion', 'opciones', 'alternativa', 'pros y contras', 'decision', 'conviene'],
  },
  {
    name: 'timeline',
    question: 'What happened, or will happen, when?',
    components: ['timeline', 'walk'],
    preset: 'concept',
    look: 'editorial',
    example: 'examples/forms/timeline.page.js',
    keywords: ['timeline', 'history', 'roadmap', 'schedule', 'milestones', 'phases', 'when', 'quarter', 'week', 'incident', 'postmortem', 'chronology', 'cronologia', 'historia', 'hoja de ruta', 'calendario', 'hitos', 'fases', 'cuando', 'semana', 'trimestre', 'incidente'],
  },
  {
    name: 'architecture',
    question: 'Which components, boundaries and owners?',
    components: ['layered', 'contain', 'sequence', 'token'],
    preset: 'system',
    look: 'developer',
    example: 'examples/forms/architecture.page.js',
    keywords: ['architecture', 'components', 'boundaries', 'zones', 'microservices', 'services', 'infrastructure', 'network', 'security', 'ownership', 'who owns', 'arquitectura', 'componentes', 'limites', 'zonas', 'microservicios', 'servicios', 'infraestructura', 'red', 'seguridad', 'responsable'],
  },
  {
    name: 'concept',
    question: 'What is this one abstract idea?',
    components: ['metaphor character', 'morph', 'check'],
    preset: 'concept',
    look: 'mentor',
    example: 'examples/concept.page.js',
    keywords: ['what is', 'idea', 'concept', 'principle', 'explain', 'why', 'idempotent', 'abstraction', 'metaphor', 'analogy', 'que es', 'concepto', 'principio', 'explicar', 'por que', 'abstraccion', 'metafora', 'analogia'],
  },
  {
    name: 'motion-walkthrough',
    question: 'What is the cause and effect of a story?',
    components: ['morph', 'token', 'focus', 'queue', 'evaluate'],
    preset: 'concept',
    look: 'developer',
    example: 'examples/kit-motion.page.js',
    keywords: ['walkthrough', 'story', 'cause and effect', 'what happens when', 'step by step story', 'scenario', 'simulation', 'recorrido paso a paso', 'historia', 'causa y efecto', 'que pasa cuando', 'escenario', 'simulacion'],
  },
  {
    name: 'mockup',
    question: 'What does the real tool look like, and what runs under it?',
    components: ['uiWindow', 'uiButton', 'uiApiCall', 'uiCursor', 'stage', 'quiz'],
    preset: 'inverse',
    look: 'developer',
    example: 'examples/mockup-github.page.js',
    keywords: ['under the hood', 'behind the scenes', 'mockup', 'interface', 'the screen', 'screenshot', 'user interface', 'github', 'pull request', 'dashboard', 'click the button', 'por dentro', 'detras de escena', 'maqueta', 'interfaz', 'la pantalla', 'pantallazo', 'que hace el boton'],
  },
];

export type Audience = 'me' | 'team' | 'other';
export const AUDIENCES: Audience[] = ['me', 'team', 'other'];

/** The look an audience gets when `--look` is not given. A team reads flows and architecture in `developer`, the rest in `executive`. */
export function audienceLook(audience: Audience, form?: Form): string {
  if (audience === 'team') { return form && ['flow', 'architecture'].includes(form.name) ? 'developer' : 'executive'; }
  return 'mentor';
}

export const getForm = (name: string) => FORMS.find(f => f.name === name);

const plain = (s: string) => ` ${s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9\- ]+/g, ' ').replace(/\s+/g, ' ')} `;

export interface Guess {
  form: Form
  /** A second form worth one secondary screen, when it scored too. */
  secondary?: Form
  matched: string[]
  /** False when no keyword matched: the answer is the default and the question table should decide. */
  sure: boolean
}

/** Routes a sentence about the topic to a form by keywords. Free, no model: a starting point, not a verdict. */
export function guide(topic: string): Guess {
  const text = plain(topic);
  const scored = FORMS.map((form) => {
    const matched = form.keywords.filter(k => text.includes(` ${plain(k).trim()}`));
    return { form, matched, score: matched.reduce((s, k) => s + (k.includes(' ') ? 2 : 1), 0) };
  }).sort((a, b) => b.score - a.score);
  const [top, next] = scored;
  if (!top.score) { return { form: getForm('concept')!, matched: [], sure: false }; }
  return { form: top.form, secondary: next.score ? next.form : undefined, matched: top.matched, sure: top.score > (next.score || 0) };
}

export function describeGuess(g: Guess): string {
  const lines = [
    `form: ${g.form.name}${g.sure ? '' : ' (not sure: check references/forms.md)'}`,
    `answers: ${g.form.question}`,
    g.matched.length ? `matched: ${g.matched.map(m => m.trim()).join(', ')}` : 'matched: nothing, so the default',
    ...(g.secondary ? [`secondary: ${g.secondary.name} (at most one screen)`] : []),
    `preset: ${g.form.preset}  look: ${g.form.look}`,
    `components: ${g.form.components.join(', ')}`,
    `start: bun <skill>/cli/index.ts new <slug> --form ${g.form.name}`,
  ];
  return lines.join('\n');
}
