// Erzeugt die App-Icons (PNG) ohne externe Abhängigkeiten
const fs = require('fs'), zlib = require('zlib');
const BOARD = [20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
function crc32(buf){let c,crc=0xffffffff;for(let n=0;n<buf.length;n++){c=(crc^buf[n])&0xff;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;crc=(crc>>>8)^c;}return (crc^0xffffffff)>>>0;}
function chunk(type,data){const l=Buffer.alloc(4);l.writeUInt32BE(data.length);const td=Buffer.concat([Buffer.from(type),data]);const c=Buffer.alloc(4);c.writeUInt32BE(crc32(td));return Buffer.concat([l,td,c]);}
function png(size, px){const raw=Buffer.alloc((size*4+1)*size);for(let y=0;y<size;y++){raw[y*(size*4+1)]=0;px.copy(raw,y*(size*4+1)+1,y*size*4,(y+1)*size*4);}
 const ihdr=Buffer.alloc(13);ihdr.writeUInt32BE(size,0);ihdr.writeUInt32BE(size,4);ihdr[8]=8;ihdr[9]=6;ihdr[10]=0;ihdr[11]=0;ihdr[12]=0;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ihdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
const hex=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)];
function color(x,y,size,maskable){
  const cx=size/2, cy=size/2; const dx=x-cx, dy=y-cy;
  // Hintergrund: dunkler Verlauf mit grünem Spot
  const t=Math.hypot(dx,dy-size*0.1)/size;
  let bg=[Math.round(11+20*(1-t)*0.3),Math.round(15+60*Math.max(0,0.6-t)),Math.round(20+30*Math.max(0,0.5-t))];
  const R=size*(maskable?0.36:0.42); const r=Math.hypot(dx,dy)/R;
  if(r>1.0) return bg;
  if(r>0.94) return hex('#1a1a1a');
  let ang=Math.atan2(dx,-dy)*180/Math.PI; ang=(ang+360+9)%360; const seg=Math.floor(ang/18); const dark=seg%2===0;
  if(r<0.045) return hex('#d62b2e');
  if(r<0.1) return hex('#169c4c');
  if(r>0.86&&r<=0.94) return dark?hex('#d62b2e'):hex('#169c4c');
  if(r>0.52&&r<0.6) return dark?hex('#d62b2e'):hex('#169c4c');
  return dark?hex('#141414'):hex('#efe3c4');
}
function make(size,file,maskable){const px=Buffer.alloc(size*size*4);const ss=3;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){let r=0,g=0,b=0;for(let sy=0;sy<ss;sy++)for(let sx=0;sx<ss;sx++){const c=color(x+(sx+.5)/ss,y+(sy+.5)/ss,size,maskable);r+=c[0];g+=c[1];b+=c[2];}
  const i=(y*size+x)*4;px[i]=r/9;px[i+1]=g/9;px[i+2]=b/9;px[i+3]=255;}
 fs.writeFileSync(file,png(size,px));console.log('wrote',file);}
make(180,'icons/apple-touch-icon.png',false);
make(192,'icons/icon-192.png',false);
make(512,'icons/icon-512.png',false);
make(512,'icons/icon-maskable-512.png',true);
