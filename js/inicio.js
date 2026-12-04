(async () => {
  'use strict';
  const root = document.querySelector('#inicio[data-home-dashboard]');
  if (!root) return;
  const M = await import('./inicio-modelo.mjs?v=habitos-1');
  const db = window.auraLadraDb;
  const $ = (s, scope = root) => scope.querySelector(s);
  const esc = v => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
  const labels = { paseo: 'Paseo', juego: 'Juego', cuidado: 'Cuidado', encuentro: 'Encuentro', adopcion: 'Adopción', recuerdo: 'Otro momento' };
  const activityLabel = item => item?.tipo === 'cuidado' && item.texto?.startsWith('Atención: ') ? 'Atención' : labels[item?.tipo] || 'Actividad';
  let state = null, session = null, selected = '', request = 0, loading = false, saving = false, careBusy = false, uncertain = null, interval, reloadQueued = false;
  const dialog = document.querySelector('[data-home-activity-dialog]');
  const detail = document.querySelector('[data-home-detail-dialog]');
  const form = $('[data-home-activity-form]', dialog);
  const petInput = $('[data-home-activity-pets]', dialog);
  const typeInput = $('[data-home-activity-type]', dialog);
  const msg = $('[data-home-activity-message]', dialog);
  const careDialog = document.querySelector('[data-home-care-dialog]');
  const careForm = $('[data-home-care-form]', careDialog);
  const careMessage = $('[data-home-care-form-message]', careDialog);
  const careOptions = $('[data-home-care-options]', careForm);
  const habitName = $('[data-home-habit-name]', careForm);
  let planSaving = false, planAnimal = '', customHabits = {}, mealHours = [], renderedDay = '', selectedCareDate = '', careLoading = false, careReadFailed = false;
  const careDate = () => selectedCareDate || M.fechaLocal();
  const pets = () => M.mascotasDisponibles(state);
  const pet = () => pets().find(p => p.ref_id === selected);
  const items = () => M.registros(state, selected);
  const routine = (animal = selected) => M.rutinaCuidados(session?.user, animal);
  const screen = text => { $('[data-home-screen-message]').textContent = text; };
  const photo = p => /^https:\/\//i.test(p?.foto_url || '') ? `<img class="home-pet-photo" src="${esc(p.foto_url)}" alt="Foto de ${esc(p.nombre)}">` : `<span class="home-pet-fallback" aria-hidden="true">${esc((p?.nombre || 'M')[0])}</span>`;
  const dateLabel = d => d === M.fechaLocal() ? 'Hoy' : new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'short' }).format(new Date(d + 'T12:00:00'));
  const syncView = () => document.body.classList.toggle('home-view', document.body.dataset.vista === 'inicio' || (!document.body.dataset.vista && (!location.hash || location.hash === '#inicio')));
  function refreshDay() { if (renderedDay !== M.fechaLocal()) render(); }
  function watchDay() {
    clearInterval(interval);
    interval = window.setInterval(refreshDay, 60000);
  }
  function render() {
    syncView();
    const rows = pets();
    if (!rows.some(p => p.ref_id === selected)) selected = rows[0]?.ref_id || '';
    const current = pet();
    const first = String(session?.user?.user_metadata?.full_name || session?.user?.user_metadata?.name || '').trim().split(/\s+/)[0];
    $('#home-title').textContent = session && first ? 'Hola, ' + first : 'Hola';
    $('[data-home-subtitle]').textContent = current ? 'Hoy con ' + current.nombre : 'Hoy con tus mascotas';
    const list = $('[data-home-pets]');
    if (current) {
      list.innerHTML = `<label class="home-pet-selector">${photo(current)}<span class="sr-only">Selecciona tu mascota</span><select data-home-select${careBusy || careLoading ? ' disabled' : ''}>${rows.map(p => `<option value="${esc(p.ref_id)}"${p.ref_id === selected ? ' selected' : ''}>${esc(p.nombre)}</option>`).join('')}</select></label>`;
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
    $('[data-home-care]').innerHTML = M.cuidadosDelDia(state, selected, plan, day).map(({tarea: key, nombre, turno: slot, total}) => {
      const moment = M.cuidadoActual(state, selected, key, day, slot);
      const done = key === 'paseo' ? walksDone >= slot : moment && M.campo(moment.texto, 'Estado') === 'completado';
      const hint = key === 'paseo' ? (done ? 'Registrado' : `Mín. ${plan.paseo_minutos} min`) : key === 'comida' ? M.campo(moment?.texto, 'Hora programada') || plan.horarios_comida[slot - 1] : '';
      return `<label class="home-care-row"><input type="checkbox" data-home-task="${key}" data-home-slot="${slot}"${done ? ' checked' : ''}${!current || careBusy || careLoading || careReadFailed || (key === 'paseo' && done) ? ' disabled' : ''}><span>${esc(nombre)}${total > 1 ? ` ${slot} de ${total}` : ''}</span>${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
    }).join('') || `<p class="home-muted">${Object.keys(M.habitosRutina(plan)).some(key => plan[key]) ? historical ? 'No hay cuidados programados para esta fecha.' : 'No hay cuidados programados para hoy.' : 'Añade hábitos para organizar sus cuidados.'}</p>`;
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
    $('[data-home-register-walk]').disabled = !current;
  }
  function changeSession(next) {
    if ((next?.user?.id || null) !== (session?.user?.id || null)) {
      request++; state = null; selected = ''; selectedCareDate = ''; uncertain = null; careBusy = false; careLoading = false; careReadFailed = false;
      if (dialog.open) dialog.close();
      if (detail.open) detail.close();
      if (careDialog.open) careDialog.close();
      careForm.reset(); careMessage.textContent = ''; planAnimal = ''; customHabits = {}; mealHours = [];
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
    form.elements.duracion.placeholder = minimum;
    $('[data-home-walk-minimum]', dialog).textContent = `Mínimo ${minimum} minutos.`;
  };
  function openForm(type = 'paseo', activityDate = M.fechaLocal()) {
    if (!requirePet() || saving) return;
    form.reset(); msg.textContent = ''; msg.classList.remove('is-error');
    petInput.innerHTML = pets().map(p => `<option value="${esc(p.ref_id)}">${esc(p.nombre)}</option>`).join('');
    petInput.value = selected;
    typeInput.value = type;
    const date = $('[data-home-activity-date]', dialog);
    date.value = activityDate; date.max = M.fechaLocal();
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
    if (task === 'paseo') { render(); openForm('paseo', careDate()); return; }
    const slot = Number(event.target.dataset.homeSlot) || 1;
    const owner = session.user.id, animal = selected, date = careDate(), checked = event.target.checked;
    const plan = routine();
    const name = M.habitosRutina(plan)[task] || M.campo(M.cuidadoActual(state, animal, task, date, slot)?.texto, 'Cuidado');
    if (!name) return;
    careBusy = true; render(); $('[data-home-care-message]').textContent = 'Guardando…';
    try {
      if (!await readCareDay(owner, date)) return;
      const previous = M.cuidadoActual(state, animal, task, date, slot);
      const hour = task === 'comida' ? M.campo(previous?.texto, 'Hora programada') || plan.horarios_comida[slot - 1] : '';
      const text = `Cuidado: ${name}${task.startsWith('habito_') ? '\nHábito: ' + task : ''}\nTurno: ${slot}\nEstado: ${checked ? 'completado' : 'pendiente'}${hour ? '\nHora programada: ' + hour : ''}`;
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
    if (event.target.closest('[data-home-open-activity]')) openForm('juego');
    if (event.target.closest('[data-home-register-walk]')) openForm();
    if (event.target.closest('[data-home-edit-care]') && requirePet() && !planSaving) {
      planAnimal = selected;
      const plan = routine();
      customHabits = { ...plan.propios };
      mealHours = [...plan.horarios_comida];
      habitName.value = '';
      $('[data-home-care-pet]', careDialog).textContent = pet().nombre;
      careMessage.textContent = ''; careMessage.classList.remove('is-error');
      careOptions.innerHTML = Object.entries(M.habitosRutina(plan)).map(([key, name]) => habitOption(key, name, plan)).join('');
      renderMealHours(); updateCareFields(); careDialog.showModal();
    }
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
  function habitOption(key, name, plan) {
    const days = plan.dias[key] || M.diasSemana.map(day => day.valor);
    const interval = plan.intervalos[key];
    const countLabel = { comida: 'Comidas por día', paseo: 'Paseos por día', cepillado: 'Cepillados por día elegido', bano: 'Baños por día elegido' }[key] || 'Veces por día elegido';
    return `<fieldset class="home-care-option">
      <legend><label><input type="checkbox" name="${key}_activo"${plan[key] ? ' checked' : ''}> ${esc(name)}</label></legend>
      <div class="home-habit-config" data-home-habit-config>
        <div class="home-form-row">
          <label class="home-field"><span>${countLabel}</span><input type="number" name="${key}" value="${plan[key] || 1}" min="1" max="6" inputmode="numeric" required></label>
          ${key === 'paseo' ? `<label class="home-field"><span>Mínimo por paseo (min)</span><input type="number" name="paseo_minutos" value="${plan.paseo_minutos}" min="20" max="600" inputmode="numeric" required></label>` : ''}
        </div>
        ${key === 'comida' ? '<div data-home-meal-hours class="home-meal-hours"></div>' : ''}
        <label class="home-field"><span>Frecuencia</span><select name="${key}_frecuencia" aria-label="Frecuencia de ${esc(name)}"><option value="semana">Días de la semana</option><option value="intervalo"${interval ? ' selected' : ''}>Cada cierta cantidad de días</option></select></label>
        <div data-home-care-days="${key}">
          <div class="home-care-days" role="group" aria-label="Días de ${esc(name)}">${M.diasSemana.map(day => `<label class="home-care-day"><input type="checkbox" data-home-care-day="${key}" value="${day.valor}" aria-label="${day.nombre}, ${esc(name)}"${days.includes(day.valor) ? ' checked' : ''}><span aria-hidden="true">${day.corto}</span></label>`).join('')}</div>
          <p class="home-care-days-summary" data-home-days-summary="${key}" aria-live="polite"></p>
        </div>
        <div class="home-form-row" data-home-care-interval="${key}">
          <label class="home-field"><span>Cada cuántos días</span><input type="number" name="${key}_intervalo" value="${interval?.dias || 7}" min="2" max="365" inputmode="numeric" required></label>
          <label class="home-field"><span>Primera fecha</span><input type="date" name="${key}_inicio" value="${interval?.inicio || M.fechaLocal()}" min="1990-01-01" max="9999-12-31" required></label>
        </div>
      </div>
    </fieldset>`;
  }
  const editHabits = () => ({ ...M.etiquetasCuidado, ...customHabits });
  const updateCareFields = () => {
    for (const key of Object.keys(editHabits())) {
      const enabled = careForm.elements[key + '_activo'].checked;
      const interval = careForm.elements[key + '_frecuencia'].value === 'intervalo';
      const config = careForm.elements[key].closest('[data-home-habit-config]');
      config.hidden = !enabled;
      config.querySelectorAll('input,select').forEach(input => { input.disabled = !enabled; });
      const days = $(`[data-home-care-days="${key}"]`, config);
      const repeat = $(`[data-home-care-interval="${key}"]`, config);
      days.hidden = interval; repeat.hidden = !interval;
      days.querySelectorAll('input').forEach(input => { input.disabled = !enabled || interval; });
      repeat.querySelectorAll('input').forEach(input => { input.disabled = !enabled || !interval; });
      const count = days.querySelectorAll('input:checked').length;
      $(`[data-home-days-summary="${key}"]`, days).textContent = count === 7 ? 'Todos los días' : count ? `${count} ${count === 1 ? 'día' : 'días'} por semana` : 'Elige al menos un día';
    }
  };
  const careError = text => { careMessage.textContent = text; careMessage.classList.add('is-error'); };
  function addHabit() {
    if (planSaving) return;
    const name = M.nombreHabito(habitName.value);
    if (!name) return careError('Escribe el nombre del hábito.');
    if (Object.values(editHabits()).some(existing => existing.localeCompare(name, 'es', { sensitivity: 'base' }) === 0)) return careError('Ese hábito ya está en la lista.');
    if (Object.keys(customHabits).length >= M.maxHabitosPropios) return careError('Puedes añadir hasta ocho hábitos propios por mascota.');
    const key = 'habito_' + window.crypto.randomUUID();
    customHabits[key] = name;
    const plan = M.normalizarRutina({ propios: { [key]: name }, [key]: 1 });
    careOptions.insertAdjacentHTML('beforeend', habitOption(key, name, plan));
    updateCareFields();
    habitName.value = ''; careMessage.textContent = ''; careMessage.classList.remove('is-error');
    careForm.elements[key].focus();
  }
  $('[data-home-add-habit]', careForm).addEventListener('click', addHabit);
  habitName.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); addHabit(); } });
  careForm.addEventListener('change', updateCareFields);
  careForm.addEventListener('input', event => { if (event.target.name === 'comida') { renderMealHours(); updateCareFields(); } });
  $('[data-home-care-close]', careDialog).addEventListener('click', () => { if (!planSaving) careDialog.close(); });
  careDialog.addEventListener('cancel', event => { if (planSaving) event.preventDefault(); });
  careForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (planSaving || !requirePet() || !planAnimal) return;
    const owner = session.user.id, animal = planAnimal, plan = { propios: customHabits, dias: {}, intervalos: {} };
    for (const [key, name] of Object.entries(editHabits())) {
      const active = careForm.elements[key + '_activo'].checked;
      plan[key] = active ? Number(careForm.elements[key].value) : 0;
      if (!Number.isInteger(plan[key]) || plan[key] < (active ? 1 : 0) || plan[key] > 6) return careError(`Elige entre 1 y 6 veces por día para ${name}.`);
      plan.dias[key] = [...careForm.querySelectorAll(`[data-home-care-day="${key}"]:checked`)].map(input => Number(input.value));
      const useInterval = careForm.elements[key + '_frecuencia'].value === 'intervalo';
      if (!useInterval && active && !plan.dias[key].length) return careError(`Elige al menos un día para ${name.toLowerCase()}.`);
      if (useInterval) {
        const dias = Number(careForm.elements[key + '_intervalo'].value), inicio = careForm.elements[key + '_inicio'].value;
        if (Number.isInteger(dias) && dias >= 2 && dias <= 365 && M.fechaCuidadoValida(inicio, '9999-12-31')) plan.intervalos[key] = { dias, inicio };
        else if (active) return careError(`Elige un intervalo y una primera fecha válidos para ${name.toLowerCase()}.`);
      }
    }
    const minutes = Number(careForm.elements.paseo_minutos.value);
    if (plan.paseo && (!Number.isInteger(minutes) || minutes < 20 || minutes > 600)) return careError('El mínimo por paseo debe ser de 20 a 600 minutos.');
    plan.paseo_minutos = M.normalizarRutina({ paseo_minutos: minutes }).paseo_minutos;
    captureMealHours();
    if (mealHours.some(hour => hour && !M.horaValida(hour))) return careError('Revisa los horarios de las comidas.');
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
      if (owner === session?.user?.id) careError('No pudimos guardar la rutina. Tus cambios siguen aquí para volver a intentar.');
    } finally { planSaving = false; button.disabled = false; button.textContent = 'Guardar cuidados'; render(); }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (saving || !session) return;
    const owner = session.user.id, values = new FormData(form);
    const animal = String(values.get('animal_id') || ''), type = String(values.get('tipo') || ''), date = String(values.get('fecha') || '');
    const notes = [];
    const fail = text => { msg.textContent = text; msg.classList.add('is-error'); };
    if (!pets().some(a => a.ref_id === animal) || !M.fechaCuidadoValida(date)) return fail('Elige una mascota y una fecha válida, hasta hoy.');
    if (type === 'paseo') {
      const duration = Number(values.get('duracion')), place = String(values.get('lugar') || '').trim();
      const minimum = routine(animal).paseo_minutos;
      if (!Number.isInteger(duration) || duration < minimum || duration > 600 || place.length < 2) return fail(`Completa la duración (mínimo ${minimum} minutos) y el parque o sector.`);
      notes.push(`Duración: ${duration} min`, `Socializó con otros perros: ${values.get('socializo') === 'si' ? 'Sí' : 'No'}`, `Lugar: ${place}`);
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
          state = check.data; uncertain = null; dialog.close(); render(); return;
        }
      }
      uncertain = { animal, type, date, text };
      const response = await db.rpc('arbol_registrar_momento', { p_tipo: type, p_fecha: date, p_texto: text || null, p_visibilidad: 'privado', p_participantes: [{ t: 'animal', id: animal }] });
      if (response.error) throw response.error;
      if (owner !== session?.user?.id) return;
      addMoment(response.data, type, date, text, animal);
      uncertain = null; dialog.close(); render();
      document.dispatchEvent(new CustomEvent('experiencia:actualizada'));
    } catch {
      if (owner === session?.user?.id) fail('No se confirmó el guardado. Conservamos los datos: vuelve a intentar.');
    } finally { saving = false; button.disabled = false; button.textContent = 'Guardar actividad'; }
  });
  document.addEventListener('vista:cambio', event => { syncView(); if (event.detail?.vista === 'inicio') void load(); });
  document.addEventListener('atenciones:actualizadas', () => void load());
  window.addEventListener('pageshow', () => { watchDay(); refreshDay(); });
  window.addEventListener('pagehide', () => clearInterval(interval));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshDay(); });
  db?.auth?.onAuthStateChange((_event, next) => {
    if ((next?.user?.id || null) === (session?.user?.id || null)) { session = next; return; }
    changeSession(next); render(); window.setTimeout(() => void load(), 0);
  });
  syncView(); watchDay(); await load();
})().catch(error => {
  console.warn('No se pudo iniciar el panel personal:', error?.message || error);
  const message = document.querySelector('[data-home-screen-message]');
  if (message) message.textContent = 'No pudimos abrir tu Inicio. Recarga la página para volver a intentar.';
});
