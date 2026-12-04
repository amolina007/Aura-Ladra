import test from 'node:test';
import assert from 'node:assert/strict';
import { resumirCarnet } from '../js/carnet-vacunas.mjs';

const hoy = '2026-12-03';
const rabia = { nombre: 'Antirrábica', fecha: '2025-12-03' };

test('un refuerzo para hoy o vencido sigue pendiente aunque otra vacuna esté al día', () => {
  const result = resumirCarnet([
    { ...rabia, proxima: hoy },
    { nombre: 'Sextuple', fecha: '2025-12-01', proxima: '2026-12-01' },
    { nombre: 'Bordetella', fecha: hoy, proxima: '2027-12-03' },
  ], hoy);
  assert.equal(result.estado, 'pendiente');
  assert.equal(result.pendientes, 2);
  assert.equal(result.proxima.nombre, 'Bordetella');
  assert.deepEqual(result.filas.map(fila => fila.estado), ['en_orden', 'hoy', 'vencida']);
});

test('una dosis más reciente conserva el historial y reemplaza la fecha del refuerzo anterior', () => {
  const result = resumirCarnet([
    { ...rabia, proxima: '2026-12-02' },
    { nombre: ' antirrábica ', fecha: hoy, proxima: '2027-12-03' },
  ], hoy);
  assert.equal(result.estado, 'en_orden');
  assert.equal(result.pendientes, 0);
  assert.deepEqual(result.filas.map(fila => fila.estado), ['en_orden', 'historial']);
});

test('un carnet vacío o con fechas ausentes, imposibles o contradictorias queda por confirmar', () => {
  assert.equal(resumirCarnet([], hoy).estado, 'sin_confirmar');
  const result = resumirCarnet([
    { ...rabia, proxima: null },
    { nombre: 'Sextuple', fecha: '2026-02-30', proxima: '2027-03-01' },
    { nombre: 'Bordetella', fecha: hoy, proxima: '2026-12-02' },
  ], hoy);
  assert.equal(result.estado, 'sin_confirmar');
  assert.equal(result.sinConfirmar, 3);
  assert.equal(result.pendientes, 0);
});
