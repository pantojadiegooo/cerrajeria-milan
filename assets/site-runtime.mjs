export function initSite(config) {
  const byId = id => document.getElementById(id);
  const nav = byId('site-nav');
  const navToggle = byId('nav-toggle');

  function setMenu(open) {
    if (!nav || !navToggle) return;
    nav.toggleAttribute('data-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
  }

  if (nav && navToggle) {
    navToggle.addEventListener('click', () => setMenu(!nav.hasAttribute('data-open')));
    nav.addEventListener('click', event => {
      if (event.target.closest('a')) setMenu(false);
    });
    document.addEventListener('click', event => {
      if (!nav.hasAttribute('data-open')) return;
      if (!event.target.closest('#site-nav') && !event.target.closest('#nav-toggle')) {
        setMenu(false);
      }
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && nav.hasAttribute('data-open')) {
        setMenu(false);
        navToggle.focus();
      }
    });
  }

  const form = byId('quote-form');
  const summary = byId('quote-summary');
  const service = byId('service');
  const job = byId('job');
  const photos = byId('photos');
  const phone = byId('phone');
  const work = byId('problem');
  const place = byId('location');
  const availability = byId('availability');
  const customer = byId('name');
  let request = '';

  function getService() {
    return config.catalog.find(item => item.id === service.value);
  }

  function updateJobs() {
    const selected = getService();
    const jobs = selected?.jobs?.length ? selected.jobs.map(item => item.label) : config.jobOptions;
    job.replaceChildren(new Option('Selecciona una opción', ''), ...jobs.map(label => new Option(label)));
  }

  function clearFieldError(input) {
    input.setCustomValidity('');
    input.removeAttribute('aria-invalid');
    const errorEl = input.closest('label')?.querySelector('.field-error');
    if (errorEl) errorEl.remove();
  }

  function setFieldError(input, message) {
    input.setCustomValidity(message);
    const label = input.closest('label');
    const existing = label?.querySelector('.field-error');
    if (!message) {
      input.removeAttribute('aria-invalid');
      if (existing) existing.remove();
      return;
    }
    input.setAttribute('aria-invalid', 'true');
    if (label) {
      const errorEl = existing ?? document.createElement('span');
      errorEl.className = 'field-error';
      errorEl.setAttribute('role', 'alert');
      errorEl.textContent = message;
      if (!existing) label.append(errorEl);
    }
  }

  service.addEventListener('change', () => {
    clearFieldError(service);
    clearFieldError(job);
    updateJobs();
  });

  document.querySelectorAll('[data-service]').forEach(action => action.addEventListener('click', event => {
    event.preventDefault();
    if (service.value !== action.dataset.service) {
      service.value = action.dataset.service;
      clearFieldError(service);
      updateJobs();
    }
    showForm(service);
    const destination = byId(action.hash.slice(1)) ?? byId('cotizacion');
    destination.scrollIntoView();
    window.history.replaceState(null, '', `#${destination.id}`);
  }));

  function formatBytes(bytes) {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  const allowedPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  const photoStatusText = byId('photo-status-text');
  photos.addEventListener('change', () => {
    const files = Array.from(photos.files);
    const status = byId('photo-error');
    const list = byId('photo-list');
    let error = '';
    if (files.length > 3) error = 'Selecciona un máximo de 3 fotografías.';
    else if (files.some(file => !allowedPhotoTypes.has(file.type))) error = 'Solo se admiten archivos JPEG, PNG o WebP.';
    else if (files.some(file => file.size > 5 * 1024 * 1024)) error = 'Cada fotografía debe pesar 5 MB o menos.';
    if (error) photos.value = '';
    const validFiles = error ? [] : files;
    status.textContent = error;
    status.hidden = !error;
    if (photoStatusText) {
      photoStatusText.textContent = validFiles.length === 0
        ? 'Ningún archivo seleccionado'
        : validFiles.length === 1
          ? '1 fotografía seleccionada'
          : `${validFiles.length} fotografías seleccionadas`;
    }
    list.replaceChildren(...validFiles.map(file => make('li', `${file.name} (${formatBytes(file.size)})`)));
    list.hidden = !list.childElementCount;
  });

  const money = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', currencyDisplay: 'code' });
  const asMoney = cents => Number.isSafeInteger(cents) && cents >= 0 ? money.format(cents / 100) : 'Por confirmar';

  function make(tag, value) {
    const element = document.createElement(tag);
    element.textContent = value;
    return element;
  }

  function estimate(selected, jobName) {
    const pricing = selected.jobs?.find(item => item.label === jobName)?.estimate;
    const lines = pricing?.lines?.length ? pricing.lines : [{ concept: selected.name, quantity: 1, priceCents: null }];
    const rows = lines.map(line => {
      const amount = Number.isSafeInteger(line.priceCents) && line.priceCents >= 0 && Number.isSafeInteger(line.quantity) && line.quantity > 0
        ? line.priceCents * line.quantity : null;
      return { ...line, amount: Number.isSafeInteger(amount) ? amount : null };
    });
    const sum = rows.reduce((total, row) => total + (row.amount ?? 0), 0);
    const subtotal = rows.every(row => row.amount !== null) && Number.isSafeInteger(sum) ? sum : null;
    const additional = Number.isSafeInteger(pricing?.additionalCents) && pricing.additionalCents >= 0 ? pricing.additionalCents : null;
    const total = subtotal !== null && additional !== null && Number.isSafeInteger(subtotal + additional) ? subtotal + additional : null;
    const note = pricing?.note ?? (total === null
      ? 'El importe final requiere revisión del trabajo y confirmación por parte de la cerrajería.'
      : 'El total es orientativo y queda sujeto a la revisión del trabajo por parte de la cerrajería.');
    return { rows, subtotal, additional, total, note };
  }

  function buildDelivery() {
    const actions = byId('delivery-actions');
    actions.replaceChildren();
    let note = 'El contacto está por confirmar. Guarda el resumen para compartirlo cuando tengas un canal disponible.';
    if (config.hasWhatsapp || config.hasEmail) {
      note = 'Revisa el mensaje y confirma el envío en la aplicación que se abra. Agrega las fotos directamente en esa aplicación.';
    }
    if (config.hasWhatsapp && config.whatsappDeliveryNote) {
      note = config.whatsappDeliveryNote;
    } else if (config.hasEmail && config.emailDeliveryNote) {
      note = config.emailDeliveryNote;
    }
    const body = encodeURIComponent(request);
    if (config.hasWhatsapp) {
      const whatsapp = make('a', 'Continuar en WhatsApp');
      whatsapp.className = 'btn primary';
      whatsapp.href = `https://wa.me/${config.contact.whatsapp}?text=${body}`;
      whatsapp.target = '_blank';
      whatsapp.rel = 'noopener noreferrer';
      actions.append(whatsapp);
    }
    if (config.hasEmail) {
      const email = make('a', 'Abrir correo');
      email.className = 'btn secondary';
      email.href = `mailto:${encodeURI(config.contact.email).replace(/[?#]/g, c => encodeURIComponent(c))}?subject=${encodeURIComponent('Solicitud de cotización · Cerrajería Milán')}&body=${body}`;
      actions.append(email);
    }
    byId('delivery-note').textContent = note;
    actions.hidden = !actions.childElementCount;
  }

  function showForm(focus) {
    summary.hidden = true;
    form.hidden = false;
    focus?.focus({ preventScroll: true });
  }

  function validateDetails() {
    const number = phone.value.trim();
    const digits = number.replace(/\D/g, '');
    const checks = [
      [service, service.value ? '' : 'Selecciona la categoría de servicio que necesitas.'],
      [job, job.value ? '' : 'Selecciona el tipo de trabajo.'],
      [work, work.value.trim().length >= 8 ? '' : 'Describe el problema con al menos 8 caracteres.'],
      [place, place.value.trim() ? '' : 'Indica tu ubicación, colonia o alcaldía.'],
      [availability, availability.value ? '' : 'Selecciona tu disponibilidad.'],
      [customer, customer.value.trim() ? '' : 'Escribe tu nombre para dirigir la solicitud.'],
      [phone, /^\+?[\d ().-]+$/.test(number) && digits.length >= 10 && digits.length <= 15
        ? '' : 'Escribe un teléfono válido de 10 a 15 dígitos, incluida la lada.'],
    ];

    let firstInvalid = null;
    for (const [input, message] of checks) {
      setFieldError(input, message);
      if (message && !firstInvalid) firstInvalid = input;
    }

    if (firstInvalid) {
      firstInvalid.focus();
      form.reportValidity();
      return false;
    }
    return form.reportValidity();
  }

  [service, job, work, place, availability, customer, phone].forEach(input => {
    const eventName = input.tagName === 'SELECT' ? 'change' : 'input';
    input.addEventListener(eventName, () => clearFieldError(input));
  });

  form.setAttribute('novalidate', '');
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!validateDetails()) return;
    const selected = getService();
    if (!selected) return;
    const detail = [
      ['Servicio', selected.name],
      ['Tipo de trabajo', job.value],
      ['Descripción', work.value.trim()],
      ['Ubicación', place.value.trim()],
      ['Disponibilidad', availability.value],
      ['Nombre', customer.value.trim()],
      ['Teléfono', phone.value.trim()],
    ];
    const files = Array.from(photos.files);
    if (files.length) detail.push(['Fotos seleccionadas', files.map(file => file.name).join(', ')]);

    const pricing = estimate(selected, job.value);
    const label = pricing.total === null ? 'Importe por confirmar' : 'Estimación preliminar';
    byId('estimate-label').textContent = label;
    byId('summary-details').replaceChildren(...detail.map(([key, value]) => {
      const div = document.createElement('div');
      div.append(make('dt', key), make('dd', value));
      return div;
    }));
    byId('estimate-lines').replaceChildren(...pricing.rows.map(row => {
      const tr = document.createElement('tr');
      tr.append(make('td', row.concept), make('td', row.quantity), make('td', asMoney(row.priceCents)), make('td', asMoney(row.amount)));
      return tr;
    }));
    byId('subtotal').textContent = asMoney(pricing.subtotal);
    byId('additional').textContent = asMoney(pricing.additional);
    byId('estimate-total').textContent = asMoney(pricing.total);
    byId('estimate-note').textContent = pricing.note;
    request = [
      'Solicitud de cotización · Cerrajería Milán',
      ...detail.map(([key, value]) => `${key}: ${value}`),
      '',
      label,
      ...pricing.rows.map(row => `${row.concept} — cantidad ${row.quantity}, unitario ${asMoney(row.priceCents)}, importe ${asMoney(row.amount)}`),
      `Subtotal: ${asMoney(pricing.subtotal)}`,
      `Costos adicionales: ${asMoney(pricing.additional)}`,
      `Total estimado: ${asMoney(pricing.total)}`,
      pricing.note,
      ...(files.length ? ['Las fotografías se adjuntan por separado.'] : []),
    ].join('\n');
    buildDelivery();
    byId('copy-status').textContent = '';
    byId('manual-copy').hidden = true;
    form.hidden = true;
    summary.hidden = false;
    byId('summary-title').focus({ preventScroll: true });
    summary.scrollIntoView({ block: 'start' });
  });

  byId('edit-request').addEventListener('click', () => {
    showForm(service);
    form.scrollIntoView({ block: 'start' });
  });

  byId('copy-request').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(request);
      byId('copy-status').textContent = 'Solicitud copiada al portapapeles.';
    } catch {
      const manual = byId('manual-copy');
      const field = manual.querySelector('textarea');
      field.value = request;
      manual.hidden = false;
      field.focus();
      field.select();
      byId('copy-status').textContent = 'Copia el texto seleccionado.';
    }
  });

  byId('download-request').addEventListener('click', () => {
    const href = URL.createObjectURL(new Blob([request], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = href;
    anchor.download = 'solicitud-cerrajeria-milan.txt';
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
    byId('copy-status').textContent = 'Se generó el archivo con el resumen de tu solicitud.';
  });

  const channelDialog = byId('channel-dialog');
  const channelQuote = byId('channel-quote');
  const channelLabels = {
    phone: ['Teléfono por confirmar', 'Todavía estamos confirmando el número de atención. Puedes preparar el resumen de tu solicitud.'],
    whatsapp: ['WhatsApp por confirmar', 'El número de WhatsApp está pendiente de validación. Puedes preparar el resumen de tu solicitud.'],
    email: ['Correo por confirmar', 'El correo de contacto está pendiente de validación. Puedes preparar el resumen de tu solicitud.'],
    facebook: ['Facebook por confirmar', 'El perfil oficial de Facebook está pendiente de validación.'],
    instagram: ['Instagram por confirmar', 'El perfil oficial de Instagram está pendiente de validación.'],
    privacy: [config.privacyTitle ?? 'Aviso de privacidad pendiente', 'Los datos ingresados en el cotizador se usan en este navegador para preparar el resumen. Puedes guardar una copia en tu equipo y decidir con quién compartirla.'],
  };

  document.querySelectorAll('[data-channel]').forEach(button => button.addEventListener('click', () => {
    const [title, message] = channelLabels[button.dataset.channel];
    byId('channel-title').textContent = title;
    byId('channel-message').textContent = message;
    channelQuote.hidden = button.dataset.channel === 'privacy';
    channelDialog.showModal();
    byId('channel-title').focus();
  }));
  channelQuote?.addEventListener('click', () => channelDialog.close());

  const gallery = byId('gallery-dialog');
  const media = byId('gallery-media');
  let currentImage = 0;

  function showMedia(index) {
    currentImage = (index + config.gallery.length) % config.gallery.length;
    const item = config.gallery[currentImage];
    byId('gallery-title').textContent = item.label;
    byId('gallery-position').textContent = `${currentImage + 1} de ${config.gallery.length}`;
    const visual = document.createElement(item.type === 'video' ? 'video' : 'img');
    if (item.type === 'video') {
      visual.controls = true;
      visual.preload = 'metadata';
      visual.playsInline = true;
      if (item.poster) visual.poster = `/cerrajeria-milan/assets/${encodeURIComponent(item.poster)}-640.webp`;
      visual.src = `/cerrajeria-milan/assets/${encodeURIComponent(item.file)}`;
      if (item.captions) {
        const track = document.createElement('track');
        track.kind = 'captions';
        track.label = 'Español';
        track.srclang = 'es';
        track.src = `/cerrajeria-milan/assets/${encodeURIComponent(item.captions)}`;
        visual.append(track);
      }
    } else {
      visual.src = `/cerrajeria-milan/assets/${encodeURIComponent(item.file)}-${item.file === 'cerradura' ? '1440' : '640'}.webp`;
      visual.alt = item.alt;
    }
    visual.addEventListener('error', () => {
      if (media.contains(visual)) media.replaceChildren(make('p', 'El archivo no se pudo cargar.'));
    });
    media.replaceChildren(visual);
  }

  document.querySelectorAll('[data-gallery]').forEach(button => button.addEventListener('click', () => {
    showMedia(Number(button.dataset.gallery));
    gallery.showModal();
    byId('gallery-title').focus();
  }));
  byId('gallery-prev')?.addEventListener('click', () => showMedia(currentImage - 1));
  byId('gallery-next')?.addEventListener('click', () => showMedia(currentImage + 1));
  gallery?.addEventListener('keydown', event => {
    if (event.target instanceof HTMLVideoElement) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showMedia(currentImage + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  gallery?.addEventListener('close', () => media.replaceChildren());

  [channelDialog, gallery].forEach(dialog => {
    dialog?.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
  });

  /* === Interactive Coverage Map ↔ Alcaldía List Sync === */
  const alcaldiaNodes = document.querySelectorAll('[data-alcaldia]');
  if (alcaldiaNodes.length) {
    const highlightAlcaldia = name => {
      document.querySelectorAll('[data-alcaldia], [data-alcaldia-label]').forEach(el => {
        const target = el.dataset.alcaldia ?? el.dataset.alcaldiaLabel;
        if (name && target === name) el.setAttribute('data-active', 'true');
        else el.removeAttribute('data-active');
      });
    };

    alcaldiaNodes.forEach(node => {
      const name = node.dataset.alcaldia;
      node.addEventListener('mouseenter', () => highlightAlcaldia(name));
      node.addEventListener('mouseleave', () => highlightAlcaldia(''));
      node.addEventListener('focus', () => highlightAlcaldia(name));
      node.addEventListener('blur', () => highlightAlcaldia(''));
    });
  }

  /* === Smooth Accessible FAQ Accordion Animation === */
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('.question-list details').forEach(details => {
    const summaryEl = details.querySelector('summary');
    const panel = details.querySelector('.faq-answer');
    if (!summaryEl || !panel) return;
    let animation = null;

    summaryEl.addEventListener('click', event => {
      if (reduceMotion.matches) return;
      event.preventDefault();
      if (animation) animation.cancel();
      const startHeight = details.offsetHeight;
      if (details.open) {
        const endHeight = summaryEl.offsetHeight + 2;
        details.style.overflow = 'hidden';
        animation = details.animate(
          [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
          { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
        animation.onfinish = () => {
          details.open = false;
          details.style.height = '';
          details.style.overflow = '';
          animation = null;
        };
      } else {
        details.open = true;
        const endHeight = details.offsetHeight;
        details.style.overflow = 'hidden';
        animation = details.animate(
          [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
          { duration: 240, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
        animation.onfinish = () => {
          details.style.height = '';
          details.style.overflow = '';
          animation = null;
        };
      }
    });
  });

  updateJobs();
  form.hidden = false;
}
