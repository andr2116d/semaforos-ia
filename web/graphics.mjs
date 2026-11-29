import {phases} from './engine.mjs';

export const colors = {dqn:'#20744e',fixed:'#a9533e',webster:'#785288',actuated:'#246681'};

export function drawRoad(canvas, frame) {
  const ctx = canvas.getContext('2d');
  const w = 800, h = 470, x0 = 400, y0 = 235;
  ctx.clearRect(0,0,w,h);
  ctx.fillStyle = '#203431';
  ctx.fillRect(0,0,w,h);
  ctx.fillStyle = '#2a423c';
  for (let x=18;x<w;x+=21) for (let y=14;y<h;y+=21) ctx.fillRect(x,y,1.4,1.4);
  ctx.fillStyle = '#30443f';
  ctx.fillRect(330,0,140,h);
  ctx.fillRect(0,165,w,140);
  ctx.strokeStyle = '#52716a';
  ctx.lineWidth = 2;
  for (const [x,y,xx,yy] of [
    [330,0,330,165],[470,0,470,165],[330,305,330,470],[470,305,470,470],
    [0,165,330,165],[470,165,800,165],[0,305,330,305],[470,305,800,305],
  ]) {
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(xx,yy);ctx.stroke();
  }
  ctx.strokeStyle='#769187';
  ctx.setLineDash([9,10]);
  for (const offset of [-46,-23,23,46]) {
    ctx.beginPath();
    ctx.moveTo(x0+offset,0);ctx.lineTo(x0+offset,154);ctx.moveTo(x0+offset,316);ctx.lineTo(x0+offset,h);
    ctx.moveTo(0,y0+offset);ctx.lineTo(319,y0+offset);ctx.moveTo(481,y0+offset);ctx.lineTo(w,y0+offset);ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle='#a39863';
  ctx.lineWidth=1;
  ctx.beginPath();ctx.moveTo(x0,0);ctx.lineTo(x0,154);ctx.moveTo(x0,316);ctx.lineTo(x0,h);ctx.moveTo(0,y0);ctx.lineTo(319,y0);ctx.moveTo(481,y0);ctx.lineTo(w,y0);ctx.stroke();
  ctx.strokeStyle='#6e8578';
  ctx.lineWidth=2;
  ctx.strokeRect(331,166,138,138);

  const active = phases[frame.phase];
  const access = ['Norte','Este','Sur','Oeste'];
  const positions = [[236,46],[695,127],[565,416],[105,346]];
  for (let a=0;a<4;a++) {
    const counts = frame.lengths.slice(a*3,a*3+3);
    const total = counts.reduce((sum,count)=>sum+count,0);
    const [x,y] = positions[a];
    ctx.textAlign='center';
    ctx.fillStyle='#b8d0c1';
    ctx.font='600 17px system-ui';
    ctx.fillText(access[a],x,y);
    ctx.fillStyle='#f6f6e5';
    ctx.font='750 26px system-ui';
    ctx.fillText(total+' veh',x,y+28);
    ctx.save();
    ctx.translate(x0,y0);
    ctx.rotate(a*Math.PI/2);
    for (let lane=0;lane<3;lane++) {
      const open = active.includes(a*3+lane);
      const selected = open && frame.light === 'Verde';
      const amber = open && frame.light === 'Ámbar';
      const car = selected ? '#dcf385' : '#aac7bb';
      const laneX = -13-lane*23;
      ctx.fillStyle= selected ? '#d4ee77' : amber ? '#f5c973' : '#f19d89';
      ctx.beginPath();ctx.arc(laneX,-78,4,0,2*Math.PI);ctx.fill();
      for (let j=0;j<Math.min(counts[lane],6);j++) {
        const y=-91-j*21;
        ctx.fillStyle=car;
        ctx.beginPath();ctx.roundRect(laneX-6,y-13,12,16,2.5);ctx.fill();
        ctx.fillStyle='#536c61';
        ctx.fillRect(laneX-4,y-9,8,3);
      }
    }
    ctx.restore();
  }
  ctx.fillStyle='#a7c2b2';
  ctx.textAlign='right';ctx.font='13px system-ui';
  ctx.fillText('Colas por aproximación · vista esquemática',w-18,h-15);
}

export function drawHistory(canvas, results, current, scenario) {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  if (!w || !h) return;
  const dpr=window.devicePixelRatio||1;
  canvas.width=Math.round(w*dpr);
  canvas.height=Math.round(h*dpr);
  const c=canvas.getContext('2d');
  c.scale(dpr,dpr);
  const left=45, top=20, right=w-14, bottom=h-30;
  const values=Object.values(results);
  const peak=values.reduce((max,item)=>Math.max(max,item.metrics.maxQueue,...item.trace.slice(0,300).map(x=>x.total)),0);
  const gridStep=Math.max(5,Math.ceil(peak/20)*5);
  const yMax=gridStep*4, dx=t=>left+(right-left)*t/3600, dy=q=>bottom-(bottom-top)*q/yMax;
  c.fillStyle='#f0f3e9';
  c.fillRect(left,top,dx(300)-left,bottom-top);
  c.font='11px system-ui';
  c.fillStyle='#4f5f58';
  c.textAlign='right';
  for (let i=0;i<=4;i++) {
    const x=gridStep*i,y=dy(x);
    c.strokeStyle='#dce3d8';
    c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();
    c.fillText(x,left-7,y+4);
  }
  c.textAlign='center';
  for (const minute of [0,15,30,45,60]) c.fillText(minute+' min',dx(minute*60),h-10);
  if (scenario==='E5') {
    c.strokeStyle='#aa6036';c.setLineDash([4,4]);
    c.beginPath();c.moveTo(dx(1800),top);c.lineTo(dx(1800),bottom);c.stroke();c.setLineDash([]);
    c.fillStyle='#884827';c.textAlign='left';c.fillText('Inicio del pico',dx(1800)+5,top-5);
  }
  for (const [name,item] of Object.entries(results)) {
    c.strokeStyle=colors[name];c.lineWidth=name==='dqn'?2.4:1.45;c.beginPath();
    for (let t=0;t<=3600;t+=5) {
      const x=dx(t),y=dy(item.trace[t].total);
      if (t===0) c.moveTo(x,y);else c.lineTo(x,y);
    }
    c.stroke();
  }
  c.strokeStyle='#101d1a';c.lineWidth=1;c.beginPath();c.moveTo(dx(current),top);c.lineTo(dx(current),bottom);c.stroke();
}
