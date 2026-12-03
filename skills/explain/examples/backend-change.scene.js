// A backend-only change (references/backend-change.md): a fictional shop moves a large export off the request path.
// Everything here is invented, so every footer and every output says it is an illustrative example. No coordinates and
// no `raw`: each piece lays itself out.
export const title = 'Exportaciones en segundo plano';

const SOURCE = 'diseño de exportaciones, tienda ficticia (ejemplo ilustrativo)';
const TOTAL = 7;

export default ({ scene }) => {
  const frame = (s, index, name, heading) => {
    s.sectionTag({ index, total: TOTAL, name, at: 0.1 });
    s.heading({ text: heading });
    s.sourceFooter({ text: SOURCE, at: 0.4 });
  };

  return {
    title,
    lang: 'es',
    scenes: [
      scene({
        name: 'arquitectura',
        dur: 11,
        say: [
          { text: 'En esta tienda ficticia, pedir una exportación grande dejaba al cliente esperando.', key: 'before' },
          { text: 'Con el cambio, la API solo registra el pedido. Una cola y un worker hacen el trabajo pesado.', spoken: 'Con el cambio, la API solo registra el pedido. Una cola y un uórker hacen el trabajo pesado.', key: 'after', hold: 0.5 },
        ],
        build(s) {
          frame(s, 1, 'Arquitectura', 'La exportación sale de la petición');
          s.archDiff({
            id: 'arch',
            zones: [
              { id: 'client', title: 'Cliente', nodes: [{ id: 'panel', text: 'Panel web' }] },
              { id: 'services', title: 'Servicios', nodes: [
                { id: 'api', text: 'API', status: 'changed' },
                { id: 'queue', text: 'Cola', status: 'new' },
                { id: 'worker', text: 'Worker', status: 'new' },
              ] },
              { id: 'data', title: 'Datos', nodes: [
                { id: 'db', text: 'Base', status: 'changed' },
                { id: 'store', text: 'Objetos', status: 'new' },
              ] },
            ],
            links: [
              ['panel', 'api', 'HTTPS'],
              ['api', 'db', 'SQL'],
              ['api', 'queue', 'publica'],
              ['queue', 'worker', 'entrega'],
              ['worker', 'db', 'estado'],
              ['worker', 'store', 'sube'],
            ],
            at: 0.4,
            switchAt: s.cue('after').at + 0.2,
          });
        },
      }),

      scene({
        name: 'secuencia',
        dur: 15,
        say: [
          { text: 'El panel pide la exportación. La API crea un trabajo y publica su identificador.', key: 'ask' },
          { text: 'Responde doscientos dos: aceptado, todavía sin terminar.', key: 'accepted' },
          { text: 'Por detrás, el worker genera el archivo, lo sube y marca el trabajo como listo.', spoken: 'Por detrás, el uórker genera el archivo, lo sube y marca el trabajo como listo.', key: 'work' },
          { text: 'Cuando el panel consulta, recibe el enlace.', key: 'link' },
        ],
        build(s) {
          frame(s, 2, 'Secuencia', 'Una exportación, paso a paso');
          const ask = s.cue('ask').at;
          const accepted = s.cue('accepted').at;
          const work = s.cue('work').at;
          const link = s.cue('link').at;
          s.sequence({
            id: 'seq',
            actors: [{ id: 'p', text: 'Panel' }, { id: 'api', text: 'API' }, { id: 'db', text: 'Base' }, { id: 'q', text: 'Cola' }, { id: 'w', text: 'Worker' }, { id: 'o', text: 'Objetos' }],
            messages: [
              { from: 'p', to: 'api', text: 'POST /exports' },
              { from: 'api', to: 'db', text: 'crear: queued' },
              { from: 'api', to: 'q', text: 'publicar id', kind: 'async' },
              { from: 'api', to: 'p', text: '202 Accepted', kind: 'return', color: 'good' },
              { from: 'q', to: 'w', text: 'entregar id', kind: 'async' },
              { from: 'w', to: 'o', text: 'subir archivo' },
              { from: 'w', to: 'db', text: 'marcar: done' },
              { from: 'p', to: 'api', text: 'GET /exports/{id}' },
              { from: 'api', to: 'p', text: '200 con enlace', kind: 'return', color: 'good' },
            ],
            times: [ask + 0.4, ask + 2.4, ask + 3.8, accepted + 0.3, work + 0.3, work + 1.6, work + 3, link + 0.1, link + 1.1],
            at: 0.4,
          });
        },
      }),

      scene({
        name: 'datos',
        dur: 12,
        say: [
          { text: 'En la base aparecen dos tablas. Cada trabajo pertenece a una cuenta, mediante una clave foránea.', key: 'jobs' },
          { text: 'Y cada archivo apunta a su trabajo, con la ruta y el tamaño.', key: 'files', hold: 0.8 },
        ],
        build(s) {
          frame(s, 3, 'Datos', 'Dos tablas nuevas');
          s.erd({
            id: 'model',
            entities: [
              { id: 'accounts', fields: [{ name: 'id', type: 'uuid', key: 'pk' }, { name: 'name', type: 'text' }, { name: 'plan', type: 'text' }] },
              { id: 'export_jobs', status: 'new', fields: [
                { name: 'id', type: 'uuid', key: 'pk' },
                { name: 'account_id', type: 'uuid', key: 'fk' },
                { name: 'status', type: 'text' },
                { name: 'attempts', type: 'int' },
                { name: 'created_at', type: 'timestamptz' },
                { name: 'finished_at', type: 'timestamptz' },
                { name: 'error', type: 'text' },
              ] },
              { id: 'export_files', status: 'new', fields: [
                { name: 'id', type: 'uuid', key: 'pk' },
                { name: 'job_id', type: 'uuid', key: 'fk' },
                { name: 'object_key', type: 'text' },
                { name: 'size_bytes', type: 'bigint' },
                { name: 'created_at', type: 'timestamptz' },
                { name: 'expires_at', type: 'timestamptz' },
              ] },
            ],
            relations: [
              { from: 'accounts', to: 'export_jobs', cardinality: '1:N', label: 'pide', status: 'new' },
              { from: 'export_jobs', to: 'export_files', cardinality: '1:N', label: 'genera', status: 'new' },
            ],
            highlights: [
              { target: 'export_jobs.account_id', at: s.cue('jobs').at + 3.5, until: s.cue('files').at, color: 'warn' },
              { target: 'export_files', at: s.cue('files').at + 0.4, color: 'good' },
            ],
            at: 0.4,
          });
        },
      }),

      scene({
        name: 'estados',
        dur: 10,
        say: [
          { text: 'Un trabajo nace en cola, pasa a en curso y termina listo.', key: 'happy' },
          { text: 'Si falla, vuelve a la cola. Al tercer intento queda como fallido.', key: 'retry', hold: 0.6 },
        ],
        build(s) {
          frame(s, 4, 'Estados', 'La vida de un trabajo');
          s.stateMachine({
            id: 'job',
            states: [{ id: 'queued', text: 'queued' }, { id: 'running', text: 'running' }, { id: 'done', text: 'done', color: 'good' }, { id: 'failed', text: 'failed', color: 'bad' }],
            transitions: [
              ['queued', 'running', 'tomar'],
              ['running', 'done', 'éxito'],
              ['running', 'queued', 'reintento'],
              ['running', 'failed', '3 intentos'],
            ],
            path: ['queued', 'running', 'done'],
            pathAt: s.cue('happy').at + 1,
            pathStep: 1.2,
            at: 0.4,
            transitionStep: 0.35,
          });
          s.pulse({ target: 'failed', at: s.cue('retry').end - 1.2, color: 'bad' });
        },
      }),

      scene({
        name: 'contrato',
        dur: 12,
        say: [
          { text: 'Esto vería quien llama. Es un ejemplo escrito a mano, no una respuesta capturada.', key: 'note' },
          { text: 'Primero recibe un identificador. Más tarde lo consulta y obtiene el enlace del archivo.', key: 'poll', hold: 0.8 },
        ],
        build(s) {
          frame(s, 5, 'Contrato', 'Pedir ahora, consultar después');
          s.http({
            id: 'api',
            exchanges: [
              { title: 'Pedir', method: 'POST', path: '/exports', request: { headers: { 'content-type': 'application/json' }, body: { format: 'csv' }, at: 0.6 }, response: { status: 202, reason: 'Accepted', body: { id: 'exp_01', status: 'queued' } } },
              { title: 'Consultar', method: 'GET', path: '/exports/exp_01', request: { headers: { accept: 'application/json' }, at: s.cue('poll').at }, response: { status: 200, reason: 'OK', body: { status: 'done', url: '.../exp_01.csv' } } },
            ],
          });
        },
      }),

      scene({
        name: 'pruebas',
        dur: 11,
        say: [
          { text: 'Para probarlo, conviene cubrir la respuesta inmediata, los reintentos y el acceso entre cuentas.', key: 'plan' },
          { text: 'Esta salida es inventada: muestra la forma, no demuestra nada.', key: 'honest', hold: 0.8 },
        ],
        build(s) {
          frame(s, 6, 'Pruebas', 'Qué habría que probar');
          s.terminal({
            id: 'tests',
            rect: s.area,
            title: 'pruebas',
            illustrative: true,
            px: s.style.defaults.codePx * 1.5,
            at: 0.4,
            cps: 30,
            steps: [
              {
                name: 'run',
                cmd: 'bun test exports',
                at: 1.2,
                outStep: 0.7,
                out: [
                  { text: 'ok  POST /exports responde 202', color: 'good' },
                  { text: 'ok  el worker sube el archivo', color: 'good' },
                  { text: 'ok  se detiene al tercer intento', color: 'good' },
                  { text: 'ok  otra cuenta recibe 404', color: 'good' },
                  '4 pass, 0 fail',
                ],
              },
            ],
          });
        },
      }),

      scene({
        name: 'cierre',
        dur: 9,
        say: [
          { text: 'En resumen: la API acepta rápido, el worker hace lo pesado y el estado se puede consultar.', spoken: 'En resumen: la API acepta rápido, el uórker hace lo pesado y el estado se puede consultar.', key: 'recap', hold: 1 },
        ],
        build(s) {
          frame(s, 7, 'Resumen', 'Tres ideas para llevarte');
          s.row(['accept', 'work', 'poll'].map(id => ({ id, w: 460, h: 420 })), { gap: 110 });
          const at = s.cue('recap').at;
          s.node({ id: 'accept', text: 'Aceptar rápido', color: 'accent', at: at + 0.4 });
          s.node({ id: 'work', text: 'Trabajar aparte', color: 'accent', at: at + 1.2 });
          s.node({ id: 'poll', text: 'Consultar el estado', color: 'accent', at: at + 2.4 });
          s.edge({ from: 'accept', to: 'work', at: at + 1.6 });
          s.edge({ from: 'work', to: 'poll', at: at + 2.8 });
        },
      }),
    ],
  };
};
