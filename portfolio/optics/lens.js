(() => {
  "use strict";
  const TAU=Math.PI*2;
  const radius=[1.03,.88,1.15,1.40,1.15,1.45];
  const packed=[-1.04,-.85,-.64,-.09,.48,.84];
  const offset=[-3.70,-2.56,-1.15,.17,1.84,3.25];
  const rings=[
    // group, local centre, outside radius, bore, depth, material
    [0,-.025,1.02,.66,.17,1],[0,.09,.95,.69,.075,0],[0,-.13,.88,.70,.09,4],
    [1,0,.91,.74,.095,1],
    [2,0,1.16,.91,.15,0],[2,.075,1.105,.94,.046,5],[2,-.073,1.12,.93,.038,1],
    [3,-.39,1.16,.92,.17,0],[3,-.28,1.30,.95,.095,1],[3,-.217,1.345,.94,.035,5],
    [3,.00,1.405,.99,.42,2],[3,.256,1.345,1.05,.12,6],[3,.324,1.34,1.055,.025,1],[3,.362,1.30,1.052,.064,0],
    [4,-.018,1.145,1.055,.079,4],
    [5,-.21,1.30,1.12,.16,0],[5,-.12,1.435,1.14,.065,1],[5,.001,1.46,1.14,.21,2],
    [5,.15,1.455,1.12,.153,3],[5,.23,1.44,1.397,.022,1],[5,.193,1.127,1.081,.06,0]
  ];
  const glass=[
    [1,0,.79,.16,1],[4,0,1.10,.15,2],[5,.035,1.12,.155,0]
  ];
  const specs=[2.8,5.6,11,16];
  const opening=value=>.14+.68*Math.pow(2.8/value,.85);
  function makeLabels(){
    const face=document.createElement("canvas");face.width=face.height=850;
    const c=face.getContext("2d");c.translate(425,425);
    c.fillStyle="#e1e2cb";c.textAlign="center";c.textBaseline="middle";
    function arc(text,angle,r,step){
      for(let i=0;i<text.length;i++){
        const a=angle+(i-(text.length-1)/2)*step;
        c.save();c.rotate(a);c.fillText(text[i],0,-r);c.restore();
      }
    }
    c.font="bold 17px Arial";arc("OFF AXIS  /  FIELD OPTICS",-.25,321,.050);
    c.font="bold 17px Arial";arc("OA—50   1:2.8   Ø67",Math.PI,323,.053);
    c.fillStyle="#eda752";arc("●",1.4,321,.04);
    const scale=document.createElement("canvas");scale.width=1024;scale.height=128;
    const s=scale.getContext("2d");s.fillStyle="#efe8ce";s.font="bold 31px Arial";s.textAlign="center";
    const stops=["∞","10","5","3","2","1.5","1",".75",".5",".4","0.35","m"];
    for(let i=0;i<60;i++){const x=i*1024/60;s.fillRect(x,88,2,i%5===0?35:14)}
    stops.forEach((v,i)=>s.fillText(v,(i+.25)*1024/12,73));
    return {face,scale};
  }
  function transform(s,w,h){
    const sy=Math.sin(s.yaw),cy=Math.cos(s.yaw),sz=Math.sin(s.tilt),cz=Math.cos(s.tilt);
    function world(x,y,z){const xx=cy*x+sy*z;return [cz*xx-sz*y,sz*xx+cz*y,-sy*x+cy*z]}
    const groupZ=g=>packed[g]+offset[g]*s.spread;
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(let g=0;g<6;g++)for(let i=0;i<32;i++)for(const dz of [g===3?-.48:-.22,g===3?.40:.25]){
      const a=i*TAU/32, q=world(radius[g]*Math.cos(a),radius[g]*Math.sin(a),groupZ(g)+dz);
      const f=16/(16-q[2]);minX=Math.min(minX,q[0]*f);maxX=Math.max(maxX,q[0]*f);minY=Math.min(minY,q[1]*f);maxY=Math.max(maxY,q[1]*f);
    }
    const mobile=w/h<1.05;
    const scale=Math.min(w*(mobile?.94:.84)/(maxX-minX),h*(mobile?.72:.81)/(maxY-minY),w*.24);
    const cx=(minX+maxX)/2,cy2=(minY+maxY)/2;
    function point(x,y,z,g){const p=world(x,y,z+groupZ(g)),f=16/(16-p[2]);return [w*.5+(f*p[0]-cx)*scale,h*.53-(f*p[1]-cy2)*scale,p[2]]}
    return {sy,cy,sz,cz,scale,cx,cy2,point,world,groupZ};
  }
  function buildMesh(stop,n=128){
    const out=[];let group=0,mat=0;
    function add(p,norm){out.push(...p,...norm,mat,group)}
    function vertex(r,z,a,rad,nz){add([r*Math.cos(a),r*Math.sin(a),z],[rad*Math.cos(a),rad*Math.sin(a),nz])}
    function lathe(points,smooth=false){
      for(let j=0;j<points.length-1;j++){
        const [r1,z1]=points[j],[r2,z2]=points[j+1],dr=r2-r1,dz=z2-z1,len=Math.hypot(dr,dz);
        if(!len)continue;
        const n1=smooth&&points[j].length>2?points[j].slice(2):[-dz/len,dr/len];
        const n2=smooth&&points[j+1].length>2?points[j+1].slice(2):n1;
        for(let i=0;i<n;i++){
          const a=TAU*i/n,b=TAU*(i+1)/n;
          vertex(r1,z1,a,...n1);vertex(r2,z2,a,...n2);vertex(r2,z2,b,...n2);
          vertex(r1,z1,a,...n1);vertex(r2,z2,b,...n2);vertex(r1,z1,b,...n1);
        }
      }
    }
    for(const [g,z,r,inner,d,m] of rings){
      group=g;mat=m;const e=Math.min(d*.22,.026,(r-inner)*.30),f=z+d/2,b=z-d/2;
      lathe([[inner,f-e],[inner+e,f],[r-e,f],[r,f-e],[r,b+e],[r-e,b],[inner+e,b],[inner,b+e],[inner,f-e]]);
    }
    for(const [g,z,r,sag,c] of glass){
      group=g;mat=8+c;
      for(const side of [1,-1]){
        const p=[];for(let j=0;j<=18;j++){
          const u=j/18,rr=r*u,zz=z+side*(.022+sag*(1-u*u));
          const slope=2*sag*u/r,mag=Math.hypot(1,slope);
          p.push([rr,zz,slope/mag,side/mag]);
        }
        lathe(p,true);
      }
      lathe([[r,z+.025],[r,z-.025]]);
    }
    function vxy(a,r,z){return [Math.cos(a)*r,Math.sin(a)*r,z]}
    const hole=opening(stop);group=2;
    for(const side of [1,-1]) for(let i=0;i<9;i++){
      const a=i*TAU/9,b=(i+1)*TAU/9;
      mat=7+i*.055;
      const p=[vxy(a,hole,side*.057),vxy(b,hole,side*.057),vxy(b+.35,.73,side*.057),vxy(b+.47,.998,side*.057),vxy(a+.47,.998,side*.057),vxy(a+.35,.73,side*.057)];
      for(let j=1;j<p.length-1;j++)for(const q of [p[0],p[j],p[j+1]])add(q,[0,0,side]);
    }
    function disk(x,y,z,r,material){
      mat=material;for(let i=0;i<20;i++){const a=i*TAU/20,b=(i+1)*TAU/20;
        for(const p of [[x,y,z],[x+r*Math.cos(a),y+r*Math.sin(a),z],[x+r*Math.cos(b),y+r*Math.sin(b),z]])add(p,[0,0,1])
      }
    }
    for(const g of [0,2]){
      group=g;
      for(let i=0;i<(g===0?6:4);i++){
        const a=i*TAU/(g===0?6:4)+.25,x=(g===0?.83:1.025)*Math.cos(a),y=(g===0?.83:1.025)*Math.sin(a),z=g===0?.132:.103;
        disk(x,y,z,.042,1);mat=0;
        const d=.029;for(const [dx,dy] of [[-d,-.007],[d,-.007],[d,.007],[-d,-.007],[d,.007],[-d,.007]])add([x+dx,y+dy,z+.002],[0,0,1]);
      }
    }
    return new Float32Array(out);
  }
  const vs=`attribute vec3 ap,an;attribute float am,ag;
  uniform vec4 urot;uniform vec2 uscreen,ucenter;uniform float uscale,uspread;
  varying vec3 p,n,local;varying float material;
  vec3 rot(vec3 v){float x=urot.y*v.x+urot.x*v.z;return vec3(urot.w*x-urot.z*v.y,urot.z*x+urot.w*v.y,-urot.x*v.x+urot.y*v.z);}
  float axial(){if(ag<.5)return -1.04-3.70*uspread;if(ag<1.5)return -.85-2.56*uspread;if(ag<2.5)return -.64-1.15*uspread;if(ag<3.5)return -.09+.17*uspread;if(ag<4.5)return .48+1.84*uspread;return .84+3.25*uspread;}
  void main(){local=ap;material=am;n=rot(an);p=rot(ap+vec3(0.,0.,axial()));float d=16.-p.z;vec2 xy=(p.xy*16.-ucenter*d)*2.*uscale/uscreen;xy.y-=.06*d;gl_Position=vec4(xy,1.46154*d-14.76923,d);}`;
  const fs=`precision highp float;
  varying vec3 p,n,local;varying float material;uniform vec4 urot;uniform sampler2D face,scaleTex;
  vec3 rot(vec3 v){float x=urot.y*v.x+urot.x*v.z;return vec3(urot.w*x-urot.z*v.y,urot.z*x+urot.w*v.y,-urot.x*v.x+urot.y*v.z);}
  float rect(vec2 p,vec2 halfsize,float soft){vec2 d=abs(p)-halfsize;return 1.-smoothstep(-soft,soft,max(d.x,d.y));}
  vec3 studio(vec3 r){
    vec3 c=mix(vec3(.032,.042,.054),vec3(.40,.46,.48),smoothstep(-.6,1.,r.y));
    c+=vec3(.95,.97,1.)*rect(vec2(r.x+.40,r.y-.51),vec2(.18,.42),.075)*smoothstep(-.4,.3,r.z);
    c+=vec3(.88,.87,.74)*rect(vec2(r.x-.66,r.y-.12),vec2(.055,.63),.045);
    c+=vec3(.45,.59,.77)*rect(vec2(r.x+.84,r.y+.2),vec2(.08,.44),.05);
    c+=vec3(.21,.22,.09)*(1.-smoothstep(-.96,-.47,r.y));return c;
  }
  void main(){
    vec3 N=normalize(n);vec3 V=normalize(vec3(0.,0.,16.)-p);
    float ang=atan(local.y,local.x),ra=length(local.xy),M=floor(material+.001);
    if((M==2. || M==6.) && abs(dot(N,rot(vec3(0.,0.,1.))))<.38){
      float fluting=sin(ang*134.);N=normalize(N+rot(vec3(-sin(ang),cos(ang),0.))*fluting*(M==2.?.24:.027));
    }
    if((M==1. || M==4. || M==5.) && abs(dot(N,rot(vec3(0.,0.,1.))))>.75){
      N=normalize(N+rot(vec3(cos(ang),sin(ang),0.))*(.16+.038*sin(ra*235.)));
    }
    vec3 R=reflect(-V,N);vec3 env=studio(R);float ndl=max(dot(N,normalize(vec3(-.36,.81,.58))),0.);
    float fres=pow(1.-clamp(abs(dot(N,V)),0.,1.),2.35);
    vec3 c;
    if(M>=8.){
      float rad=ra/(M==8.?1.12:(M==9.?.79:1.10));
      vec3 deep=M==8.?vec3(.018,.09,.105):(M==9.?vec3(.027,.18,.19):vec3(.12,.069,.22));
      vec3 edge=M==10.?vec3(.30,.27,.60):vec3(.035,.36,.40);
      float tint=.5+.5*sin(ang*2.+rad*6.0+R.x*4.);
      c=mix(deep,edge,.18+.55*rad)+fres*vec3(.06,.16,.18);
      c+=mix(vec3(.13,.19,.32),vec3(.12,.26,.23),tint)*(.22+.78*rad)*(.42+.58*sin(rad*11.5+R.y*4.));
      c+=vec3(.11,.04,.20)*smoothstep(.45,.98,rad)*(.4+.6*sin(rad*58.));
      c+=env*vec3(.22,.31,.36)*(.25+.63*rad);
      float sheen=rect(vec2(R.x+.39,R.y-.51),vec2(.21,.13),.06)*smoothstep(-.5,.6,R.z);
      c+=sheen*vec3(.38,.58,.55);
      c*=1.-.24*exp(-35.*abs(rad-.96));
      c*=.46+.54*smoothstep(.16,.92,rad);
      float card=rect(vec2((local.x-.39*local.y)/1.04,local.y+.19*local.x-.54),vec2(.61,.079),.022);
      c+=card*vec3(.23,.32,.32)*(.56+.44*rad);
      c+=vec3(.16,.18,.32)*(1.-smoothstep(.006,.022,abs(rad-.83)))*(.38+.62*tint);
    }else if(M==1. || M==4.){
      c=vec3(.23,.265,.26)*(.57+ndl*.59)+env*(M==1.?.76:.54)+fres*.14;
      c*=.97+.025*sin(local.z*940.+ang*2.);
    }else if(M==5. || M==7.){
      float blade=fract(material)*1.4;
      c=vec3(.78,.29,.068)*(.45+.4*ndl+blade*.30)+env*vec3(.38,.25,.13)+fres*.07;
      if(M==7.)c*=.91+.045*sin(ang*156.+ra*81.);
    }else{
      c=vec3(.062,.073,.073)*(.68+.73*ndl)+env*(.20+.08*fres)+fres*.092;
      if(M==2.)c*=.82+.18*smoothstep(-.9,.45,sin(ang*134.));
      if(M==3. && abs(dot(N,rot(vec3(0.,0.,1.))))>.9){
        vec4 ink=texture2D(face,vec2(.5+local.x/3.42,.5-local.y/3.42));c=mix(c,ink.rgb,ink.a);
        c+=.01*sin(ra*740.);
      }
      if(M==6.){
        vec4 ink=texture2D(scaleTex,vec2(fract(ang/6.28318+.5),clamp((.316-local.z)/.12,0.,1.)));
        c=mix(c,ink.rgb,ink.a);
      }
    }
    gl_FragColor=vec4(clamp(c,0.,1.),1.);
  }`;
  function webgl(canvas,labels){
    const gl=canvas.getContext("webgl",{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false});
    if(!gl)return null;
    function shader(type,code){const sh=gl.createShader(type);gl.shaderSource(sh,code);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh}
    const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vs));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
    for(const [a,size,offset] of [["ap",3,0],["an",3,3],["am",1,6],["ag",1,7]]){const i=gl.getAttribLocation(prog,a);gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,32,offset*4)}
    for(const [i,key,name] of [[0,"face","face"],[1,"scale","scaleTex"]]){
      const tex=gl.createTexture();gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,labels[key]);
      for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE);
      for(const p of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
      gl.uniform1i(gl.getUniformLocation(prog,name),i);
    }
    const u={};for(const k of ["urot","uscreen","ucenter","uscale","uspread"])u[k]=gl.getUniformLocation(prog,k);
    gl.enable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);
    let stop=0,count=0;
    return (s,w,h,t)=>{
      if(s.stop!==stop){const data=buildMesh(s.stop);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);count=data.length/8;stop=s.stop}
      gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(u.urot,t.sy,t.cy,t.sz,t.cz);gl.uniform2f(u.uscreen,w,h);gl.uniform2f(u.ucenter,t.cx,t.cy2);
      gl.uniform1f(u.uscale,t.scale);gl.uniform1f(u.uspread,s.spread);gl.drawArrays(gl.TRIANGLES,0,count);
    };
  }
  window.OffAxisLens={transform,webgl,makeLabels,opening,rings,glass,specs};
})();
