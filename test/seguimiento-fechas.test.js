const { test } = require('node:test');
const assert = require('node:assert/strict');
const { seguimientoTrabajo, deTrabajo } = require('../server/lib/compromisos');
const h = '2026-12-17';
const trabajo = (estatus, fechas = {}) => ({ id: 1, numero: 1, cliente: 'Prueba', estatus, ...fechas });

test('muestra atraso de cotización y entrega por separado', () => {
  const t = trabajo('por_cotizar,render', { fecha_cotizacion: '2026-12-16', fecha_entrega: '2026-12-30' });
  assert.deepEqual(seguimientoTrabajo(t, h), { fecha_cotizacion: { tipo: 'late', dias: -1 }, fecha_entrega: { tipo: 'ok', dias: 13 } });
  assert.equal(deTrabajo(t, h).length, 2);
});
test('inicio atrasado sólo cuando está aprobado y todavía no comenzó producción', () => {
  const fechas = { fecha_inicio: '2026-12-14', fecha_entrega: h };
  assert.equal(seguimientoTrabajo(trabajo('aprobado', fechas), h).fecha_inicio.tipo, 'late');
  assert.equal(seguimientoTrabajo(trabajo('pendiente_aprobacion', fechas), h).fecha_inicio, undefined);
  assert.equal(seguimientoTrabajo(trabajo('produccion', fechas), h).fecha_inicio, undefined);
  assert.deepEqual(seguimientoTrabajo(trabajo('produccion', fechas), h).fecha_entrega, { tipo: 'soon', dias: 0 });
});
test('distingue fechas sin definir de compromisos vencidos', () => {
  assert.deepEqual(seguimientoTrabajo(trabajo('por_cotizar'), h), { fecha_cotizacion: { tipo: 'missing' } });
  assert.deepEqual(seguimientoTrabajo(trabajo('aprobado'), h), { fecha_inicio: { tipo: 'missing' }, fecha_entrega: { tipo: 'missing' } });
});
test('no genera falsos atrasos para trabajos cerrados o instalados', () => {
  const fechas = { fecha_entrega: '2026-12-01' };
  for (const estatus of ['finalizado', 'rechazado', 'instalado']) assert.deepEqual(seguimientoTrabajo(trabajo(estatus, fechas), h), {});
  assert.deepEqual(seguimientoTrabajo(trabajo('instalado,reclamo', fechas), h), { reclamo: { tipo: 'missing' } });
});

test('tabla normal muestra las fechas sin cambiar la vista compacta ni las acciones', async () => {
  const { state } = await import('../public/js/state.js');
  const { tablaTrabajos } = await import('../public/js/components/trabajos-comun.js');
  state.config = { estatus: [{ key: 'por_cotizar', label: 'Por cotizar', color: '#64748b' }], estatusSinAlerta: [], diasAlerta: 3, prefijoTrabajo: 'SP-' };
  state.usuario = { rol: 'admin' };
  const t = { ...trabajo('por_cotizar', { fecha_inicio: '2026-12-12', fecha_cotizacion: '2026-12-14', fecha_entrega: '2026-12-29' }), creado_en: '2026-12-01 23:18:00' };
  t.seguimiento_fechas = seguimientoTrabajo(t, h);
  const html = tablaTrabajos([t]);
  for (const s of ['SP-0001', '01/12/2026', '12/12/2026', '14/12/2026', '29/12/2026', '3 días de atraso', 'En plazo', 'data-borrar-trabajo', 'data-estatus-de', 'data-sort="entrega"']) assert.ok(html.includes(s), s);
  assert.ok(html.indexOf('data-label="Fechas y cumplimiento"') < html.indexOf('data-label="Trabajo"'));
  assert.ok(html.includes('trabajos-lista'));
  const completo = tablaTrabajos([{ ...t, marca: 'Marca ejemplo', tienda: 'Tienda ejemplo', ubicacion: 'Valencia', descripcion: 'Display ejemplo', proximo_pendiente: 'Corte', total_pendientes: 2 }]);
  for (const s of ['Marca ejemplo', 'Tienda ejemplo', 'Valencia', 'Display ejemplo', 'Corte', '+1']) assert.ok(completo.includes(s), s);
  const compacto = tablaTrabajos([t], { compacta: true });
  assert.ok(!compacto.includes('Fechas y cumplimiento'));
  assert.ok(compacto.includes('data-label="Entrega"'));
  assert.ok(compacto.includes('data-estatus-de'));
});
