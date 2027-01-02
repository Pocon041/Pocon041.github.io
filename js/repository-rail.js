(() => {
  const gallery = document.querySelector('[data-repository-gallery]');
  if (!gallery) return;

  const track = gallery.querySelector('[data-project-track]');
  const row = track.querySelector('[data-repository-row]');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let repeat;
  let frame = 0;
  let lastTime = 0;
  let remainder = 0;
  let visible = false;
  let hovered = false;
  let pointerDown = false;
  let drag;
  let suppressClick = false;
  let resumeTimer;
  let resumeAt = 0;

  const cycle = () => repeat ? repeat.offsetLeft - row.offsetLeft : 0;
  const keyboardFocus = () => track.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
  const canPlay = () => repeat && visible && !motion.matches && !document.hidden
    && !hovered && !pointerDown && !keyboardFocus()
    && performance.now() >= resumeAt;

  function animate(now) {
    frame = 0;
    if (!canPlay()) return;
    // Keep fractional travel across frames because scrollLeft rounds to pixels.
    if (lastTime) remainder += Math.min(now - lastTime, 40) * .033;
    const distance = Math.floor(remainder);
    if (distance) {
      track.scrollLeft += distance;
      remainder -= distance;
    }
    const length = cycle();
    if (length && track.scrollLeft >= length) track.scrollLeft -= length;
    lastTime = now;
    frame = requestAnimationFrame(animate);
  }

  function syncPlayback() {
    if (canPlay()) {
      if (!frame) {
        lastTime = 0;
        frame = requestAnimationFrame(animate);
      }
    } else if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function holdFor(ms) {
    clearTimeout(resumeTimer);
    resumeAt = performance.now() + ms;
    resumeTimer = setTimeout(syncPlayback, ms + 10);
    syncPlayback();
  }

  function syncRepeat() {
    const needsRepeat = !motion.matches && row.scrollWidth > track.clientWidth + 1;
    if (!needsRepeat) {
      repeat?.remove();
      repeat = undefined;
    } else if (!repeat) {
      repeat = row.cloneNode(true);
      repeat.removeAttribute('data-repository-row');
      repeat.setAttribute('aria-hidden', 'true');
      repeat.querySelectorAll('a').forEach(link => { link.tabIndex = -1; });
      track.append(repeat);
    }
    syncPlayback();
  }

  track.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = true;
    syncPlayback();
  });
  track.addEventListener('pointerleave', () => {
    hovered = false;
    syncPlayback();
  });
  track.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointerDown = true;
    suppressClick = false;
    if (event.pointerType === 'mouse') {
      const length = cycle();
      if (length && track.scrollLeft < 1) track.scrollLeft += length;
      drag = { id: event.pointerId, start: event.clientX, left: track.scrollLeft };
    }
    syncPlayback();
  });
  track.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const distance = event.clientX - drag.start;
    if (!suppressClick && Math.abs(distance) < 5) return;
    if (!suppressClick) {
      suppressClick = true;
      track.setPointerCapture(event.pointerId);
      track.classList.add('is-dragging');
    }
    const length = cycle();
    const position = drag.left - distance;
    track.scrollLeft = length ? ((position % length) + length) % length : position;
  });
  const finishPointer = event => {
    if (!event.isPrimary || !pointerDown) return;
    pointerDown = false;
    drag = undefined;
    track.classList.remove('is-dragging');
    if (event.pointerType === 'mouse') syncPlayback();
    else holdFor(1600);
  };
  window.addEventListener('pointerup', finishPointer);
  window.addEventListener('pointercancel', finishPointer);
  track.addEventListener('click', event => {
    if (!suppressClick || event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClick = false;
  }, true);
  track.addEventListener('dragstart', event => event.preventDefault());
  track.addEventListener('wheel', event => {
    if (event.deltaX) holdFor(1600);
  }, { passive: true });
  track.addEventListener('focusin', syncPlayback);
  track.addEventListener('focusout', () => setTimeout(syncPlayback, 0));
  track.addEventListener('keydown', event => {
    if (event.target !== track || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = (row.firstElementChild?.offsetWidth || 260) + 14;
    track.scrollBy({ left: step * (event.key === 'ArrowRight' ? 1 : -1), behavior: motion.matches ? 'instant' : 'smooth' });
  });

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(track);
  new ResizeObserver(syncRepeat).observe(track);
  motion.addEventListener('change', syncRepeat);
  document.addEventListener('visibilitychange', syncPlayback);

  const username = encodeURIComponent(gallery.dataset.repositoryGallery);
  let pending;

  function refresh() {
    if (!pending || hovered || pointerDown || keyboardFocus()) return;
    const incoming = pending.map(repo => `${repo.name}/${(repo.pushed_at || '').slice(0, 10)}`);
    const existing = Array.from(row.children, card => `${card.querySelector('h3 a').textContent}/${card.dataset.updated || ''}`);
    if (incoming.join('\n') === existing.join('\n')) {
      pending = undefined;
      return;
    }
    const cards = pending.map(repo => {
      const card = document.createElement('article');
      const title = document.createElement('h3');
      const link = document.createElement('a');
      const description = document.createElement('p');
      const meta = document.createElement('div');
      const language = document.createElement('span');
      card.className = 'repo-item';
      link.href = `https://github.com/${username}/${encodeURIComponent(repo.name)}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = repo.name;
      card.dataset.updated = (repo.pushed_at || '').slice(0, 10);
      if (repo.description) description.textContent = repo.description;
      else if (card.dataset.updated) {
        const updated = document.createElement('time');
        updated.dateTime = card.dataset.updated;
        updated.textContent = card.dataset.updated;
        description.className = 'repo-date';
        description.append('Updated ', updated);
      }
      meta.className = 'repo-meta';
      language.textContent = repo.language || 'Repository';
      title.append(link);
      meta.append(language);
      if (repo.stargazers_count) {
        const stars = document.createElement('span');
        stars.textContent = `\u2605 ${repo.stargazers_count}`;
        stars.setAttribute('aria-label', `${repo.stargazers_count} stars`);
        meta.append(stars);
      }
      card.append(title, description, meta);
      return card;
    });
    const counter = document.querySelector('[data-github-repo-count]');
    if (counter) counter.textContent = String(cards.length);
    const oldLength = cycle();
    const oldPosition = oldLength ? track.scrollLeft % oldLength : track.scrollLeft;
    const firstOffset = row.firstElementChild?.offsetLeft || 0;
    const inView = [...row.children].find(card => card.offsetLeft - firstOffset + card.offsetWidth > oldPosition);
    const anchor = inView?.querySelector('a').textContent;
    const inset = inView ? oldPosition - inView.offsetLeft + firstOffset : 0;
    repeat?.remove();
    repeat = undefined;
    row.replaceChildren(...cards);
    syncRepeat();
    const replacement = cards.find(card => card.querySelector('a').textContent === anchor);
    track.scrollLeft = replacement ? replacement.offsetLeft - cards[0].offsetLeft + inset : oldPosition;
    pending = undefined;
  }

  track.addEventListener('pointerleave', refresh);
  track.addEventListener('focusout', () => setTimeout(refresh, 0));
  async function fetchRepositories() {
    const repos = [];
    for (let page = 1; ; page++) {
      const response = await fetch(`https://api.github.com/users/${username}/repos?type=owner&sort=updated&per_page=100&page=${page}`);
      if (!response.ok) return;
      const batch = await response.json();
      if (!Array.isArray(batch)) return;
      repos.push(...batch);
      if (batch.length < 100) break;
    }
    pending = repos;
    refresh();
  }
  fetchRepositories().catch(() => {});
})();
