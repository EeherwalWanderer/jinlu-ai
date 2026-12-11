(() => {
  const scenes = [
    {id: 'loom', title: '进入梭间', href: './loom/'},
    {id: 'rain', title: '进入候雨', href: './rain/'},
    {id: 'tea', title: '进入一席三巡', href: './tea/'},
    {id: 'optics', title: '进入离轴', href: './optics/'},
    {id: 'plan', title: '近路 AI · 路径规划', href: '#case-plan'},
    {id: 'decision', title: '近路 AI · 决策推演', href: '#case-decision'},
    {id: 'reading', title: '近路 AI · 读懂原文', href: '#case-reading'}
  ];
  const publicSite = 'https://eeherwalwanderer.github.io/jinlu-ai/';
  const sceneName = document.querySelector('#scene-name');
  const sceneCount = document.querySelector('#scene-count');
  let scene = 0;
  function showScene(index) {
    scene = (index + scenes.length) % scenes.length;
    sceneName.textContent = scenes[scene].title;
    document.querySelector('#scene-link').href = scenes[scene].href;
    sceneCount.textContent = (scene + 1) + ' / ' + scenes.length;
    window.dispatchEvent(new CustomEvent('atelier:scene', {detail: scenes[scene].id}));
  }
  document.querySelector('#scene-prev').addEventListener('click', () => showScene(scene - 1));
  document.querySelector('#scene-next').addEventListener('click', () => showScene(scene + 1));
  if (document.querySelector('#atelier').getContext('2d')) {
    document.querySelector('.scene-switch').hidden = false;
  }

  const strip = document.querySelector('.tabstrip');
  const tabs = [...strip.querySelectorAll('a')];
  const panels = tabs.map(tab => document.querySelector(tab.hash));
  strip.setAttribute('role', 'tablist');
  tabs.forEach((tab, index) => {
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panels[index].id);
    panels[index].setAttribute('role', 'tabpanel');
    panels[index].tabIndex = 0;
    tab.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      selectTab(index, true);
    });
    tab.addEventListener('keydown', event => {
      const offsets = {ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1};
      if (!Object.hasOwn(offsets, event.key)) return;
      event.preventDefault();
      const next = (offsets[event.key] + tabs.length) % tabs.length;
      selectTab(next, true);
      tabs[next].focus();
    });
  });
  function selectTab(index, updateAddress) {
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(index === i));
      tab.tabIndex = index === i ? 0 : -1;
      panels[i].hidden = i !== index;
    });
    if (updateAddress && location.hash !== tabs[index].hash) {
      history.replaceState(null, '', tabs[index].hash);
    }
  }
  function selectFromAddress() {
    const index = tabs.findIndex(tab => tab.hash === location.hash);
    if (index >= 0) {
      selectTab(index, false);
      strip.scrollIntoView({block: 'start'});
    }
  }
  selectTab(0, false);
  selectFromAddress();
  window.addEventListener('hashchange', selectFromAddress);

  const viewer = document.querySelector('#viewer');
  if (typeof viewer.showModal === 'function') {
    const fullImage = document.querySelector('#viewer-img');
    const zoom = document.querySelector('#zoom');
    function setZoom(original) {
      viewer.classList.toggle('original', original);
      zoom.setAttribute('aria-pressed', String(original));
      zoom.textContent = original ? '适应屏幕' : '原始大小';
      fullImage.parentElement.scrollTo(0, 0);
    }
    zoom.addEventListener('click', () => setZoom(!viewer.classList.contains('original')));
    for (const figure of document.querySelectorAll('.capture')) {
      const thumbnail = figure.querySelector('img');
      const button = figure.querySelector('button');
      button.hidden = false;
      button.addEventListener('click', () => {
        fullImage.src = thumbnail.currentSrc || thumbnail.src;
        fullImage.alt = thumbnail.alt;
        setZoom(false);
        document.querySelector('#viewer-title').textContent = figure.querySelector('figcaption span').textContent;
        viewer.showModal();
      });
    }
    document.querySelector('#close-viewer').addEventListener('click', () => viewer.close());
    viewer.addEventListener('click', event => {
      if (event.target !== viewer) return;
      const box = viewer.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) viewer.close();
    });
  }

  if (location.protocol === 'file:') {
    document.querySelectorAll('[data-product]').forEach(link => {
      link.href = publicSite + '#' + link.dataset.product;
    });
  }
  const share = document.querySelector('#share');
  const message = document.querySelector('#message');
  let clearMessage;
  share.hidden = false;
  share.addEventListener('click', async () => {
    const url = new URL('portfolio/', publicSite);
    if (['#studies', '#works', '#notes', ...tabs.map(tab => tab.hash)].includes(location.hash)) url.hash = location.hash;
    try {
      await navigator.clipboard.writeText(url.href);
      message.textContent = '作品集链接已复制';
      clearTimeout(clearMessage);
      clearMessage = setTimeout(() => { message.textContent = ''; }, 2500);
    } catch {
      window.prompt('复制下方的作品集链接', url.href);
    }
  });
})();
