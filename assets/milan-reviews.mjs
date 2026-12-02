/**
 * Pasarela de reseñas reales de Google para Cerrajería Milán.
 *
 * Arquitectura y requisitos de seguridad (GitHub Pages es alojamiento estático):
 * - Nunca almacena claves de API, OAuth client secrets ni refresh tokens en el cliente.
 * - Consume un endpoint HTTPS seguro (proxy backend / función serverless) configurado
 *   en el atributo `data-review-feed` de `#resenas`.
 * - Soporta dos fuentes oficiales verificables:
 *   1) Google Business Profile API v4 (`accounts.locations.reviews.list` con paginación
 *      `pageSize`/`pageToken` y OAuth 2.0 autorizado por el propietario): devuelve el
 *      conjunto completo de reseñas verificadas (`source: "business-profile"`).
 *   2) Google Places API Place Details (`source: "places"`): devuelve un máximo de 5
 *      reseñas destacadas y se atribuye explícitamente como muestra limitada.
 * - Si no existe un feed autorizado conectado, no genera ni simula reseñas; conserva el
 *   estado informativo con acceso directo a la ficha oficial en Google Maps.
 */

const section = document.querySelector('[data-review-feed]');
const googleHosts = /(^|\.)(google\.com|googleusercontent\.com|goo\.gl|g\.page)$/i;
const starMap = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
const dateFormatter = new Intl.DateTimeFormat('es-MX', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

function googleLink(value) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && googleHosts.test(url.hostname) ? url.href : '';
  } catch {
    return '';
  }
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function external(label, href, className) {
  const anchor = element('a', label, className);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function createGoogleMark() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'review-g-mini');
  const paths = [
    ['#4285F4', 'M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z'],
    ['#34A853', 'M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.09A12 12 0 0 0 12 24Z'],
    ['#FBBC05', 'M5.29 14.3A7.2 7.2 0 0 1 4.91 12c0-.8.14-1.58.38-2.3V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.09Z'],
    ['#EA4335', 'M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.09c.94-2.84 3.59-4.95 6.71-4.95Z'],
  ];
  for (const [fill, d] of paths) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', fill);
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

function parseRating(value) {
  if (typeof value === 'string' && value in starMap) return starMap[value];
  if (Number.isInteger(value) && value >= 1 && value <= 5) return value;
  return 0;
}

function formatDate(review) {
  if (typeof review?.relativePublishTimeDescription === 'string' && review.relativePublishTimeDescription.trim()) {
    return review.relativePublishTimeDescription.trim();
  }
  if (typeof review?.publishDate === 'string' && review.publishDate.trim()) {
    return review.publishDate.trim();
  }
  const iso = review?.publishTime ?? review?.updateTime ?? review?.createTime;
  if (typeof iso === 'string') {
    const parsed = new Date(iso);
    if (!Number.isNaN(parsed.getTime())) return dateFormatter.format(parsed);
  }
  return '';
}

function normalizeReview(review, fallbackPlaceUrl) {
  const name = review?.authorAttribution?.displayName
    ?? review?.reviewer?.displayName
    ?? review?.authorName;
  const rating = parseRating(review?.rating ?? review?.starRating);
  const text = review?.originalText?.text
    ?? review?.text?.text
    ?? review?.comment
    ?? (typeof review?.text === 'string' ? review.text : '');
  const url = googleLink(review?.googleMapsUri ?? review?.reviewUrl) || fallbackPlaceUrl;
  const profile = googleLink(review?.authorAttribution?.uri ?? review?.authorUrl);
  const avatar = googleLink(
    review?.authorAttribution?.photoUri
    ?? review?.reviewer?.profilePhotoUrl
    ?? review?.authorPhotoUrl,
  );
  const date = formatDate(review);

  if (typeof name !== 'string' || !name.trim() || typeof text !== 'string' || !text.trim() || !url || !rating) {
    return null;
  }

  return {
    name: name.trim(),
    rating,
    text: text.trim(),
    url,
    profile,
    avatar,
    date,
  };
}

function getInitials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('') || 'C';
}

function reviewCard(review, index, count) {
  const { name, profile, avatar, rating, text, date, url } = review;
  const card = element('article', '', 'review-slide');
  card.setAttribute('aria-roledescription', 'reseña');
  card.setAttribute('aria-label', `Reseña ${index + 1} de ${count}`);

  const top = element('div', '', 'review-slide-top');
  const author = element('div', '', 'review-author');

  if (avatar) {
    const photo = element('img');
    photo.src = avatar;
    photo.alt = '';
    photo.width = 42;
    photo.height = 42;
    photo.loading = 'lazy';
    photo.referrerPolicy = 'no-referrer';
    author.append(photo);
  } else {
    const badge = element('span', getInitials(name), 'review-avatar-fallback');
    badge.setAttribute('aria-hidden', 'true');
    author.append(badge);
  }

  const identity = element('div', '', 'review-identity');
  identity.append(profile ? external(name, profile, 'review-name') : element('strong', name, 'review-name'));
  if (date) identity.append(element('p', date, 'review-date'));
  author.append(identity);
  top.append(author, createGoogleMark());

  const stars = element('p', '', 'review-stars');
  const glyphs = element('span', '★'.repeat(rating) + '☆'.repeat(5 - rating));
  glyphs.setAttribute('aria-hidden', 'true');
  stars.append(glyphs, element('span', `${rating} de 5 estrellas`, 'sr-only'));

  const quote = element('blockquote', text, 'review-text');

  const footer = element('div', '', 'review-footer');
  footer.append(external('Ver reseña en Google', url, 'text-link review-original-link'));

  card.append(top, stars, quote, footer);
  return card;
}

function updateSummary(averageRating, totalReviewCount) {
  const summaryBox = section.querySelector('[data-reviews-summary]');
  const defaultMeta = section.querySelector('[data-reviews-default-meta]');
  if (!summaryBox) return;
  const hasRating = typeof averageRating === 'number' && Number.isFinite(averageRating) && averageRating >= 1 && averageRating <= 5;
  const hasCount = Number.isInteger(totalReviewCount) && totalReviewCount > 0;
  if (!hasRating && !hasCount) return;

  const scoreEl = summaryBox.querySelector('[data-reviews-score]');
  const starsEl = summaryBox.querySelector('[data-reviews-stars]');
  const countEl = summaryBox.querySelector('[data-reviews-count]');

  if (hasRating && scoreEl && starsEl) {
    const formatted = averageRating.toFixed(1);
    const rounded = Math.round(averageRating);
    scoreEl.textContent = formatted;
    starsEl.textContent = '★'.repeat(rounded) + '☆'.repeat(5 - rounded);
    starsEl.setAttribute('aria-label', `Calificación promedio de ${formatted} sobre 5 estrellas`);
  }
  if (hasCount && countEl) {
    const label = totalReviewCount === 1 ? '1 reseña en Google' : `${totalReviewCount} reseñas en Google`;
    countEl.textContent = label;
  }

  summaryBox.hidden = false;
  if (defaultMeta) defaultMeta.hidden = true;
}

function updateAttribution(source, totalReviewCount, loadedCount) {
  const detail = section.querySelector('[data-reviews-attribution-detail]');
  if (!detail) return;
  if (source === 'business-profile') {
    detail.textContent = Number.isInteger(totalReviewCount) && totalReviewCount > loadedCount
      ? `Reseñas verificadas del Perfil de Empresa de Google (${loadedCount} con comentario publicadas).`
      : 'Reseñas verificadas del Perfil de Empresa de Google.';
  } else {
    detail.textContent = 'Muestra de reseñas destacadas obtenidas vía Google Places API (máximo 5).';
  }
}

function useCarousel(reviews) {
  const carousel = section.querySelector('.reviews-carousel');
  const track = carousel?.querySelector('.reviews-track');
  const controls = carousel?.querySelector('.reviews-controls');
  const position = carousel?.querySelector('.reviews-position');
  const announcement = carousel?.querySelector('.reviews-announcement');
  const toggle = carousel?.querySelector('[data-review-toggle]');
  const dotsWrap = carousel?.querySelector('[data-review-dots]');
  const fallback = section.querySelector('.reviews-fallback');
  const belowActions = section.querySelector('[data-reviews-below-actions]');

  if (!carousel || !track) return;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let automatic = !reduceMotion.matches;
  let onscreen = false;
  let timeout;
  let scrollEnd;

  const slides = reviews.map((review, i) => reviewCard(review, i, reviews.length));
  track.replaceChildren(...slides);
  carousel.hidden = false;
  if (fallback) fallback.hidden = true;
  if (belowActions) belowActions.hidden = false;

  if (reviews.length <= 1) return;
  if (controls) controls.hidden = false;

  const dotButtons = [];
  if (dotsWrap) {
    dotsWrap.replaceChildren();
    reviews.forEach((_, i) => {
      const dot = element('button', '', 'reviews-dot');
      dot.type = 'button';
      dot.setAttribute('aria-label', `Ir a la reseña ${i + 1} de ${reviews.length}`);
      dot.addEventListener('click', () => show(i, true));
      dotsWrap.append(dot);
      dotButtons.push(dot);
    });
  }

  function visibleCount() {
    if (!slides[0]) return 1;
    const width = slides[0].getBoundingClientRect().width;
    if (!width) return 1;
    return Math.max(1, Math.round(track.clientWidth / width));
  }

  function maxIndex() {
    return Math.max(0, reviews.length - visibleCount());
  }

  function updatePosition() {
    const current = Math.min(index, maxIndex());
    if (position) position.textContent = `${current + 1} de ${reviews.length}`;
    dotButtons.forEach((dot, i) => {
      if (i === current) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
  }

  function updateToggle() {
    if (!toggle) return;
    const textNode = toggle.querySelector('[data-toggle-label]');
    if (textNode) textNode.textContent = automatic ? 'Pausar' : 'Reanudar';
    else toggle.textContent = automatic ? 'Pausar' : 'Reanudar';
    toggle.setAttribute('aria-pressed', String(!automatic));
    toggle.setAttribute('aria-label', automatic ? 'Pausar desplazamiento automático de reseñas' : 'Reanudar desplazamiento automático de reseñas');
  }

  function schedule() {
    clearTimeout(timeout);
    if (!automatic || !onscreen || document.hidden || carousel.matches(':hover, :focus-within')) return;
    timeout = setTimeout(() => {
      const limit = maxIndex();
      show(index >= limit ? 0 : index + 1);
    }, 6500);
  }

  function show(next, manual = false) {
    const limit = maxIndex();
    if (next < 0) index = limit;
    else if (next > limit) index = 0;
    else index = next;

    track.scrollTo({
      left: slides[index].offsetLeft - slides[0].offsetLeft,
      behavior: reduceMotion.matches ? 'instant' : 'smooth',
    });
    updatePosition();
    if (manual && announcement) announcement.textContent = `Mostrando reseña ${index + 1} de ${reviews.length}`;
    schedule();
  }

  carousel.querySelector('[data-review-prev]')?.addEventListener('click', () => show(index - 1, true));
  carousel.querySelector('[data-review-next]')?.addEventListener('click', () => show(index + 1, true));
  toggle?.addEventListener('click', () => {
    automatic = !automatic;
    updateToggle();
    schedule();
  });

  track.addEventListener('keydown', event => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      show(index + 1, true);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      show(index - 1, true);
    }
  });

  track.addEventListener('scroll', () => {
    clearTimeout(scrollEnd);
    scrollEnd = setTimeout(() => {
      const origin = slides[0].offsetLeft + track.scrollLeft;
      index = slides.reduce((closest, slide, i) => (
        Math.abs(slide.offsetLeft - origin) < Math.abs(slides[closest].offsetLeft - origin) ? i : closest
      ), index);
      updatePosition();
      schedule();
    }, 150);
  }, { passive: true });

  for (const eventName of ['mouseenter', 'mouseleave', 'focusin', 'focusout']) {
    carousel.addEventListener(eventName, () => queueMicrotask(schedule));
  }
  document.addEventListener('visibilitychange', schedule);
  reduceMotion.addEventListener('change', () => {
    automatic = !reduceMotion.matches;
    updateToggle();
    schedule();
  });
  window.addEventListener('resize', () => updatePosition(), { passive: true });

  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    schedule();
  }).observe(track);

  updatePosition();
  updateToggle();
}

function resolveFeedUrl(rawFeed, allowCrossOrigin) {
  try {
    const endpoint = new URL(rawFeed, location.origin);
    if (endpoint.protocol !== 'https:' && endpoint.origin !== location.origin) return null;
    if (endpoint.origin !== location.origin && !allowCrossOrigin) return null;
    return endpoint;
  } catch {
    return null;
  }
}

async function loadReviews() {
  try {
    const rawFeed = section.dataset.reviewFeed?.trim();
    if (!rawFeed) return;
    const allowCrossOrigin = section.dataset.reviewAllowCrossOrigin === 'true';
    const endpoint = resolveFeedUrl(rawFeed, allowCrossOrigin);
    if (!endpoint) return;

    const result = await fetch(endpoint, { cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!result.ok) return;

    const data = await result.json();
    if (!Array.isArray(data?.reviews)) return;

    const source = data.source === 'business-profile' ? 'business-profile' : 'places';
    const fallbackPlaceUrl = googleLink(data.googleMapsUri) || 'https://g.page/r/CfH3uaoJtOLWEBE/';
    const rawList = source === 'business-profile' ? data.reviews : data.reviews.slice(0, 5);
    const reviews = rawList.map(item => normalizeReview(item, fallbackPlaceUrl)).filter(Boolean);

    const avg = typeof data.averageRating === 'number' ? data.averageRating : data.rating;
    const total = Number.isInteger(data.totalReviewCount) ? data.totalReviewCount : data.userRatingCount;

    if (reviews.length) {
      updateSummary(avg, total);
      updateAttribution(source, total, reviews.length);
      useCarousel(reviews);
    }
  } catch {
    // Mantiene visible el acceso oficial a Google Maps si el feed no está disponible.
  }
}

if (section?.dataset.reviewFeed) {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    loadReviews();
  });
  observer.observe(section);
}
