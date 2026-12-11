(() => {
  const films = [...document.querySelectorAll('.film')];
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  let active;
  let automatic = !motion.matches && !navigator.connection?.saveData;

  function display(film, playing) {
    film.classList.toggle('is-playing', playing);
    const title = film.querySelector('h2').textContent.trim();
    const button = film.querySelector('.preview-toggle');
    button.textContent = playing ? 'Ⅱ 暂停' : '▶ 预览';
    button.setAttribute('aria-label', (playing ? '暂停' : '播放') + '《' + title + '》的动态预览');
    button.setAttribute('aria-pressed', String(playing));
  }

  function stop() {
    if (!active) return;
    active.querySelector('video').pause();
    display(active, false);
    active = null;
  }

  async function play(film) {
    if (active === film || document.hidden) return;
    stop();
    active = film;
    const video = film.querySelector('video');
    if (!video.src) video.src = video.dataset.src;
    try {
      await video.play();
      if (active === film) display(film, true);
    } catch {
      if (active === film) stop();
    }
  }

  for (const film of films) {
    const video = film.querySelector('video');
    if (!video.canPlayType('video/webm; codecs="vp8"')) continue;
    const button = film.querySelector('.preview-toggle');
    button.hidden = false;
    button.addEventListener('click', () => {
      automatic = false;
      if (active === film) stop();
      else play(film);
    });
    film.addEventListener('pointerenter', () => { if (automatic && hover.matches) play(film); });
    film.querySelector('.exhibit').addEventListener('focus', () => { if (automatic) play(film); });
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.target === active && entry.intersectionRatio < .15) stop();
        if (entry.target === films[0] && entry.intersectionRatio >= .7 && !active && automatic && hover.matches) {
          if (!entry.target.querySelector('.preview-toggle').hidden) play(entry.target);
        }
      }
    }, {threshold: [0, .15, .7]});
    films.forEach(film => observer.observe(film));
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  motion.addEventListener('change', () => { if (motion.matches) { automatic = false; stop(); } });
})();
