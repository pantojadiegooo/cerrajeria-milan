const section = document.querySelector('[data-review-feed]');
const googleHosts = /(^|\.)(google\.com|googleusercontent\.com|goo\.gl|g\.page)$/i;

function googleLink(value) {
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

function reviewCard(review, index, count) {
  const { name, profile, avatar, rating, text, date, url } = review;
  const card = element('article', '', 'review-slide');
  card.setAttribute('aria-roledescription', 'reseña');
  card.setAttribute('aria-label', `${index + 1} de ${count}`);

  const author = element('div', '', 'review-author');
  if (avatar) {
    const photo = element('img');
    photo.src = avatar;
    photo.alt = '';
    photo.width = 44;
    photo.height = 44;
    photo.loading = 'lazy';
    photo.referrerPolicy = 'no-referrer';
    author.append(photo);
  }
  const identity = element('div');
  identity.append(profile ? external(name, profile, 'review-name') : element('strong', name));
  if (date) identity.append(element('p', date, 'review-date'));
  author.append(identity);

  const stars = element('p', '', 'review-stars');
  const glyphs = element('span', '★'.repeat(rating) + '☆'.repeat(5 - rating));
  glyphs.setAttribute('aria-hidden', 'true');
  stars.append(glyphs, element('span', `${rating} de 5 estrellas`, 'sr-only'));
  const quote = element('blockquote', text, 'review-text');
  card.append(author, stars, quote, external('Ver reseña en Google Maps', url, 'text-link'));
  return card;
}

function useCarousel(reviews) {
  const carousel = section.querySelector('.reviews-carousel');
  const track = carousel.querySelector('.reviews-track');
  const controls = carousel.querySelector('.reviews-controls');
  const position = carousel.querySelector('.reviews-position');
  const announcement = carousel.querySelector('.reviews-announcement');
  const toggle = carousel.querySelector('[data-review-toggle]');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let automatic = !reduceMotion.matches;
  let onscreen = false;
  let timeout;
  let scrollEnd;
  const slides = reviews.map((review, i) => reviewCard(review, i, reviews.length));
  track.replaceChildren(...slides);
  carousel.hidden = false;
  section.querySelector('.reviews-fallback').hidden = true;
  if (reviews.length === 1) return;
  controls.hidden = false;

  function updatePosition() {
    position.textContent = `${index + 1} de ${reviews.length}`;
  }

  function updateToggle() {
    toggle.textContent = automatic ? 'Pausar' : 'Reanudar';
    toggle.setAttribute('aria-label', automatic ? 'Pausar desplazamiento automático' : 'Reanudar desplazamiento automático');
  }

  function schedule() {
    clearTimeout(timeout);
    if (!automatic || !onscreen || document.hidden || carousel.matches(':hover, :focus-within')) return;
    timeout = setTimeout(() => show(index + 1), 6500);
  }

  function show(next, manual = false) {
    index = (next + reviews.length) % reviews.length;
    track.scrollTo({ left: slides[index].offsetLeft - slides[0].offsetLeft, behavior: reduceMotion.matches ? 'instant' : 'smooth' });
    updatePosition();
    if (manual) announcement.textContent = `Reseña ${index + 1} de ${reviews.length}`;
    schedule();
  }

  carousel.querySelector('[data-review-prev]').addEventListener('click', () => show(index - 1, true));
  carousel.querySelector('[data-review-next]').addEventListener('click', () => show(index + 1, true));
  toggle.addEventListener('click', () => {
    automatic = !automatic;
    updateToggle();
    schedule();
  });
  track.addEventListener('scroll', () => {
    clearTimeout(scrollEnd);
    scrollEnd = setTimeout(() => {
      index = slides.reduce((closest, slide, i) => {
        const origin = slides[0].offsetLeft + track.scrollLeft;
        return Math.abs(slide.offsetLeft - origin) < Math.abs(slides[closest].offsetLeft - origin) ? i : closest;
      }, index);
      updatePosition();
      schedule();
    }, 150);
  }, { passive: true });
  for (const event of ['mouseenter', 'mouseleave', 'focusin', 'focusout']) {
    carousel.addEventListener(event, () => queueMicrotask(schedule));
  }
  document.addEventListener('visibilitychange', schedule);
  reduceMotion.addEventListener('change', () => {
    automatic = !reduceMotion.matches;
    updateToggle();
    schedule();
  });
  new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    schedule();
  }).observe(track);
  updatePosition();
  updateToggle();
}

async function loadReviews() {
  try {
    const endpoint = new URL(section.dataset.reviewFeed, location.origin);
    if (endpoint.origin !== location.origin) return;
    const result = await fetch(endpoint, { cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!result.ok) return;
    const data = await result.json();
    if (!Array.isArray(data.reviews)) return;
    const reviews = data.reviews.slice(0, 5).flatMap(review => {
      const name = review?.authorAttribution?.displayName;
      const rating = review?.rating;
      const text = review?.originalText?.text ?? review?.text?.text;
      const url = googleLink(review?.googleMapsUri);
      if (typeof name !== 'string' || typeof text !== 'string' || !text.trim() || !url
        || !Number.isInteger(rating) || rating < 1 || rating > 5) return [];
      return [{
        name,
        rating,
        text,
        url,
        profile: googleLink(review.authorAttribution.uri),
        avatar: googleLink(review.authorAttribution.photoUri),
        date: typeof review.relativePublishTimeDescription === 'string' ? review.relativePublishTimeDescription : '',
      }];
    });
    if (reviews.length) useCarousel(reviews);
  } catch {
    // Keep the official Maps links available if the feed is unavailable.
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
