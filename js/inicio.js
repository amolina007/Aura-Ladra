(async () => {
  'use strict';
  const root = document.querySelector('#inicio[data-home-dashboard]');
  if (!root) return;
  const M = await import('./inicio-modelo.mjs?v=cuidados-fechas-4');
  const db = window.auraLadraDb;
  const $ = (s, scope = root) => scope.querySelector(s);
  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const labels = { paseo: 'Paseo', juego: 'Juego', cuidado: 'Cuidado', encuentro: 'Encuentro', adopcion: 'Adopción', recuerdo: 'Otro momento' };
  const activityLabel = item => item?.tipo === 'cuidado' && item.texto?.startsWith('Atención: ') ? 'Atención' : labels[item?.tipo] || 'Actividad';
  let state = null, session = null, selected = '', request = 0, loading = false, saving = false, careBusy = false, timed = false, uncertain = null, interval, reloadQueued = false;
  let storage;
  try { storage = window.sessionStorage; } catch { /* El temporizador también funciona sin almacenamiento. */ }
  const walk = M.crearPaseo({ storage });
  const dialog = document.querySelector('[data-home-activity-dialog]');
  const detail = document.querySelector('[data-home-detail-dialog]');
  const form = $('[data-home-activity-form]', dialog);
  const petInput = $('[data-home-activity-pets]', dialog);
  const typeInput = $('[data-home-activity-type]', dialog);
  const msg = $('[data-home-activity-message]', dialog);
  const careDialog = document.querySelector('[data-home-care-dialog]');
  const careForm = $('[data-home-care-form]', careDialog);
  const careMessage = $('[data-home-care-form-message]', careDialog);
  let planSaving = false, planAnimal = '', mealHours = [], renderedDay = '', selectedCareDate = '', careLoading = false, careReadFailed = false;
  const careDate = () => selectedCareDate || M.fechaLocal();
  const pets = () => M.mascotasDisponibles(state);
  const pet = () => pets().find(p => p.ref_id === selected);
  const items = () => M.registros(state, selected);
  const routine = (animal = selected) => M.rutinaCuidados(session?.user, animal);
  const screen = text => { $('[data-home-screen-message]').textContent = text; };
  const photo = p => /^https:\/\//i.test(p?.foto_url || '') ? `<img class="home-pet-photo" src="${esc(p.foto_url)}" alt="Foto de ${esc(p.nombre)}">` : `<span class="home-pet-fallback" aria-hidden="true">${esc((p?.nombre || 'M')[0])}</span>`;
  const dateLabel = d => d === M.fechaLocal() ? 'Hoy' : new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00:00'));
  const syncView = () => document.body.classList.toggle('home-view', document.body.dataset.vista === 'inicio' || (!document.body.dataset.vista && (!location.hash || location.hash === '#inicio')));
  function renderTimer() {
    const p = walk.actual();
    $('[data-home-start]').hidden = !!p;
    $('[data-home-start]').disabled = !pet();
    $('[data-home-clock]').hidden = !p;
    $('[data-home-clock]').textContent = M.reloj(walk.segundos());
    $('[data-home-walk-actions]').hidden = !p;
    $('[data-home-discard-area]').hidden = !p;
    $('[data-home-pause]').textContent = p?.pausado ? 'Continuar' : 'Pausar';
    $('[data-home-finish]').textContent = p?.fin ? 'Revisar y guardar' : 'Terminar';
    $('[data-home-walk-status]').textContent = p ? (p.fin ? '◷ Pendiente de guardar' : p.pausado ? '◷ Paseo en pausa' : '● Paseo en curso') : '○ Sin paseo activo';
    const loc = $('[data-home-location]');
    loc.hidden = !p;
    if (p) loc.textContent = (p.posicion ? 'Ubicación capturada · solo se guarda al confirmar.' : 'Puedes indicar el parque o sector al terminar.') + (!walk.persistido() ? ' Mantén esta pestaña abierta para conservar el tiempo.' : '');
    const select = $('[data-home-select]');
    if (select) select.disabled = !!p || careBusy || careLoading;
  }
  function runClock() { clearInterval(interval); interval = window.setInterval(() => { if (renderedDay !== M.fechaLocal()) render(); else renderTimer(); }, 1000); }
  function render() {
    syncView();
    const rows = pets();
    if (!rows.some(p => p.ref_id === selected)) selected = rows[0]?.ref_id || '';
    const active = walk.actual();
    if (active && rows.some(p => p.ref_id === active.animalId)) selected = active.animalId;
    else if (active && state) { walk.descartar(); screen('La mascota del paseo ya no está disponible en tu cuenta.'); }
    const current = pet();
    const first = String(session?.user?.user_metadata?.full_name || session?.user?.user_metadata?.name || '').trim().split(/\s+/)[0];
    $('#home-title').textContent = session && first ? 'Hola, ' + first : 'Hola';
    $('[data-home-subtitle]').textContent = current ? 'Hoy con ' + current.nombre : 'Hoy con tus mascotas';
    const list = $('[data-home-pets]');
    if (current) {
      list.innerHTML = `<label class="home-pet-selector">${photo(current)}<span class="sr-only">Selecciona tu mascota</span><select data-home-select>${rows.map(p => `<option value="${esc(p.ref_id)}"${p.ref_id === selected ? ' selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select></label>`;
    } else list.innerHTML = `<p class="home-muted">${session ? state ? 'Agrega tu primera mascota.' : 'Cargando tus mascotas…' : 'Inicia sesión para ver tus mascotas.'}</p>${session && !state && !loading ? '<button type="button" class="home-text-button" data-home-retry>Reintentar</button>' : ''}`;
    const plan = routine();
    renderedDay = M.fechaLocal();
    const day = careDate(), historical = day !== renderedDay;
    const yesterday = new Date(renderedDay + 'T12:00:00'); yesterday.setDate(yesterday.getDate() - 1);
    $('#home-care-title').textContent = !historical ? 'Cuidados de hoy' : day === M.fechaLocal(yesterday) ? 'Cuidados de ayer' : 'Cuidados del ' + dateLabel(day);
    const dateInput = $('[data-home-care-date]');
    dateInput.max = renderedDay; dateInput.value = day; dateInput.disabled = !current || careBusy || careLoading;
    $('[data-home-care-prev]').disabled = !current || careBusy || careLoading || day === '1990-01-01';
    $('[data-home-care-next]').disabled = !current || careBusy || careLoading || !historical;
    $('[data-home-care-today]').disabled = !current || careBusy || careLoading || !historical;
    $('[data-home-care-retry]').hidden = !careReadFailed;
    $('[data-home-care-date-note]').hidden = !historical;
    const walksDone = M.paseosCumplidos(state, selected, plan.paseo_minutos, day);
    $('[data-home-care]').innerHTML = M.cuidadosDelDia(state, selected, plan, day).map(({tarea: key, turno: slot, total}) => {
      const name = M.etiquetasCuidado[key], moment = M.cuidadoActual(state, selected, key, day, slot);
      const done = key === 'paseo' ? walksDone >= slot : moment && M.campo(moment.texto, 'Estado') === 'completado';
      const hint = key === 'paseo' ? (done ? 'Registrado' : `Mín. ${plan.paseo_minutos} min`) : key === 'comida' ? M.campo(moment?.texto, 'Hora programada') || plan.horarios_comida[slot - 1] : '';
      return `<label class="home-care-row"><input type="checkbox" data-home-task="${key}" data-home-slot="${slot}"${done ? ' checked' : ''}${!current || careBusy || careLoading || careReadFailed || (key === 'paseo' && done) ? ' disabled' : ''}><span>${name}${total > 1 ? ` ${slot} de ${total}` : ''}</span>${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
    }).join('') || `<p class="home-muted">${Object.keys(M.etiquetasCuidado).some(key => plan[key]) ? historical ? 'No hay cuidados programados para esta fecha.' : 'No hay cuidados programados para hoy.' : 'Elige tus cuidados con Editar.'}</p>`;
    $('[data-home-edit-care]').disabled = !current || careBusy || careLoading || planSaving;
    const week = M.constancia(current ? state : null, selected);
    $('[data-home-week]').innerHTML = week.map(d => `<div class="home-week-day${d.activo ? ' is-active' : ''}${d.hoy ? ' is-today' : ''}${d.futuro ? ' is-future' : ''}" aria-label="${d.fecha}${d.activo ? ', con actividad' : ''}${d.hoy ? ', hoy' : ''}"><span>${d.letra}</span><i aria-hidden="true">${d.activo ? '✓' : ''}</i></div>`).join('');
    const count = week.filter(d => d.activo).length;
    $('[data-home-streak-summary]').textContent = count ? `${count} ${count === 1 ? 'día' : 'días'} con actividad` : 'Tu semana empieza con un cuidado';
    const last = current ? items()[0] : null;
    $('[data-home-activity-list]').innerHTML = last ? `<button type="button" class="home-latest" data-home-last>${photo(current)}<span><strong>${esc(activityLabel(last))}${M.campo(last.texto, 'Lugar') ? ' · ' + esc(M.campo(last.texto, 'Lugar')) : ''}</strong><small>${esc([M.campo(last.texto, 'Duración'), dateLabel(last.fecha)].filter(Boolean).join(' · '))}</small>${M.campo(last.texto, 'Socializó con otros perros') === 'Sí' ? '<small>Socializó con otros perros.</small>' : ''}${M.campo(last.texto, 'Cuidado') ? `<small>${esc(M.campo(last.texto, 'Cuidado'))}</small>` : ''}</span><b aria-hidden="true">›</b></button>` : '<p class="home-muted">Tus paseos, juegos y cuidados aparecerán aquí.</p>';
    $('[data-home-health]').disabled = !current;
    $('[data-home-attentions]').disabled = !current;
    $('[data-home-attentions]').dataset.openAtenciones = selected;
    renderTimer();
  }
  function changeSession(next) {
    if ((next?.user?.id || null) !== (session?.user?.id || null)) {
      request++; state = null; selected = ''; selectedCareDate = ''; timed = false; uncertain = null; careBusy = false; careLoading = false; careReadFailed = false;
      walk.cambiarCuenta(next?.user?.id);
      if (dialog.open) dialog.close();
      if (detail.open) detail.close();
      if (careDialog.open) careDialog.close();
      careForm.reset(); careMessage.textContent = ''; planAnimal = ''; mealHours = [];
      form.reset(); msg.textContent = ''; $('[data-home-care-message]').textContent = ''; screen('');
    }
    session = next;
  }
  async function load() {
    if (!db) return;
    if (loading) { reloadQueued = true; return; }
    loading = true;
    let ticket;
    try {
      const { data, error } = await db.auth.getSession();
      if (error) throw error;
      changeSession(data?.session || null);
      ticket = ++request;
      render();
      if (!session) return;
      const response = await db.rpc('mi_arbol');
      if (ticket !== request) return;
      if (response.error) throw response.error;
      state = response.data || { integrantes: [], momentos: [] };
      if (selectedCareDate) await loadCareDay();
      screen('');
    } catch (error) {
      if (ticket && ticket !== request) return;
      console.warn('No se pudo cargar el Inicio privado:', error?.message || error);
      screen('No pudimos actualizar tus registros. Puedes volver a intentarlo.');
    } finally { loading = false; render(); if (reloadQueued) { reloadQueued = false; window.setTimeout(() => void load(), 0); } }
  }
  const requirePet = () => {
    if (!session) { screen('Inicia sesión para guardar tus actividades.'); document.querySelector('[data-session-chip]')?.click(); return false; }
    if (!pet()) { screen('Agrega una mascota en Mi perfil para registrar su actividad.'); return false; }
    return true;
  };
  const updateFields = () => {
    const isWalk = typeInput.value === 'paseo';
    $('[data-home-walk-fields]', dialog).hidden = !isWalk;
    $('[data-home-walk-fields]', dialog).querySelectorAll('input,select').forEach(i => { i.required = isWalk; i.disabled = !isWalk; });
    const minimum = routine(petInput.value || selected).paseo_minutos;
    form.elements.duracion.min = minimum;
    $('[data-home-walk-minimum]', dialog).textContent = `Mínimo ${minimum} minutos.`;
  };
  function openForm(useTimer = false, type = 'paseo', activityDate = M.fechaLocal()) {
    if (!requirePet() || saving) return;
    timed = useTimer;
    form.reset(); msg.textContent = ''; msg.classList.remove('is-error');
    petInput.innerHTML = pets().map(p => `<option value="${esc(p.ref_id)}">${esc(p.nombre)}</option>`).join('');
    petInput.value = selected; petInput.disabled = useTimer;
    typeInput.value = type; typeInput.disabled = useTimer;
    const date = $('[data-home-activity-date]', dialog);
    date.value = activityDate; date.max = M.fechaLocal(); date.disabled = useTimer;
    const p = walk.actual();
    if (useTimer && p) {
      date.value = M.fechaLocal(new Date(p.inicio));
      form.elements.duracion.value = Math.max(1, Math.ceil(walk.segundos() / 60));
      form.elements.duracion.readOnly = true;
    } else { form.elements.duracion.readOnly = false; form.elements.duracion.value = routine().paseo_minutos; }
    const captured = $('[data-home-captured-location]', dialog);
    captured.hidden = !useTimer;
    captured.textContent = useTimer ? `Tiempo exacto: ${M.reloj(walk.segundos())}. ${p?.posicion ? 'Se guardará la ubicación capturada, solo para ti.' : 'Indica el lugar del paseo.'}` : '';
    updateFields(); dialog.showModal();
  }
  function addMoment(id, type, date, text, animalId) {
    state.momentos ||= [];
    state.momentos.unshift({ id, tipo: type, fecha: date, texto: text, creado_en: new Date().toISOString(), es_mio: true, visibilidad: 'privado', participantes: [{ clave: 'animal:' + animalId, nombre: pets().find(p => p.ref_id === animalId)?.nombre }] });
  }
  async function readCareDay(owner, date) {
    const ticket = request, rows = [];
    for (let start = 0; ; start += 200) {
      const response = await db.from('momentos').select('id,tipo,fecha,texto,visibilidad,creado_en,participantes:momentos_participantes(animal_id)')
        .eq('autor_id', owner).eq('fecha', date).in('tipo', ['cuidado', 'paseo']).order('id').range(start, start + 199);
      if (response.error) throw response.error;
      if (owner !== session?.user?.id || ticket !== request) return false;
      rows.push(...(response.data || []));
      if ((response.data || []).length < 200) break;
    }
    const ownDay = m => m.es_mio && m.fecha === date && ['cuidado', 'paseo'].includes(m.tipo);
    state.momentos = (state.momentos || []).filter(m => !ownDay(m)).concat(rows.map(m => ({...m, es_mio: true, participantes: (m.participantes || []).filter(p => p.animal_id).map(p => ({clave: 'animal:' + p.animal_id}))})));
    return true;
  }
  async function loadCareDay() {
    if (!session || !state || careBusy || careLoading) return;
    const owner = session.user.id, date = careDate();
    careLoading = true; careReadFailed = false; render(); $('[data-home-care-message]').textContent = 'Cargando cuidados…';
    try {
      if (!await readCareDay(owner, date)) return;
      $('[data-home-care-message]').textContent = '';
    } catch {
      if (owner === session?.user?.id) {
        careReadFailed = true;
        $('[data-home-care-message]').textContent = 'No pudimos leer los cuidados de esta fecha. Reintenta antes de modificarlos.';
      }
    } finally { if (owner === session?.user?.id) { careLoading = false; render(); } }
  }
  root.addEventListener('change', async event => {
    if (event.target.matches('[data-home-select]')) { selected = event.target.value; screen(''); render(); }
    if (event.target.matches('[data-home-care-date]')) { changeCareDate(event.target.value); return; }
    const task = event.target.dataset.homeTask;
    if (!task || careBusy || careLoading || careReadFailed || !requirePet()) return;
    if (!M.fechaCuidadoValida(careDate())) { render(); return; }
    if (task === 'paseo') { render(); openForm(careDate() === M.fechaLocal() && !!walk.actual()?.fin, 'paseo', careDate()); return; }
    const slot = Number(event.target.dataset.homeSlot) || 1;
    const owner = session.user.id, animal = selected, date = careDate(), checked = event.target.checked;
    careBusy = true; render(); $('[data-home-care-message]').textContent = 'Guardando…';
    try {
      if (!await readCareDay(owner, date)) return;
      const previous = M.cuidadoActual(state, animal, task, date, slot);
      const hour = task === 'comida' ? M.campo(previous?.texto, 'Hora programada') || routine().horarios_comida[slot - 1] : '';
      const text = `Cuidado: ${M.etiquetasCuidado[task]}\nTurno: ${slot}\nEstado: ${checked ? 'completado' : 'pendiente'}${hour ? '\nHora programada: ' + hour : ''}`;
      const response = previous ? await db.rpc('arbol_editar_momento', { p_id: previous.id, p_tipo: 'cuidado', p_fecha: date, p_texto: text, p_visibilidad: 'privado' }) : await db.rpc('arbol_registrar_momento', { p_tipo: 'cuidado', p_fecha: date, p_texto: text, p_visibilidad: 'privado', p_participantes: [{ t: 'animal', id: animal }] });
      if (response.error) throw response.error;
      if (owner !== session?.user?.id) return;
      if (previous) previous.texto = text;
      else addMoment(response.data, 'cuidado', date, text, animal);
      $('[data-home-care-message]').textContent = 'Guardado · ' + dateLabel(date) + ' · solo tú';
      document.dispatchEvent(new CustomEvent('experiencia:actualizada'));
    } catch {
      if (owner === session?.user?.id) $('[data-home-care-message]').textContent = 'No se guardó el cuidado. Inténtalo nuevamente.';
    } finally { if (owner === session?.user?.id) { careBusy = false; render(); } }
  });
  function changeCareDate(date) {
    if (careBusy || careLoading) { render(); return; }
    if (!M.fechaCuidadoValida(date)) {
      $('[data-home-care-message]').textContent = 'Elige una fecha válida, hasta hoy.'; render(); return;
    }
    selectedCareDate = date === M.fechaLocal() ? '' : date;
    $('[data-home-care-message]').textContent = ''; render(); void loadCareDay();
  }
  root.addEventListener('click', event => {
    if (event.target.closest('[data-home-care-retry]')) void loadCareDay();
    if (event.target.closest('[data-home-care-today]')) changeCareDate(M.fechaLocal());
    if (event.target.closest('[data-home-care-prev], [data-home-care-next]')) {
      const day = new Date(careDate() + 'T12:00:00');
      day.setDate(day.getDate() + (event.target.closest('[data-home-care-prev]') ? -1 : 1));
      changeCareDate(M.fechaLocal(day));
    }
    if (event.target.closest('[data-home-retry]')) void load();
    if (event.target.closest('[data-home-open-activity]')) openForm();
    if (event.target.closest('[data-home-edit-care]') && requirePet() && !planSaving) {
      planAnimal = selected;
      const plan = routine();
      $('[data-home-care-pet]', careDialog).textContent = pet().nombre;
      careMessage.textContent = ''; careMessage.classList.remove('is-error');
      for (const key of Object.keys(M.etiquetasCuidado)) {
        careForm.elements[key + '_activo'].checked = plan[key] > 0;
        careForm.elements[key].value = plan[key] || 1;
      }
      careForm.elements.paseo_minutos.value = plan.paseo_minutos;
      mealHours = [...plan.horarios_comida];
      $('[data-home-meal-hours]', careForm).replaceChildren(); renderMealHours();
      for (const key of Object.keys(M.etiquetasCuidado)) {
        $(`[data-home-care-days="${key}"]`, careForm).innerHTML = `<span class="home-care-days-title">Días</span><div class="home-care-days" role="group" aria-label="Días de ${M.etiquetasCuidado[key].toLowerCase()}">${M.diasSemana.map(day => `<label class="home-care-day"><input type="checkbox" data-home-care-day="${key}" value="${day.valor}" aria-label="${day.nombre}, ${M.etiquetasCuidado[key].toLowerCase()}"${plan.dias[key].includes(day.valor) ? ' checked' : ''}><span aria-hidden="true">${day.corto}</span></label>`).join('')}</div><p class="home-care-days-summary" data-home-days-summary="${key}" aria-live="polite"></p>`;
      }
      updateCareFields(); careDialog.showModal();
    }
    if (event.target.closest('[data-home-start]') && requirePet()) {
      const p = walk.empezar(session.user.id, selected); renderTimer(); runClock();
      navigator.geolocation?.getCurrentPosition(pos => {
        if (walk.ubicar({ latitud: pos.coords.latitude, longitud: pos.coords.longitude, precision: pos.coords.accuracy }, p.usuario, p.inicio)) renderTimer();
      }, () => renderTimer(), { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
    }
    if (event.target.closest('[data-home-pause]')) { walk.actual()?.pausado ? walk.reanudar() : walk.pausar(); renderTimer(); }
    if (event.target.closest('[data-home-finish]') && walk.actual()) { if (!walk.actual().fin) walk.terminar(); renderTimer(); openForm(true); }
    if (event.target.closest('[data-home-discard]')) $('[data-home-discard-confirm]').hidden = false;
    if (event.target.closest('[data-home-discard-no]')) $('[data-home-discard-confirm]').hidden = true;
    if (event.target.closest('[data-home-discard-yes]')) { walk.descartar(); uncertain = null; $('[data-home-discard-confirm]').hidden = true; renderTimer(); }
    if (event.target.closest('[data-home-health]')) { if (!window.auraLadraFicha?.abrir(selected)) location.hash = '#mi-espacio'; }
    if (event.target.closest('[data-home-last]')) {
      const last = items()[0];
      if (!last) return;
      $('#home-detail-title', detail).textContent = activityLabel(last);
      $('[data-home-detail-content]', detail).innerHTML = `<strong>${esc(pet()?.nombre)} · ${esc(dateLabel(last.fecha))}</strong><p>${esc(last.texto || 'Sin nota adicional.')}</p>`;
      detail.showModal();
    }
  });
  $('[data-home-activity-close]', dialog).addEventListener('click', () => { if (!saving) dialog.close(); });
  $('[data-home-detail-close]', detail).addEventListener('click', () => detail.close());
  dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  typeInput.addEventListener('change', updateFields);
  petInput.addEventListener('change', updateFields);
  function captureMealHours() {
    careForm.querySelectorAll('[data-home-meal-hour]').forEach(input => { mealHours[Number(input.dataset.homeMealHour)] = input.value; });
  }
  function renderMealHours() {
    captureMealHours();
    const count = Number(careForm.elements.comida.value);
    if (!Number.isInteger(count) || count < 1 || count > 6) return;
    $('[data-home-meal-hours]', careForm).innerHTML = Array.from({ length: count }, (_, i) => `<label class="home-field"><span>Comida ${i + 1}</span><input type="time" data-home-meal-hour="${i}" aria-label="Horario de comida ${i + 1}" value="${esc(mealHours[i] || '')}"><small>Opcional</small></label>`).join('');
  }
  const updateCareFields = () => {
    for (const key of Object.keys(M.etiquetasCuidado)) {
      const enabled = careForm.elements[key + '_activo'].checked;
      careForm.elements[key].disabled = !enabled;
      if (key === 'paseo') careForm.elements.paseo_minutos.disabled = !enabled;
      careForm.querySelectorAll(`[data-home-care-day="${key}"]`).forEach(input => { input.disabled = !enabled; });
      if (key === 'comida') careForm.querySelectorAll('[data-home-meal-hour]').forEach(input => { input.disabled = !enabled; });
      const count = [...careForm.querySelectorAll(`[data-home-care-day="${key}"]:checked`)].length;
      $(`[data-home-days-summary="${key}"]`, careForm).textContent = enabled ? (count === 7 ? 'Todos los días' : count ? `${count} ${count === 1 ? 'día' : 'días'} por semana` : 'Elige al menos un día') : 'Fuera de la rutina';
    }
  };
  careForm.addEventListener('change', updateCareFields);
  careForm.elements.comida.addEventListener('input', () => { renderMealHours(); updateCareFields(); });
  $('[data-home-care-close]', careDialog).addEventListener('click', () => { if (!planSaving) careDialog.close(); });
  careDialog.addEventListener('cancel', event => { if (planSaving) event.preventDefault(); });
  careForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (planSaving || !requirePet() || !planAnimal) return;
    const owner = session.user.id, animal = planAnimal, plan = {};
    const fail = text => { careMessage.textContent = text; careMessage.classList.add('is-error'); };
    for (const key of Object.keys(M.etiquetasCuidado)) {
      const active = careForm.elements[key + '_activo'].checked;
      plan[key] = active ? Number(careForm.elements[key].value) : 0;
      if (!Number.isInteger(plan[key]) || plan[key] < (active ? 1 : 0) || plan[key] > 6) return fail('Elige entre 1 y 6 veces al día para cada cuidado activo.');
    }
    plan.paseo_minutos = Number(careForm.elements.paseo_minutos.value);
    if (!Number.isInteger(plan.paseo_minutos) || plan.paseo_minutos < 20 || plan.paseo_minutos > 600) return fail('El mínimo por paseo debe ser de 20 a 600 minutos.');
    plan.dias = {};
    for (const key of Object.keys(M.etiquetasCuidado)) {
      plan.dias[key] = [...careForm.querySelectorAll(`[data-home-care-day="${key}"]:checked`)].map(input => Number(input.value));
      if (plan[key] && !plan.dias[key].length) return fail(`Elige al menos un día para ${M.etiquetasCuidado[key].toLowerCase()}.`);
    }
    captureMealHours();
    if (mealHours.some(hour => hour && !M.horaValida(hour))) return fail('Revisa los horarios de las comidas.');
    plan.horarios_comida = Array.from({ length: Math.max(plan.comida, mealHours.length) }, (_, i) => mealHours[i] || '');
    const button = $('[type="submit"]', careForm);
    planSaving = true; button.disabled = true; button.textContent = 'Guardando…'; careMessage.textContent = ''; render();
    try {
      // Recuperar las preferencias de la cuenta antes de modificar solo esta mascota.
      const fresh = await db.auth.getUser();
      if (fresh.error) throw fresh.error;
      if (owner !== session?.user?.id || fresh.data?.user?.id !== owner) return;
      const old = fresh.data.user.user_metadata?.[M.claveRutina];
      const plans = { ...(old && typeof old === 'object' && !Array.isArray(old) ? old : {}), [animal]: plan };
      const response = await db.auth.updateUser({ data: { [M.claveRutina]: plans } });
      if (response.error) throw response.error;
      if (owner !== session?.user?.id) return;
      if (response.data?.user?.id !== owner) throw Error('No se confirmó la cuenta.');
      session = { ...session, user: response.data.user };
      careDialog.close(); $('[data-home-care-message]').textContent = 'Rutina guardada'; render();
    } catch {
      if (owner === session?.user?.id) fail('No pudimos guardar la rutina. Tus cambios siguen aquí para volver a intentar.');
    } finally { planSaving = false; button.disabled = false; button.textContent = 'Guardar cuidados'; render(); }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || !session) return;
    const owner = session.user.id, p = timed ? walk.actual() : null;
    const values = new FormData(form), animal = timed ? p?.animalId : String(values.get('animal_id') || '');
    const type = timed ? 'paseo' : String(values.get('tipo') || '');
    const date = timed && p ? M.fechaLocal(new Date(p.inicio)) : String(values.get('fecha') || '');
    const notes = [];
    const fail = text => { msg.textContent = text; msg.classList.add('is-error'); };
    if (!pets().some(a => a.ref_id === animal) || !date || date > M.fechaLocal()) return fail('Elige una mascota y una fecha válida, hasta hoy.');
    if (type === 'paseo') {
      const duration = Number(values.get('duracion')), place = String(values.get('lugar') || '').trim();
      const minimum = routine(animal).paseo_minutos;
      if (p && walk.segundos() < minimum * 60) return fail(`El paseo debe durar al menos ${minimum} minutos. Cierra esta ventana y pulsa Continuar para seguir contando.`);
      if (!Number.isInteger(duration) || duration < minimum || duration > 600 || place.length < 2) return fail(`Completa la duración (mínimo ${minimum} minutos) y el parque o sector.`);
      notes.push(`Duración: ${duration} min`, `Socializó con otros perros: ${values.get('socializo') === 'si' ? 'Sí' : 'No'}`, `Lugar: ${place}`);
      if (p) {
        notes.push(`Tiempo exacto: ${M.reloj(walk.segundos())}`, `Inicio: ${new Date(p.inicio).toISOString()}`, `Fin: ${new Date(p.fin).toISOString()}`);
        if (p.posicion) notes.push(`Coordenadas: ${p.posicion.latitud.toFixed(5)}, ${p.posicion.longitud.toFixed(5)}`);
      }
    }
    const note = String(values.get('nota') || '').trim();
    if (note) notes.push('Nota: ' + note);
    const text = notes.join('\n');
    if (text.length > 600) return fail('Acorta la nota para guardar los detalles (máximo 600 caracteres en total).');
    saving = true; const button = $('[type="submit"]', form); button.disabled = true; button.textContent = 'Guardando…'; msg.textContent = '';
    try {
      // Si se perdió la respuesta, comprobar el registro antes de volver a enviar.
      if (uncertain) {
        const check = await db.rpc('mi_arbol');
        if (check.error) throw check.error;
        const existing = (check.data?.momentos || []).find(m => m.es_mio && m.fecha === uncertain.date && m.tipo === uncertain.type && m.texto === uncertain.text && M.participa(m, uncertain.animal));
        if (existing) {
          if (owner !== session?.user?.id) return;
          state = check.data; if (uncertain.timed) walk.descartar(); uncertain = null; dialog.close(); render(); return;
        }
      }
      uncertain = { animal, type, date, text, timed };
      const response = await db.rpc('arbol_registrar_momento', { p_tipo: type, p_fecha: date, p_texto: text || null, p_visibilidad: 'privado', p_participantes: [{ t: 'animal', id: animal }] });
      if (response.error) throw response.error;
      if (owner !== session?.user?.id) return;
      addMoment(response.data, type, date, text, animal);
      uncertain = null; if (p) walk.descartar(); dialog.close(); render();
      document.dispatchEvent(new CustomEvent('experiencia:actualizada'));
    } catch {
      if (owner === session?.user?.id) fail('No se confirmó el guardado. Conservamos los datos: vuelve a intentar.');
    } finally { saving = false; button.disabled = false; button.textContent = 'Guardar actividad'; }
  });
  document.addEventListener('vista:cambio', event => { syncView(); if (event.detail?.vista === 'inicio') void load(); });
  document.addEventListener('atenciones:actualizadas', () => void load());
  window.addEventListener('pageshow', () => { runClock(); renderTimer(); });
  window.addEventListener('pagehide', () => clearInterval(interval));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { renderTimer(); if (state) render(); } });
  db?.auth?.onAuthStateChange((_event, next) => {
    if ((next?.user?.id || null) === (session?.user?.id || null)) { session = next; return; }
    changeSession(next); render(); window.setTimeout(() => void load(), 0);
  });
  syncView(); runClock(); await load();
})().catch(error => {
  console.warn('No se pudo iniciar el panel personal:', error?.message || error);
  const message = document.querySelector('[data-home-screen-message]');
  if (message) message.textContent = 'No pudimos abrir tu Inicio. Recarga la página para volver a intentar.';
});
