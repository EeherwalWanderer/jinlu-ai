(() => {
  'use strict';

  // Desktop files have no parent app. Keep the same product routes as the hosted page.
  const published = new URL(document.querySelector('link[rel="canonical"]').href);
  if (location.protocol === 'file:') {
    for (const link of document.querySelectorAll('[data-product]')) {
      link.href = new URL(link.getAttribute('href'), published).href;
    }
  }

  const strip = document.querySelector('.tabstrip');
  const cases = [...strip.querySelectorAll('a')].map(tab => {
    const panel = document.getElementById(tab.hash.slice(1));
    return {tab, panel, product: panel.querySelector('[data-product]')};
  });
  const project = document.querySelector('#open-project');
  const projectName = document.querySelector('.case-intro h3').textContent;
  const preview = document.querySelector('#scene-link');
  const canvas = document.querySelector('#atelier');
  const sceneName = document.querySelector('#scene-name');
  const sceneCount = document.querySelector('#scene-count');
  const games = [...document.querySelectorAll('.game-card')].map(card => {
    const link = card.querySelector('.game-start');
    if (location.protocol !== 'file:') link.href = new URL('./', link.href);
    return {card, link, name: card.querySelector('h3').firstChild.textContent.trim()};
  });
  const scenes = [
    ...cases.map(({tab}) => ({hash: tab.hash, name: projectName + ' · ' + tab.textContent})),
    ...games.map(({card, name}) => ({hash: '#' + card.id, name: '游戏厅 · ' + name}))
  ];
  let active = 0;
  let scene = 0;

  function showScene(index) {
    scene = index;
    const {hash, name} = scenes[scene];
    preview.href = hash;
    sceneName.textContent = name;
    sceneCount.textContent = (scene + 1) + ' / ' + scenes.length;
    if (canvas) {
      canvas.dataset.scene = hash.replace(/^#(case|game)-/, '');
      canvas.dispatchEvent(new Event('atelier:scene'));
    }
  }

  function selectCase(index) {
    active = (index + cases.length) % cases.length;
    const selected = cases[active];
    cases.forEach(({tab, panel}, i) => {
      tab.setAttribute('aria-selected', String(active === i));
      tab.tabIndex = active === i ? 0 : -1;
      panel.hidden = active !== i;
    });
    const name = selected.tab.textContent;
    project.href = selected.product.href;
    project.setAttribute('aria-label', '打开' + projectName + ' · ' + name);
    showScene(active);
  }

  function snapshot() {
    return {preview: preview.hash, tab: cases[active].tab.hash};
  }
  function stepScene(delta) {
    const next = (scene + delta + scenes.length) % scenes.length;
    if (next < cases.length) selectCase(next);
    else showScene(next);
    history.replaceState(snapshot(), '', '#studio');
  }
  document.querySelector('#scene-prev').addEventListener('click', () => stepScene(-1));
  document.querySelector('#scene-next').addEventListener('click', () => stepScene(1));
  document.querySelector('.scene-switch').hidden = scenes.length < 2;

  function visitTab(index, keyboardStep = false) {
    selectCase(index);
    const {tab} = cases[active];
    if (location.hash !== tab.hash) {
      // Repeated arrow presses form one browsing step. Each explicit selection is a destination.
      if (keyboardStep && history.state?.keyboardStep) {
        history.replaceState({keyboardStep}, '', tab.hash);
      } else {
        history.pushState({keyboardStep}, '', tab.hash);
      }
    }
    tab.focus({preventScroll: true});
  }

  strip.setAttribute('role', 'tablist');
  cases.forEach(({tab, panel}, index) => {
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.tabIndex = 0;
    tab.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      visitTab(index);
    });
    tab.addEventListener('keydown', event => {
      const offsets = {ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: cases.length - 1, ' ': index};
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      visitTab(offsets[event.key], event.key !== ' ');
    });
  });

  function restoreSelection() {
    const target = location.hash;
    const index = cases.findIndex(({tab}) => tab.hash === target);
    if (index >= 0) {
      selectCase(index);
      cases[index].tab.focus({preventScroll: true});
      strip.scrollIntoView({block: 'start', behavior: 'instant'});
      return;
    }
    // Ordinary section links carry the selected case across Back, Forward and reload.
    const savedTab = cases.findIndex(({tab}) => tab.hash === history.state?.tab);
    const savedScene = scenes.findIndex(({hash}) => hash === (target.startsWith('#game-') ? target : history.state?.preview));
    if (savedTab >= 0) selectCase(savedTab);
    else if (target === '#works') selectCase(active);
    if (savedScene >= cases.length) showScene(savedScene);
    if (!history.state?.preview) history.replaceState(snapshot(), '');
    const anchor = document.getElementById(target.slice(1) || 'top');
    if (anchor?.matches('main, section, .game-card') && (target || document.activeElement !== document.body)) {
      anchor.tabIndex = -1;
      anchor.focus({preventScroll: true});
    }
  }
  selectCase(0);
  restoreSelection();
  window.addEventListener('hashchange', restoreSelection);

  const viewer = document.querySelector('#viewer');
  if (typeof viewer.showModal === 'function') {
    const fullImage = document.querySelector('#viewer-img');
    const zoom = document.querySelector('#zoom');
    const shotNav = document.getElementById('shot-nav');
    let shots = [], current = 0;
    function setZoom(original) {
      viewer.classList.toggle('original', original);
      zoom.setAttribute('aria-pressed', String(original));
      zoom.textContent = original ? '适应屏幕' : '原始大小';
      fullImage.parentElement.scrollTo(0, 0);
    }
    zoom.addEventListener('click', () => setZoom(!viewer.classList.contains('original')));
    function displayShot(index) {
      current = (index + shots.length) % shots.length;
      const shot = shots[current];
      fullImage.alt = shot.alt;
      fullImage.src = shot.src;
      document.getElementById('viewer-title').textContent = shot.title;
      document.getElementById('shot-count').textContent = (current + 1) + ' / ' + shots.length;
      setZoom(false);
    }
    function openViewer(button, images) {
      button.focus({preventScroll: true});
      shots = images;
      shotNav.hidden = shots.length < 2;
      displayShot(0);
      viewer.showModal();
    }
    document.getElementById('shot-prev').onclick = () => displayShot(current - 1);
    document.getElementById('shot-next').onclick = () => displayShot(current + 1);
    viewer.addEventListener('keydown', event => {
      if (shots.length < 2 || viewer.classList.contains('original') || event.altKey || event.metaKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        displayShot(current + (event.key === 'ArrowRight' ? 1 : -1));
      }
    });
    for (const {card, link, name} of games) {
      const button = card.querySelector('.game-shots');
      const files = ['cover', 'second', 'third'];
      button.hidden = false;
      button.setAttribute('aria-label', '查看' + name + '实机图');
      button.onclick = () => openViewer(button, button.dataset.scenes.split('|').map((caption, i) => ({
        src: new URL(files[i] + '.webp', link.href).href,
        title: name + ' · ' + caption,
        alt: i || card.id === 'game-lanruo' ? caption : card.querySelector('img').alt
      })));
    }
    for (const figure of document.querySelectorAll('.capture')) {
      const thumbnail = figure.querySelector('img');
      const button = figure.querySelector('button');
      button.hidden = false;
      const enlarge = () => openViewer(button, [{
        src: thumbnail.currentSrc || thumbnail.src, alt: thumbnail.alt,
        title: figure.querySelector('figcaption span').textContent
      }]);
      thumbnail.addEventListener('click', enlarge);
      button.addEventListener('click', enlarge);
    }
    document.querySelector('#close-viewer').addEventListener('click', () => viewer.close());
  }

  const trailer = document.querySelector('#trailer');
  if (typeof trailer?.showModal === 'function') {
    const trigger = document.querySelector('.game-trailer');
    const video = trailer.querySelector('video');
    const failure = trailer.querySelector('[role="status"]');
    trigger.hidden = false;
    trigger.addEventListener('click', () => {
      failure.hidden = true;
      trailer.showModal();
      video.poster = trigger.closest('article').querySelector('img').src;
      video.src = failure.querySelector('a').href;
      // Some mobile browsers require a second tap on the native controls.
      video.play().catch(() => {});
    });
    video.addEventListener('error', () => { if (trailer.open) failure.hidden = false; });
    document.querySelector('#close-trailer').onclick = () => trailer.close();
    trailer.addEventListener('close', () => {
      video.pause();
      video.removeAttribute('src');
      video.load();
      trigger.focus({preventScroll: true});
    });
  }
  for (const dialog of [viewer, trailer]) {
    dialog?.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
    });
  }

  const share = document.querySelector('#share');
  const shareCase = document.querySelector('#share-case');
  const message = document.querySelector('#message');
  let clearMessage;
  async function copyLink(hash, feedback) {
    const url = new URL(published);
    url.hash = hash;
    try {
      await navigator.clipboard.writeText(url.href);
      message.textContent = feedback;
      clearTimeout(clearMessage);
      clearMessage = setTimeout(() => { message.textContent = ''; }, 2500);
    } catch {
      window.prompt('复制下方的作品集链接', url.href);
    }
  }
  shareCase.hidden = false;
  shareCase.addEventListener('click', () => copyLink(cases[active].tab.hash, '本节链接已复制'));
  share.hidden = false;
  share.addEventListener('click', () => {
    const sections = ['#games', '#works', '#studio', '#notes', ...scenes.map(item => item.hash)];
    let hash = sections.includes(location.hash) ? location.hash : '';
    if (hash === '#works' && active > 0) hash = cases[active].tab.hash;
    if (hash === '#studio') hash = preview.hash;
    copyLink(hash, '作品集链接已复制');
  });
})();
