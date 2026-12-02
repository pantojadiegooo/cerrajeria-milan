const byId = id => document.getElementById(id);
const maxMinutes = 240;
const clock = new Intl.DateTimeFormat('es-MX', {
  timeZone: 'America/Mexico_City', dateStyle: 'medium', timeStyle: 'short',
});

function setTime(element, seconds) {
  const date = new Date(seconds * 1000);
  element.textContent = clock.format(date);
  element.dateTime = date.toISOString();
}

const departureForm = byId('departure-form');

if (departureForm) {
  const minutesInput = byId('travel-minutes');
  const urlInput = byId('arrival-link');
  const result = byId('departure-result');
  const copyStatus = byId('copy-arrival-status');
  departureForm.hidden = false;

  departureForm.addEventListener('submit', event => {
    event.preventDefault();
    const minutes = minutesInput.valueAsNumber;
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > maxMinutes) return;
    const departure = Math.floor(Date.now() / 1000);
    const eta = departure + minutes * 60;
    const address = new URL('/cerrajeria-milan/propuesta-b/llegada/', location.origin);
    address.hash = new URLSearchParams({ salida: departure, llegada: eta }).toString();
    const message = `Cerrajería Milán · El técnico va en camino. Consulta la hora estimada de llegada: ${address.href}`;

    urlInput.value = address.href;
    setTime(byId('departure-eta'), eta);
    byId('share-arrival').href = `https://wa.me/?text=${encodeURIComponent(message)}`;
    byId('view-arrival').href = address.href;
    copyStatus.textContent = '';
    result.hidden = false;
    byId('departure-result-title').focus();
  });

  byId('copy-arrival').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(urlInput.value);
      copyStatus.textContent = 'Enlace copiado.';
    } catch {
      urlInput.focus();
      urlInput.select();
      copyStatus.textContent = 'El enlace está seleccionado. Cópialo para compartirlo.';
    }
  });
} else {
  let timeout;
  const waiting = byId('waiting-link');
  const status = byId('arrival-status');
  const label = byId('arrival-label');
  const digits = byId('arrival-digits');
  const unit = byId('arrival-unit');
  const detail = byId('arrival-detail');

  function renderArrival() {
    clearTimeout(timeout);
    const query = new URLSearchParams(location.hash.slice(1));
    const departure = Number(query.get('salida'));
    const eta = Number(query.get('llegada'));
    const now = Math.floor(Date.now() / 1000);
    const elapsed = eta - departure;
    const valid = Number.isSafeInteger(departure) && Number.isSafeInteger(eta)
      && departure >= 1_600_000_000 && departure <= now + 300
      && elapsed >= 60 && elapsed <= maxMinutes * 60;
    waiting.hidden = valid;
    status.hidden = !valid;
    if (!valid) {
      waiting.textContent = location.hash
        ? 'Este enlace de llegada es incompleto o no es válido. Pide a la cerrajería que te comparta uno actualizado.'
        : 'Abre el enlace de llegada que te compartió la cerrajería después de coordinar el servicio.';
      return;
    }
    setTime(byId('arrival-eta'), eta);

    function tick() {
      const remaining = Math.max(0, eta - Math.floor(Date.now() / 1000));
      const hours = Math.floor(remaining / 3600);
      const minutes = Math.floor(remaining / 60) % 60;
      const seconds = remaining % 60;
      digits.textContent = [hours, minutes, seconds].map(part => String(part).padStart(2, '0')).join(':');
      const expired = remaining === 0;
      const state = expired ? 'Hora estimada cumplida' : 'En camino';
      if (label.textContent !== state) label.textContent = state;
      detail.textContent = expired
        ? 'Confirma con la cerrajería si el técnico ya llegó o si necesitas una nueva estimación.'
        : 'La hora es aproximada y puede cambiar durante el traslado.';
      digits.hidden = expired;
      unit.hidden = expired;
      if (remaining > 0) timeout = setTimeout(tick, 1000 - Date.now() % 1000 + 15);
    }
    tick();
  }

  renderArrival();
  window.addEventListener('hashchange', renderArrival);
  document.querySelector('.skip').addEventListener('click', event => {
    event.preventDefault();
    byId('contenido').focus();
  });
}
