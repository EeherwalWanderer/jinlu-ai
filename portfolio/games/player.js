(() => {
  'use strict';
  const frame = document.querySelector('iframe');
  const stage = document.querySelector('main');
  const back = document.querySelector('.back');
  const loading = document.getElementById('loading');
  const copy = document.getElementById('copy');
  const notice = document.getElementById('notice');
  const full = document.getElementById('full');
  const canonical = document.querySelector('[rel="canonical"]').href;
  const localFile = location.protocol === 'file:';
  if (!localFile) back.href = '../../' + back.hash;

  let timer;
  copy.hidden = false;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(canonical);
      notice.textContent = '游戏链接已复制';
      clearTimeout(timer);
      timer = setTimeout(() => { notice.textContent = ''; }, 2200);
    } catch {
      window.prompt('复制游戏链接', canonical);
    }
    frame.focus();
  };

  const shrink = document.createElement('button');
  shrink.id = 'shrink';
  shrink.hidden = true;
  shrink.setAttribute('aria-label', '退出全屏');
  shrink.textContent = '↙';
  stage.append(shrink);
  full.hidden = false;
  function setImmersive(enabled) {
    document.body.classList.toggle('immersive', enabled);
    shrink.hidden = !enabled;
    frame.focus();
  }
  full.onclick = async () => {
    // Touch browsers without the Fullscreen API can still hide our toolbar.
    if (document.fullscreenEnabled) {
      try {
        await stage.requestFullscreen();
        return;
      } catch {}
    }
    setImmersive(true);
  };
  shrink.onclick = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else setImmersive(false);
  };
  document.addEventListener('fullscreenchange', () => setImmersive(document.fullscreenElement === stage));

  function directLink(reason) {
    document.getElementById('progress').textContent = reason;
    loading.querySelector('a').hidden = false;
  }
  if (!localFile) {
    loading.hidden = false;
    const slow = setTimeout(() => directLink('载入时间较长，可以尝试单独打开'), 15000);
    function ready() {
      clearTimeout(slow);
      if (!frame.contentDocument?.querySelector('#stage, #view, #game, #world')) {
        directLink('游戏未能载入，请重试');
        return;
      }
      loading.hidden = true;
      frame.focus();
    }
    if (frame.contentDocument?.readyState === 'complete' && frame.contentDocument.URL === frame.src) ready();
    else frame.addEventListener('load', ready, {once: true});
  } else {
    frame.focus();
  }
})();
