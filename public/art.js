// Flat vector-like pose studies drawn at a stable aspect ratio for all screen sizes.
export function draw(canvas,pose){
 const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
 if(!w||!h)return;
 const dpr=Math.min(devicePixelRatio||1,2);
 canvas.width=w*dpr;canvas.height=h*dpr;
 const c=canvas.getContext('2d');c.scale(dpr,dpr);
 const z=Math.min(w/245,h/165);c.translate(w/2-122*z,h/2-81*z);c.scale(z,z);
 const ink='#363047',skin='#b37960',hair='#382b38',shirt='#9579cb',pant='#3e3a59';
 function line(points,color,width){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=color;c.lineWidth=width;c.lineJoin='round';c.lineCap='round';c.stroke();}
 function oval(x,y,rx,ry,color,angle=0){c.beginPath();c.ellipse(x,y,rx,ry,angle,0,Math.PI*2);c.fillStyle=color;c.fill();}
 function head(x,y){oval(x,y-1,11,14,skin);oval(x-3,y-8,11,8,hair,-.34);oval(x-11,y-10,6,6,hair);}
 function arm(p){line(p,skin,7);line(p.slice(0,2),shirt,10);}
 function torso(p){line(p,shirt,23);}
 function leg(p){line(p,pant,13);const e=p[p.length-1];line([e,[e[0]+8,e[1]+1]],skin,6);}
 oval(122,138,85,4,pose==='weights'?'#debda2':'#d1c7e3');
 if(pose==='weights'){
   function dumb(x,y,k,a){c.save();c.translate(x,y);c.rotate(a);c.scale(k,k);line([[-37,0],[37,0]],ink,9);
     for(const s of [-1,1]){line([[s*27,-11],[s*27,11]],'#9c6045',13);line([[s*37,-14],[s*37,14]],'#563f40',12);line([[s*43,-6],[s*43,6]],'#bf8769',5);}c.restore();}
   dumb(151,65,.85,.31);dumb(102,106,1.33,-.38);return;
 }
 if(pose==='custom'){
   for(let i=0;i<4;i++){c.beginPath();c.arc(122,79,18+12*i,-2.95+i*.25,.8+i*.38);c.lineWidth=6;c.strokeStyle=['#51476c','#776198','#9d85b8','#b9a6cd'][i];c.stroke();}return;
 }
 if(pose==='calf'){
   line([[197,24],[197,139]],'#a69aba',3);
   leg([[120,88],[96,110],[65,133]]);leg([[121,88],[155,100],[156,132]]);
   torso([[121,87],[145,59]]);arm([[144,59],[168,64],[192,50]]);arm([[144,64],[169,73],[192,60]]);head(151,41);
 }else if(pose==='reach'){
   leg([[92,119],[130,107],[111,133]]);leg([[92,119],[144,125],[187,125]]);
   torso([[91,112],[122,84]]);arm([[122,84],[147,100],[173,115]]);head(135,69);
 }else{
   leg([[121,115],[77,116],[112,132]]);leg([[121,115],[164,116],[130,132]]);
   torso([[121,108],[122,70]]);arm([[114,72],[98,96],[118,126]]);arm([[130,72],[147,96],[129,126]]);head(123,47);
 }
}
