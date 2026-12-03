// Demo (2 scenes, 19.5 s): sync, async and return messages with activation bars, then an alt, a loop and a note.
export const title = 'Secuencia: inicio de sesión';

export default ({ scene }) => ({
  title,
  scenes: [
    scene({
      name: 'secuencia',
      dur: 7.5,
      build(s) {
        s.label({ id: 'heading', text: 'Qué pasa al iniciar sesión', rect: { x: 160, y: 60, w: 1600, h: 110 }, px: 84, font: 'display', type: true, at: 0.2 });
        s.sequence({
          area: { x: 140, y: 210, w: 1640, h: 780 },
          actors: ['Cliente', 'API', { id: 'db', text: 'Base de datos' }],
          messages: [
            { from: 'Cliente', to: 'API', text: 'POST /login' },
            { from: 'API', to: 'db', text: 'Buscar usuario', kind: 'async' },
            { from: 'db', to: 'API', text: 'Usuario y clave', kind: 'return' },
            { from: 'API', to: 'Cliente', text: '200 con token', kind: 'return' },
          ],
          activation: true,
          at: 0.6,
        });
      },
    }),
    scene({
      name: 'ramas',
      dur: 12,
      build(s) {
        s.heading({ text: 'Con token válido o vencido' });
        s.sequence({
          id: 'canje',
          // Two fragments and a note need more height than the default content area.
          area: { x: 80, y: 236, w: 1760, h: 750 },
          actors: ['Cliente', 'API', { id: 'db', text: 'Base de datos' }],
          messages: [
            { from: 'Cliente', to: 'API', text: 'POST /canjes' },
            { from: 'API', to: 'db', text: 'Descontar puntos' },
            { from: 'db', to: 'API', text: 'Saldo nuevo', kind: 'return' },
            { from: 'API', to: 'Cliente', text: '201 con el canje', kind: 'return' },
            { from: 'API', to: 'Cliente', text: '401 token vencido', kind: 'return' },
          ],
          fragments: [
            { kind: 'alt', label: 'token válido', from: 1, to: 4, else: { from: 4, label: 'token vencido' } },
            { kind: 'loop', label: 'hasta 3 intentos', from: 1, to: 2 },
          ],
          notes: [{ over: 'API', after: 0, text: 'Revisa el token' }],
          at: 0.4,
        });
        s.sourceFooter({ text: 'API de canjes inventada (ejemplo ilustrativo)', at: 1 });
      },
    }),
  ],
});
