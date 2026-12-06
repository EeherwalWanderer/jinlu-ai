const textLimit = 12000;
const sample = '居民消费价格指数同比上涨，意味着今年这个月的消费价格总体高于去年同月；这不等于每一种商品都涨价。';
const photoTypes = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp' };
const markup = `
  <div class="reading-shell">
    <header class="reading-head"><h1 tabindex="-1">读懂原文</h1><p>先弄清每个词，再看整段话想表达什么。</p></header>
    <form id="reading-form" class="reading-editor" novalidate>
      <div class="reading-label"><label for="reading-text">待解读的原文</label><button type="button" id="reading-example">填入示例</button></div>
      <textarea id="reading-text" rows="5" aria-describedby="reading-count" placeholder="粘贴一句难懂的话、一段说明，或一篇想读懂的文章。"></textarea>
      <div class="reading-input-tools">
        <button type="button" id="reading-photo-pick" aria-describedby="reading-photo-hint">上传照片</button>
        <input type="file" id="reading-photo-file" accept="image/jpeg,image/png,image/webp" hidden>
        <small id="reading-photo-hint">支持粘贴图片 · JPG、PNG、WebP</small>
        <small id="reading-count">0 / 12,000 字</small>
      </div>
      <div id="reading-photo-box" hidden>
        <details class="reading-photo-detail">
          <summary><img class="reading-thumb" alt=""><span><strong id="reading-filename"></strong><small>查看照片</small></span></summary>
          <img class="reading-photo-full" alt="上传的原图，可与识别文字对照">
        </details>
        <button id="reading-photo-remove" type="button">移除照片</button>
      </div>
      <footer class="reading-actions">
        <div class="reading-privacy"><label><input type="checkbox" id="reading-online" checked> 联网核对术语出处</label>
          <small id="reading-privacy-note"></small></div>
        <button class="reading-primary" id="reading-submit" type="submit">解读原文</button>
      </footer>
      <div class="reading-feedback"><span role="status" aria-live="polite" id="reading-status"></span>
        <button type="button" id="reading-settings" hidden>打开模型设置</button><button type="button" id="reading-cancel" hidden>取消</button></div>
    </form>
    <div id="reading-result" hidden>
      <p class="reading-stale" hidden>以下解读对应上一次提交的原文，重新解读可更新结果。</p>
      <div class="reading-report-grid">
        <section class="reading-glossary" aria-labelledby="reading-terms-heading">
          <header class="reading-section-head"><h2 id="reading-terms-heading" tabindex="-1">名词与专业术语</h2><span id="reading-term-count"></span></header>
          <button type="button" id="reading-jump">跳到全文意思 ↓</button>
          <label class="reading-filter" hidden><span class="visually-hidden">查找原文中的词</span><input id="reading-find" type="search" placeholder="在这些词里查找"></label>
          <div id="reading-term-list"></div><p id="reading-empty" hidden></p>
          <button type="button" id="reading-more" hidden></button>
        </section>
        <section class="reading-meaning" aria-labelledby="reading-meaning-heading">
          <h2 id="reading-meaning-heading" tabindex="-1">这篇原文在说什么</h2>
          <p id="reading-meaning-text"></p><div id="reading-passages"></div>
        </section>
      </div>
    </div>
  </div>`;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function sourceLink(official) {
  try {
    const url = new URL(official.url);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    const link = el('a','reading-source',[official.publisher, official.title].filter(Boolean).join(' · ') || url.hostname);
    link.href = url.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  } catch { return null; }
}

const encyclopediaPages = {
  '维基百科': {host:'zh.wikipedia.org',prefix:'/wiki/'},
  '百度百科': {host:'baike.baidu.com',prefix:'/item/'},
};

function encyclopediaNotes(references) {
  if (!Array.isArray(references)) return null;
  const notes = el('section','reading-encyclopedia');
  notes.append(el('h3','','百科参考'));
  const seen = new Set();
  for (const ref of references) {
    if (!ref || !Object.hasOwn(encyclopediaPages,ref.publisher) || typeof ref.title !== 'string' || !ref.title.trim() ||
        typeof ref.excerpt !== 'string' || !ref.excerpt.trim() || seen.has(ref.publisher)) continue;
    const link = sourceLink(ref);
    const {host,prefix} = encyclopediaPages[ref.publisher];
    if (!link || link.hostname !== host || !link.pathname.startsWith(prefix) || link.pathname.length === prefix.length ||
        link.search || link.hash) continue;
    seen.add(ref.publisher);
    const article = el('div','reading-reference');
    article.append(link,el('blockquote','',ref.excerpt));
    if (ref.publisher === '维基百科') {
      const credit = el('small','reading-attribution','摘自维基百科贡献者 · ');
      const license = el('a','','CC BY-SA 4.0');
      license.href = 'https://creativecommons.org/licenses/by-sa/4.0/';
      license.target = '_blank';
      license.rel = 'noopener noreferrer';
      credit.append(license);
      article.append(credit);
    }
    notes.append(article);
  }
  return seen.size ? {section:notes,publishers:seen} : null;
}

const searchEngines = [
  ['百度','https://www.baidu.com/s','wd'],
  ['Google','https://www.google.com/search','q'],
  ['维基百科','https://zh.wikipedia.org/w/index.php','search'],
];

function manualSearch(name) {
  const group = el('div','reading-search-actions');
  group.setAttribute('role','group');
  group.setAttribute('aria-label','手动搜索「'+name+'」');
  group.append(el('span','','手动查词'));
  for (const [label,base,param] of searchEngines) {
    const button = el('button','',label);
    button.type = 'button';
    button.setAttribute('aria-label','在'+label+'搜索「'+name+'」（新标签页）');
    button.addEventListener('click',()=>{
      const url = new URL(base);
      url.searchParams.set(param,name);
      window.open(url.href,'_blank','noopener,noreferrer');
    });
    group.append(button);
  }
  return group;
}

function contextLine(text, term) {
  const {start,end} = term;
  if (!Number.isInteger(start) || text.slice(start,end) !== term.name) return null;
  const before = text.slice(0,start).split(/[。！？\n]/u).at(-1);
  const after = text.slice(end).split(/[。！？\n]/u)[0];
  const line = el('blockquote','reading-quote');
  line.append(before.length > 65 ? '…' + before.slice(-65) : before, el('mark','',term.name), after.length > 65 ? after.slice(0,65) + '…' : after);
  return line;
}

function termRow(term,text,open) {
  const row = el('details','reading-word');
  row.open = open;
  const heading = el('summary');
  heading.append(el('strong','',term.name), el('small','reading-kind',term.kind === 'term' ? '专业术语' : '名词'));
  row.append(heading);
  const body = el('div','reading-word-body');
  const link = term.official && sourceLink(term.official);
  const definition = el('section','reading-definition');
  if (link && term.official.definition) {
    definition.append(el('h3','',term.official.form === 'excerpt' ? '官方定义 · 原文摘录' : '官方定义 · 据官方资料整理'));
    definition.append(el('p','',term.official.definition),link);
  } else {
    const unavailable = '尚无核实的官方定义。';
    definition.append(el('h3','','官方定义'),el('p','reading-unverified',unavailable));
    if (term.verificationNote && term.verificationNote !== unavailable) definition.append(el('small','reading-note',term.verificationNote));
  }
  const plain = el('section','reading-plain');
  plain.append(el('h3','','大白话解释'),el('p','',term.plain));
  const references = encyclopediaNotes(term.references);
  if (Array.isArray(term.explainedWith)) {
    const used = [...new Set(term.explainedWith.filter(name => typeof name === 'string' &&
      (references?.publishers.has(name) || (link && term.official.definition && name === term.official.publisher))))];
    if (used.length) plain.append(el('small','reading-attribution','释义参考 · '+used.join('、')));
  }
  body.append(definition,plain);
  if (references) body.append(references.section);
  const quote = contextLine(text,term);
  if (quote) body.append(quote);
  if (typeof term.name === 'string' && term.name.trim() && term.name.length <= 200 && text.includes(term.name)) {
    body.append(manualSearch(term.name));
  }
  row.append(body);
  return row;
}

function passageRow(passage, text, index) {
  const row = el('div','reading-passage');
  row.append(el('h4','','第 ' + (index+1) + ' 段'),el('p','',passage.explanation));
  const original = el('details','reading-original');
  original.append(el('summary','','对照原文'),el('blockquote','',text.slice(passage.start,passage.end)));
  row.append(original);
  return row;
}

async function post(path,body,signal) {
  const response = await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal});
  const data = await response.json().catch(()=>null);
  if (!response.ok || !data) throw Object.assign(new Error(data?.error || '暂时无法读取结果，请重试。'),{code:data?.code,status:response.status});
  return data;
}

function readImage(file) {
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('照片读取失败，请重新添加。'));
    reader.readAsDataURL(file);
  });
}

export function initReading(root,{selection,openSettings}) {
  if (root.querySelector('#reading-form')) return;
  root.innerHTML = markup;
  const $ = selector => root.querySelector(selector);
  const text = $('#reading-text');
  const submit = $('#reading-submit');
  const upload = $('#reading-photo-file');
  const privacy = $('#reading-privacy-note');
  const online = $('#reading-online');
  const status = $('#reading-status');
  const filter = $('#reading-find');
  let photo = null, request = null, report = null, shown = 8;
  let settingsProvider;

  function say(message, error = false) {
    status.textContent = message;
    status.dataset.error = String(error);
    $('#reading-settings').hidden = true;
  }
  function refresh() {
    const pendingPhoto = photo && !photo.transcribed;
    const length = text.value.length;
    $('#reading-count').textContent = length.toLocaleString('zh-CN') + ' / 12,000 字';
    $('#reading-count').dataset.error = String(length > textLimit);
    $('#reading-example').hidden = !!length || !!photo;
    $('#reading-photo-box').hidden = !photo;
    $('#reading-photo-pick').textContent = photo ? '更换照片' : '上传照片';
    $('#reading-photo-remove').disabled = $('#reading-photo-pick').disabled = submit.disabled = !!request;
    $('#reading-cancel').hidden = !request;
    $('#reading-form').setAttribute('aria-busy',String(!!request));
    submit.textContent = request ? (request.type === 'photo' ? '正在识别…' : '正在解读…') : pendingPhoto ? '识别照片文字' : '解读原文';
    online.disabled = !!request;
    privacy.textContent = pendingPhoto ? '点击识别会将照片发送给 DeepSeek。识别文字将追加到原文，可先校对。' :
      online.checked ? '原文由所选模型解读。查证只发送词名，可查维基百科，配置 DeepSeek 后还会检索官方资料和百度百科。' :
        '原文由所选模型解读。词条只核对已收录的官方资料，你也可以在结果中手动查词。';
    if (report) $('.reading-stale').hidden = text.value.trim() === report.text.trim();
  }
  function dropPhoto() {
    if (photo) URL.revokeObjectURL(photo.url);
    photo = null;
    $('.reading-thumb').removeAttribute('src');
    $('.reading-photo-full').removeAttribute('src');
    $('.reading-photo-detail').open = false;
    upload.value = '';
  }
  function choosePhoto(file) {
    if (request || !file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    const mime = file.type || photoTypes[ext];
    if (!Object.values(photoTypes).includes(mime) || !file.size || file.size > 8*1024*1024) {
      say('请选择 8 MiB 以内的 JPG、PNG 或 WebP 照片。',true);
      return;
    }
    dropPhoto();
    const image = file.type === mime ? file : file.slice(0,file.size,mime);
    photo = {file:image,url:URL.createObjectURL(image),transcribed:false};
    $('#reading-filename').textContent = file.name || '粘贴的照片';
    $('.reading-thumb').src = $('.reading-photo-full').src = photo.url;
    say('');
    refresh();
  }
  function drawTerms() {
    const query = filter.value.trim().toLocaleLowerCase();
    const matches = report.terms.filter(term => term.name.toLocaleLowerCase().includes(query));
    const list = $('#reading-term-list');
    list.replaceChildren(...matches.slice(0,shown).map((term,i) => termRow(term,report.text,i === 0)));
    $('#reading-empty').hidden = matches.length > 0;
    $('#reading-empty').textContent = query ? '没有匹配的词。可以换一个原文中的字。' : '这段文字中未提取到独立的名词或专业术语。';
    $('#reading-more').hidden = matches.length <= shown;
    $('#reading-more').textContent = '显示其余 ' + Math.max(0,matches.length-shown) + ' 个词';
  }
  function display(data) {
    if (!Array.isArray(data.terms) || !Array.isArray(data.paragraphs) || typeof data.meaning !== 'string' || typeof data.text !== 'string')
      throw new Error('解读结果不完整，请重新解读。');
    report = data;
    filter.value = '';
    shown = 8;
    $('#reading-term-count').textContent = data.terms.length + ' 个词';
    $('.reading-filter').hidden = data.terms.length <= 8;
    drawTerms();
    $('#reading-meaning-text').textContent = data.meaning;
    const passages = $('#reading-passages');
    passages.replaceChildren();
    if (data.paragraphs.length > 1) passages.append(el('h3','','逐段理解'),...data.paragraphs.map((p,i)=>passageRow(p,data.text,i)));
    $('#reading-result').hidden = false;
    if (!root.hidden) $('#reading-terms-heading').focus();
  }

  $('#reading-example').addEventListener('click',()=>{text.value=sample; say(''); refresh(); text.focus();});
  text.addEventListener('input',()=>{if (!request) say(''); refresh();});
  online.addEventListener('change',refresh);
  $('#reading-photo-pick').addEventListener('click',()=>upload.click());
  upload.addEventListener('change',()=>choosePhoto(upload.files[0]));
  root.addEventListener('paste',event=>{
    const file = Array.from(event.clipboardData?.files || []).find(f=>f.type.startsWith('image/'));
    if (file) {event.preventDefault();choosePhoto(file);}
  });
  $('#reading-photo-remove').addEventListener('click',()=>{dropPhoto(); say(''); refresh(); $('#reading-photo-pick').focus();});
  $('#reading-cancel').addEventListener('click',()=>request?.controller.abort());
  $('#reading-settings').addEventListener('click',()=>openSettings(settingsProvider));
  $('#reading-jump').addEventListener('click',()=>$('#reading-meaning-heading').focus());
  filter.addEventListener('input',()=>{shown=8;drawTerms();});
  $('#reading-more').addEventListener('click',()=>{const firstNew=shown;shown=report.terms.length;drawTerms();$('#reading-term-list').children[firstNew]?.firstElementChild.focus();});
  $('#reading-form').addEventListener('submit',async event=>{
    event.preventDefault();
    if (request) return;
    const type = photo && !photo.transcribed ? 'photo' : 'text';
    settingsProvider = type === 'photo' ? 'deepseek' : undefined;
    const source = text.value.trim();
    if (type === 'text' && (!source || text.value.length > textLimit)) {
      say(source ? '一次最多解读 12,000 字，请分段提交。' : '请先输入原文或上传一张照片。',true);
      text.focus();return;
    }
    const controller = new AbortController();
    request = {controller,type};
    say(type === 'photo' ? '正在从照片中提取原文…' : '正在提取词语、核对定义并解读全文…');
    refresh();
    try {
      const signal = AbortSignal.any([controller.signal,AbortSignal.timeout(type === 'photo' ? 120000 : 300000)]);
      if (type === 'photo') {
        const dataUrl = await readImage(photo.file);
        signal.throwIfAborted();
        const data = await post('/api/reading/photo',{dataUrl},signal);
        signal.throwIfAborted();
        if (typeof data.text !== 'string' || !data.text.trim()) throw new Error('照片中没有识别到文字，请换一张清晰照片。');
        const prefix = text.value.trimEnd();
        text.value = (prefix ? prefix+'\n\n' : '')+data.text.trim();
        photo.transcribed = true;
        say('文字已放入原文框。请对照照片校正，再点「解读原文」。');
        if (!root.hidden) text.focus();
      } else {
        const model = await selection();
        settingsProvider = model.provider;
        const data = await post('/api/reading',{...model,text:source,onlineSources:online.checked},signal);
        signal.throwIfAborted();
        display(data);
        say('解读完成。');
      }
    } catch (error) {
      say(controller.signal.aborted ? '已取消，原文和照片已保留。' : error.name === 'TimeoutError' ? '请求超时，可以重试或将原文分成更短的片段。' :
        error instanceof TypeError ? '连接失败，请检查网络后重试。' : error.message || '处理失败，请重试。',!controller.signal.aborted);
      $('#reading-settings').hidden = !(error.status === 401 || /KEY|AUTH/.test(error.code || '') || /密钥/.test(error.message));
    } finally {request=null;refresh();}
  });
  refresh();
}
