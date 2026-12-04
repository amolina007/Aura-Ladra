// Galerías públicas y videos de trucos asociados a la ficha de cada mascota.
(() => {
  'use strict';

  const db = window.auraLadraDb;
  const bucket = 'mascotas-medios';
  const maxPhotoBytes = 5 * 1024 * 1024;
  const maxVideoBytes = 50 * 1024 * 1024;
  const maxVideoSeconds = 90;
  let currentProfileAnimal = null;
  const catalog = [
    {
      id: 'sentarse', group: 'Básicos', name: 'Sentarse',
      description: 'Una señal sencilla para pedir una pausa.',
      steps: ['Acerca un premio a su nariz y súbelo despacio un poco hacia atrás.', 'En cuanto se siente por sí sola, di «sí» y entrégale el premio.', 'Cuando ya lo haga con facilidad, añade la palabra «sienta» antes del gesto.'],
    },
    {
      id: 'echarse', group: 'Básicos', name: 'Echarse',
      description: 'Practica en una superficie cómoda y que no resbale.',
      steps: ['Desde sentado, baja un premio hacia el suelo, entre sus patas delanteras.', 'Deslízalo un poco hacia delante para que se estire.', 'Premia en cuanto apoye los codos. Si se levanta, vuelve a probar más despacio.'],
    },
    {
      id: 'dar-la-pata', group: 'Comunicación', name: 'Dar la pata',
      description: 'Reconoce el intento cuando ofrece una pata por iniciativa propia.',
      steps: ['Con tu mascota sentada, acerca un puño cerrado con un premio.', 'Si toca tu mano con la pata, abre la otra mano y prémiala.', 'Practica después con la palma abierta y la señal «pata».'],
    },
    {
      id: 'mirarme', group: 'Comunicación', name: 'Mirarme',
      description: 'Premia los momentos en que busca tu mirada.',
      steps: ['En un lugar tranquilo, ponte a su altura y espera a que te mire.', 'Marca esa mirada con un «sí» y prémiala enseguida.', 'Cuando lo repita, prueba diciendo su nombre y esperando un instante.'],
    },
    {
      id: 'esperar', group: 'Autocontrol', name: 'Esperar',
      description: 'Empieza con pausas muy breves.',
      steps: ['Con tu mascota quieta, muestra la palma abierta y di «espera».', 'Premia después de un segundo y usa una señal de salida, como «vamos».', 'Añade unos segundos o da un paso atrás cuando la pausa corta ya le resulte fácil.'],
    },
    {
      id: 'venir-al-llamado', group: 'Autocontrol', name: 'Venir al llamado',
      description: 'Empieza cerca, en casa o en un espacio cerrado.',
      steps: ['Di su nombre y «ven» con voz alegre.', 'Cuando llegue, prémiala con algo que le guste.', 'Practica a distancias cortas y aumenta la distancia poco a poco.'],
    },
    {
      id: 'caminar-junto', group: 'Convivencia', name: 'Caminar junto',
      description: 'Practica tramos cortos con la correa relajada.',
      steps: ['Empieza en un lugar con pocas distracciones y prémiala cuando esté a tu lado.', 'Da dos o tres pasos y vuelve a premiar si sigue contigo con la correa floja.', 'Si la correa se tensa, haz una pausa y retoma cuando vuelva a relajarse.'],
    },
    {
      id: 'girar', group: 'Juegos', name: 'Girar',
      description: 'Guía un giro suave con la mano.',
      steps: ['Sostén un premio cerca de su nariz y dibuja un círculo amplio con la mano.', 'Permite que siga el gesto a su ritmo y prémiala cuando complete el giro.', 'Con la práctica, haz el gesto más pequeño y añade «gira».'],
    },
    {
      id: 'chocar-los-cinco', group: 'Juegos', name: 'Chocar los cinco',
      description: 'Una variante de dar la pata con la palma vertical.',
      steps: ['Empieza con el gesto que ya conoce para dar la pata.', 'Levanta un poco la mano y muéstrale la palma de frente, a una altura cómoda.', 'Premia el toque y añade «choca» cuando lo repita con naturalidad.'],
    },
    {
      id: 'buscar-un-objeto', group: 'Juegos', name: 'Buscar un objeto',
      description: 'Comienza con un juguete conocido y fácil de encontrar.',
      steps: ['Muéstrale su juguete y déjalo a la vista a poca distancia.', 'Di «busca» y prémiala cuando se acerque a él.', 'Cuando lo encuentre con facilidad, escóndelo parcialmente y repite.'],
    },
  ];

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const setMessage = (node, text, kind = '') => {
    if (!node) return;
    node.textContent = text;
    node.classList.toggle('is-error', kind === 'error');
    node.classList.toggle('is-success', kind === 'success');
  };

  const objectUrl = (path) => db.storage.from(bucket).getPublicUrl(path).data.publicUrl;

  const loadAnimalMedia = async (animal, profileView) => {
    const photos = profileView.querySelector('[data-pet-public-gallery]');
    const videos = profileView.querySelector('[data-pet-trick-videos]');
    if (!photos || !videos) return;
    const { data, error } = await db.from('medios_mascota')
      .select('id,animal_id,autor_id,tipo,titulo,estado,descripcion,ruta_archivo,creado_en')
      .eq('animal_id', animal.id).order('creado_en', { ascending: false });
    if (error) {
      photos.replaceChildren(el('p', 'empty-state', 'No pudimos cargar la galería. Inténtalo otra vez más tarde.'));
      videos.replaceChildren(el('p', 'empty-state', 'No pudimos cargar los videos. Inténtalo otra vez más tarde.'));
      return;
    }
    const items = data || [];
    const photoItems = items.filter((item) => item.tipo === 'foto');
    const trickItems = items.filter((item) => item.tipo === 'video');
    if (!photoItems.length) photos.replaceChildren(el('p', 'empty-state', 'Aún no hay fotos compartidas en esta galería.'));
    else photos.replaceChildren(...photoItems.map((item, index) => {
      const figure = el('figure', 'pet-public-photo');
      const image = document.createElement('img');
      image.src = objectUrl(item.ruta_archivo);
      image.alt = `${animal.nombre}, momento ${index + 1}`;
      image.loading = 'lazy';
      figure.append(image);
      return figure;
    }));
    if (!trickItems.length) videos.replaceChildren(el('p', 'empty-state', 'Todavía no hay trucos en video.'));
    else videos.replaceChildren(...trickItems.map((item) => createVideoCard(item, animal)));
    photos.dataset.count = String(photoItems.length);
    videos.dataset.count = String(trickItems.length);
  };

  const createVideoCard = (item, animal) => {
    const article = el('article', 'trick-video-card');
    const video = document.createElement('video');
    video.src = objectUrl(item.ruta_archivo);
    video.controls = true;
    video.preload = 'metadata';
    video.playsInline = true;
    video.setAttribute('aria-label', `Video de ${item.titulo}, mascota ${animal.nombre}`);
    const body = el('div', 'trick-video-copy');
    const heading = el('h5', '', item.titulo);
    const state = el('span', `trick-state ${item.estado === 'aprendido' ? 'is-learned' : ''}`, item.estado === 'aprendido' ? 'Aprendido' : 'En práctica');
    const petName = el('p', 'trick-video-pet', animal.nombre);
    body.append(heading, state, petName);
    if (item.descripcion) body.append(el('p', 'trick-video-description', item.descripcion));
    article.append(video, body);
    return article;
  };

  const mediaErrorText = (error) => {
    const code = String(error?.code || '');
    if (code === '42501') return 'No tienes permiso para compartir contenido en esta ficha.';
    return 'No pudimos guardar el archivo. Comprueba tu conexión e inténtalo otra vez.';
  };

  const uploadPhoto = async (input, animal, message) => {
    const files = [...input.files];
    if (!files.length) return;
    if (files.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > maxPhotoBytes)) {
      setMessage(message, 'Usa JPG, PNG o WebP de máximo 5 MB cada una.', 'error');
      input.value = '';
      return;
    }
    input.disabled = true;
    setMessage(message, 'Subiendo fotos…');
    try {
      const { data: auth } = await db.auth.getUser();
      if (!auth.user) throw new Error('Sesión requerida');
      for (const file of files) {
        const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
        const path = `${auth.user.id}/${animal.id}/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await db.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false });
        if (uploadError) throw uploadError;
        const { error: rowError } = await db.from('medios_mascota').insert({ animal_id: animal.id, tipo: 'foto', titulo: null, estado: null, descripcion: null, ruta_archivo: path });
        if (rowError) {
          await db.storage.from(bucket).remove([path]);
          throw rowError;
        }
      }
      setMessage(message, `${files.length === 1 ? 'Foto agregada' : `${files.length} fotos agregadas`} a la galería y al feed.`, 'success');
      await loadAnimalMedia(animal, document.querySelector('[data-pet-profile-view]'));
      document.dispatchEvent(new CustomEvent('trucos:actualizados'));
    } catch (error) {
      setMessage(message, mediaErrorText(error), 'error');
    } finally {
      input.disabled = false;
      input.value = '';
    }
  };

  const videoDuration = (file) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(video.duration); };
    video.onerror = () => { URL.revokeObjectURL(url); reject(new Error('No se pudo leer el video.')); };
    video.src = url;
  });

  const publishTrick = async (form, animal) => {
    const message = form.querySelector('[data-trick-upload-message]');
    const submit = form.querySelector('[data-trick-submit]');
    if (!form.reportValidity()) return;
    const file = form.elements.video.files[0];
    const allowedTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
    if (!file || !allowedTypes.includes(file.type) || file.size > maxVideoBytes) {
      setMessage(message, 'Elige un MP4, WebM o MOV de máximo 50 MB.', 'error');
      return;
    }
    submit.disabled = true;
    setMessage(message, 'Revisando y subiendo el video…');
    let path = '';
    try {
      const duration = await videoDuration(file);
      if (!Number.isFinite(duration) || duration <= 0 || duration > maxVideoSeconds) throw new Error('DURATION');
      const { data: auth, error: authError } = await db.auth.getUser();
      if (authError || !auth.user) throw new Error('AUTH');
      const extByType = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
      path = `${auth.user.id}/${animal.id}/${crypto.randomUUID()}.${extByType[file.type]}`;
      const { error: uploadError } = await db.storage.from(bucket).upload(path, file, { contentType: file.type, cacheControl: '3600', upsert: false });
      if (uploadError) throw uploadError;
      const { error: rowError } = await db.from('medios_mascota').insert({
        animal_id: animal.id, tipo: 'video', titulo: form.elements.titulo.value.trim(), estado: form.elements.estado.value,
        descripcion: form.elements.descripcion.value.trim() || null, ruta_archivo: path,
      });
      if (rowError) {
        await db.storage.from(bucket).remove([path]);
        path = '';
        throw rowError;
      }
      form.reset();
      form.hidden = true;
      setMessage(message, 'Video publicado en el perfil, el repertorio y el feed.', 'success');
      await loadAnimalMedia(animal, document.querySelector('[data-pet-profile-view]'));
      document.dispatchEvent(new CustomEvent('trucos:actualizados'));
    } catch (error) {
      setMessage(message, error.message === 'DURATION' ? 'El video debe durar 90 segundos o menos.' : error.message === 'AUTH' ? 'Tu sesión venció. Inicia sesión de nuevo.' : mediaErrorText(error), 'error');
    } finally {
      submit.disabled = false;
    }
  };

  document.addEventListener('mascota:perfil', (event) => {
    const { animal } = event.detail || {};
    currentProfileAnimal = animal || null;
    const root = document.querySelector('[data-pet-profile-view]');
    if (animal && root) loadAnimalMedia(animal, root);
  });

  document.querySelector('[data-pet-profile-view]')?.addEventListener('click', (event) => {
    if (event.target.closest('[data-open-trick-upload]')) {
      const form = document.querySelector('[data-trick-upload-form]');
      form.hidden = false;
      form.querySelector('[name="video"]')?.focus();
    }
    if (event.target.closest('[data-cancel-trick-upload]')) {
      const form = document.querySelector('[data-trick-upload-form]');
      form.reset();
      form.hidden = true;
      setMessage(form.querySelector('[data-trick-upload-message]'), '');
    }
  });

  document.querySelector('[data-pet-profile-view]')?.addEventListener('change', (event) => {
    const input = event.target.closest('[data-pet-photo-upload]');
    if (!input) return;
    if (currentProfileAnimal) uploadPhoto(input, currentProfileAnimal, document.querySelector('[data-pet-photo-message]'));
  });

  document.querySelector('[data-pet-profile-view]')?.addEventListener('submit', (event) => {
    const form = event.target.closest('[data-trick-upload-form]');
    if (!form) return;
    event.preventDefault();
    if (currentProfileAnimal) publishTrick(form, currentProfileAnimal);
  });

  const catalogRoot = document.querySelector('[data-trick-catalog]');
  const searchInput = document.querySelector('[data-trick-search]');
  const guide = document.querySelector('[data-trick-guide-dialog]');
  const guideTitle = guide?.querySelector('#trick-guide-title');
  const guideContent = guide?.querySelector('[data-trick-guide-content]');
  const searchText = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  function trickCover(id) {
    const image = el('img', 'trick-cover');
    image.src = `assets/trucos/${id}.webp`;
    image.alt = '';
    image.width = 720;
    image.height = 480;
    image.decoding = 'async';
    return image;
  }

  function openGuide(trick) {
    if (!guide || guide.open) return;
    guideTitle.textContent = trick.name;
    const steps = el('ol', 'trick-guide-steps');
    steps.append(...trick.steps.map(step => el('li', '', step)));
    guideContent.replaceChildren(
      trickCover(trick.id),
      el('p', 'trick-guide-description', trick.description),
      el('h3', '', 'Cómo practicar'),
      steps,
    );
    guide.showModal();
    guide.scrollTop = 0;
  }

  guide?.querySelector('[data-trick-guide-close]')?.addEventListener('click', () => guide.close());
  guide?.addEventListener('click', event => { if (event.target === guide) guide.close(); });

  function renderCatalog() {
    if (!catalogRoot) return;
    const query = searchText(searchInput?.value || '');
    const rows = catalog.filter(({group, name, description}) => searchText(`${name} ${description} ${group}`).includes(query));
    if (!rows.length) {
      catalogRoot.replaceChildren(el('p', 'empty-state', 'No encontramos ese truco. Prueba con otra palabra.'));
      return;
    }
    catalogRoot.replaceChildren(...rows.map(trick => {
      const card = el('button', 'trick-guide-card');
      card.type = 'button';
      card.setAttribute('aria-haspopup', 'dialog');
      card.setAttribute('aria-label', trick.name);
      const cover = trickCover(trick.id);
      cover.loading = 'lazy';
      const text = el('span', 'trick-card-copy');
      text.append(el('span', 'trick-card-name', trick.name), el('span', 'trick-card-group', trick.group));
      card.append(cover, text);
      card.addEventListener('click', () => openGuide(trick));
      return card;
    }));
  }
  searchInput?.addEventListener('input', renderCatalog);
  renderCatalog();

  const loadCommunity = async () => {
    const root = document.querySelector('[data-trick-community]');
    if (!root || !db) return;
    const { data, error } = await db.from('medios_mascota')
      .select('id,animal_id,titulo,estado,descripcion,ruta_archivo,creado_en,animales!inner(id,nombre,especie,foto_url,estado,mostrar_en_red)')
      .eq('tipo', 'video').order('creado_en', { ascending: false }).limit(36);
    const counter = document.querySelector('[data-trick-video-count]');
    if (error) {
      root.replaceChildren(el('p', 'empty-state', 'No pudimos cargar los videos compartidos. Inténtalo más tarde.'));
      if (counter) counter.textContent = '— videos';
      return;
    }
    const items = data || [];
    if (counter) counter.textContent = `${items.length} ${items.length === 1 ? 'video' : 'videos'}`;
    if (!items.length) {
      root.replaceChildren(el('p', 'empty-state', 'Aún no hay videos compartidos. Sube el primer truco desde el perfil de tu mascota.'));
      return;
    }
    root.replaceChildren(...items.map((item) => createVideoCard(item, item.animales)));
  };

  document.addEventListener('vista:cambio', (event) => {
    if (event.detail?.vista === 'trucos') loadCommunity();
  });
  document.addEventListener('trucos:actualizados', loadCommunity);
  loadCommunity();
})();
