const devHosts = ['dev.convergenciaaura.cl', 'dev.ladra.convergenciaaura.cl', 'dev--auraladra-convergencia-aura.netlify.app', 'localhost', '127.0.0.1'];
const names = { caterina: 'Caterina', alex: 'Alex' };
const pets = [{ id: 'luna', name: 'Luna' }, { id: 'mora', name: 'Mora' }];
const primary = 'caterina';
const key = 'ladra:demo:vinculacion:v1';

export function startDemo(doc, storage) {
  const form = doc.querySelector('#demo');
  const account = doc.querySelector('#cuenta');
  const message = doc.querySelector('#mensaje');
  let links;
  try {
    links = JSON.parse(storage.getItem(key) ?? '{}');
  } catch {
    message.textContent = 'Activa el almacenamiento de este navegador para usar la demo.';
    return;
  }

  function button(label, action) {
    const control = doc.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.addEventListener('click', action);
    return control;
  }

  function card(title, detail) {
    const article = doc.createElement('article');
    const heading = doc.createElement('h3');
    heading.textContent = title;
    const description = doc.createElement('p');
    description.textContent = detail;
    article.append(heading, description);
    return article;
  }

  function change(pet, link, feedback) {
    const updated = { ...links, [pet.id]: link };
    try {
      storage.setItem(key, JSON.stringify(updated));
    } catch {
      message.textContent = 'No pudimos guardar el cambio en este navegador.';
      return;
    }
    links = updated;
    render();
    message.textContent = feedback;
  }

  function render() {
    const user = account.value;
    const own = doc.querySelector('#propias');
    const network = doc.querySelector('#publicas');
    const inbox = doc.querySelector('#bandeja');
    own.replaceChildren();
    network.replaceChildren();
    inbox.replaceChildren();
    for (const pet of pets) {
      const link = links[pet.id];
      const belongs = user === primary || link?.active;
      const profile = card(pet.name, belongs && user !== primary
        ? 'Ficha compartida · Caterina es la responsable principal.'
        : 'Responsable principal · Caterina');
      (belongs ? own : network).append(profile);
      if (user === primary && !link) {
        profile.append(button('Invitar a Alex', () => change(pet, { sender: primary }, 'Invitación enviada a Alex.')));
      } else if (!belongs && !link) {
        profile.append(button('Solicitar vinculación', () => change(pet, { sender: user }, 'Solicitud enviada a Caterina.')));
      }
      if (!link || link.active) continue;
      const sent = link.sender === user;
      const kind = link.sender === primary ? 'Invitación' : 'Solicitud';
      const other = user === primary ? 'alex' : primary;
      const pending = card(pet.name, `${kind} ${sent ? 'para' : 'de'} ${names[other]}`);
      if (sent) {
        pending.append(button('Cancelar', () => change(pet, null, 'Vinculación cancelada.')));
      } else {
        pending.append(
          button('Aceptar', () => change(pet, { active: true }, 'Vinculación confirmada.')),
          button('Rechazar', () => change(pet, null, 'Vinculación rechazada.')),
        );
      }
      inbox.append(pending);
    }
    if (!own.children.length) own.textContent = 'Aún no tienes fichas vinculadas.';
    if (!network.children.length) network.textContent = 'Ya ves estas fichas en Mis animales.';
    if (!inbox.children.length) inbox.textContent = 'Sin vinculaciones pendientes.';
  }

  account.addEventListener('change', () => {
    message.textContent = '';
    render();
  });
  doc.querySelector('#reiniciar').addEventListener('click', () => {
    try {
      storage.removeItem(key);
    } catch {
      message.textContent = 'No pudimos reiniciar la demo.';
      return;
    }
    links = {};
    account.value = primary;
    render();
    message.textContent = 'Prueba reiniciada.';
  });
  form.hidden = false;
  render();
}

if (typeof document !== 'undefined') {
  const entry = document.querySelector('[data-demo-vinculacion]');
  if (devHosts.includes(location.hostname)) {
    if (entry) entry.hidden = false;
    if (document.querySelector('#demo')) startDemo(document, localStorage);
  } else if (document.querySelector('#demo')) {
    document.querySelector('#mensaje').textContent = 'Esta prueba está disponible en Ladra dev.';
  }
}
