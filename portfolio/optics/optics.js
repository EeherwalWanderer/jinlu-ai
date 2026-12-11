(() => {
  "use strict";
  const Lens=window.OffAxisLens, tau=2*Math.PI;
  let canvas=document.querySelector("#model");
  const assembly=document.querySelector(".travel"), slider=document.querySelector("#spread"), stopSelect=document.querySelector("#stop");
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const initial=.68,baseYaw=-1.06,baseTilt=.37;
  const state={spread:initial,stop:5.6,yaw:baseYaw,tilt:baseTilt};
  const labels=Lens.makeLabels();
  function software(canvas){
    const c=canvas.getContext("2d");
    const colors=["#252b2c","#a5afa8","#252a29","#23292a","#64746e","#ce642d","#292e2d"];
    function polygon(arr,fill){c.beginPath();arr.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=fill;c.fill()}
    return (s,w,h,t)=>{
      c.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);c.clearRect(0,0,w,h);
      const order=[];
      for(const [g,z,r,b,d,m] of Lens.rings)order.push({g,z,r,b,d,m,kind:"ring"});
      for(const [g,z,r,sag,col] of Lens.glass)order.push({g,z,r,col,kind:"glass"});
      order.push({kind:"blades",g:2,z:0,r:1});
      order.sort((a,b)=>t.point(0,0,a.z,a.g)[2]-t.point(0,0,b.z,b.g)[2]);
      const n=100, sign=t.cy>=0?1:-1;
      for(const v of order){
        const {g,z,r}=v,at=(rad,a,zz)=>t.point(rad*Math.cos(a),rad*Math.sin(a),zz,g);
        const contour=(r,z)=>Array.from({length:n},(_,i)=>at(r,i*tau/n,z));
        if(v.kind==="ring"){
          const sides=[];
          for(let i=0;i<n;i++){
            const a=i*tau/n,b=(i+1)*tau/n,light=t.world(Math.cos(a),Math.sin(a),0),dark=v.m===1||v.m===4?110:(v.m===5?107:33);
            const spec=Math.pow(Math.max(0,light[0]*-.68+light[1]*.62+light[2]*.41),7);
            let val=dark*(.7+Math.max(-.36,light[1])*.65)+spec*(v.m===1?110:55);
            if(v.m===2)val+=(i%2?-13:11);
            const col=v.m===5?[val*1.8,val*.83,val*.38]:[val*.96,val*1.01,val];
            const face=[at(r,a,z-v.d/2),at(r,b,z-v.d/2),at(r,b,z+v.d/2),at(r,a,z+v.d/2)];
            sides.push({face,col:"rgb("+col.map(v=>Math.max(0,Math.min(255,Math.round(v)))).join(",")+")",depth:face.reduce((sum,q)=>sum+q[2],0)});
          }
          sides.sort((a,b)=>a.depth-b.depth).forEach(side=>polygon(side.face,side.col));
          const front=z+sign*v.d/2,q=t.point(0,0,front,g),xx=t.point(1,0,front,g),yy=t.point(0,1,front,g);
          c.save();c.transform(xx[0]-q[0],xx[1]-q[1],yy[0]-q[0],yy[1]-q[1],q[0],q[1]);
          const grad=c.createLinearGradient(-r,r,r,-r);
          grad.addColorStop(0,v.m===1?"#4e585b":colors[v.m]);grad.addColorStop(.40,v.m===1?"#e5e8df":(v.m===5?"#f09350":"#56615f"));grad.addColorStop(.52,colors[v.m]);grad.addColorStop(1,v.m===1?"#828786":colors[v.m]);
          c.beginPath();c.arc(0,0,r,0,tau);c.arc(0,0,v.b,0,tau,true);c.fillStyle=grad;c.fill("evenodd");
          c.lineWidth=.011;c.strokeStyle="#a7ac995d";c.stroke();if(v.m===3&&sign>0){c.scale(1,-1);c.drawImage(labels.face,-1.71,-1.71,3.42,3.42)}
          c.restore();
        }else if(v.kind==="glass"){
          const q=t.point(0,0,z,g),xx=t.point(1,0,z,g),yy=t.point(0,1,z,g);
          c.save();c.transform(xx[0]-q[0],xx[1]-q[1],yy[0]-q[0],yy[1]-q[1],q[0],q[1]);
          c.beginPath();c.arc(0,0,r,0,tau);c.clip();
          const grad=c.createRadialGradient(-r*.18,r*.31,r*.05,0,0,r*1.02);
          const col=v.col===2?["#181831","#354966","#494775","#927caf","#37434e"]:["#07171e","#173e4c","#337374","#678d92","#172a32"];
          [.04,.32,.68,.92,1].forEach((v,i)=>grad.addColorStop(v,col[i]));
          c.fillStyle=grad;c.fillRect(-r,-r,r*2,r*2);
          c.strokeStyle=v.col===2?"#94adb65c":"#9ca4d07c";c.lineWidth=.021;for(const r2 of [.87,.90,.97]){c.beginPath();c.arc(0,0,r*r2,0,tau);c.stroke()}
          c.rotate(-.45);const g2=c.createLinearGradient(0,0,0,r);g2.addColorStop(0,"#a2cada00");g2.addColorStop(.55,"#a2cad95c");g2.addColorStop(1,"#b9c1d27d");c.fillStyle=g2;c.fillRect(-r*.61,r*.38,r*1.18,r*.26);
          c.restore();
        }else{
          const hole=Lens.opening(s.stop);
          for(let i=0;i<9;i++){const a=i*tau/9,b=(i+1)*tau/9;polygon([at(hole,a,z),at(hole,b,z),at(.73,b+.35,z),at(1,b+.47,z),at(1,a+.47,z),at(.73,a+.35,z)],"hsl(22 61% "+(40+i*2)+"%)")}
        }
      }
    };
  }
  let render;
  try{render=Lens.webgl(canvas,labels)}catch{render=null}
  function useSoftware(){
    const fresh=canvas.cloneNode(false);canvas.replaceWith(fresh);canvas=fresh;render=software(canvas);
    canvas.dataset.renderer="canvas-3d";
  }
  if(render)canvas.dataset.renderer="webgl";else useSoftware();
  let drawId=0,w=0,h=0,manualPose=false,lastNarrow=null;
  function draw(){
    drawId=0;if(!w||!h)return;
    const t=Lens.transform(state,w,h);render(state,w,h,t);
  }
  function invalidate(){if(!drawId)drawId=requestAnimationFrame(draw)}
  function resize(){
    const b=canvas.getBoundingClientRect();w=b.width;h=b.height;
    const narrow=w/h<1.05;
    if(narrow!==lastNarrow&&!manualPose)state.tilt=narrow?.88:baseTilt;
    lastNarrow=narrow;
    const dpr=Math.min(1.65,devicePixelRatio||1);
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);invalidate();sectionDraw();
  }
  let introId=0;
  function finishIntro(){cancelAnimationFrame(introId);introId=0}
  function spread(p){state.spread=Math.max(0,Math.min(1,p));const val=Math.round(state.spread*100);slider.value=val;document.querySelector("#spread-out").textContent=val+"%";invalidate()}
  slider.addEventListener("input",()=>{finishIntro();spread(Number(slider.value)/100)});
  stopSelect.addEventListener("change",()=>{finishIntro();state.stop=Number(stopSelect.value.slice(2));invalidate();sectionDraw()});
  const tiltForSize=()=>w/h<1.05?.88:baseTilt;
  function reset(){
    finishIntro();manualPose=false;state.yaw=baseYaw;state.tilt=tiltForSize();stopSelect.value="f/5.6";state.stop=5.6;spread(initial);sectionDraw();
  }
  document.querySelector("#reset").addEventListener("click",reset);
  function rotate(dx,dy){
    finishIntro();manualPose=true;state.yaw+=dx;state.tilt=Math.max(-1.35,Math.min(1.35,state.tilt+dy));invalidate();
  }
  let pointer=null;
  function bindCanvas(){
    canvas.addEventListener("pointerdown",e=>{
      if(e.button!==0||!e.isPrimary)return;
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
      canvas.setPointerCapture(e.pointerId);canvas.classList.add("drag");finishIntro();
    });
    canvas.addEventListener("pointermove",e=>{
      if(!pointer||e.pointerId!==pointer.id)return;
      rotate((e.clientX-pointer.x)*.008,(pointer.y-e.clientY)*.007);
      pointer.x=e.clientX;pointer.y=e.clientY;
    });
    const ended=()=>{pointer=null;canvas.classList.remove("drag")};
    canvas.addEventListener("lostpointercapture",ended);canvas.addEventListener("pointercancel",ended);
    canvas.addEventListener("keydown",e=>{
      if(e.key==="Home"){e.preventDefault();reset();return}
      const step=e.shiftKey?.24:.09,delta={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,step],ArrowDown:[0,-step]}[e.key];
      if(delta){e.preventDefault();rotate(...delta)}
    });
  }
  bindCanvas();
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();useSoftware();bindCanvas();resize()},{once:true});
  let lastScroll=scrollY;
  addEventListener("scroll",()=>{
    const yy=scrollY,range=assembly.offsetHeight-document.querySelector(".sticky").offsetHeight;
    if(reduced.matches||Math.abs(yy-lastScroll)<1||range<=0)return;
    lastScroll=yy;
    if(yy>assembly.offsetTop+range+2 || yy<assembly.offsetTop)return;
    finishIntro();const t=Math.max(0,Math.min(1,(yy-assembly.offsetTop)/range));
    manualPose=false;
    const approach=t<.36;
    const raw=approach?t/.36:(t-.36)/.64;
    const eased=raw*raw*(3-2*raw);
    spread(approach?initial+(.10-initial)*eased:.10+.90*eased);
    state.yaw=approach?baseYaw+(.57)*eased:-.49-.96*eased;
    state.tilt=tiltForSize()-(approach?.12*eased:.12+.11*eased);invalidate();
  },{passive:true});
  const details=[
    ["MOUNT","卡口","后端的金属卡口把镜头固定在机身上。内圈留出光路，外围的螺钉将它锁在镜筒上。"],
    ["REAR ELEMENT","后镜组","最靠近机身的镜片接过前方汇来的光束，把它送向成像面。"],
    ["IRIS DIAPHRAGM","光圈组","九片交叠的叶片围成通光孔。调大 f 值，孔径随之收紧。"],
    ["FOCUS BARREL","对焦筒","细密的滚花给手指提供摩擦力。对焦时，镜筒引导内部镜组沿光轴移动。"],
    ["CORRECTOR","校正片","这片薄透镜与前镜组配合，调整经过不同区域的光线。倾斜观察，表面会映出紫色镀膜的光泽。"],
    ["FRONT ELEMENT","前镜组","最先接住入射光的凸面镜片。弧面决定光线进入镜筒时的偏折，镀膜压低表面的反光。"]
  ];
  let selected=5;
  const sec=document.querySelector("#section");
  function sectionDraw(){
    const b=sec.getBoundingClientRect(),sw=b.width,sh=b.height;
    if(!sw||!sh)return;
    const dpr=Math.min(2,devicePixelRatio||1);sec.width=Math.round(sw*dpr);sec.height=Math.round(sh*dpr);
    const c=sec.getContext("2d");c.scale(dpr,dpr);
    const baseY=sh*.54,scl=Math.min(sw/9,sh/3.8),xs=[2.85,1.78,.74,-.42,-1.5,-2.7];
    const x=v=>sw/2+v*scl,y=v=>baseY-v*scl;
    function path(pts,stroke,fill){c.beginPath();pts.forEach(([xx,yy],i)=>i?c.lineTo(x(xx),y(yy)):c.moveTo(x(xx),y(yy)));if(fill){c.closePath();c.fillStyle=fill;c.fill()}c.strokeStyle=stroke;c.stroke()}
    c.setLineDash([4,5]);path([[-4.25,0],[4.25,0]],"#73816c");c.setLineDash([]);c.lineWidth=1;
    for(let g=0;g<6;g++){
      const xx=xs[g],ink=g===selected?"#e3f152":"#8c9a89",fill=g===selected?"#dce95745":"#7c92832c";
      for(const [id,zz,r,inner,d] of Lens.rings.filter(v=>v[0]===g)){
        for(const side of [-1,1])path([[xx-zz-d/2,side*inner],[xx-zz-d/2,side*r],[xx-zz+d/2,side*r],[xx-zz+d/2,side*inner]],ink,fill);
      }
      for(const [id,zz,r,sag] of Lens.glass.filter(v=>v[0]===g)){
        const line=[];for(const side of [-1,1])for(let i=0;i<=22;i++){const u=side*(i/11-1);line.push([xx-zz+side*(.025+sag*(1-u*u)),u*r])}path(line,ink,fill);
      }
      if(g===2)for(const side of [-1,1])path([[xx-.03,side],[xx+.03,side],[xx+.03,side*Lens.opening(state.stop)],[xx-.03,side*Lens.opening(state.stop)]],ink,fill);
      c.fillStyle=ink;c.font="10px monospace";c.textAlign="center";c.fillText("0"+(6-g),x(xx),Math.min(sh-8,y(-1.65)));
    }
  }
  document.querySelectorAll(".tabs button").forEach(btn=>btn.addEventListener("click",()=>{
    selected=Number(btn.dataset.index);
    document.querySelectorAll(".tabs button").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));
    const [term,part,explain]=details[selected];
    for(const [id,value] of Object.entries({term,part,explain}))document.querySelector("#"+id).textContent=value;
    sectionDraw();
  }));
  resize();state.tilt=tiltForSize();invalidate();
  if(window.ResizeObserver){new ResizeObserver(resize).observe(document.querySelector(".stage"));new ResizeObserver(sectionDraw).observe(sec.parentNode)}
  else addEventListener("resize",resize);
  if(!reduced.matches && scrollY<2){
    const start=performance.now();
    function intro(now){
      const t=Math.min(1,(now-start)/1250),ease=1-Math.pow(1-t,3);
      spread(.18+(initial-.18)*ease);if(t<1)introId=requestAnimationFrame(intro);
    }
    introId=requestAnimationFrame(intro);
  }
  reduced.addEventListener("change",()=>{finishIntro();invalidate()});
})();
