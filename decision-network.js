const svgNS = 'http://www.w3.org/2000/svg';
const kinds = {root:'决策',branch:'分支',event:'事件',parent:'上层',child:'续推'};
const tones = {opportunity:'机会',risk:'风险',mixed:'权衡'};
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));

function element(tag,className,text) {
  const e = document.createElement(tag);
  e.className = className;
  if (text) e.textContent = text;
  return e;
}
function svgElement(tag,attrs) {
  const e = document.createElementNS(svgNS,tag);
  for (const [name,value] of Object.entries(attrs || {})) e.setAttribute(name,value);
  return e;
}
function control(className,label,icon) {
  const b = element('button',className);
  b.type = 'button';
  b.title = label; b.setAttribute('aria-label',label);
  const svg = svgElement('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
  svg.append(svgElement('path',{d:icon}));
  b.append(svg);
  return b;
}

// Render one simulation and its adjacent levels. Opening a continuation swaps
// the local network; even a long saved history has a bounded number of nodes.
function layer(record,cursor) {
  let level = record.root;
  for (const index of cursor) {
    level = level?.children?.[index];
  }
  if (!level?.sim) return null;
  const nodes = [], edges = [];
  function add(id,kind,label,angle,radius,action,from,extra={}) {
    const n = {id,kind,label,x:Math.cos(angle)*radius,y:Math.sin(angle)*radius,action,...extra};
    nodes.push(n);
    if (from) edges.push({from,to:n});
    return n;
  }
  const root = add('root','root',cursor.length ? level.sim.title : record.decision,0,0,
    {cursor,branchIndex:level.selected ?? 0,stepIndex:null,rootSelected:true});
  const bs = level.sim.branches;
  const start = -.35;
  if (cursor.length) {
    const up = add('parent','parent','返回上层',start - Math.PI/bs.length,.65,
      {cursor:cursor.slice(0,-1),branchIndex:cursor.at(-1),stepIndex:null});
    edges.push({from:up,to:root});
  }
  bs.forEach((b,i) => {
    const angle = start + (i / bs.length) * Math.PI * 2;
    const action = {cursor,branchIndex:i,stepIndex:null};
    const child = level.children?.[i];
    const end = child ? .81 : .99;
    let prev = add('b'+i,'branch',b.title,angle,.35,action,root,{branch:i,tone:b.tone});
    b.chain.forEach((step,j) => {
      const fraction = (j+1)/b.chain.length;
      const bend = (i%2 === 0 ? 1 : -1)*.19*Math.sin(fraction*Math.PI*.85);
      prev = add('e'+i+'-'+j,'event',step.effect,angle+bend,.35+(end-.35)*fraction,
        {...action,stepIndex:j},prev,{branch:i,step:j,who:step.who});
    });
    if (child?.sim) add('c'+i,'child','打开下层',angle+.04,1.04,
      {cursor:[...cursor,i],branchIndex:child.selected ?? 0,stepIndex:null},prev,{branch:i});
  });
  return {nodes,edges,level,count:bs.length};
}

const intersects = (a,b) => a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y;
const trimLabel = (text,max) => {
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0,max).join('')+'…' : text;
};
function sameActor(a,b) {
  return a.kind === 'event' && b.kind === 'event' && a.branch !== b.branch &&
    a.who?.trim() && a.who.trim() === b.who?.trim() && !['相关方','相关人员','各方','未知'].includes(a.who.trim());
}

export function createDecisionNetwork(container,{onSelect,formatProbability}) {
  const section = element('section','dn-panel');
  section.setAttribute('aria-label','因果关系网');
  const head = element('header','dn-head');
  const title = element('h3','','因果关系网');
  const counter = element('span','dn-counter');
  head.append(title,counter);
  const stage = element('div','dn-stage');
  const diagram = svgElement('svg',{class:'dn-canvas',role:'group','aria-label':'决策网络。使用方向键在节点间移动，按回车查看，按加减键缩放。'});
  const links = svgElement('g',{'aria-hidden':'true'}), related = svgElement('g',{'aria-hidden':'true'}), vertices = svgElement('g');
  diagram.append(links,related,vertices);
  const controls = element('div','dn-controls');
  const plus = control('dn-zoom-in','放大关系网','M12 5v14M5 12h14');
  const minus = control('dn-zoom-out','缩小关系网','M5 12h14');
  const fit = control('dn-fit','查看全图','M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5');
  controls.append(plus,minus,fit);
  stage.append(diagram,controls);
  const legend = element('div','dn-legend');
  for (const [key,label] of [['root','决策'],['branch','分支'],['event','事件']]) legend.append(element('span','dn-key dn-key-'+key,label));
  const sharedKey = element('span','dn-key dn-key-shared','同一影响对象');
  legend.append(sharedKey);
  const footer = element('div','dn-selection');
  const kindLabel = element('span','dn-selection-kind'), selectedTitle = element('strong','dn-selection-title');
  const estimate = element('span','dn-probability');
  const show = element('button','dn-show','查看详情');
  show.type='button';
  show.onclick = () => container.dispatchEvent(new Event('decision-show-details',{bubbles:true}));
  footer.append(kindLabel,selectedTitle,estimate,show);
  section.append(head,stage,legend,footer); container.replaceChildren(section);
  let current, state, layerKey, currentKey, active, hot = '', zoom = 1, ox = 0, oy = 0, frame = 0;
  let width = 0, height = 0;
  const pointers = new Map();
  let dragged = false, movedAt = -Infinity;
  function schedule() { if (!frame) frame = requestAnimationFrame(()=>{frame=0;paint();}); }
  function scaleAt(amount,x=width/2,y=height/2) {
    const z = clamp(zoom*amount,.62,4);
    if (z === zoom) return;
    ox = x-width/2 - (x-width/2-ox)*z/zoom;
    oy = y-height/2 - (y-height/2-oy)*z/zoom;
    zoom = z; schedule();
  }
  function reset() { zoom=1; ox=0; oy=0; schedule(); }
  plus.onclick=()=>scaleAt(1.3); minus.onclick=()=>scaleAt(1/1.3); fit.onclick=reset;
  function sizes() {
    width = stage.clientWidth; height = stage.clientHeight;
    return {rx:Math.max(70,(width-56)/2),ry:Math.max(70,(height-67)/2)};
  }
  function renderNodes() {
    links.replaceChildren(); vertices.replaceChildren();
    for (const edge of current.edges) {
      edge.el=svgElement('path',{class:'dn-edge'}); links.append(edge.el);
    }
    for (const n of current.nodes) {
      const g=svgElement('g',{class:'dn-node','data-kind':n.kind,role:'button',
        'aria-label':kinds[n.kind]+'，'+n.label,tabindex:'-1'});
      if (n.branch != null) g.dataset.branch=n.branch;
      if (n.step != null) g.dataset.step=n.step;
      g.dataset.key=n.id;
      const full = svgElement('title'); full.textContent=n.label;
      n.hit=svgElement('circle',{class:'dn-hit',r:13});
      n.marker=svgElement('circle',{class:'dn-marker',r:n.kind==='root'?6.5:n.kind==='branch'?5.5:4});
      n.text=svgElement('text',{class:'dn-label'});
      g.append(full,n.hit,svgElement('circle',{class:'dn-halo',r:n.kind==='root'?13:10}),n.marker,n.text);
      if (n.kind==='parent' || n.kind==='child') {
        const inner=svgElement('path',{class:'dn-link-symbol',d:n.kind==='child'?'M-2 0h4M0 -2v4':'M-2 0h4'});
        g.append(inner);
      }
      n.el=g; vertices.append(g);
      g.addEventListener('click',()=>{if (performance.now()-movedAt>240) onSelect(n.action);});
      g.addEventListener('pointerenter',e=>{if (e.pointerType==='mouse' && !pointers.size) {hot=n.id;schedule();}});
      g.addEventListener('pointerleave',()=>{if(hot===n.id){hot='';schedule();}});
      g.addEventListener('keydown',e=>{
        if(e.key==='Enter'||e.key===' ') {e.preventDefault();onSelect(n.action);return;}
        if(!['ArrowRight','ArrowDown','ArrowLeft','ArrowUp','Home'].includes(e.key))return;
        e.preventDefault();
        const idx=current.nodes.indexOf(n), delta=['ArrowRight','ArrowDown'].includes(e.key)?1:-1;
        const target=current.nodes[e.key==='Home'?0:(idx+delta+current.nodes.length)%current.nodes.length];
        bringIntoView(target);target.el.focus({preventScroll:true});
      });
      g.addEventListener('focus',()=>{hot=n.id;schedule();});
      g.addEventListener('blur',()=>{if(hot===n.id){hot='';schedule();}});
    }
  }
  function bringIntoView(n) {
    const {rx,ry}=sizes();
    const x=width/2+ox+n.x*rx*zoom,y=height/2+oy+n.y*ry*zoom;
    if(x<20 || x>width-20 || y<20 || y>height-20) {
      ox=-n.x*rx*zoom;oy=-n.y*ry*zoom;schedule();
    }
  }
  function paint() {
    if(!current||!active)return;
    const {rx,ry}=sizes();
    if(!width||!height)return;
    const compact=width<520;
    // The outermost nodes stay reachable even after a long drag.
    ox=clamp(ox,-rx*zoom,rx*zoom);oy=clamp(oy,-ry*zoom,ry*zoom);
    for(const n of current.nodes) {
      n.sx=width/2+ox+n.x*rx*zoom;n.sy=height/2+oy+n.y*ry*zoom;
      n.el.setAttribute('transform','translate('+n.sx+' '+n.sy+')');
      n.el.dataset.activePath=String(n.kind==='root' || (!state.rootSelected && n.branch===state.branchIndex && n.kind!=='child' &&
        (n.step==null || state.stepIndex==null || n.step<=state.stepIndex)));
      n.el.dataset.related=String(!!sameActor(n,active));
      n.el.setAttribute('aria-pressed',String(n===active)); n.el.setAttribute('tabindex',n===active?'0':'-1');
    }
    const placed=current.nodes.map(n=>({x:n.sx-8,y:n.sy-8,w:16,h:16}));
    // Keep labels away from the control strip and other nodes on narrow screens.
    placed.push({x:width-controls.offsetWidth-14,y:7,w:controls.offsetWidth+8,h:controls.offsetHeight+8});
    for(const edge of current.edges) {
      const {from,to}=edge;
      edge.el.setAttribute('d','M'+from.sx+' '+from.sy+' L'+to.sx+' '+to.sy);
      edge.el.dataset.active=String(from.el.dataset.activePath==='true' && to.el.dataset.activePath==='true');
    }
    const relatives=current.nodes.filter(n=>sameActor(n,active));
    related.replaceChildren(...relatives.map(n=>{
      const dy=Math.min(38,Math.abs(active.sx-n.sx)*.12);
      return svgElement('path',{class:'dn-association',d:'M'+active.sx+' '+active.sy+' Q'+(active.sx+n.sx)/2+
        ' '+((active.sy+n.sy)/2-dy)+' '+n.sx+' '+n.sy});
    }));
    sharedKey.hidden=!relatives.length;
    function priority(n) {
      if(n.id===hot)return 0;
      if(n===active)return 1;
      if(n.kind==='root')return 2;
      if(n.kind==='branch')return 3;
      if(n.kind==='parent'||n.kind==='child')return 4;
      return n.branch===state.branchIndex?5:6;
    }
    const order=[...current.nodes].sort((a,b)=>priority(a)-priority(b));
    for(const n of order) {
      const nearest=Math.min(...current.nodes.filter(v=>v!==n).map(v=>Math.hypot(v.sx-n.sx,v.sy-n.sy)));
      n.hit.setAttribute('r',clamp(nearest/2-.5,6,17));
      if(n.sx<5||n.sx>width-5||n.sy<5||n.sy>height-5){n.text.setAttribute('visibility','hidden');continue;}
      const showLabel=priority(n)<=5 || !compact || zoom>1.2;
      n.text.setAttribute('visibility','hidden');
      if(!showLabel)continue;
      const limit=n.id===hot||n===active?(compact?9:14):(compact?6:10);
      const limits=priority(n)<=3 ? [limit,Math.min(limit,5),3] : [limit];
      for(const length of limits) {
        const label=trimLabel(n.label,length);
        n.text.textContent=label;
        const key=label+'|'+(window.innerWidth<=600)+'|'+(n===active);
        n.widths ??= new Map();
        if(!n.widths.has(key))n.widths.set(key,Math.ceil(n.text.getComputedTextLength())+3);
        const w=n.widths.get(key),h=15;
        const centered=clamp(n.sx-w/2,4,Math.max(4,width-w-4));
        const choices=[[centered,n.sy+11],[centered,n.sy-26],[n.sx+12,n.sy-8],[n.sx-w-12,n.sy-8],
          [n.sx+7,n.sy+7],[n.sx-w-7,n.sy+7],[n.sx+7,n.sy-21],[n.sx-w-7,n.sy-21]];
        const box=choices.map(([x,y])=>({x,y,w,h})).find(b=>b.x>=2 && b.x+w<=width-2 &&
          b.y>=2 && b.y+h<=height-2 && !placed.some(other=>intersects(b,other)));
        if(!box)continue;
        n.text.setAttribute('x',box.x-n.sx); n.text.setAttribute('y',box.y-n.sy+11);
        n.text.setAttribute('visibility','visible');placed.push(box);break;
      }
    }
    plus.disabled=zoom>=4;minus.disabled=zoom<=.62;
  }
  function update(next) {
    const {record,cursor=[],branchIndex=0,stepIndex=null,rootSelected=false}=next;
    if(!record?.root?.sim) return;
    const nextKey=record.id+'|'+cursor.join('/');
    const network=layer(record,cursor);
    if(!network)return;
    const newLevel=nextKey!==layerKey;
    const newStructure=newLevel || current?.level!==network.level ||
      network.nodes.length!==current.nodes.length || network.nodes.some((n,i)=>current.nodes[i].label!==n.label);
    const hadFocus=vertices.contains(document.activeElement);
    if(newStructure) {
      current=network;layerKey=nextKey;hot='';renderNodes();
    }
    const focusId=rootSelected?'root':stepIndex==null?'b'+branchIndex:'e'+branchIndex+'-'+stepIndex;
    state={branchIndex,stepIndex,rootSelected};
    active=current.nodes.find(n=>n.id===focusId) || current.nodes[0];
    if(newLevel)reset();
    if(currentKey!==focusId)bringIntoView(active);
    currentKey=focusId;
    kindLabel.textContent=active.kind==='branch'?(tones[active.tone] || kinds.branch):
      active.kind==='event'?'第 '+(active.step+1)+' 阶事件':kinds[active.kind];
    selectedTitle.textContent=active.label;
    const b=network.level.sim.branches[active.branch];
    const item=active.kind==='event'?b?.chain[active.step]:b;
    estimate.hidden=!item || !formatProbability;
    if(!estimate.hidden)estimate.textContent=(active.kind==='event'?'条件概率':'分支概率')+' · '+formatProbability(item);
    counter.textContent=current.count+' 条分支 · '+current.nodes.filter(n=>n.kind==='event').length+' 件事';
    paint();
    if(hadFocus && newStructure)active.el.focus({preventScroll:true});
  }
  diagram.addEventListener('keydown',e=>{
    if(['+','=','-','0'].includes(e.key)) {
      e.preventDefault();
      if(e.key==='0')reset();else scaleAt(e.key==='-'?1/1.3:1.3);
    }
  });
  diagram.addEventListener('wheel',e=>{
    if(!e.ctrlKey && !e.metaKey)return;
    e.preventDefault();
    const bounds=diagram.getBoundingClientRect();
    scaleAt(Math.exp(-clamp(e.deltaY,-140,140)*.01),e.clientX-bounds.left,e.clientY-bounds.top);
  },{passive:false});
  function point(e){const r=diagram.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  diagram.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    if(!pointers.size)dragged=false;
    const p=point(e);
    pointers.set(e.pointerId,{...p,startX:p.x,startY:p.y});
    // Capture on the hit target to preserve normal pointer-generated node clicks.
    e.target.setPointerCapture(e.pointerId);
  });
  diagram.addEventListener('pointermove',e=>{
    const old=pointers.get(e.pointerId);
    if(!old)return;
    const p=point(e),dx=p.x-old.x,dy=p.y-old.y;
    const other=[...pointers].find(([id])=>id!==e.pointerId)?.[1];
    if(other){
      const a=Math.hypot(old.x-other.x,old.y-other.y), b=Math.hypot(p.x-other.x,p.y-other.y);
      if(a>5&&b>5)scaleAt(b/a,(old.x+other.x)/2,(old.y+other.y)/2);
      ox+=dx/2;oy+=dy/2;dragged=true;
    }else if(dragged || Math.hypot(p.x-old.startX,p.y-old.startY)>4){
      ox+=dx;oy+=dy;dragged=true;
    }
    old.x=p.x;old.y=p.y;
    if(dragged){stage.dataset.dragging='true';schedule();}
  });
  function release(e) {
    pointers.delete(e.pointerId);
    if(!pointers.size) {
      if(dragged)movedAt=performance.now();
      delete stage.dataset.dragging;
    }
  }
  diagram.addEventListener('pointerup',release);diagram.addEventListener('pointercancel',release);
  const observer=new ResizeObserver(schedule);observer.observe(stage);
  return {update, destroy(){observer.disconnect();cancelAnimationFrame(frame);container.replaceChildren();}};
}
