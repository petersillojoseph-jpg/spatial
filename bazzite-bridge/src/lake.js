// A single local backdrop. No render loop competes with the video decoder.
(() => {
  const canvas = document.querySelector('#lake');
  const ctx = canvas.getContext('2d', {alpha:false});
  if (!ctx) return;
  const w = canvas.width, h = canvas.height, shore = 742;
  let seed = 205;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  function fade(y1, y2, stops) {
    const g = ctx.createLinearGradient(0,y1,0,y2);
    for (const [t,color] of stops) g.addColorStop(t,color);
    return g;
  }
  function glow(x,y,r,color) {
    const g=ctx.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);
    g.addColorStop(1,'transparent');
    ctx.fillStyle=g;
    ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  function path(points, fill) {
    ctx.fillStyle=fill;
    ctx.beginPath();
    for (const [x,y] of points) ctx.lineTo(x,y);
    ctx.fill();
  }
  ctx.fillStyle=fade(0,shore,[[0,'#061320'],[.42,'#214355'],[.67,'#59898e'],[.88,'#ecb899'],[1,'#f7d7ad']]);
  ctx.fillRect(0,0,w,h);
  glow(1430,330,630,'#67ddcb5e');
  for(let i=0;i<1750;i++){
    const x=random()*w,y=random()*520,r=random()**8*1.45+.45;
    ctx.globalAlpha=(1-y/530)*(.24+random()*.72);
    ctx.fillStyle='#f8fffa';
    ctx.fillRect(x,y,r,r);
    if (r>1.84) glow(x,y,10,'#cbfffda6');
  }
  ctx.globalAlpha=1;
  // A pair of fine auroral curtains above the ridges.
  for (let i=0;i<2;i++) {
    for(let x=0;x<w;x++){
      const edge=300-i*94+94*Math.sin(x/390+.5)+28*Math.sin(x/169+i)+8*Math.sin(x/52);
      ctx.globalAlpha=(.55+random()*.45)*(.54+Math.cos(x/210+i)*.4);
      ctx.fillStyle=fade(edge-280,edge+22,[[0,'#3edcb000'],[.87,'#57efc333'],[1,'#57efc300']]);
      ctx.fillRect(x,0,1,edge+22);
    }
  }
  ctx.globalAlpha=1;
  glow(1472,222,138,'#c9fff455');
  ctx.save();
  ctx.beginPath();
  ctx.arc(1472,222,30,0,Math.PI*2);
  ctx.clip();
  ctx.beginPath();
  ctx.arc(1472,222,32,0,Math.PI*2);
  ctx.arc(1462,211,29,0,Math.PI*2);
  ctx.fillStyle='#fffae2';
  ctx.fill('evenodd');
  ctx.restore();

  // Subdivide each ridge independently, then light the facets facing the valley.
  function ridge(points, roughness, fill, light) {
    const edge=[];
    function split(a,b,noise) {
      if (b[0]-a[0]<2) {edge.push(a);return;}
      const m=[(a[0]+b[0])/2,(a[1]+b[1])/2+noise*(random()-.5)];
      split(a,m,noise*.61);
      split(m,b,noise*.61);
    }
    for(let i=1;i<points.length;i++) split(points[i-1],points[i],roughness);
    edge.push(points.at(-1));
    path([[0,shore],...edge,[w,shore]],fill);
    if (!light) return;
    ctx.save();
    ctx.clip();
    for(let start=0;start<edge.length-1;) {
      const end = Math.min(start + 3 + Math.floor(random()*19),edge.length-1);
      const [x,y]=edge[end], [xp,yp]=edge[start];
      const d=(shore-y)*(.12+random()*.38);
      const foot=x+(w/2-x)*(.02+random()*.09);
      if ((y-yp)*(w/2-x)>0) {
        ctx.globalAlpha=.1+random()*.28;
        path([...edge.slice(start,end+1),[foot, y+d],[xp+(foot-xp)*.4,yp+d*.33]],light);
      }
      start=end;
    }
    ctx.restore();
    ctx.globalAlpha=1;
  }
  ridge([[0,428],[160,505],[295,405],[355,475],[465,390],[720,555],[1110,573],[1420,451],[1510,513],[1690,370],[1850,478],[1920,456]],56,
        fade(370,690,[[0,'#666d78'],[1,'#deac90']]),'#ffefcf');
  ridge([[0,440],[110,380],[285,532],[356,493],[635,625],[1010,540],[1370,610],[1560,476],[1660,536],[1850,401],[1920,433]],47,
        fade(380,714,[[0,'#274353'],[1,'#91a1a0']]),'#c7d7cf');
  ridge([[0,515],[110,486],[220,550],[420,594],[605,690],[1190,646],[1480,630],[1700,539],[1920,480]],28,
        fade(490,720,[[0,'#153342'],[1,'#507681']]));
  ridge([[0,527],[195,585],[350,657],[610,698],[1270,712],[1580,666],[1760,603],[1920,530]],16,
        fade(520,740,[[0,'#0c2332'],[1,'#304f59']]));
  function pine(x,y,size,color) {
    ctx.fillStyle=color;
    ctx.fillRect(x-size*.01,y-size,size*.02,size);
    for(let n=1;n<16;n++){
      const top=y-size+n*size/20;
      const span=(.45+random()*.85)*size*n*.010;
      path([[x,top-size*.1],[x-span,top+size*.085],[x,top+size*.04],[x+span,top+size*.09]],color);
    }
  }
  for (let layer=0;layer<3;layer++) {
    const color=['#193642','#0c2531','#081c27'][layer];
    const width=690-layer*134;
    for (const side of [-1,1]) {
      for(let x=0;x<width;x+=2) {
        const pos=side>0?x:w-x, slope=(1-x/width)**1.7;
        const y=shore-5-(90-layer*18+Math.sin(x/62+side)*18)*slope;
        ctx.fillStyle=color;
        ctx.fillRect(pos-2,y,4,shore-y);
        pine(pos,y+3,(6+random()*22+layer*17)*(.15+slope),color);
      }
    }
  }
  ctx.fillStyle='#192f37';
  ctx.fillRect(0,shore-3,w,3);
  for(let y=shore;y<h;y++){
    const d=y-shore;
    const dy=Math.floor(d*.98+(random()-.5)*(5+d*.09));
    const shift=Math.floor((random()-.5)*(8+d*.15));
    ctx.drawImage(canvas,0,Math.min(shore-1,shore-dy),w,1,shift,y,w,1);
  }
  ctx.fillStyle=fade(shore,h,[[0,'#132a3533'],[.5,'#09202e90'],[1,'#061521f2']]);
  ctx.fillRect(0,shore,w,h-shore);
  for(let i=0;i<4000;i++){
    ctx.fillStyle=random()>.6?'#b1ccca14':'#04172029';
    ctx.fillRect(random()*w,shore+random()*(h-shore),random()*59,random()*1.5);
  }
  for (const side of [-1,1]) {
    for(let i=0;i<90;i++) {
      const x=random()*210;
      pine(side>0?x:w-x,900+random()*85,(1-x/230)*(210+random()*370),'#04131c');
    }
    const a=side>0?0:w;
    path([[a,799],[a+side*110,874],[a+side*211,924],[a+side*431,h],[a,h]],'#04131c');
  }
})();
