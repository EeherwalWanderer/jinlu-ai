'use strict';

const recipes = {
  ridge: {
    id: '01', name: '山折', english: 'FOLDED RIDGE',
    note: '山折把斜线在中段折返。沿着图里同色的方格斜着走，到转折处就会读出一个人字。长浮线把这种方向感放大到布面上。'
  },
  window: {
    id: '02', name: '格窗', english: 'LATTICE WINDOW',
    note: '格窗把数根经线和纬线并作一组，轮流压在对方上面。图里的方块连成小格，织面上的窗框则靠不同颜色的线来围出。'
  },
  ripple: {
    id: '03', name: '涟漪', english: 'TIDAL RIPPLE',
    note: '涟漪让相邻几列的交织点逐步错开，再缓缓退回。追着这段起伏读图，就能看到波线怎样从一列移到下一列。'
  }
};

const $ = (id) => document.getElementById(id);
const bench = $('swatch');
const warpInput = $('warp');
const weftInput = $('weft');
const physicalWidth = 1000;
const physicalHeight = 716;
const cloth = document.createElement('canvas');
cloth.width = physicalWidth;
cloth.height = physicalHeight;
const clothContext = cloth.getContext('2d');
let expanded = false;
let frame = 0;
let dirty = true;

function settings() {
  return {
    weave: document.querySelector('input[name="weave"]:checked').value,
    warp: warpInput.value,
    weft: weftInput.value
  };
}

function rgb(hex) {
  return [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
}

// Each repeat carries both the larger color figure and the small binding points.
function warpOnTop(weave, end, pick) {
  if (weave === 'ridge') {
    const band = end % 48;
    const slope = band < 24 ? band : 47 - band;
    const course = (slope + pick) % 42;
    const bias = course < 13 || (course >= 17 && course < 21) ? 5 : 2;
    return (slope + pick) % 7 < bias;
  }
  if (weave === 'window') {
    const border = end % 47 < 8 || pick % 37 < 7;
    const basket = (Math.floor(end / 3) + Math.floor(pick / 3)) % 2 === 0;
    if (border) return (end + pick) % 6 < 5;
    return basket && (end + pick) % 5 !== 0;
  }
  const offset = Math.round(7 * Math.sin(end * Math.PI / 30));
  const wave = (pick + 32 + offset) % 31;
  return (end + pick + offset + 32) % 7 < (wave < 9 || wave > 25 ? 5 : 2);
}

function drawCloth(config) {
  const cream = [215, 194, 158];
  const warpColor = rgb(config.warp);
  const weftColor = rgb(config.weft);
  const pitch = 5.5;
  const ends = Math.ceil(physicalWidth / pitch) + 3;
  const picks = Math.ceil(physicalHeight / pitch) + 3;
  // Cache the loom draft before lighting the individual fibers.
  const draft = new Uint8Array(ends * picks);
  const warpYarns = [], weftYarns = [];
  const yarnLight = [], pickLight = [], upperEdge = [], lowerEdge = [];
  for (let i = 0; i < ends; i++) {
    warpYarns[i] = (i % 47 >= 42 && i % 47 <= 44) ? cream : warpColor;
    yarnLight[i] = .91 + .102 * Math.sin(i * 87.76 + 1.4);
    upperEdge[i] = 7 + 5 * Math.sin(i * .31) + 3 * Math.cos(i * 2.23);
    lowerEdge[i] = physicalHeight - (8 + 5 * Math.sin(i * .56) + 3 * Math.cos(i * 2.71));
  }
  for (let j = 0; j < picks; j++) {
    const stripe = j % 57;
    weftYarns[j] = stripe < 12 || (stripe >= 16 && stripe < 20) ? cream : weftColor;
    pickLight[j] = .94 + .085 * Math.cos(j * 68.48);
    for (let i = 0; i < ends; i++) draft[j * ends + i] = Number(warpOnTop(config.weave, i, j));
  }

  const image = clothContext.createImageData(physicalWidth, physicalHeight);
  const data = image.data;
  // The same yarn repeats through many crossings. Slight curvature and twist keep
  // its highlights continuous as it passes above and below the opposite yarn.
  const pickShift = new Float32Array(physicalWidth);
  const illumination = new Float32Array(physicalWidth);
  for (let x = 0; x < physicalWidth; x++) {
    pickShift[x] = 1.25 + Math.sin(x / 106) * .9 + Math.sin(x / 35) * .3;
    illumination[x] = 1 + .04 * Math.sin(x / 80) + .026 * Math.sin(x / 27);
  }
  let random = 1471293;
  for (let y = 0; y < physicalHeight; y++) {
    const endShift = 1.2 + .8 * Math.sin(y / 95) + .35 * Math.cos(y / 49);
    for (let x = 0; x < physicalWidth; x++) {
      const endPos = (x + endShift) / pitch;
      const pickPos = (y + pickShift[x]) / pitch;
      const i = Math.floor(endPos), j = Math.floor(pickPos);
      const selvage = i < 4 || i >= ends - 8;
      const fringe = y < 24 || y >= physicalHeight - 25;
      const warp = fringe || (selvage ? (i + j) % 2 === 0 : draft[j * ends + i] === 1);
      const axis = warp ? endPos - i : pickPos - j;
      const along = warp ? pickPos - j : endPos - i;
      const position = (y * physicalWidth + x) * 4;
      if (fringe && (y < upperEdge[i] || y > lowerEdge[i] || axis < .14 || axis > .89)) continue;
      const color = selvage ? (i === 2 || i === ends - 7 ? weftColor : cream) : warp ? warpYarns[i] : weftYarns[j];
      const round = Math.max(0, 1 - (axis * 2 - .8) ** 2);
      const braid = (warp ? y + 2 * x : x - 2 * y + physicalHeight * 2) % 7;
      const twist = braid >= 2 && braid <= 3 ? .12 : braid === 4 ? -.09 : 0;
      const threadDim = warp ? yarnLight[i] : pickLight[j];
      random ^= random << 13; random ^= random >>> 17; random ^= random << 5;
      const grain = (random & 255) / 2200 - .05;
      const light = ((.5 + .56 * round + .13 * (1 - (along * 2 - 1) ** 2) + twist) * threadDim + grain) * illumination[x];
      for (let c = 0; c < 3; c++) data[position + c] = color[c] * light + (round * round) * 8;
      data[position + 3] = 255;
    }
  }
  clothContext.putImageData(image, 0, 0);
}

function paintBoard(ctx, width, height, zoomed) {
  ctx.save();
  ctx.fillStyle = '#d8d1c2';
  ctx.fillRect(0, 0, width, height);
  const shade = ctx.createLinearGradient(0, 0, width, height);
  shade.addColorStop(0, '#f6f3e730');
  shade.addColorStop(1, '#716d5e25');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  ctx.translate(width * .5, height * .51);
  ctx.rotate(-.055);
  const fabricWidth = width * .84 * (zoomed ? 2 : 1);
  const fabricHeight = fabricWidth * physicalHeight / physicalWidth;
  ctx.shadowColor = '#423f3280';
  ctx.shadowBlur = width * .009;
  ctx.shadowOffsetX = width * .004;
  ctx.shadowOffsetY = width * .009;
  ctx.drawImage(cloth, -fabricWidth / 2, -fabricHeight / 2, fabricWidth, fabricHeight);
  ctx.restore();
}

function updateDiagram(config) {
  const recipe = recipes[config.weave];
  $('sample-name').textContent = recipe.id + ' / ' + recipe.name + ' · ' + recipe.english;
  $('note-text').textContent = recipe.note;
  $('draft-name').textContent = recipe.name + ' · 局部组织图';
  const grid = $('draft-grid');
  document.documentElement.style.setProperty('--warp', config.warp);
  document.documentElement.style.setProperty('--weft', config.weft);
  const tiles = document.createDocumentFragment();
  for (let pick = 4; pick < 12; pick++) {
    for (let end = 16; end < 32; end++) {
      const tile = document.createElement('i');
      tile.className = warpOnTop(config.weave, end, pick) ? 'warp' : 'weft';
      tiles.appendChild(tile);
    }
  }
  grid.replaceChildren(tiles);
}

function render() {
  frame = 0;
  const config = settings();
  if (dirty) {
    drawCloth(config);
    updateDiagram(config);
    dirty = false;
  }
  paintBoard(bench.getContext('2d'), bench.width, bench.height, expanded);
  bench.setAttribute('aria-label', recipes[config.weave].name + '织样，经纱 ' + config.warp + '，纬纱 ' + config.weft + (expanded ? '，两倍局部视图' : '，完整布样'));
}

function scheduleRender(changed) {
  dirty ||= changed;
  if (!frame) frame = requestAnimationFrame(render);
  $('warp-value').value = warpInput.value.toUpperCase();
  $('weft-value').value = weftInput.value.toUpperCase();
  $('save-status').textContent = '';
}

$('recipe').addEventListener('submit', (event) => event.preventDefault());
$('recipe').addEventListener('input', () => scheduleRender(true));
$('swap').addEventListener('click', () => {
  const previousWarp = warpInput.value;
  warpInput.value = weftInput.value;
  weftInput.value = previousWarp;
  scheduleRender(true);
});
$('zoom-sample').addEventListener('click', (event) => {
  expanded = !expanded;
  const button = event.currentTarget;
  button.setAttribute('aria-pressed', String(expanded));
  button.setAttribute('aria-label', expanded ? '查看完整织样' : '放大织物细节');
  button.innerHTML = expanded ? '全幅 <span lang="en">1×</span> <b aria-hidden="true">⤡</b>' : '放大 <span lang="en">2×</span> <b aria-hidden="true">⤢</b>';
  scheduleRender(false);
});
function setupLoupe() {
  const plate = document.querySelector('.hero-plate');
  const photo = plate.querySelector('img');
  const lens = $('fiber-lens');
  const canvas = $('fiber-view');
  const toggle = $('cover-zoom');
  let point = { x: .6, y: .44 };
  let pointer = null;
  let pressed = null;
  let redraw = 0;

  function paint() {
    redraw = 0;
    if (!photo.naturalWidth || lens.hidden) return;
    const width = plate.clientWidth, height = plate.clientHeight;
    const radius = lens.offsetWidth / 2;
    const x = Math.max(radius + 5, Math.min(width - radius - 5, point.x * width));
    const y = Math.max(radius + 5, Math.min(height - radius - 15, point.y * height));
    point = { x: x / width, y: y / height };
    lens.style.left = x + 'px';
    lens.style.top = y + 'px';
    const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
    const photoX = (x - (width - scale * photo.naturalWidth) * .5) / scale;
    const photoY = (y - (height - scale * photo.naturalHeight) * .51) / scale;
    const sourceSize = radius * 2 / (2.4 * scale);
    canvas.getContext('2d').drawImage(photo, photoX - sourceSize / 2, photoY - sourceSize / 2, sourceSize, sourceSize, 0, 0, canvas.width, canvas.height);
  }
  function queue() { if (!redraw) redraw = requestAnimationFrame(paint); }
  function aim(event) {
    const box = plate.getBoundingClientRect();
    point = { x: (event.clientX - box.left) / plate.clientWidth, y: (event.clientY - box.top) / plate.clientHeight };
    queue();
  }
  plate.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || lens.hidden || toggle.contains(event.target)) return;
    pressed = { x: event.clientX, y: event.clientY };
    // Touch on the large photograph still permits page scrolling. A touch on
    // the actual lens takes hold of it until the finger lifts.
    if (event.pointerType === 'touch' && !lens.contains(event.target)) return;
    pointer = event.pointerId;
    plate.setPointerCapture(pointer);
    lens.classList.add('dragging');
    aim(event);
  });
  plate.addEventListener('pointermove', (event) => {
    if (event.pointerId === pointer) aim(event);
  });
  function release(event) {
    if (event.type === 'pointerup' && pointer === null && pressed && Math.hypot(pressed.x - event.clientX, pressed.y - event.clientY) < 8) aim(event);
    if (pointer !== null && plate.hasPointerCapture(pointer)) plate.releasePointerCapture(pointer);
    pointer = null;
    pressed = null;
    lens.classList.remove('dragging');
  }
  plate.addEventListener('pointerup', release);
  plate.addEventListener('pointercancel', release);
  plate.addEventListener('keydown', (event) => {
    if (lens.hidden) return;
    const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (!directions[event.key]) return;
    event.preventDefault();
    const [dx, dy] = directions[event.key];
    const distance = event.shiftKey ? 50 : 16;
    point.x += dx * distance / plate.clientWidth;
    point.y += dy * distance / plate.clientHeight;
    queue();
  });
  toggle.addEventListener('click', () => {
    lens.hidden = !lens.hidden;
    toggle.setAttribute('aria-pressed', String(!lens.hidden));
    toggle.setAttribute('aria-label', lens.hidden ? '展开纤维放大镜' : '收起纤维放大镜');
    toggle.firstElementChild.textContent = lens.hidden ? '＋' : '−';
    queue();
  });
  photo.addEventListener('load', queue);
  new ResizeObserver(queue).observe(plate);
  queue();
}
setupLoupe();

function exportCard() {
  if (dirty) render();
  const config = settings();
  const recipe = recipes[config.weave];
  const card = document.createElement('canvas');
  card.width = 1360;
  card.height = 1200;
  const ctx = card.getContext('2d');
  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(0, 0, card.width, card.height);
  ctx.fillStyle = '#192738';
  ctx.font = 'italic 78px Georgia, serif';
  ctx.fillText('Selvedge.', 60, 105);
  ctx.font = '27px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('WOVEN STUDIES   /   PLATE ' + recipe.id, 1300, 98);
  ctx.textAlign = 'left';
  ctx.save();
  ctx.translate(60, 140);
  ctx.beginPath(); ctx.rect(0, 0, 1240, 830); ctx.clip();
  paintBoard(ctx, 1240, 830, false);
  ctx.restore();
  ctx.fillStyle = '#192738';
  ctx.font = '48px Georgia, "SimSun", serif';
  ctx.fillText('梭间  /  ' + recipe.name, 60, 1058);
  ctx.font = '26px monospace';
  ctx.fillText(recipe.english, 60, 1115);
  for (const [index, [name, color]] of [['WARP', config.warp], ['WEFT', config.weft]].entries()) {
    const y = 1018 + index * 58;
    ctx.fillStyle = color; ctx.fillRect(892, y, 45, 38);
    ctx.fillStyle = '#192738'; ctx.fillText(name + '    ' + color.toUpperCase(), 960, y + 30);
  }
  card.toBlob((blob) => {
    if (!blob) { $('save-status').textContent = '布样卡生成失败，请再试一次。'; return; }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'Selvedge-' + recipe.id + '-' + config.warp.slice(1) + '-' + config.weft.slice(1) + '.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('save-status').textContent = '布样卡已生成 · PNG，1360 × 1200';
  }, 'image/png');
}
$('download').addEventListener('click', exportCard);
scheduleRender(true);
