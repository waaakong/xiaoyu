// Render identity, drifting strokes and the registered wallpaper in one coordinate space.
function createArchiveFilm(canvas, contours, graphite, instrument) {
  const ctx = canvas.getContext('2d');
  const makePlate = (w,h) => Object.assign(document.createElement('canvas'), {width:w,height:h});
  const limit = n => Math.max(0,Math.min(1,n));
  function ease(n) { n=limit(n); return n*n*(3-2*n); }
  const noise = i => (Math.sin(i*123.91+7.43)*17389.77)%1;
  const plate = makePlate(contours.width,contours.height);
  const ink = plate.getContext('2d');
  ink.strokeStyle='#c8cfef'; ink.lineWidth=1.85; ink.lineJoin=ink.lineCap='round';
  // Keep the finer facial lines from the original graphite plate beneath the long contours.
  if(graphite.naturalWidth){
    const detail=makePlate(1060,Math.round(1060*plate.height/plate.width));
    const dc=detail.getContext('2d',{willReadFrequently:true});
    dc.drawImage(graphite,0,0,detail.width,detail.height);
    const rgba=dc.getImageData(0,0,detail.width,detail.height);
    for(let i=0;i<rgba.data.length;i+=4){
      const density=limit((226-rgba.data[i])/98);
      rgba.data[i]=196;rgba.data[i+1]=192;rgba.data[i+2]=224;rgba.data[i+3]=Math.round(167*density*density);
    }
    dc.putImageData(rgba,0,0);ink.drawImage(detail,0,0,plate.width,plate.height);
  }
  const slivers=[];
  for(const data of contours.paths){
    ink.stroke(new Path2D(data));
    const points=data.match(/-?\d+/g).map(Number);
    points.push(points[0],points[1]);
    let shape=[points[0],points[1]],length=0;
    for(let j=2;j<points.length;j+=2){
      length+=Math.hypot(points[j]-points[j-2],points[j+1]-points[j-1]);
      shape.push(points[j],points[j+1]);
      if(length>=38 || j===points.length-2){
        const center=2*Math.floor(shape.length/4);
        slivers.push({x:shape[center],y:shape[center+1],shape,seed:slivers.length});
        shape=[points[j],points[j+1]];length=0;
      }
    }
  }
  const idleStride=Math.max(1,Math.ceil(slivers.length/550));
  const bounds=instrument.getBoundingClientRect();
  const origin={x:(bounds.left+bounds.width/2)/innerWidth,y:(bounds.top+bounds.height/2)/innerHeight,
    radius:bounds.width/(2*Math.min(innerWidth,innerHeight))};
  const nib=instrument.querySelector('.mark-three').getBoundingClientRect();
  const nibX=(nib.left+nib.width/2)/innerWidth, nibY=(nib.top+nib.height/2)/innerHeight;
  let previous=-1, width=0,height=0;
  function draw(t) {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    if(w!==width||h!==height){
      width=w;height=h;const ratio=Math.min(devicePixelRatio,1.5);
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }else if(t===previous)return;
    previous=t;
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);ctx.clearRect(0,0,w,h);
    const radius=Math.min(w,h)*origin.radius;
    const spread=ease(t/.65), form=limit((t-1)/2.02);
    const cover=Math.max(w/plate.width,h/plate.height),ox=(w-plate.width*cover)*.58,oy=(h-plate.height*cover)*.36;
    const front=w*(form*1.24-.12),band=w*.095;
    const settled=Math.max(0,Math.min(w,front-band));
    if(settled>0){ctx.save();ctx.beginPath();ctx.rect(0,0,settled,h);ctx.clip();ctx.drawImage(plate,ox,oy,plate.width*cover,plate.height*cover);ctx.restore()}
    ctx.lineWidth=Math.max(.85,1.85*cover);ctx.lineCap='round';ctx.strokeStyle='#c7c7f0';ctx.globalAlpha=.85*spread;ctx.beginPath();
    for(const f of slivers){
      const tx=ox+f.x*cover,ty=oy+f.y*cover;
      if(tx<settled||form===1)continue;
      const join=ease((front+band-tx)/(2*band)),loose=1-join;
      if(f.seed%idleStride && join<.12)continue;
      const angleOnRing=f.seed*2.39996323,ring=radius*(.78+.19*Math.abs(noise(f.seed)));
      const sx=f.seed===0?nibX*w:origin.x*w+Math.cos(angleOnRing)*ring;
      const sy=f.seed===0?nibY*h:origin.y*h+Math.sin(angleOnRing)*ring;
      const wanderX=tx+noise(f.seed+21)*w*.22+Math.sin(t*2+f.seed)*5;
      const wanderY=ty+noise(f.seed+33)*h*.31+Math.cos(t*2+f.seed)*5;
      const x=(sx+(wanderX-sx)*spread)*loose+tx*join,y=(sy+(wanderY-sy)*spread)*loose+ty*join;
      const angle=noise(f.seed+81)*2.7*loose,scale=cover*(.29+.71*join),cs=Math.cos(angle)*scale,sn=Math.sin(angle)*scale;
      // The released index is the leading stroke while the rest of the ink lifts off the dial.
      if(f.seed===0 && t<.65){
        ctx.save();ctx.globalAlpha=1-spread;ctx.strokeStyle='#ddc9ef';ctx.lineWidth=2;
        const lead=new Path2D();lead.moveTo(x,y-5*loose);lead.lineTo(x,y+5*loose);ctx.stroke(lead);ctx.restore();
      }
      for(let j=0;j<f.shape.length;j+=2){const dx=f.shape[j]-f.x,dy=f.shape[j+1]-f.y;
        const px=x+dx*cs-dy*sn,py=y+dx*sn+dy*cs;if(j)ctx.lineTo(px,py);else ctx.moveTo(px,py)}
    }
    ctx.stroke();ctx.globalAlpha=1;
  }
  // Keep the held linework registered with the cover image if the window resizes during exposure.
  const resizeObserver = new ResizeObserver(() => { if (previous >= 0) draw(previous); });
  resizeObserver.observe(canvas);
  return {draw,dispose(){resizeObserver.disconnect();plate.width=canvas.width=1}};
}
