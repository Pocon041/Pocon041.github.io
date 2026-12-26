(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const topbar = document.querySelector('[data-site-topbar]');
  const horizon = document.querySelector('[data-horizon]');
  const horizonStage = horizon?.querySelector('[data-horizon-stage]');
  const yearIndex = document.querySelector('[data-year-index]');
  const yearList = document.querySelector('[data-year-list]');
  const article = document.querySelector('.post-shell .post-body');
  const mobileToc = document.querySelector('[data-mobile-toc]');
  const desktopToc = document.querySelector('.post-shell .post-toc');
  const chapters = Array.from(document.querySelectorAll('[data-year-chapter]'));
  const yearLinks = yearIndex ? Array.from(yearIndex.querySelectorAll('a')) : [];
  let activeYear = null;
  let activeHeading = null;

  for (const menu of [topbar?.querySelector('details'), mobileToc].filter(Boolean)) {
    const summary = menu.querySelector('summary');
    let hoverOpened = false;
    let closeTimer;
    const close = () => {
      clearTimeout(closeTimer);
      hoverOpened = false;
      menu.open = false;
    };

    if (menu !== mobileToc) {
      menu.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        clearTimeout(closeTimer);
        if (!menu.open) {
          hoverOpened = true;
          menu.open = true;
        }
      });
      menu.addEventListener('pointerleave', () => {
        if (hoverOpened) closeTimer = setTimeout(() => {
          if (!menu.contains(document.activeElement) || document.activeElement === summary) close();
        }, 150);
      });
      summary.addEventListener('click', event => {
        if (!hoverOpened) return;
        event.preventDefault();
        hoverOpened = false;
        clearTimeout(closeTimer);
      });
    }
    menu.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.open) {
        close();
        summary.focus();
      }
    });
    menu.addEventListener('click', event => {
      if (event.target.closest('a')) close();
    });
    menu.addEventListener('focusout', event => {
      if (!menu.contains(event.relatedTarget) && !menu.matches(':hover')) close();
    });
    document.addEventListener('click', event => {
      if (!menu.contains(event.target)) close();
    });
  }

  const reveal = new IntersectionObserver(entries => {
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      reveal.unobserve(target);
      if (!motion.matches && target.getBoundingClientRect().top > innerHeight * .35) {
        target.animate([{ opacity: .4, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], {
          duration: 440,
          easing: 'ease-out'
        });
      }
    }
  }, { threshold: .08 });
  document.querySelectorAll('.academic-main > .academic-section, .blog-chapter-title, .utility-timeline [data-year-chapter], .utility-timeline article').forEach(section => reveal.observe(section));

  const fraction = (value, total) => Math.max(0, Math.min(1, value / Math.max(1, total)));
  const ease = value => value * value * (3 - 2 * value);
  const scrollEntries = Array.from(document.querySelectorAll('[data-scroll-entry]'));
  const tocLinks = [...(desktopToc?.querySelectorAll('a.nav-link') || []), ...(mobileToc?.querySelectorAll('a.nav-link') || [])];
  const tocItems = new Map();
  for (const link of tocLinks) {
    let id = link.hash.slice(1);
    try { id = decodeURIComponent(id); } catch { continue; }
    const heading = document.getElementById(id);
    if (!heading || !article?.contains(heading)) continue;
    if (!tocItems.has(heading)) tocItems.set(heading, []);
    tocItems.get(heading).push(link);
  }

  function updateToc(edge) {
    let current = null;
    for (const heading of tocItems.keys()) {
      if (heading.getBoundingClientRect().top > edge) break;
      current = heading;
    }
    if (current === activeHeading) return;
    desktopToc?.querySelectorAll('li.active').forEach(item => item.classList.remove('active', 'active-current'));
    tocItems.get(activeHeading)?.forEach(link => link.removeAttribute('aria-current'));
    for (const link of tocItems.get(current) || []) {
      link.setAttribute('aria-current', 'location');
      if (!desktopToc?.contains(link)) continue;
      link.closest('li')?.classList.add('active-current');
      let item = link.closest('li');
      while (item && desktopToc.contains(item)) {
        item.classList.add('active');
        item = item.parentElement.closest('li');
      }
      const box = link.getBoundingClientRect();
      const panel = desktopToc.getBoundingClientRect();
      if (box.top < panel.top) desktopToc.scrollTop += box.top - panel.top - 6;
      else if (box.bottom > panel.bottom) desktopToc.scrollTop += box.bottom - panel.bottom + 6;
    }
    activeHeading = current;
  }

  const runwayProgress = (runway, stage, top) => {
    const bounds = runway.getBoundingClientRect();
    return fraction(top - bounds.top, bounds.height - stage.offsetHeight);
  };

  const syncMotion = () => {
    horizon?.classList.toggle('is-scroll-ready', !motion.matches);
  };
  syncMotion();

  const updateScroll = () => {
    const barBottom = topbar ? Math.max(0, topbar.getBoundingClientRect().bottom) : 0;
    if (horizonStage) {
      const progress = motion.matches ? 0 : runwayProgress(horizon, horizonStage, barBottom);
      const push = ease(fraction(progress, .73));
      const turn = ease(fraction(progress - .55, .45));
      horizonStage.classList.toggle('has-cleared-title', progress >= .62);
      horizonStage.style.setProperty('--horizon-progress', progress);
      horizonStage.style.setProperty('--camera-push', push);
      horizonStage.style.setProperty('--camera-turn', turn);
      horizonStage.style.setProperty('--title-exit', ease(fraction(progress - .08, .54)));
    }
    for (const entry of scrollEntries) {
      const top = entry.getBoundingClientRect().top;
      const amount = motion.matches ? 1 : ease(fraction(innerHeight - top, Math.min(240, innerHeight * .34)));
      entry.style.setProperty('--note-reveal', amount);
    }
    if (yearIndex && yearList && chapters.length) {
      const edge = Math.max(barBottom, yearIndex.getBoundingClientRect().bottom) + 24;
      const bounds = yearList.getBoundingClientRect();
      const atPageEnd = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const current = atPageEnd ? chapters.at(-1) : chapters.reduce((last, chapter) => (
        chapter.getBoundingClientRect().top <= edge ? chapter : last
      ), chapters[0]);
      if (current.id !== activeYear) {
        activeYear = current.id;
        for (const link of yearLinks) {
          if (link.hash === `#${activeYear}`) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        }
      }
      const progress = fraction(edge - bounds.top, bounds.height - innerHeight + edge);
      yearIndex.style.setProperty('--reading-progress', progress);
    }
    if (article && topbar) {
      const bounds = article.getBoundingClientRect();
      const progress = fraction(barBottom - bounds.top, bounds.height - innerHeight + barBottom);
      topbar.style.setProperty('--reading-progress', progress);
      updateToc(barBottom + (mobileToc?.offsetHeight || 0) + 34);
    }
  };

  if (horizon || yearIndex || article) {
    let frame = 0;
    const queueUpdate = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        updateScroll();
      });
    };
    window.addEventListener('scroll', queueUpdate, { passive: true });
    window.addEventListener('resize', queueUpdate);
    window.addEventListener('load', queueUpdate);
    motion.addEventListener('change', () => {
      syncMotion();
      queueUpdate();
    });
    const resize = new ResizeObserver(() => {
      if (topbar) document.documentElement.style.setProperty('--site-nav-height', `${topbar.offsetHeight}px`);
      if (yearIndex) document.documentElement.style.setProperty('--year-index-height', `${yearIndex.offsetHeight}px`);
      queueUpdate();
    });
    if (topbar) resize.observe(topbar);
    if (yearIndex) resize.observe(yearIndex);
    updateScroll();
  }
})();
