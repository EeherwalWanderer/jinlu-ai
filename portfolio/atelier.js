(() => {
  "use strict";

  const canvas = document.getElementById("atelier");
  if (!canvas) return;
  const output = canvas.getContext("2d");
  if (!output) return;
  const width = 352;
  const height = 240;
  const painting = document.createElement("canvas");
  painting.width = width;
  painting.height = height;
  const ctx = painting.getContext("2d");

  const ink = "#423743";
  const plum = "#65505a";
  const shadow = "#815c5d";
  const cream = "#f6d7a6";
  const light = "#ffe9bc";
  const terra = "#bf765f";
  const gold = "#edb56d";
  let seed = 49612;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  function rect(color, x, y, w, h = 1) {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }
  function dot(color, x, y) { rect(color, x, y, 1); }
  function line(color, x, y, endX, endY, size = 1) {
    x = Math.round(x); y = Math.round(y);
    endX = Math.round(endX); endY = Math.round(endY);
    const dx = Math.abs(endX - x), dy = -Math.abs(endY - y);
    const stepX = x < endX ? 1 : -1, stepY = y < endY ? 1 : -1;
    let err = dx + dy;
    while (true) {
      rect(color, x, y, size, size);
      if (x === endX && y === endY) break;
      const twice = 2 * err;
      if (twice >= dy) { err += dy; x += stepX; }
      if (twice <= dx) { err += dx; y += stepY; }
    }
  }
  // Scan conversion keeps every diagonal, including the window arch, on the pixel grid.
  function poly(color, points) {
    const ys = points.map(p => p[1]);
    for (let y = Math.min(...ys); y < Math.max(...ys); y++) {
      const edges = [];
      for (let i = 0; i < points.length; i++) {
        const a = points[i], b = points[(i + 1) % points.length];
        if ((y + .5 >= a[1]) === (y + .5 >= b[1])) continue;
        edges.push(a[0] + (y + .5 - a[1]) * (b[0] - a[0]) / (b[1] - a[1]));
      }
      edges.sort((a,b) => a - b);
      for (let i = 0; i < edges.length; i += 2) {
        const x = Math.round(edges[i]);
        rect(color, x, y, Math.round(edges[i + 1]) - x);
      }
    }
  }
  function oval(color, cx, cy, rx, ry) {
    for (let dy = -ry; dy <= ry; dy++) {
      const dx = Math.round(rx * Math.sqrt(Math.max(0, 1 - dy * dy / ((ry + .3) ** 2))));
      rect(color, cx - dx, cy + dy, dx * 2 + 1);
    }
  }
  function bevel(x, y, w, h, cut, color) {
    poly(color, [[x + cut,y],[x+w-cut,y],[x+w,y+cut],[x+w,y+h-cut],
      [x+w-cut,y+h],[x+cut,y+h],[x,y+h-cut],[x,y+cut]]);
  }
  function wall() {
    rect("#d6a58f",0,0,width,height);
    poly("#e1b298",[[0,0],[189,0],[155,147],[0,147]]);
    rect("#e6b99c",0,0,9,155);
    rect("#c99383",9,0,2,155);
    rect("#eac1a1",12,0,2,155);
    // Sparse, clustered flecks in the plaster.
    for (let n = 0; n < 560; n++) {
      const x = Math.floor(random()*width), y = Math.floor(random()*157);
      rect(random() < .54 ? "#e8bca0" : "#ce9c8a",x,y,random() < .18 ? 2 : 1);
    }
    for (const [x,y] of [[19,67],[150,45],[169,30],[173,106],[127,15],[313,111]]) {
      line("#cc9b87",x,y,x+3,y); dot("#edc5a6",x+1,y+1);
    }
    // Low timber panelling follows the line of the sill.
    rect("#986d67",0,138,352,24);
    rect("#b38170",0,140,352,2);
    rect("#ca9b81",0,136,352,2);
    rect(shadow,0,143,352,1);
    for (let x = 15; x < width; x += 35) {
      rect("#805c5b",x,145,1,17); rect("#c18d77",x+1,145,1,17);
    }
  }

  const wx = 190, wy = 8, ww = 134, wh = 128;
  function arch(x,y,w,h,color,rise) {
    for (let row = 0; row < h; row++) {
      const half = w / 2;
      const inset = row >= rise ? 0 : Math.round(half * (1 - Math.sqrt(1-((rise-row-.45)/rise)**2)));
      rect(color, x+inset,y+row,w-2*inset);
    }
  }
  function windowView() {
    arch(wx+4,wy+3,ww+2,wh+2,"#c38f80",46);
    arch(wx-2,wy-2,ww+4,wh+3,"#edc6a2",48);
    arch(wx,wy,ww,wh,plum,46);
    arch(wx+2,wy+2,ww-4,wh-2,"#bc8c76",44);
    arch(wx+5,wy+4,ww-10,wh-5,"#f0c79b",42);
    arch(wx+7,wy+6,ww-14,wh-8,shadow,40);
    const x = 199, y = 16, w = 116, h = 117;
    const bands = ["#b598aa","#c9a3ac","#d6abb0","#e9b6ab","#f2c1a8","#f6cda7","#f9d7ad"];
    for (let row = 0; row < h; row++) {
      const inset = row >= 36 ? 0 : Math.round(58 * (1-Math.sqrt(1-((36-row-.45)/36)**2)));
      rect(bands[Math.min(6,Math.floor(row/13))],x+inset,y+row,w-2*inset);
    }
    // Layered evening cloud banks and the sun above the distant rooftops.
    for (const [cx,cy,cw] of [[238,40,12],[244,39,13],[267,47,22],[276,45,10],[209,57,25],[216,55,11],[237,72,15],[295,62,16],[205,86,28]]) {
      rect("#f5c9b0",cx,cy,cw,2); rect("#fbe0b8",cx+1,cy,cw-3);
    }
    oval("#ffe5b0",276,71,13,13); oval("#fff2c8",275,69,10,10);
    rect("#f7c8a9",264,77,15,1);
    poly("#c9a2a6",[[199,99],[213,92],[222,92],[237,83],[245,85],[253,77],[269,88],[282,80],[290,80],[306,71],[315,72],[315,133],[199,133]]);
    let bx = 199;
    while (bx < 315) {
      const bw = Math.min(315-bx,Math.floor(4+random()*9));
      const by = 93+Math.floor(random()*15);
      rect("#b6949b",bx,by,bw,132-by);
      if (bw>5) rect("#b6949b",bx+2,by-3,bw-4,3);
      bx += bw;
    }
    const houses = [[199,110,13,4],[212,102,16,8],[228,115,10,5],[238,96,16,8],[254,110,12,4],[266,102,19,10],[285,112,11,6],[296,94,19,9]];
    for (const [hx,hy,hw,pitch] of houses) {
      rect("#aa858b",hx,hy,hw,133-hy);
      rect("#ca9a94",hx+1,hy+1,hw-5,132-hy);
      poly("#8d7886",[[hx,hy],[hx+Math.floor(hw/2),hy-pitch],[hx+hw,hy]]);
      line("#e2b4a1",hx+1,hy-1,hx+Math.floor(hw/2),hy-pitch);
      rect("#9c7b82",hx+hw-6,hy-pitch,2,5);
      for (let px=hx+3; px<hx+hw-3; px+=5) {
        for (let py=hy+3; py<132; py+=6) rect(random()<.35 ? "#f2c696" : "#967b86",px,py,2,3);
      }
    }
    // A water tower, with four feet and a little weather vane.
    rect("#867382",219,89,7,9); poly("#796d7c",[[218,89],[222,85],[227,89]]);
    line("#867382",220,98,219,102); line("#867382",225,98,226,102);
    rect("#8a7683",222,82,1,5);
    line("#938295",270,59,272,60); line("#938295",272,60,274,58);
    line("#a08897",284,56,285,57); line("#a08897",285,57,287,56);
    rect("#9b7869",255,17,4,117); rect("#edbc90",255,17,1,117);
    rect("#745e5f",258,17,1,117);
    rect("#926f65",198,79,117,4); rect("#e4b38c",198,79,117,1);
    // Thick sill and its cast shadow.
    bevel(184,133,146,7,2,plum); rect("#deae88",186,133,142,3);
    rect("#f1c8a1",188,133,137); rect("#ac796b",189,140,136,3);
  }

  function book(x,y,w,h,cover,accent) {
    rect(ink,x,y,w,h); rect(cover,x+1,y+1,w-2,h-2);
    rect(accent,x+1,y+4,w-2); rect(accent,x+1,y+h-5,w-2);
    if (w >= 7) {
      rect(ink,x+3,y+8,1,Math.max(3,Math.min(8,h-14)));
      rect(accent,x+4,y+8,1,Math.max(3,Math.min(8,h-14)));
    }
  }
  function shelf() {
    rect("#cc9b86",20,51,119,6); rect("#c08f7c",26,57,7,11);
    rect("#c08f7c",124,57,6,11);
    poly(shadow,[[24,52],[37,52],[25,65],[24,65]]);
    poly(shadow,[[121,52],[134,52],[122,65],[121,65]]);
    rect(ink,15,46,125,7); rect("#ac755e",16,48,123,3);
    rect("#f4c790",17,46,121,2); rect("#d09a71",20,50,87);
    // Small ceramic planter and trailing vines.
    bevel(22,32,21,14,2,ink); bevel(24,34,17,11,2,"#b97b6a");
    rect("#eeb292",23,33,17,3); rect("#d19379",26,37,3,6);
    for (const [ex,ey] of [[17,17],[26,11],[34,15],[39,9],[46,22],[16,30],[31,21]]) {
      line("#596256",31,33,ex,ey);
      poly("#55695e",[[ex-2,ey],[ex,ey-3],[ex+4,ey-2],[ex+4,ey+3],[ex+2,ey+6],[ex-1,ey+3]]);
      line("#90a07a",ex-1,ey,ex+1,ey+3);
    }
    line("#586d5d",22,29,18,36); line("#586d5d",18,36,18,54); line("#586d5d",18,54,12,60);
    for (const [lx,ly,s] of [[18,36,1],[17,41,-1],[18,46,1],[17,52,-1],[15,57,1]]) {
      poly("#647b65",[[lx,ly],[lx+3*s,ly-3],[lx+6*s,ly-2],[lx+5*s,ly+2],[lx+2*s,ly+4],[lx,ly+4]]);
      line("#a0a979",lx,ly+1,lx+4*s,ly-1);
    }
    book(51,27,7,19,"#a4807d","#e4b79b"); book(58,21,8,25,"#87917c","#c8c499");
    book(66,24,7,22,"#c98d72","#eac798"); book(73,19,8,27,"#697978","#d8b58a");
    poly(ink,[[82,21],[88,19],[95,44],[88,46]]); poly("#bb8b7e",[[84,22],[87,21],[93,43],[89,44]]);
    line(cream,85,26,89,25); line(cream,89,40,92,39);
    // A tiny framed botanical print leans against the wall.
    rect("#785f5e",102,21,24,25); rect("#e4bb8d",103,22,22,23);
    rect("#9c8276",105,24,18,19); rect("#e7cfac",106,25,16,17);
    line("#76836a",111,39,118,28); line("#76836a",114,35,111,30);
    rect("#97a17c",110,29,3,4); rect("#8a9670",116,29,3,4);
    rect("#aaa478",115,35,4,2);
    // Tape, two paper corners, and three hand-drawn lines.
    poly("#c49884",[[145,55],[166,57],[163,82],[142,80]]);
    poly("#f3d8ad",[[144,53],[164,55],[161,79],[141,77]]);
    rect("#d4ae80",150,52,9,4); line("#aa8c7e",147,63,159,64);
    line("#c19b83",146,66,155,67); line("#c19b83",146,69,157,70);
  }

  function desk() {
    poly(ink,[[0,162],[52,149],[293,149],[352,160],[352,240],[0,240]]);
    poly("#d7a078",[[0,163],[52,151],[292,151],[352,162],[352,212],[0,222]]);
    poly("#e1b08a",[[5,162],[56,152],[288,152],[343,162],[233,161],[191,174],[77,170]]);
    poly("#eabd91",[[212,152],[269,152],[189,195],[148,195]]);
    poly("#f0c596",[[278,153],[292,153],[211,197],[199,197]]);
    for (const [ax,ay,bx,by] of [[0,180,44,165],[0,205,140,159],[20,220,241,152],[205,215,297,154],[303,211,339,159]]) {
      line("#c78e6c",ax,ay,bx,by); line("#e6b38a",ax+1,ay+1,bx+1,by+1);
    }
    for (let i=0;i<60;i++) {
      const x=Math.floor(random()*350), y=165+Math.floor(random()*43);
      line(random()<.45 ? "#e7b689" : "#c78f6f",x,y,x+Math.floor(random()*15)+2,y-1);
    }
    poly("#875f5b",[[0,218],[352,208],[352,240],[0,240]]);
    poly("#b87f63",[[0,219],[352,209],[352,216],[0,228]]);
    line("#f1c398",0,218,351,208,2); line(ink,0,227,351,216);
    poly("#87625e",[[0,229],[352,218],[352,240],[0,240]]);
    poly("#ac7a64",[[14,230],[139,226],[139,240],[14,240]]);
    poly("#ac7a64",[[154,225],[307,221],[307,240],[154,240]]);
    line("#c29270",19,231,134,227); line("#c29270",157,226,303,222);
    bevel(60,233,22,5,1,ink); rect("#d0a77d",62,233,18,2);
    bevel(220,228,23,5,1,ink); rect("#d0a77d",222,228,19,2);
    rect("#684e50",315,221,5,19);
  }

  function lamp() {
    oval("#ae816d",36,169,23,4);
    oval(ink,32,165,17,5); oval("#a97963",32,164,16,4); oval("#e2b37d",31,163,13,3);
    rect(ink,27,154,8,9); rect("#af8770",28,155,5,7); rect(gold,28,155,2,7);
    line(ink,30,156,19,111,4); line("#bd976d",31,154,20,111,2);
    line(ink,36,155,24,110,2); line(ink,20,110,43,69,4);
    line("#e1b575",21,111,44,70,2); line(ink,25,110,45,74,2);
    line("#c19470",29,126,26,117,2); line("#c19470",26,102,37,83,2);
    oval(ink,22,111,5,5); oval("#ac8570",22,111,3,3); dot(light,21,110);
    ctx.save();
    ctx.translate(-2,-10);
    ctx.globalAlpha=.16;
    poly("#ffe6a2",[[45,84],[68,91],[71,142],[14,143]]);
    ctx.globalAlpha=1;
    oval(ink,47,80,4,4); oval("#bd9067",47,80,2,2);
    poly(ink,[[45,81],[51,72],[60,71],[67,80],[69,86],[72,90],[68,93],[43,83]]);
    poly("#bc8860",[[47,81],[53,73],[59,73],[65,81],[67,87],[69,89],[66,91]]);
    poly("#e9b777",[[49,80],[55,74],[59,74],[62,79],[59,83],[56,85]]);
    line("#f7cf8b",47,82,68,90,2); line(light,52,85,63,90,2);
    ctx.restore();
  }

  function computer() {
    // A compressed cast shadow and the desktop tower under the CRT.
    oval("#b3806c",121,173,64,5);
    poly(ink,[[59,153],[70,147],[168,147],[180,150],[180,165],[166,173],[59,173],[56,170],[56,156]]);
    poly("#b29c8b",[[59,155],[70,149],[167,149],[177,151],[164,157]]);
    poly("#dfc6a5",[[58,157],[164,157],[164,171],[59,171]]);
    poly("#99817c",[[165,157],[178,151],[178,164],[165,171]]);
    rect("#fbdfb4",60,157,100,2); rect("#b49a87",60,169,100,2);
    bevel(65,161,21,5,1,plum); rect("#b7aa91",67,162,16,2);
    for(let x=90;x<108;x+=3) rect("#9e8a7c",x,163,1,4);
    rect("#876e70",127,160,29,6); rect("#bfa58e",128,161,27,4);
    rect(ink,131,162,21); rect("#e6c9a6",128,166,28);
    dot("#789471",117,164);
    rect(ink,93,149,42,6); rect("#b59c89",96,149,36,5);
    // The receding right cheek is darker and has a grille.
    poly(ink,[[60,85],[65,79],[148,79],[163,83],[178,91],[181,95],[179,140],[175,146],[158,154],[65,154],[59,149],[56,94]]);
    poly("#d3bba1",[[63,85],[68,81],[147,81],[162,85],[176,92],[153,88]]);
    poly("#a98f85",[[152,87],[176,93],[178,96],[176,139],[173,144],[155,151]]);
    poly("#bda48f",[[152,88],[173,94],[172,133],[155,143]]);
    for (let i=0;i<8;i++) {
      line("#806e70",160+i*2,103+i/3,159+i*2,118+i/3);
      line("#d4b79a",161+i*2,103+i/3,160+i*2,117+i/3);
    }
    poly(ink,[[61,85],[148,85],[155,89],[158,95],[157,145],[153,151],[148,153],[66,153],[60,149],[58,142],[57,94]]);
    poly("#d8c0a5",[[62,87],[147,87],[153,91],[155,95],[154,144],[151,149],[147,151],[67,151],[62,147],[60,141],[59,95]]);
    poly("#f1d8b3",[[63,87],[147,87],[151,90],[65,90],[62,94],[61,140],[60,140],[60,94]]);
    line("#b19788",64,146,148,146,2); line("#e7cdab",66,149,148,149);
    bevel(65,91,82,51,5,"#9a877d"); bevel(66,92,80,49,5,"#7e716d");
    bevel(68,94,77,47,4,"#f2d5a9"); bevel(68,93,76,46,5,ink);
    bevel(70,95,72,42,4,"#506762");
    rect("#bc9e87",67,144,11); rect("#ede0b8",68,143,8);
    rect("#9c8b78",131,143,8,3); rect("#e6c9a1",132,143,5);
    rect("#717865",143,142,4,3); rect("#b5ca83",144,142,2,2);
  }

  function keyboard() {
    // A coiled cord travels behind the keycaps.
    line("#846b64",148,172,152,175); line("#846b64",152,175,166,174);
    line("#846b64",166,174,171,178); line("#846b64",171,178,167,181);
    poly("#b88770",[[66,178],[176,178],[187,198],[182,202],[43,205],[41,201]]);
    poly(ink,[[63,176],[174,175],[178,177],[184,195],[182,199],[46,202],[42,199],[43,195]]);
    poly("#bc9e89",[[63,178],[173,177],[176,178],[182,195],[180,197],[46,200],[45,197]]);
    poly("#e9cfab",[[64,177],[173,176],[175,179],[180,193],[47,196]]);
    line("#f9deb3",63,178,172,177);
    const keyboardRows = [
      [[0,7],[10,5],[16,5],[22,5],[28,5],[35,5],[41,5],[47,5],[53,5],[61,5],[67,5],[73,5],[82,5],[89,5],[96,5]],
      [[0,7],[8,5],[14,5],[20,5],[26,5],[32,5],[38,5],[44,5],[50,5],[56,5],[62,5],[68,10],[84,6],[91,6],[98,6]],
      [[0,10],[11,5],[17,5],[23,5],[29,5],[35,5],[41,5],[47,5],[53,5],[59,5],[65,5],[71,9],[86,6],[93,6],[100,6]],
      [[0,9],[10,7],[18,7],[26,32],[59,6],[66,6],[73,9],[88,6],[95,6],[102,6]]
    ];
    keyboardRows.forEach((row,r) => {
      row.forEach(([offset,w],i) => {
        const kx=63-r*3+offset, ky=179+r*4-Math.floor(offset/70);
        rect("#8f7973",kx,ky,w,3); rect(i===0 && r===0 ? "#bb8171" : "#cfb79e",kx,ky,w-1,2);
        rect(i===0 && r===0 ? "#df9c82" : "#f4ddbb",kx,ky,w-1);
        if(w>4 && r<3) dot("#ad998a",kx+2,ky+1);
      });
    });
  }

  function horizontalBook(x,y,w,h,color,pages) {
    poly(ink,[[x+5,y],[x+w,y],[x+w+2,y+2],[x+w+2,y+h],[x+w-3,y+h+3],[x,y+h+3],[x,y+3]]);
    poly(color,[[x+5,y+1],[x+w,y+1],[x+w,y+2],[x+w-3,y+4],[x+2,y+4]]);
    rect(pages,x+3,y+5,w-7,Math.max(1,h-4)); rect(color,x+1,y+h,w-4,2);
    line("#a98d7b",x+w-3,y+4,x+w,y+2);
  }
  function leaf(sx,sy,ex,ey,r,color,highlight) {
    const dx=ex-sx, dy=ey-sy, len=Math.hypot(dx,dy);
    const vx=-dy/len*r, vy=dx/len*r;
    const p=(t,side)=>[Math.round(sx+dx*t+vx*side),Math.round(sy+dy*t+vy*side)];
    poly("#45574f",[p(0,0),p(.13,-.65),p(.37,-1),p(.63,-.82),p(1,0),p(.69,.67),p(.4,.9),p(.18,.66)]);
    poly(color,[p(.06,0),p(.2,-.58),p(.38,-.83),p(.62,-.65),p(.93,-.04),p(.64,.42),p(.38,.72),p(.21,.45)]);
    poly(highlight,[p(.08,0),p(.24,-.5),p(.45,-.63),p(.7,-.4),p(.85,-.15),p(.45,-.13)]);
    const a=p(.08,0), b=p(.78,-.05); line("#a2a784",...a,...b);
    if(r>5) {
      for (const t of [.32,.52]) { const c=p(t,0), d=p(t+.13,.48); line(color,...c,...d); }
    }
  }
  function plant() {
    oval("#b7836e",299,169,32,5);
    const fronds = [[296,133,271,108,6],[298,118,288,87,7],[303,113,314,78,7],
      [305,123,331,96,8],[293,124,267,99,7],[294,141,266,120,6],
      [303,135,335,117,7],[302,143,324,131,5],[296,126,281,109,4]];
    for (let i=0;i<fronds.length;i++) {
      const [tx,ty,ex,ey,r]=fronds[i];
      line("#626e58",299,150,tx,ty,2);
      leaf(tx,ty,ex,ey,r,["#65816b","#6f8970","#869578"][i%3],["#90a082","#9ea884","#adb28a"][i%3]);
    }
    poly(ink,[[279,140],[315,140],[318,144],[316,151],[313,167],[309,170],[287,170],[282,167],[279,151],[277,147]]);
    poly("#bd8069",[[281,148],[314,148],[311,166],[308,168],[288,168],[284,165]]);
    poly("#d39673",[[282,148],[300,148],[299,167],[288,167],[284,165]]);
    poly("#e0a982",[[284,150],[289,150],[292,166],[287,164]]);
    bevel(279,141,37,9,2,"#c58a6f"); rect("#e6b28c",280,142,33,3);
    rect("#9f6a5e",280,149,34); line("#b57b66",288,161,299,161);
    rect("#edbe8d",282,143,15);
  }
  function smallThings() {
    horizontalBook(233,167,44,6,"#8c9a80","#d1c1a1");
    horizontalBook(236,160,43,7,"#ac7f77","#e7ccab");
    poly("#d9a68d",[[242,161],[270,161],[266,163],[239,163]]);
    rect("#dfb88a",240,165,5,2);
    // Glazed ceramic coffee mug, with a hollow angular handle and saucer.
    oval("#b1806f",224,188,20,4); oval("#866b67",221,186,17,4);
    oval("#e3c3a1",220,185,17,4); oval("#c8a78f",220,185,12,2);
    bevel(227,168,13,14,4,ink); bevel(229,170,9,10,3,"#bc8671");
    bevel(229,172,7,6,2,"#dbac83");
    poly(ink,[[208,166],[231,166],[231,178],[229,184],[226,186],[214,186],[211,183]]);
    poly(terra,[[210,168],[229,168],[229,178],[227,183],[224,184],[215,184],[213,182]]);
    poly("#d8977d",[[211,169],[222,169],[221,184],[215,183],[213,180]]);
    oval("#553f46",219,167,11,3); oval("#f1c3a0",219,166,11,3);
    oval("#75524e",219,166,9,2); rect("#c18c6d",215,165,7);
    rect("#ecc0a0",214,171,2,7); rect("#edc1a3",216,180,2);
    // Open sketchbook with ruled pages, a landscape sketch, and a pencil.
    poly("#ab7e6e",[[263,180],[292,177],[320,179],[332,201],[302,206],[267,205],[255,201]]);
    poly(ink,[[264,178],[282,176],[292,178],[300,175],[319,176],[330,198],[329,201],[305,204],[298,203],[291,205],[255,200],[254,197]]);
    poly("#b9907c",[[264,180],[291,180],[315,177],[328,198],[304,202],[297,201],[291,203],[256,199]]);
    poly("#ead2ad",[[265,178],[282,177],[291,179],[298,200],[289,201],[256,197]]);
    poly("#f7dfb6",[[292,179],[301,176],[317,177],[327,197],[306,201],[299,200]]);
    line("#c7a987",291,180,298,200);
    for (let i=0;i<4;i++) line("#c7ac92",266-i,185+i*3,281+i,185+i*3);
    poly("#a4ab8e",[[300,191],[304,186],[309,189],[312,184],[319,192],[301,194]]);
    line("#82927c",300,194,320,192); oval("#d4ab83",307,183,2,2);
    line("#866862",265,207,286,199,3); line("#d68c6a",266,206,286,198,2);
    line("#e6bd90",286,198,289,197,2); dot(ink,290,197);
    // Mouse follows the keyboard perspective.
    line("#977967",190,172,196,174); line("#977967",196,174,198,177);
    oval("#b0826d",195,189,10,3);
    bevel(185,177,18,14,4,plum); bevel(186,177,16,12,4,"#d0b69a");
    bevel(187,177,13,10,3,"#ead0aa");
    line("#a38c7c",193,177,194,182); rect("#716660",193,178,2,3);
  }

  wall(); windowView(); shelf(); desk(); lamp(); computer(); keyboard(); plant(); smallThings();
  // The room stays still. Restore just the wall behind the moving steam.
  const steam = ctx.getImageData(214, 148, 13, 14);
  output.imageSmoothingEnabled = false;
  output.drawImage(painting, 0, 0, canvas.width, canvas.height);
  const scale = canvas.width / width;
  function refresh(x, y, w, h) {
    output.drawImage(painting, x, y, w, h, x * scale, y * scale, w * scale, h * scale);
  }
  const letters = {
    A:["010","101","111","101","101"], C:["011","100","100","100","011"],
    D:["110","101","101","101","110"], E:["111","100","110","100","111"],
    F:["111","100","110","100","100"], I:["111","010","010","010","111"],
    L:["100","100","100","100","111"], N:["101","111","111","111","101"],
    O:["010","101","101","101","010"], P:["110","101","110","100","100"],
    R:["110","101","110","101","101"], S:["011","100","010","001","110"],
    T:["111","010","010","010","010"], U:["101","101","101","101","111"],
    V:["101","101","101","101","010"]
  };
  function label(name,x,y) {
    for (const ch of name) {
      letters[ch]?.forEach((row,dy)=>[...row].forEach((on,dx)=>{ if(on === "1") dot("#bfd0a1",x+dx,y+dy); }));
      x+=4;
    }
  }
  function screen() {
    const scene = canvas.dataset.scene;
    const captions = {
      plan: "PLAN", decision: "DECIDE", reading: "READ",
      lanruo: "TALE", zhaoye: "DUEL", sea: "SAIL", hoshimi: "DRIVE", fanchen: "DAO"
    };
    bevel(71,96,70,40,3,"#516b61");
    rect("#5e7b69",73,98,66,8);
    rect("#a4ba91",75,100,3,3); label(captions[scene] || "FILE",81,99);
    rect("#90a581",129,102,3); rect("#aabd96",134,100,3,3); dot("#657d69",135,101);
    if (scene==="plan") {
      for(let i=0;i<3;i++) {
        const y=110+i*7;
        rect("#adbf94",77,y,5,5); rect("#526f61",78,y+1,3,3);
        if(i<2) { line("#c3d6a0",77,y+2,79,y+4); line("#c3d6a0",79,y+4,83,y); }
        rect("#b0c296",86,y+1,[30,21,26][i]); rect("#83a081",86,y+3,[23,32,15][i]);
      }
      rect("#729078",125,110,10,21);
      for(let i=0;i<4;i++) rect("#a7bb90",127,113+i*4,6-i);
    } else if(scene==="decision") {
      line("#b0c597",89,120,100,120); line("#b0c597",100,113,100,126);
      line("#b0c597",100,113,113,113); line("#b0c597",100,126,113,126);
      [[77,116,15,8],[112,109,21,8],[112,122,21,8]].forEach(([x,y,w,h])=>{
        bevel(x,y,w,h,1,"#adc194"); bevel(x+1,y+1,w-2,h-2,1,"#607d69"); rect("#9bb489",x+3,y+3,w-6);
      });
    } else if (scene === "reading") {
      poly("#adc49a",[[79,110],[91,109],[104,112],[116,109],[133,110],[133,129],[117,128],[104,131],[92,128],[79,129]]);
      line("#637f6c",104,113,104,130);
      for(let i=0;i<4;i++){
        line("#799477",82,113+3*i,99-i,114+3*i); line("#799477",109,114+3*i,127-i,113+3*i);
      }
    } else if (scene === "lanruo") {
      rect("#1a373d",74,107,64,26);
      oval("#f8e4b7",121,116,8,8);
      poly("#476367",[[74,124],[95,115],[117,126],[134,119],[137,118],[137,132],[74,132]]);
      for (const [x,y,w] of [[106,115,7],[106,120,11],[106,125,15]]) {
        rect("#152d31",x-4,y,9,7);
        poly("#152d31",[[x-w,y-1],[x-4,y-1],[x,y-4],[x+4,y-1],[x+w,y-1],[x+w-3,y+1],[x-w+3,y+1]]);
        for (const dx of [-3,0,3]) rect("#efb476",x+dx,y+2,1,2);
      }
      rect("#13282d",74,107,17,2);
      line("#e7b677",84,109,84,130);
      bevel(79,113,11,12,3,"#c34f39");
      bevel(82,114,5,10,1,"#ff9e4d");
      rect("#ffda85",84,115,1,8);
    } else if (scene === "zhaoye") {
      rect("#27434a",74,107,64,26);
      oval("#f9dda6",106,116,8,8);
      poly("#486164",[[74,114],[88,119],[96,117],[108,124],[126,116],[137,113],[137,132],[74,132]]);
      rect("#1d424a",74,124,64,9);
      for (let y=125; y<132; y+=2) rect("#c3cc9b",99+(y%3),y,134-y);
      for (const [x,side,color] of [[89,1,"#e6e5c5"],[122,-1,"#ff9978"]]) {
        rect(color,x,115,3,3);
        line(color,x+1,118,x-2*side,123,2);
        line(color,x+1,119,x+11*side,117);
        line(color,x+1,119,x+4*side,123);
      }
    } else if (scene === "sea") {
      rect("#9ed0d0",74,107,64,26);
      oval("#ffe5a0",122,113,4,4);
      rect("#3c8391",74,123,64,10);
      poly("#e47f50",[[105,108],[105,123],[120,123]]);
      poly("#fff1c3",[[103,112],[95,123],[103,123]]);
      line("#634949",104,108,104,124);
      poly("#643e3b",[[91,124],[122,124],[117,128],[96,128]]);
      rect("#b9e2d9",87,129,15); rect("#b9e2d9",114,130,10);
    } else if (scene === "hoshimi") {
      rect("#f7ac75",74,107,64,26);
      oval("#fee29a",106,115,6,6);
      for (let x=74; x<138; x+=4) {
        const h=Math.abs(106-x)>10 ? (x%5)+5 : 2;
        rect("#765063",x,120-h,4,h); rect("#ffdc9a",x+1,121-h,1);
      }
      rect("#453d57",74,120,64,13);
      line("#d7a2a5",81,132,100,120); line("#d7a2a5",131,132,112,120);
      bevel(99,122,14,8,2,"#ff7256"); rect("#412f49",101,123,10,2);
      rect("#ffdd87",99,127,4,2); rect("#ffdd87",109,127,4,2);
    } else if (scene === "fanchen") {
      rect("#f0d9a5",74,107,64,26);
      oval("#ef8c68",92,113,4,4);
      poly("#92b9a5",[[74,117],[82,111],[96,120],[111,109],[125,121],[137,112],[137,132],[74,132]]);
      poly("#48776b",[[74,113],[87,119],[98,126],[115,118],[124,112],[137,114],[137,132],[74,132]]);
      rect("#e0e5cb",115,120,3,10);
      rect("#9bccc5",91,130,34,3);
      line("#f8efd1",85,119,100,119); line("#f8efd1",92,121,108,121);
    }
    // A restrained phosphor texture.
    ctx.globalAlpha = .09;
    for (let y = 99; y < 135; y += 3) rect("#354544", 73, y, 65);
    ctx.globalAlpha = 1;
    refresh(71, 96, 70, 40);
  }
  function render(tick) {
    rect(tick % 12 < 8 ? "#d1dfac" : "#516b61",132,132,4);
    ctx.globalAlpha=.09;
    rect("#354544",132,132,4);
    ctx.globalAlpha=1;
    refresh(132, 132, 4, 1);
    ctx.putImageData(steam, 214, 148);
    const drift=[0,0,1,1,1,0,0,-1,-1,0][tick%10];
    line("#eac3a1",217,160,216,157); line("#eac3a1",216,157,219+drift,153);
    line("#eed0ae",219+drift,152,218+drift,149);
    line("#eed0ae",223,159,224-drift,156);
    refresh(214, 148, steam.width, steam.height);
  }
  const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
  let visible=false, timer, tick=0;
  function updateAnimation() {
    clearInterval(timer);
    render(motion.matches ? 0 : tick);
    if(visible && !document.hidden && !motion.matches) {
      timer=setInterval(()=>render(++tick),190);
    }
  }
  canvas.addEventListener("atelier:scene", () => {
    screen();
    render(motion.matches ? 0 : tick);
  });
  screen();
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries=>{
      visible=entries[0].isIntersecting;
      updateAnimation();
    }).observe(canvas);
  } else { visible=true; }
  document.addEventListener("visibilitychange",updateAnimation);
  motion.addEventListener("change",updateAnimation);
  updateAnimation();
})();
