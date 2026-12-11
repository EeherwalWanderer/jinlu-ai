(() => {
  "use strict";
  const bay = document.querySelector(".bay");
  const canvas = document.querySelector("#rain");
  const ctx = canvas.getContext("2d");
  const motion = document.querySelector("#motion");
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  const status = document.querySelector("#status");
  const levels = ["细雨", "阵雨", "骤雨"];
  const stations = [
    {heading:"山谷 · 漫开的底音", en:"DISTANT VALLEY", copy:"隔着一层雾，雨点合成低沉的沙声。远山将每一次敲击的边缘慢慢磨平。", cutoff:820, detail:.40, pitch:420},
    {heading:"林缘 · 叶尖的停顿", en:"FOREST EDGE", copy:"细碎的高音掠过针叶，积起的水珠偶尔落下，打断连绵的雨声。", cutoff:3900, detail:.82, pitch:1750},
    {heading:"水面 · 点状的回响", en:"WATER SURFACE", copy:"近处的雨滴敲开水面，短促的亮音从低低的水声里浮起。", cutoff:2100, detail:1.18, pitch:730}
  ];
  let level = 0;
  let place = 2;
  let paused = media.matches;
  let width = 0, height = 0, surface = 0;
  let visible = true, raf = 0, lastFrame = 0, clock = 0;
  const drops = Array.from({length:560}, () => ({
    x:Math.random(), y:Math.random(), depth:.26+Math.random()*.74
  }));
  const rings = Array.from({length:65}, () => ({
    x:Math.random(), y:Math.random(), phase:Math.random(), speed:.45+Math.random()*.6
  }));
  function draw() {
    if (!ctx || !width || !height) return;
    ctx.clearRect(0, 0, width, height);
    const count = Math.min(drops.length, Math.round(width * [.095,.19,.34][level]));
    ctx.strokeStyle = "#d9e4dd";
    ctx.lineWidth = .8;
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      ctx.globalAlpha = .08 + band*.051 + level*.018;
      for (let i = band; i < count; i += 3) {
        const p = drops[i];
        const fall = clock * (215 + p.depth*180 + level*82);
        const yy = (p.y*height + fall) % (height+32) - 16;
        const xx = ((p.x*width - fall*(.08+level*.025)) % (width+50) + width+50) % (width+50) - 15;
        const length = (6 + p.depth*10)*(1+level*.38);
        ctx.moveTo(xx, yy);
        ctx.lineTo(xx-length*(.08+level*.025), yy+length);
      }
      ctx.stroke();
    }
    const number = Math.min(rings.length, Math.round(width*[.018,.034,.055][level]));
    for (let j=0; j<number; j++) {
      const p=rings[j];
      const age=(p.phase+clock*p.speed*(1+level*.20))%1;
      const xx=p.x*width, yy=surface+p.y*(height-surface);
      const radius=.8+age*(4+p.y*18);
      ctx.globalAlpha=(1-age)*(.11+p.y*.13);
      ctx.beginPath();ctx.ellipse(xx,yy,radius,radius*(.10+.12*p.y),0,0,Math.PI*2);ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  function resize() {
    width=bay.clientWidth; height=bay.clientHeight;
    const ratio=Math.min(1.65,window.devicePixelRatio || 1);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    ctx?.setTransform(ratio,0,0,ratio,0,0);
    const artHeight=Math.max(width*1150/2000,height);
    surface=artHeight*.66+(height-artHeight)*(width<=720?.5:.58);
    draw();
  }
  function frame(now) {
    if (now-lastFrame>=32) {
      if(lastFrame) clock+=Math.min(.11,(now-lastFrame)/1000);
      lastFrame=now;
      draw();
    }
    raf=requestAnimationFrame(frame);
  }
  function animate() {
    cancelAnimationFrame(raf);lastFrame=0;
    if(ctx && !paused && visible && !document.hidden) raf=requestAnimationFrame(frame);
    else draw();
  }
  function syncMotion() {
    document.body.classList.toggle("still",paused);
    motion.setAttribute("aria-pressed",String(paused));
    motion.textContent=paused?"恢复动态":"暂停动态";
    animate();
  }
  motion.addEventListener("click",()=>{paused=!paused;syncMotion()});
  media.addEventListener("change",(event)=>{paused=event.matches;syncMotion()});
  if(window.ResizeObserver) new ResizeObserver(resize).observe(bay);
  else window.addEventListener("resize",resize);
  if(window.IntersectionObserver) new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;animate();
  }).observe(bay);

  let audio=null, master, filter, patterTimer, texture;
  let enabled=false, audioVersion=0;
  const soundButtons=[...document.querySelectorAll("[data-sound], .receiver")];
  function buildAudio() {
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio) throw new Error("missing audio");
    audio=new Audio();
    master=audio.createGain();master.gain.value=0;master.connect(audio.destination);
    const white=audio.createBuffer(1,audio.sampleRate*4,audio.sampleRate);
    const data=white.getChannelData(0);
    let slow=0;
    for(let i=0;i<data.length;i++){
      const sample=Math.random()*2-1;
      slow=.975*slow+.025*sample;
      data[i]=sample*.47+slow*2.4;
    }
    texture=audio.createBufferSource();
    texture.buffer=white;texture.loop=true;
    filter=audio.createBiquadFilter();filter.type="lowpass";filter.Q.value=.2;
    texture.connect(filter);filter.connect(master);texture.start();
  }
  function mix() {
    if(!audio)return;
    const now=audio.currentTime;
    filter.frequency.setTargetAtTime(stations[place].cutoff*(1+level*.27),now,.25);
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(enabled?[.19,.29,.42][level]:0,now,.07);
  }
  function patter() {
    clearTimeout(patterTimer);
    if(!enabled || document.hidden || !audio || audio.state!=="running")return;
    const st=stations[place], now=audio.currentTime;
    const osc=audio.createOscillator(), env=audio.createGain();
    const pitch=st.pitch*(.72+Math.random()*.82);
    osc.type="sine";osc.frequency.setValueAtTime(pitch,now);
    osc.frequency.exponentialRampToValueAtTime(pitch*.55,now+.08);
    env.gain.setValueAtTime(.001,now);
    env.gain.exponentialRampToValueAtTime((.036+Math.random()*.10)*st.detail,now+.005);
    env.gain.exponentialRampToValueAtTime(.0001,now+.11);
    osc.connect(env);env.connect(master);
    osc.onended=()=>{osc.disconnect();env.disconnect()};
    osc.start(now);osc.stop(now+.12);
    patterTimer=setTimeout(patter,(90+Math.random()*440)/(1+level*.78));
  }
  function showSound(error=false) {
    for(const btn of soundButtons){
      const label=error?"雨声暂不可用":(enabled?"关闭雨声":"开启雨声");
      btn.setAttribute("aria-pressed",String(enabled));
      const word=btn.querySelector(".sound-word");
      if(word) word.textContent=label;
      else {btn.setAttribute("aria-label","听音浮标，"+label);btn.title=label}
    }
  }
  async function toggleSound() {
    const version=++audioVersion;
    enabled=!enabled;
    showSound();
    try {
      if(enabled && !audio) buildAudio();
      if(enabled && audio.state!=="running") await audio.resume();
      if(version!==audioVersion) return;
      mix();patter();
      if(!enabled && audio){
        setTimeout(()=>{if(version===audioVersion&&!enabled)audio.suspend().catch(()=>{})},330);
      }
    } catch {
      if(version===audioVersion){enabled=false;mix();showSound(true);status.textContent="当前浏览器无法播放合成雨声。"}
    }
  }
  soundButtons.forEach(btn=>btn.addEventListener("click",toggleSound));
  document.addEventListener("visibilitychange",async ()=>{
    animate();
    if(!audio)return;
    if(document.hidden){clearTimeout(patterTimer);await audio.suspend().catch(()=>{})}
    else if(enabled){await audio.resume().catch(()=>{});patter()}
  });
  document.querySelectorAll("[data-level]").forEach(btn=>btn.addEventListener("click",()=>{
    level=Number(btn.dataset.level);
    document.querySelectorAll("button[data-level]").forEach(el=>el.setAttribute("aria-pressed",String(el===btn)));
    bay.dataset.level=String(level);
    mix();draw();status.textContent="雨势已调为"+levels[level]+"。";
  }));
  const plate=document.querySelector(".plate");
  document.querySelectorAll("button[data-place]").forEach(btn=>btn.addEventListener("click",()=>{
    place=Number(btn.dataset.place);
    const st=stations[place];
    document.querySelectorAll("button[data-place]").forEach(el=>el.setAttribute("aria-pressed",String(el===btn)));
    plate.dataset.place=String(place);
    document.querySelector("#plate-index").textContent="FIG. 0"+(place+1);
    document.querySelector("#plate-title").textContent=st.heading;
    document.querySelector("#caption-en").textContent=st.en;
    document.querySelector("#plate-copy").textContent=st.copy;
    mix();patter();
  }));
  resize();syncMotion();
})();
