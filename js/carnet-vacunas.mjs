function fechaValida(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return null;
  const fecha = new Date(valor + 'T00:00:00Z');
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor ? valor : null;
}

export function resumirCarnet(vacunas, hoy) {
  const filas = vacunas
    .filter(vacuna => typeof vacuna?.nombre === 'string' && vacuna.nombre.trim())
    .map(vacuna => {
      const fecha = fechaValida(vacuna.fecha);
      const proxima = fechaValida(vacuna.proxima);
      return { ...vacuna, fecha, proxima, serie: vacuna.nombre.trim().replace(/\s+/g, ' ').toLocaleLowerCase('es') };
    })
    .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || String(b.creado_en || '').localeCompare(String(a.creado_en || '')));

  const series = new Set();
  let pendientes = 0;
  let sinConfirmar = 0;
  let proxima = null;
  for (const fila of filas) {
    const aplicada = fila.fecha && fila.fecha <= hoy;
    if (aplicada && series.has(fila.serie)) {
      fila.estado = 'historial';
      continue;
    }
    if (aplicada) series.add(fila.serie);
    if (fila.proxima && (!fila.fecha || fila.proxima >= fila.fecha) && fila.proxima <= hoy) {
      fila.estado = fila.proxima === hoy ? 'hoy' : 'vencida';
      pendientes++;
    } else if (!aplicada || !fila.proxima || fila.proxima < fila.fecha) {
      fila.estado = 'sin_confirmar';
      sinConfirmar++;
    } else {
      fila.estado = 'en_orden';
      if (!proxima || fila.proxima < proxima.proxima) proxima = fila;
    }
  }

  const estado = pendientes ? 'pendiente' : !filas.length || sinConfirmar ? 'sin_confirmar' : 'en_orden';
  return { estado, filas, pendientes, sinConfirmar, proxima };
}
