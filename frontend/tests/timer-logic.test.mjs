import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segundosRestantes, tipoAviso, generarAvisos } from '../src/context/timerLogic.ts';

const activo = { estado: 'EN_CURSO', fin_epoch_ms: 1_600_000, segundos_restantes: 600, desfase_ms: 0 };

test('el reloj calcula desde el vencimiento incluso tras una suspensión', () => {
    assert.equal(segundosRestantes(activo, 1_000_000), 600);
    assert.equal(segundosRestantes(activo, 1_420_000), 180);
    assert.equal(segundosRestantes(activo, 1_650_000), 0);
});

test('el desfase corrige un reloj de dispositivo adelantado o atrasado', () => {
    assert.equal(segundosRestantes({ ...activo, desfase_ms: -120_000 }, 1_120_000), 600);
    assert.equal(segundosRestantes({ ...activo, desfase_ms: 120_000 }, 880_000), 600);
});

test('un servicio pendiente conserva su duración y una extensión modifica el vencimiento', () => {
    assert.equal(segundosRestantes({ ...activo, estado: 'PENDIENTE' }, 1_500_000), 600);
    assert.equal(segundosRestantes({ ...activo, fin_epoch_ms: 1_900_000 }, 1_000_000), 900);
});

test('avisos en los umbrales y sin aviso cuando ha vencido', () => {
    for (const [seconds, expected] of [[601, null], [600, '10min'], [301, '10min'], [300, '5min'], [61, '5min'], [60, '1min'], [1, '1min'], [0, null]]) {
        assert.equal(tipoAviso(seconds), expected, `segundos=${seconds}`);
    }
});

test('conserva avisos simultáneos, evita duplicados y permite avisar una extensión', () => {
    const vistos = new Set();
    const primero = { ...activo, id: 1, producto_nombre: 'Sauna', cliente_nombre: 'Ana', hora_fin_estimada: '2026-01-01 12:00:00' };
    const segundo = { ...primero, id: 2, cliente_nombre: 'Luis' };
    const avisos = generarAvisos([primero, segundo], 1_000_000, vistos);
    assert.deepEqual(avisos.map(a => a.cliente), ['Ana', 'Luis']);
    assert.equal(generarAvisos([primero, segundo], 1_000_000, vistos).length, 0);
    const extendido = { ...primero, fin_epoch_ms: primero.fin_epoch_ms + 60_000 };
    assert.equal(generarAvisos([extendido], 1_060_000, vistos).length, 1);
});
