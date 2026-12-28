// Research model. All clocks are US game ticks unless explicitly in seconds.
// The recurrence is src/random.s, including bit 32 carried across calls.
class GERandom {
  constructor(seed){this.state=seed+1;this.draws=0;}
  next(){
    const s=this.state;
    const x=(Math.floor(s/2)^(s<<12))>>>0;
    const low=(x^(x>>>20))>>>0;
    this.state=low+(s%2)*4294967296;
    this.draws++;
    return low;
  }
  byte(){return this.next()&255;}
}
const {scale,npcRadius}=World, dt=2, fadeTicks=90;
// NTSC chrSawTargetRecently and chrHeardTargetRecently have independent clocks.
const recentTarget=(now,stamp)=>stamp>0&&now-stamp<600;
// chrlvActionTick runs the list when sleep becomes strictly negative.
const sleepTicks=n=>(Math.floor(n/dt)+1)*dt;
const surrenderTicks=sleepTicks(16);
// ANIM_FRAC, chrlvModelScaleAnimationRelated and normal 0.5 playback speed.
const runSpeed=([distance,frames])=>distance/frames*.1*.5*scale;
const guardSpeed=runSpeed(stage.motion.guard),hostageSpeed=runSpeed(stage.motion.hostage);
// chrlvApplySpeed, NTSC running branch. Integrate angular speed per tick.
function faceWaypoint(a,goal){
  let heading=Math.atan2(a.dx,a.dz),v=a.turn||0;
  let change=Math.atan2(goal.x-a.x,goal.z-a.z)-heading;
  if(change>=Math.PI)change-=2*Math.PI;
  if(change< -Math.PI)change+=2*Math.PI;
  const limit=Math.abs(change)<.3926991 ? .019634955 : Math.abs(change)<1.2566371 ? .09817477 : .19634955;
  const accel=.014959966,brake=2*accel;
  for(let k=0;k<dt;k++){
    const sign=change>0?1:-1;
    let speed=v*sign;
    if(speed>0&&Math.abs(change)<=speed*speed*.5/brake)speed=Math.max(brake,speed-brake);
    else if(speed<limit)speed=Math.min(limit,speed+(speed<0?brake:accel));
    if(speed>=Math.abs(change)){heading+=change;v=0;break;}
    v=sign*speed;heading+=v;change-=v;
  }
  a.turn=v;a.dx=Math.sin(heading);a.dz=Math.cos(heading);
}
// All collision tests operate on map coordinates (game units times levelscale).
const bondRadius=30*scale;
// Same centreline and extent as the narrow clearance exception in World.
const pipeOffset=p=>p.z-World.pipeCentre.z-(p.x-World.pipeCentre.x)*.12;
const pipePoint=p=>p&&p.x>=105&&p.x<=177&&Math.abs(pipeOffset(p))<2&&World.tiles[p.t].y===181;
// UsetupdestZ ai_10 first waits for departure from both starting rooms.
const boatRoom=World.tiles[World.pads[0x99].t].room;
const rampRoom=World.tiles[World.pads[0x95].t].room;
function clockLabel(seconds){
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds)%60).padStart(2,'0');
}
const gadgets={heli:World.pads[59],bridge:World.pads[60],engine:World.pads[61]};
// Estimated flight for the lab's exterior throw, in mission ticks.
const trackerFlightTicks=120;
const heliRoom=World.tiles[gadgets.heli.t].room;
const heliTiles=World.tiles.filter(t=>t.room===heliRoom);
// Horizontal projection of a 60 degree vertical field of view at 4:3.
const viewSlope=Math.tan(Math.PI/6)*4/3;
// Frigate BG portal table in stage units. Each room owns a clipped
// screen rectangle. The lab lacks the game's projection matrices and
// prop model extents, so the screen test below is an estimate.
const roomOf=p=>World.tiles[p.t].room;
const roomView=(()=>{
 const portals=[[36,37,0,[-331,685,-3113,331,685,-3113,331,61,-3113,-331,61,-3113]],[37,45,0,[331,110,-2518,245,110,-2518,245,816,-2518,331,816,-2518]],[37,41,0,[245,411,-2518,-245,411,-2518,-245,816,-2518,245,816,-2518]],[37,43,0,[-245,110,-2518,-331,110,-2518,-331,816,-2518,-245,816,-2518]],[41,45,0,[245,816,-2120,245,411,-2120,245,411,-2518,245,816,-2518]],[41,46,0,[227,411,-2120,245,411,-2120,245,816,-2120,227,816,-2120]],[43,44,0,[-331,110,-2120,-245,110,-2120,-245,816,-2120,-331,816,-2120]],[41,43,0,[-245,816,-2120,-245,411,-2120,-245,411,-2518,-245,816,-2518]],[45,46,0,[245,110,-2120,331,110,-2120,331,816,-2120,245,816,-2120]],[38,52,0,[-129,1007,-257,-129,1007,-1053,-129,484,-1053,-129,484,-257]],[38,39,0,[129,484,-1053,-129,484,-1053,-129,1007,-1053,129,1007,-1053]],[40,38,0,[129,484,-257,-129,484,-257,-129,1007,-257,129,1007,-257]],[40,52,0,[-270,1007,-257,-129,1007,-257,-129,484,-257,-270,484,-257]],[40,51,0,[-270,1007,-25,-270,1007,-257,-270,484,-257,-270,484,-25]],[40,54,0,[270,1007,-25,270,1007,-257,270,484,-257,270,484,-25]],[40,55,0,[129,1007,-257,270,1007,-257,270,484,-257,129,484,-257]],[38,55,0,[129,1007,-257,129,1007,-1053,129,484,-1053,129,484,-257]],[40,50,0,[-270,1007,-25,270,1007,-25,270,484,-25,-270,484,-25]],[54,50,62,[355,159,-25,270,159,-25,270,1007,-25,355,1007,-25]],[51,50,62,[-355,159,-25,-270,159,-25,-270,1007,-25,-355,1007,-25]],[49,50,29,[-331,159,376,331,159,376,331,1007,376,-331,1007,376]],[48,49,29,[311,1007,666,-311,1007,666,-311,159,666,311,159,666]],[47,48,0,[269,1007,859,-269,1007,859,-269,159,859,269,159,859]],[54,55,0,[355,1007,-257,270,1007,-257,270,159,-257,355,159,-257]],[51,52,0,[-355,159,-257,-270,159,-257,-270,1007,-257,-355,1007,-257]],[52,39,0,[-129,1007,-937,-306,1007,-937,-306,484,-937,-129,484,-937]],[52,53,46,[-330,159,-937,-306,159,-937,-306,1007,-937,-330,1007,-937]],[55,39,0,[306,1007,-937,129,1007,-937,129,484,-937,306,484,-937]],[55,56,46,[306,159,-937,330,159,-937,330,1007,-937,306,1007,-937]],[41,42,0,[-227,411,-2120,227,411,-2120,227,816,-2120,-227,816,-2120]],[42,44,0,[-227,816,-1624,-227,816,-2120,-227,331,-2120,-227,331,-1624]],[42,46,0,[227,816,-1624,227,816,-2120,227,331,-2120,227,331,-1624]],[44,53,0,[-306,110,-1624,-331,110,-1624,-331,816,-1624,-306,816,-1624]],[44,39,0,[-306,816,-1624,-227,816,-1624,-227,484,-1624,-306,484,-1624]],[42,39,0,[227,484,-1624,-227,484,-1624,-227,816,-1624,227,816,-1624]],[46,56,0,[331,110,-1624,306,110,-1624,306,816,-1624,331,816,-1624]],[46,39,0,[227,816,-1624,306,816,-1624,306,484,-1624,227,484,-1624]],[41,44,0,[-227,816,-2120,-245,816,-2120,-245,411,-2120,-227,411,-2120]],[30,31,0,[-132,-110,-2166,-132,34,-2166,-132,33,-2062,-132,-110,-2062]],[30,28,0,[-132,-110,-2166,0,-110,-2191,0,34,-2191,-132,34,-2166]],[30,33,0,[0,-110,-2191,95,-110,-2191,95,34,-2191,0,34,-2191]],[33,29,0,[95,34,-2191,113,34,-2292,113,-110,-2292,95,-110,-2191]],[32,29,0,[113,-110,-2292,113,34,-2292,224,34,-2396,224,-110,-2396]],[28,31,0,[-224,-110,-2166,-224,34,-2166,-132,34,-2166,-132,-110,-2166]],[28,33,0,[0,-110,-2191,0,34,-2191,-110,34,-2396,-110,-110,-2396]],[33,32,0,[113,-110,-2292,113,34,-2292,0,34,-2396,-1,-110,-2396]],[27,26,0,[-208,175,-2126,-208,309,-2126,3,309,-2126,3,175,-2126]],[37,27,0,[135,141,-2531,135,380,-2531,-135,380,-2531,-135,141,-2531]],[21,25,0,[-251,40,-1354,-251,132,-1354,-288,132,-1354,-288,40,-1354]],[25,30,0,[-178,40,-1624,-178,132,-1624,-214,132,-1624,-214,40,-1624]],[23,30,0,[214,40,-1624,214,132,-1624,178,132,-1624,178,40,-1624]],[22,23,0,[214,40,-1137,214,132,-1137,178,132,-1137,178,40,-1137]],[24,25,0,[37,34,-1618,37,162,-1618,37,162,-1553,37,34,-1553]],[20,22,0,[221,40,-956,221,132,-956,184,132,-956,184,40,-956]],[21,20,0,[-123,40,-1176,-123,132,-1176,-123,132,-1213,-123,40,-1213]],[13,14,0,[-92,190,-950,-92,309,-950,-92,309,-1023,-92,190,-1023]],[14,15,0,[-199,309,-950,-199,309,-1023,-199,181,-1023,-199,181,-950]],[15,16,0,[-199,187,-1259,-199,279,-1259,-199,279,-1296,-199,187,-1296]],[16,19,0,[141,187,-1391,141,279,-1391,104,279,-1391,104,187,-1391]],[18,17,0,[199,187,-1618,199,279,-1618,162,279,-1618,162,187,-1618]],[17,27,0,[199,187,-2126,199,279,-2126,162,279,-2126,162,187,-2126]],[18,16,0,[156,181,-1057,156,181,-1152,156,309,-1152,156,309,-1057]],[18,23,0,[236,181,-1131,294,181,-1131,294,181,-1388,236,181,-1388]],[19,24,0,[37,181,-1547,-199,181,-1547,-199,181,-1486,37,181,-1486]],[19,15,0,[-254,187,-1320,-254,279,-1320,-218,279,-1320,-218,187,-1320]],[6,7,0,[-193,362,-980,-193,362,-1017,-193,453,-1017,-193,453,-980]],[7,8,0,[-257,362,-1299,-221,362,-1299,-221,453,-1299,-257,453,-1299]],[9,8,0,[-193,362,-1547,-193,362,-1584,-193,453,-1584,-193,453,-1547]],[8,44,30,[-291,358,-1618,-248,358,-1618,-248,456,-1618,-291,456,-1618]],[11,46,0,[248,358,-1618,291,358,-1618,291,456,-1618,248,456,-1618]],[10,9,0,[-150,362,-1299,-113,362,-1299,-113,453,-1299,-150,453,-1299]],[12,10,0,[199,362,-1238,199,362,-1275,199,453,-1275,199,453,-1238]],[11,12,0,[221,362,-1299,257,362,-1299,257,453,-1299,221,453,-1299]],[12,13,0,[-40,355,-950,184,355,-950,184,355,-1023,-40,355,-1023]],[52,7,0,[-260,358,-925,-218,358,-925,-218,456,-925,-260,456,-925]],[55,12,0,[218,358,-925,260,358,-925,260,456,-925,218,456,-925]],[3,6,0,[-74,362,-931,-74,453,-931,-110,453,-931,-110,362,-931]],[4,3,0,[-74,362,-530,-74,453,-530,-110,453,-530,-110,362,-530]],[5,2,0,[110,362,-530,110,453,-530,74,453,-530,74,362,-530]],[3,2,0,[-34,362,-729,-34,453,-729,-34,453,-766,-34,362,-766]],[1,52,0,[-260,358,-257,-218,358,-257,-218,456,-257,-260,456,-257]],[1,4,0,[-110,362,-257,-74,362,-257,-74,453,-257,-110,453,-257]],[1,5,0,[74,362,-257,110,362,-257,110,453,-257,74,453,-257]],[1,55,0,[218,358,-257,260,358,-257,260,456,-257,218,456,-257]],[1,54,0,[270,362,-86,270,362,-55,270,453,-55,270,453,-86]],[1,51,0,[-270,362,-86,-270,362,-55,-270,453,-55,-270,453,-86]],[1,50,0,[0,404,6,0,460,18,270,460,-12,270,404,-25]],[1,50,0,[-270,404,-25,-270,460,-12,0,460,18,0,404,6]],[1,49,0,[0,404,6,0,460,18,270,460,-12,270,404,-25]],[1,49,0,[-270,404,-25,-270,460,-12,0,460,18,0,404,6]],[1,48,0,[0,404,6,0,460,18,270,460,-12,270,404,-25]],[1,48,0,[-270,404,-25,-270,460,-12,0,460,18,0,404,6]],[1,47,0,[0,404,6,0,460,18,270,460,-12,270,404,-25]],[1,47,0,[-270,404,-25,-270,460,-12,0,460,18,0,404,6]]];
 const rooms=Array.from({length:59},()=>({links:[],vertices:[]}));
 for(const t of World.tiles)rooms[t.room].vertices.push(...t.v);
 const bounds=rooms.map(({vertices:v})=>{
   if(!v.length)return [];
   const ext=k=>[Math.min(...v.map(p=>p[k])),Math.max(...v.map(p=>p[k]))]
   const [lo,hi]=ext('y')
   return ext('x').flatMap(x=>ext('z').flatMap(z=>[lo,hi+100].map(y=>({x,y,z}))))
 })
 for(const [i,[a,b,flags,raw]] of portals.entries()){
   const points=[]
   for(let j=0;j<raw.length;j+=3)points.push({x:raw[j],y:raw[j+1],z:raw[j+2]})
   const avg=k=>points.reduce((s,p)=>s+p[k],0)/points.length
   const x=avg('x'),y=avg('y'),z=avg('z')
   const gate=World.doors.findIndex(d=>Math.abs(d.x-x)<6&&Math.abs(d.z-z)<6&&Math.abs((d.top+d.bottom)/2-y)<8)
   const margin=(flags&15)*.25*2**((flags>>4)&15)
   const axis=['x','z','y'].find(k=>points.every(p=>p[k]===points[0][k]))
   const center=r=>bounds[r].reduce((sum,p)=>sum+p[axis],0)/bounds[r].length
   const side=axis?Math.sign(center(b)-center(a)):0
   for(const [from,to,sign]of [[a,b,side],[b,a,-side]])rooms[from].links.push({i,to,points,axis,sign,margin,gate})
 }
 const full=[-viewSlope,viewSlope,-Math.tan(Math.PI/6),Math.tan(Math.PI/6)]
 function update(s){
   const b=s.bond,yaw=s.motion?.yaw??Math.atan2(b.dx||0,b.dz||1)
   const cam={x:b.x,z:b.z,y:floorY(b)+165*scale},sn=Math.sin(yaw),cs=Math.cos(yaw)
   const room=roomOf(b),boxes=new Map([[room,full]]),queue=[[room,full,0]]
   const project=p=>{
     const x=p.x-cam.x,z=p.z-cam.z
     return [x*cs-z*sn,p.y-cam.y,x*sn+z*cs]
   }
   function clip(points,parent,volume=false){
     const v=points.map(project)
     let l=Infinity,r=-Infinity,t=Infinity,h=-Infinity
     function add(x,y,d){l=Math.min(l,x/d);r=Math.max(r,x/d);t=Math.min(t,y/d);h=Math.max(h,y/d)}
     for(let i=0;i<v.length;i++){
       const [x,y,d]=v[i],q=v[(i+1)%v.length]
       if(d>=.1)add(x,y,d)
       if((d>=.1)!==(q[2]>=.1)){
         if(volume)return parent
         const u=(.1-d)/(q[2]-d)
         add(x+u*(q[0]-x),y+u*(q[1]-y),.1)
       }
     }
     l=Math.max(parent[0],l);r=Math.min(parent[1],r);t=Math.max(parent[2],t);h=Math.min(parent[3],h)
     if(l<r&&t<h)return [l,r,t,h]
   }
   // Frigate global_visibility_commands, VISOP_ADD_VISIBLE_ROOM.
   const extra=room>=57?[1,35,36,37,38,39,40,41,42,43,44,47,48,49,50,51,52,53,57,58]:
     room>=28&&room<=33?[34]:room===7||room===54||room>=47&&room<=52?[57,58]:[]
   for(const id of extra)if(bounds[id].length&&clip(bounds[id],full,true))boxes.set(id,full)
   for(const [id,parent,depth,from]of queue){
     if(depth>=15)continue
     for(const p of rooms[id].links){
       if(p.i===from||p.gate>=0&&!s.doors[p.gate].position&&!s.doors[p.gate].target)continue
       const rel=p.sign?(cam[p.axis]-p.points[0][p.axis])*p.sign:-Infinity
       if(rel>p.margin+.01)continue
       let box=rel>=-p.margin-.01?parent:clip(p.points,parent)
       if(!box)continue
       const old=boxes.get(p.to)
       if(old){
         box=[Math.min(old[0],box[0]),Math.max(old[1],box[1]),Math.min(old[2],box[2]),Math.max(old[3],box[3])]
         if(old.every((x,k)=>x===box[k]))continue
       }
       boxes.set(p.to,box);queue.push([p.to,box,depth+1,p.i])
     }
   }
   s.rendered=new Set(boxes.keys())
   s.inFrame=a=>{
     const box=boxes.get(roomOf(a))
     if(!box)return false
     const [x,y,d]=project({x:a.x,z:a.z,y:floorY(a)+90*scale}),r=100*scale
     return d>-r&&x+r>=d*box[0]&&x-r<=d*box[1]&&y+r>=d*box[2]&&y-r<=d*box[3]
   }
 }
 function segment(a,p){
   const from=roomOf(a),to=roomOf(p)
   if(from===to)return [from]
   if(rooms[from].links.some(e=>e.to===to))return [from,to]
   const list=[]
   if(!World.trace(a,p,{add:r=>{if(list.at(-1)!==r)list.push(r)}}))return []
   return list
 }
 return {segment,update,rooms}
})()

// chrlvIsArrivingLaterallyAtPos and chrlvGeometryRelated7F02FC34.
function arrivedLaterally(prev,p,q,r=30*scale){
  for(const k of ['x','z'])if(Math.max(prev[k],p[k])<=q[k]-r||Math.min(prev[k],p[k])>=q[k]+r)return false;
  const x=q.x-prev.x,z=q.z-prev.z,u=p.x-prev.x,v=p.z-prev.z;
  if(!u&&!v)return x*x+z*z<=r*r;
  const dot=x*u+z*v;
  return dot>0&&(u*u+v*v)*(x*x+z*z-r*r)<=dot*dot;
}
function heliRoomInView(b,yaw){
  const room=World.tiles[b.t].room;
  if(room===heliRoom)return true;
  if(!Number.isFinite(yaw))return false;
  // The outside landing overlooks the helipad across different floors.
  // Elsewhere use the floor trace as a proxy for an open view of the room.
  if(room!==44&&room!==46&&!World.trace(b,gadgets.heli))return false;
  const dx=Math.sin(yaw),dz=Math.cos(yaw);
  // A visible corner or an edge spanning the view counts, even if the
  // helicopter's centre is off screen. Work in camera coordinates.
  for(const tile of heliTiles){
    let prevX,prevZ;
    for(let i=0;i<=tile.v.length;i++){
      const p=tile.v[i%tile.v.length],x=p.x-b.x,z=p.z-b.z;
      const side=x*dz-z*dx,depth=x*dx+z*dz;
      if(Math.abs(side)<=depth*viewSlope)return true;
      if(i&&side*prevX<0&&depth*Math.abs(prevX)+prevZ*Math.abs(side)>0)return true;
      prevX=side;prevZ=depth;
    }
  }
  return false;
}
// Stand on the accessible side of the console. The bomb stays at its setup pad.
function defusePosition(target){
  const {x,z}=target==='bridge'?{x:60,z:-68}:{x:165,z:-2040};
  const deck=World.tiles[gadgets[target].t].deck;
  return {x,z,t:World.tiles.find(tile=>tile.deck===deck&&World.contains(tile,{x,z})).t};
}
// Wyst3r's US round trips (docs/forum_facts_indexed.txt, 846–1012).
// -45° falls between two 221-tick measurements. For later openings use the
// available look-down samples, then the measured low-angle plateau.
const watchTicks=[221,202,188,174,161,148,145];
const quickTicks=34;
function watchTiming(action,count){
  // A quick pause reverses the hand animation before reaching the menu.
  if(action.type==='quick')return {total:quickTicks};
  const prior=Math.min(6,count);
  const align=ticks=>Math.ceil(ticks/dt)*dt;
  const normal=align(watchTicks[prior]);
  const total=action.ticks==null?normal:align(action.ticks);
  // bondview2.c states 6–8: zoom out 45, then lower the arm over 40
  // while pitch returns over max(40+20, |-45 - -40|). Estimate the
  // split from this exit sequence, retaining the measured full trip.
  const speed=Math.min(1.7,1.1**prior);
  const exit=align(45/speed)+align(60/speed);
  const out=Math.round(total*exit/normal/dt)*dt;
  return {enter:total-out,out,total};
}
const approachKill=a=>a?.type==='kill'&&a.onSight&&!a.ignoreSight;
const floorY=p=>World.tiles[p.t].y;
const propY=p=>p.arrivalY??(floorY(p)+90*scale);
function inEscapeRange(h){
  const p=World.pads[h.pad];
  return Math.hypot(h.x-p.x,h.z-p.z,propY(h)-p.padY)<500*scale;
}
// LoudnessMin, LoudnessMax, NoiseIncreasePerShot in gunWeaponStats.inc.c.
const sound={D5K:[0,7,1.2],PP7:[1,12,2],Phantom:[2,20,2]};
const gadgetNoise={Tracker:[0,0,2],Defuser:[0,0,0]};
const shotInterval=item=>item==='PP7'?10:4;
// gunfire.c gunTickNoise. Noise lives on the hand, including during weapon
// changes. Only a firing update applies the cap. Hearing sees the decayed value.
function handNoise(noise,item,fired,delta=dt){
  const [min,max,inc]=sound[item]||gadgetNoise[item];
  const f=Math.fround;
  if(fired)noise=Math.min(max,f(noise+f(inc)));
  const linear=f(f(f(inc)*delta)/120),scaled=f(f((noise-min)*delta)/240);
  return Math.max(min,f(noise-Math.max(linear,scaled)));
}
// Bond's prop follows his eye position. Use a standing height without head bob.
const bondSoundY=b=>floorY(b)+160*scale;
function hearingDistance(b,g){
  return Math.hypot(b.x-g.x,bondSoundY(b)-propY(g),b.z-g.z)/scale;
}
const killShots=3, maxShots=50;
const defaultShots=a=>a.shots??(a.type==='kill'?killShots:1);
class Door {
  constructor(d){
    const [max,perim,accel,decel,speed,type,hold]=stage.doors[d.i].slice(11);
    this.d=d;this.width=World.dist(d.a,d.b);this.vertical=type===4;
    this.max=max/65536;this.perim=perim/65536;this.hold=hold;
    this.accel=accel/65536;this.decel=decel/65536;this.maxSpeed=speed/65536;
    this.position=0;this.speed=0;this.sign=1;this.target=0;this.closeAt=Infinity;
  }
  request(a){
    if(this.target)return false;
    const {x,z}=this.d.a,dx=this.d.b.x-x,dz=this.d.b.z-z;
    if(!this.position)this.sign=dx*(a.z-z)-dz*(a.x-x)>0?-1:1;
    this.target=this.max;this.closeAt=Infinity;
    return true;
  }
  // propobj.c doorTestForInteract. Ignore the screen and angle gates.
  // Infer adjoining rooms from either face of the US door pad.
  static rooms=new Map();
  inRange(b){
    const d=this.d,x=b.x-d.x,z=b.z-d.z,y=propY(b);
    if(x*x+z*z<(200*scale)**2&&Math.abs(y-(d.bottom+d.top)/2)<200*scale)return 'centre';
    const pad=150*scale;
    if(y<d.bottom-pad||y>d.top+pad)return;
    const across=d.a.x===d.b.x;
    // UsetupdestZ pads 87 and 88 have asymmetric depth bounds.
    const axis=stage.doors[d.i],normal=z*axis[7]-x*axis[8];
    if(Math.abs(across?z:x)>this.width/2+pad||
      normal<-(d.pad===88?4:3)-pad||normal>(d.pad===87?4:3)+pad)return;
    if(!Door.rooms.has(d)){
      const rooms=new Set([World.tiles[d.t].room]);
      for(const h of [-4,4]){
        const q={x:d.x+(across?h:0),z:d.z+(across?0:h)};
        for(const t of World.tiles)if(Math.abs(t.y-floorY(d))<30&&World.contains(t,q))rooms.add(t.room);
      }
      Door.rooms.set(d,rooms);
    }
    if(Door.rooms.get(d).has(World.tiles[b.t].room))return 'pad';
  }
  // Sweep the player's circle against the segment at this tick's angle.
  // Keep the original half-thickness estimate and test both end caps.
  clipsBond(b,p){
    const d=this.d;
    if(Math.abs(floorY(b)-floorY(d))>=85||this.position>=this.perim)return false;
    const r=b.radius+1.125,box=this.width*1.5+r;
    if(Math.abs(b.x-d.x)>box+Math.abs(p.x-b.x)||Math.abs(b.z-d.z)>box+Math.abs(p.z-b.z))return false;
    const leaf=this.leaf();
    if(World.crosses(b,p,leaf))return true;
    const dist2=(a,u,v)=>{
      const x=v.x-u.x,z=v.z-u.z;
      const k=Math.min(1,Math.max(0,((a.x-u.x)*x+(a.z-u.z)*z)/(x*x+z*z||1)));
      return (a.x-u.x-x*k)**2+(a.z-u.z-z*k)**2;
    };
    // If a moving leaf has caught the player, allow separation.
    const limit=Math.min(r*r,dist2(b,leaf.a,leaf.b))-1e-7;
    return dist2(p,leaf.a,leaf.b)<limit||dist2(leaf.a,b,p)<limit||dist2(leaf.b,b,p)<limit;
  }

  update(tick,bodies,ticks=dt){
    if(tick>this.closeAt){
      if(bodies.some(a=>!a.dead&&a.state!=='escaped'&&Math.abs(floorY(a)-floorY(this.d))<75&&
        World.dist(a,this.d)<this.width+a.radius))this.closeAt=tick+10;
      else{this.target=0;this.closeAt=Infinity;}
    }
    // chrobjApplySpeed in propobj.c integrates once per game tick.
    for(let i=0;i<ticks&&this.position!==this.target;i++){
      const left=this.target-this.position,dir=Math.sign(left);
      let v=this.speed*dir;
      if(v>0&&Math.abs(left)<=v*v*.5/this.decel)v=Math.max(this.decel,v-this.decel);
      else v=Math.min(this.maxSpeed,v+(v<0?this.decel:this.accel));
      this.speed=v*dir;
      if(v>=Math.abs(left)){
        this.position=this.target;this.speed=0;
        if(this.position)this.closeAt=tick+this.hold;
      }else this.position+=this.speed;
    }
  }
  leaf(){
    if(!this.position||this.vertical)return this.d;
    const {a,b,t}=this.d,angle=this.sign*this.position*Math.PI/180;
    const c=Math.cos(angle),s=Math.sin(angle),x=b.x-a.x,z=b.z-a.z;
    return {a,b:{x:a.x+c*x-s*z,z:a.z+s*x+c*z},t};
  }
  clear(radius){
    if(this.vertical)return this.position>=this.perim;
    // Project the free part of the doorway onto the sill, allowing for leaf thickness.
    return this.width*(1-Math.cos(this.position*Math.PI/180))>=2*radius+2.25;
  }
  obstructs(a,p){
    if(this.vertical||this.position===this.max)return false;
    const leaf=this.leaf(),{a:h,b}=leaf;
    if(World.crosses(a,p,leaf))return true;
    const distance=q=>{
      const u=((q.x-h.x)*(b.x-h.x)+(q.z-h.z)*(b.z-h.z))/(this.width*this.width);
      return World.dist(q,World.mix(h,b,Math.max(0,Math.min(1,u))));
    };
    const end=distance(p);
    return end<a.radius+1.125&&end<distance(a);
  }
  blocks(a,b){
    return this.position<this.perim&&World.crosses(a,b,this.leaf());
  }
}
const hostageIds=stage.actors.filter(a=>a[2]===1026).map(a=>a[0]);
const pairIds=hostageIds.map(id=>stage.actors.find(a=>a[0]===id)[3]);
const label=id=>hostageIds.includes(id)?'H'+(hostageIds.indexOf(id)+1):
  pairIds.includes(id)?'T'+(pairIds.indexOf(id)+1):'G'+id;
function destination(byte,resume=false){
  // ai_3: goto_first(07) jumps into the second comparison.
  return World.exits[!resume&&byte<=40?0:byte<=80?1:byte<=120?2:byte<=160?3:byte<=200?4:5];
}
function compile(route){
  let from=World.pads[176];
  return route.map((stop,i)=>{
    const p={x:stop.x,z:stop.z,t:stop.t};
    const obj=World.obstruction(p,p,bondRadius);
    if(obj)throw Error('Stop '+(i+1)+' overlaps '+obj.model.replaceAll('_',' ')+'. Choose a clear spot nearby.');
    if(!World.walkable(p,p,bondRadius))throw Error('Stop '+(i+1)+' is too close to a wall. Move it further into the passage.');
    const points=World.path(from,p,bondRadius);
    if(!points.length)throw Error('Waypoint is disconnected from the previous stop');
    const length=points.reduce((s,v,i)=>s+World.dist(v,points[i-1]||from),0);
    from=p;
    return {...stop,points,length};
  });
}
// These names, defaults and waypoints are also the dictionary for v2 share
// links. Keep this version intact when revising a preset for new runs.
const presetsV2={
  ace00:{name:'00A · 1:03 · Perfect Ace',difficulty:'00A',target:63},
  engine:{name:'00A · 1:03 · Engine room',difficulty:'00A',target:63},
  fast00:{name:'00A · 1:00 · Failed escape',difficulty:'00A',target:60},
  aceSA:{name:'SA · 0:57 · Perfect Ace',difficulty:'SA',target:57},
  introSA:{name:'SA 0:54 2.3 Strategy',difficulty:'SA',target:54,intro:true}
};
const displayNames={
  "ace00": "00A · Perfect Ace · 1:03 WR",
  "engine": "00A · Perfect Ace · 1:04 Engine Room Strat",
  "fast00": "00A · Perfect Ace · 1:00 Failed Run",
  "aceSA": "SA · Perfect Ace · 0:57 WR",
  "introSA": "SA · BlackSecret · 0:54 Emu Strat"
};
const presets=Object.fromEntries(Object.entries(presetsV2).map(([id,v])=>[id,{...v,name:displayNames[id]}]));
const videoSA={"version":2,"preset":"aceSA","name":"SA · 0:57 · Perfect Ace","target":57,"settings":{"difficulty":"SA","intro":false,"physics":true,"speed":12.288462771174816,"jitter":0,"seed":2689159309,"limit":180,"previous":0,"burst":3},"route":[{"x":-302,"z":-588,"t":152,"seconds":0,"actions":[]},{"x":-234,"z":-890,"t":167,"seconds":0,"actions":[]},{"x":-240,"z":-991,"t":1712,"seconds":0,"actions":[{"type":"kill","id":8,"shots":1,"part":"head","onSight":true}]},{"x":-270,"z":-1651,"t":399,"seconds":0,"actions":[{"type":"equip","item":"Tracker","seconds":0},{"type":"bug"},{"type":"quick"},{"type":"quick"},{"type":"wait","seconds":0.83},{"type":"switch","item":"D5K"}]},{"x":-72.53097425653449,"z":-1532.8285792474217,"t":1671,"seconds":0,"actions":[{"type":"kill","id":15,"shots":3,"part":"chest","onSight":true}]},{"x":-133,"z":-1258,"t":1652,"seconds":0,"actions":[{"type":"kill","id":9,"shots":1,"part":"head","onSight":true}]},{"x":229,"z":-987,"t":1620,"seconds":0,"actions":[]},{"x":-236,"z":-1275,"t":1456,"seconds":0,"actions":[{"type":"kill","id":30,"shots":1,"part":"head","onSight":true}]},{"x":-194,"z":-1579,"t":937,"seconds":0,"actions":[{"type":"kill","id":19,"shots":1,"part":"head","onSight":true}]},{"x":-219.49426338988042,"z":-1254.0800274215417,"t":1290,"seconds":0,"actions":[{"type":"kill","id":20,"shots":3,"part":"head","onSight":true}]},{"x":201.19149360434182,"z":-965.4627691820265,"t":1234,"seconds":0,"actions":[{"type":"kill","id":22,"shots":1,"part":"head","onSight":true}]},{"x":196,"z":-1175,"t":1093,"seconds":0,"actions":[{"type":"kill","id":24,"shots":3,"part":"chest","onSight":true}]},{"x":186,"z":-1569,"t":1078,"seconds":0,"actions":[{"type":"equip","item":"Defuser","seconds":0}]},{"x":188,"z":-1663,"t":724,"seconds":0,"actions":[]},{"x":165,"z":-2040,"t":711,"seconds":0,"actions":[{"type":"defuse","target":"engine"}]},{"x":264,"z":-1395,"t":1080,"seconds":0,"actions":[]},{"x":140,"z":-1127,"t":1440,"seconds":0,"actions":[{"type":"wait","seconds":0.5}]},{"x":-158,"z":-1275,"t":1405,"seconds":0,"actions":[{"type":"switch","item":"Phantom"},{"type":"miss","mode":"approach","shots":5,"interval":10}]},{"x":229,"z":-987,"t":1620,"seconds":0,"actions":[{"type":"miss","mode":"approach","shots":13,"interval":10}]},{"x":237,"z":-285,"t":49,"seconds":0,"actions":[]},{"x":187,"z":-108,"t":1816,"seconds":0,"actions":[{"type":"kill","id":1,"shots":3,"part":"chest","onSight":true}]},{"x":60,"z":-68,"t":1819,"seconds":0,"actions":[{"type":"equip","item":"Defuser","seconds":0},{"type":"defuse","target":"bridge"}]},{"x":-237,"z":-284,"t":171,"seconds":0,"actions":[]},{"x":-436,"z":126,"t":12,"seconds":0,"actions":[]}]};
function recordRoute(key='ace00'){
  if(key==='aceSA')return structuredClone(videoSA.route);
  const route=recordRouteV2(key);
  if(!['ace00','engine','fast00'].includes(key))return route;
  const silent=key==='engine'?[2,13,17]:key==='fast00'?[4,11,14]:[];
  // Start the last bridge burst slightly earlier, before a witness
  // can cross the sight line during the fourth shot.
  if(key==='fast00')Object.assign(route[21],{x:-197,z:-131,t:1831});
  for(const n of silent){
    const stop=route[n-1];
    stop.actions=stop.actions.filter(a=>!['kill','miss'].includes(a.type));
  }
  for(const stop of route)for(const a of stop.actions){
    if(a.type==='bug')a.backpedal=true;
    if(a.type==='kill'&&a.id===15){
      // A stationary shot at the old pad crosses the console edge.
      const p={x:-135,z:-1410};
      Object.assign(stop,p,{t:World.tiles.find(t=>t.room===9&&World.contains(t,p)).t});
      if(key!=='fast00')a.onSight=false;
    }
  }
  return route;
}
function recordRouteV2(key){
  const kill=(id,shots)=>({type:'kill',id,shots,part:'chest',
    ...(id===22?{onSight:true}:{})});
  const wide=shots=>({type:'miss',shots});
  const gun=item=>({type:'switch',item});
  const watch=item=>({type:'equip',item,seconds:.65});
  // Estimated moving time per leg. The model adds combat, watch and door delays.
  function stop(id,seconds,...actions){
    const {x,z,t}=World.pads[id];
    return {x,z,t,seconds,actions};
  }
  const bomb=(target,seconds,...actions)=>({
    ...defusePosition(target),seconds,actions:[...actions,{type:'defuse',target}]
  });
  const lure=seconds=>({...stop(171,seconds,gun('PP7'),{...wide(4),mode:'approach'},gun('D5K')),x:15,z:105});
  // An ordinary, editable stop keeps the game clock and NPCs running.
  const pipeWait=()=>({...World.pipeCentre,seconds:1,actions:[{type:'wait',seconds:1.5}]});
  if(key==='engine'||key==='fast00'){
    const engine=key==='engine';
    return [
      engine?{...stop(171,4.35,{...wide(9),mode:'approach',interval:10}),x:15,z:105}:lure(3.1),
      stop(73,3.7,...(engine?[wide(1)]:[])),
      stop(88,2.1,kill(31,3)),
      stop(100,2.3,kill(19,engine?2:4),...(engine?[]:[kill(18,2)])),
      stop(103,1.15,kill(20,engine?3:4)),
      ...(engine?[
        // Double back to the port stairs, cross the hold past H6 and climb to the bomb.
        stop(104,1.5),stop(107,1.2),stop(109,1.75,kill(28,4)),
        stop(111,1.2),stop(112,1.1,watch('Defuser')),stop(114,1.1)
      ]:[
        stop(119,2.25,kill(22,1)),stop(118,.87,kill(24,2)),
        stop(117,1.85,kill(23,2)),stop(114,1.2,watch('Defuser'))
      ]),
      bomb('engine',1.55),
      stop(120,1.7,...(engine?[gun('D5K'),wide(4)]:[gun('Phantom'),wide(2)])),
      pipeWait(),stop(89,.9,gun('D5K'),...(engine?[]:[kill(33,2)])),
      stop(73,2.05,...(engine?[]:[kill(11,1),kill(12,2)])),
      stop(71,.86,...(engine?[{...kill(10,3),fireWide:true}]:[])),
      stop(69,1.45,kill(9,engine?4:2)),
      stop(68,1.05,kill(15,engine?4:3),...(engine?[]:[kill(16,2)])),
      stop(67,.7,...(engine?[{...kill(16,3),fireWide:true}]:[])),
      stop(157,1.7,watch('Tracker'),{type:'bug'},gun('D5K')),
      stop(131,2.8),stop(135,1.9,...(engine?[{...wide(3),mode:'approach'}]:[gun('Phantom')])),
      stop(83,engine?1.2:.95,...(engine?[]:[kill(0,2),kill(2,2)]),kill(1,4)),
      bomb('bridge',engine ? .75 : .6,watch('Defuser')),stop(135,engine?1.3:1.17),stop(176,engine?3.6:4.5)
    ];
  }
  if(key==='aceSA'||key==='introSA'){
    const intro=key==='introSA';
    return [
      stop(143,3.25),stop(131,intro?1.25:1.8),stop(62,intro ? .55 : .8,kill(8,intro?4:1)),
      stop(157,2.15,watch('Tracker'),{type:'bug'},gun('D5K')),
      // The two bridge witnesses can stand between Bond and T1.
      // Fire just before pad 66, while the bridge corridor is still visible.
      ...(intro?[{...stop(66,.65,kill(2,4),kill(0,4),kill(1,4)),x:-248,z:-1577}]:[]),
      stop(67,.8,kill(15,intro?2:3),kill(16,2)),
      stop(69,1.26,kill(9,intro?3:1)),
      stop(73,1.67),stop(88,2.1,kill(31,intro?2:3)),
      stop(100,2.2,...(intro?[kill(19,6),kill(18,4)]:[kill(19,1)])),
      stop(103,1.1,kill(20,intro?5:3)),
      stop(119,2.3,kill(22,1)),
      stop(118,intro ? .65 : 1.24,kill(24,intro?8:2)),
      stop(117,intro?1.42:1.92,intro?kill(23,8):wide(2),watch('Defuser')),stop(114,intro ? .6 : 1.3),
      bomb('engine',intro?1.25:1.6),
      stop(120,1.7),pipeWait(),stop(89,.9,...(intro?[]:[gun('Phantom'),wide(5)])),
      stop(73,2.05,...(intro?[]:[wide(8)])),
      stop(140,intro?2.2:1.85),stop(82,.93,...(intro?[]:[kill(1,5)])),
      bomb('bridge',.6,...(intro?[]:[watch('Defuser')])),stop(135,1.14),stop(176,intro?5.5:4.55)
    ];
  }
  return [
    // Estimated end of the running PP7 burst on the main deck under the bridge.
    lure(3.2),
    stop(73,3.75,wide(1)),
    stop(88,2.15),
    stop(100,2.35,wide(1)),
    stop(103,1.02,kill(20,6)),
    stop(119,2.42,kill(22,1)),
    stop(118,1.35,kill(24,3)),
    stop(117,2.03),
    stop(114,1.55,watch('Defuser')),
    {...stop(61,1.64,{type:'defuse',target:'engine'},gun('Phantom')),...defusePosition('engine')},
    stop(120,1.8,{...wide(4),mode:'floor'}),
    pipeWait(),stop(89,1),
    stop(73,2.15,gun('D5K'),kill(11,4)),
    stop(71,0.89,kill(10,3)),
    stop(69,1.48,kill(9,3)),
    stop(68,1.1,kill(15,4)),
    stop(67,0.72,kill(8,3)),
    stop(157,1.85,watch('Tracker'),{type:'bug'},gun('D5K')),
    stop(131,2.9),
    stop(135,2.04,gun('Phantom')),
    stop(83,1.22,kill(1,4)),
    {...stop(60,0.8,watch('Defuser'),{type:'defuse',target:'bridge'}),...defusePosition('bridge')},
    stop(135,1.31),
    stop(176,5.55)
  ];
}
function example(order=[4,5,1,2,3,6]){
  const result=[];
  let from=World.pads[176];
  for(const index of order){
    const id=pairIds[index-1],goal=World.pads[id];
    const path=[from,...World.path(from,goal,bondRadius)];
    // Stop on the approach as soon as the target can be seen at short range.
    let p=goal;
    for(let i=path.length-2;i>=0;i--){
      const a=path[i], b=path[i+1];
      for(let n=1;n<=20;n++){
        const v=World.mix(b,a,n/20);
        v.t=World.stepTile(p,v,a);
        if(World.dist(v,goal)>80||!World.walkable(v,goal,bondRadius)||World.doors.some(d=>World.crosses(v,goal,d)))break;
        p=v;
      }
      if(World.dist(p,a)>1)break;
    }
    result.push({x:p.x,z:p.z,t:p.t,seconds:0,actions:[{type:'kill',id,part:'head'}]});
    from=p;
  }
  const {x,z,t}=World.pads[176];
  return [...result,{x,z,t,seconds:0,actions:[]}];
}
// Mission ticks exclude frozen menu time. Arrival targets use the real
// departure after all previous actions, independently for each trial.
function legTiming(stop,depart,distance,autoSpeed){
  const target=stop.arrival==null?null:stop.arrival*60;
  const ticks=target==null?(stop.seconds*60||distance/autoSpeed):target-depart;
  const late=target!=null&&ticks<=0;
  const speed=ticks>0?distance/ticks:autoSpeed;
  return {depart,distance,ticks,speed,late};
}
// NTSC game units per tick. Average forward root motion from the input-only
// Control turns (build/frigate-corner-audit/measurements.json). The two
// settled strafe windows gave 8.338 and 10.426/1.25. The side channel uses
// initBondDATAdefaults' integer frame sum and the sprint head amplitude.
const sprintSide=1790*.1/9.5*.5*.9;
const sprintForward=8.34;
const yawRate=3.5*Math.PI/180;
const angleDiff=a=>Math.atan2(Math.sin(a),Math.cos(a));
const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const signedUnit=n=>Math.max(-1,Math.min(1,n));
class BondMotion {
  constructor(){
    this.headSamples=new Float64Array(60);this.headCount=0;this.headSum=0;
    this.forward=0;this.side=0;this.held=0;this.boost=1;
    this.strafe=1;this.stick=0;this.switches=0;this.aimTicks=0;
    this.yaw=null;this.turnTicks=0;this.turnRadians=0;this.boostTicks=0;
    this.distance=0;this.travelTicks=0;this.movingTicks=0;
    this.slideTicks=0;this.brakeTicks=0;this.turned=0;this.blocked=0;
  }
  // One analog forward input, a digital side button and natural turn.
  // The speed bonus changes AFTER computing this tick's velocity.
  input(run,forwardOnly=false){
    this.drive(run?1:0,run&&!forwardOnly?this.strafe:0);
  }
  sampleHead(){
    // Scalar local head displacement per NTSC tick, before collision.
    // Sample once on the live clock, never from steering forecasts.
    const i=this.headCount++%60,v=Math.hypot(this.forward,this.side);
    this.headSum+=v-this.headSamples[i];this.headSamples[i]=v;
  }
  get head60(){return this.headSum/Math.max(1,Math.min(60,this.headCount));}
  retreat(b,p,left){
    const heli=bearing(b,gadgets.heli);
    const delta=angleDiff(bearing(b,p)+Math.PI-heli);
    const yaw=heli+Math.max(-.32,Math.min(.32,delta));
    // Spend the remaining flight time backing up to the last clear
    // section of the passage. Account for decay of current velocity.
    const inertia=.93*(1-.93**left)/.07;
    const demand=(World.dist(b,p)/scale+this.forward*inertia)/Math.max(.07,left-inertia);
    this.drive(-Math.min(1,Math.max(0,demand/sprintForward)),0);
    this.face(yaw);
    return this.velocity();
  }
  drive(f,s){
    this.lastInput=f;this.turned=0;
    this.stick+=Math.sign(s-this.stick);
    this.forward=.93*this.forward+.07*f*sprintForward*this.boost;
    this.side=.93*this.side+.07*this.stick*sprintSide;
    this.held=f>60/70?this.held+1:0;
    if(this.held&&this.boost>=1.25)this.boostTicks++;
    this.boost=Math.max(1,Math.min(1.25,this.boost+(this.held>=180 ? .01 : -.01)));
  }
  face(target,aim=false){
    if(this.yaw==null)this.yaw=0;
    const available=Math.max(0,yawRate-this.turned);
    const delta=angleDiff(target-this.yaw);
    const turn=Math.max(-available,Math.min(available,delta));
    if(Math.abs(turn)<1e-9)return;
    this.yaw=angleDiff(this.yaw+turn);
    this.turnRadians+=Math.abs(turn);
    if(this.turned<1e-9){this.turnTicks++;if(aim)this.aimTicks++;}
    this.turned+=Math.abs(turn);
  }
  // This is the only conversion of local velocity to movement in the world.
  velocity(){
    const sn=Math.sin(this.yaw),cs=Math.cos(this.yaw);
    this.vx=scale*(this.forward*sn+this.side*cs);
    this.vz=scale*(this.forward*cs-this.side*sn);
    return Math.hypot(this.vx,this.vz);
  }
  // The ramp has two narrow flights joined by a 180 degree landing.
  // Steer by position on the STAN floor. All displacement still goes
  // through the ordinary yaw, acceleration and swept collision checks.
  ramp(b,goal){
    const room=World.tiles[b.t].room;
    if(!b.path?.length||this.slow||this.manual)return;
    const onRamp=room===boatRoom||room===rampRoom;
    if(!onRamp&&!(this.exitLine&&b.path.includes(this.exitLine)))return;
    const end=b.path.at(-1);
    if([boatRoom,rampRoom].includes(World.tiles[end.t].room))return;
    const {x,z}=b,offset=Math.atan2(sprintSide,sprintForward);
    // The landing has several short portal segments. A turn onto the
    // port passage must start before the last portal is behind us.
    if(onRamp&&z<115&&x>-345){
      const line=b.path.find(p=>p.z<0);
      if(line&&Math.abs(line.x-x)<(z-line.z)*.35)this.exitLine=line;
    }
    if(this.exitLine&&b.path.includes(this.exitLine)){
      if(goal===this.exitLine){this.exitLine=null;return;}
      this.drive(1,this.strafe);
      this.face(bearing(b,this.exitLine)-this.strafe*offset);
      this.goal=goal;
      return this.velocity();
    }
    if(!onRamp)return;
    let sign=-1,heading;
    if(room===boatRoom||b.t===0||b.t===1){
      heading=this.graphLine ? (z<160 ? -.1 : x< -398 ? .75 : .18) : (z<180 ? .23 : z<218 ? 1.15 : .18);
    }else if(b.t===2||b.t===3||b.t>=8&&x<-368){
      if(z<304)heading=Math.atan2(-387-x,36);
      else heading=2.6;
      if(z>337)sign=1;
    }else{
      sign=1;
      heading=z>178?Math.PI-Math.atan2(-350-x,38):z>114?1.68:2.25;
    }
    if(this.goal==null)this.strafe=sign;
    if(this.strafe!==sign){this.strafe=sign;this.switches++;}
    this.goal=goal;
    const yaw=heading-sign*offset;
    this.yaw??=yaw;
    this.drive(1,sign);
    this.face(yaw);
    return this.velocity();
  }
  steer(b,goal,next,aim,stop,pressing=false){
    if(!goal){
      // No translation lock. Let the last stick input decay during actions.
      this.input(false);
      if(aim)this.face(bearing(b,aim),true);
      return this.velocity();
    }
    if(!aim&&!stop){
      const speed=this.ramp(b,goal);
      if(speed!=null)return speed;
    }
    const d=World.dist(b,goal);
    let heading=bearing(b,goal);
    if(this.bend?.goal===goal&&d<=this.bend.start&&!this.slow&&!stop&&!pressing){
      // Only stick and yaw requests. The current head velocity, boost
      // and the per-tick turn budget carry through the bend unchanged.
      const {course,side,f,release,setup}=this.bend;
      const wide=setup&&d>release;
      this.drive(wide?1:f,d<=release?-side:side);
      const yaw=wide?this.yaw+side*yawRate*.35:course-Math.atan2(this.side,this.forward);
      this.face(aim?bearing(b,aim):yaw,!!aim);
      return this.velocity();
    }
    const crossing=pipePoint(goal)&&Math.abs(b.x-goal.x)>2&&Math.abs(pipeOffset(b))<5;
    // A short turn onto a stair can otherwise overshoot into the walkable
    // space below it. Brake before the lip, while both exits still exist.
    const stair=b.path.length>1&&d<50&&next&&World.dist(goal,next)<45&&b.path[2]&&
      Math.abs(floorY(b.path[2])-floorY(next))>120&&Math.cos(heading-bearing(next,b.path[2]))<-.5;
    if(stair)stop=true;
    const wallRisk=!pressing&&this.corner===goal&&this.control>0;
    if(wallRisk&&this.control===2)stop=true;
    if(pipePoint(goal)){
      // Do not turn towards the next corridor until clear of both lips.
      next=null;
      if(crossing){
        const sign=Math.sign(goal.x-b.x);
        heading=Math.atan2(sign,.12*sign-pipeOffset(b)/Math.min(7,d));
      }
    }
    // Project the loaded strafe onto the waypoint. Allow some lateral
    // error for the remaining turn, then correct through ordinary inputs.
    if(!stop&&next&&!b.waiting&&b.path.length===1&&d<40){
      const v=Math.hypot(this.vx,this.vz);
      if(v>1){
        const course=Math.atan2(this.vx,this.vz);
        if(Math.abs(Math.sin(heading-course))*d>7+d*.2)
          this.correct=goal;
      }
      if(this.correct===goal){stop=true;pressing=false;}
    }
    const top=sprintForward*this.boost,offset=Math.atan2(sprintSide,top);
    const max=Math.hypot(top,sprintSide);
    if(this.yaw===null)this.yaw=heading-this.strafe*offset;
    let bend=0,lead=0;
    if(next&&!stop&&!this.slow&&World.dist(next,goal)>1){
      bend=angleDiff(bearing(goal,next)-heading);
      // Start turning before reaching a bend. Limit the lead on hairpins.
      lead=signedUnit(bend/2)*Math.max(0,1-d/(scale*max*15));
      // The centre must actually enter a fly-through stop's 9-unit
      // arrival circle. Limit the lead angle to its reachable cone so
      // the incoming line does not cut past the opening on the inside.
      if(b.path?.length===1){
        const cap=Math.asin(Math.min(1,6/Math.max(1,d)));
        lead=Math.min(cap,Math.max(-cap,lead));
      }
    }
    if(wallRisk)lead=0;
    const desired=heading+lead;
    if(this.goal!==goal){
      this.goal=goal;
      // Compare both feasible strafe headings. Include the facing needed
      // for the next burst and the time to reverse a loaded side input.
      const error=sign=>{
        const angle=desired-sign*offset;
        return Math.abs(angleDiff(angle-this.yaw))+
          (this.focus?.alive?1.1*Math.abs(angleDiff(angle-this.focus.bearing)):0);
      };
      if(!this.manual&&error(-this.strafe)+.28+.4*Math.abs(this.side)/sprintSide<error(this.strafe)){
        this.strafe*=-1;this.switches++;
      }
    }
    let yaw=aim?bearing(b,aim):desired-this.strafe*offset;
    if(crossing&&!aim&&Math.hypot(this.forward,this.side)>1){
      yaw=heading-Math.atan2(this.side,this.forward);
    }
    const predicted=this.yaw+signedUnit(angleDiff(yaw-this.yaw)/yawRate)*yawRate;
    const diff=angleDiff(heading+lead*.45-predicted);
    // Reduce speed before stops and tight bends. Track the target with
    // feedback in local coordinates, including countersteering on overshoot.
    const bendLoss=Math.max(0,1-Math.cos(bend));
    let pace=max;
    if(stop)pace=Math.min(max,d/(scale*5));
    else if(bendLoss>.65)pace=Math.min(max,max/(1+bendLoss)+d/(scale*7));
    if(this.slow)pace=Math.min(pace,Math.max(1.2,d/(scale*6)),5);
    pace=Math.min(pace,this.shotPace??Infinity);
    const vf=Math.cos(diff)*pace,vs=Math.sin(diff)*pace;
    // Full strafe on straights. Approximate intermediate lateral demands
    // by pulsing a digital button rather than assigning lateral velocity.
    const gain=stop||this.slow||wallRisk?6:3;
    const demand=signedUnit((vf+gain*(vf-this.forward))/top);
    // Keep the forward stick pegged through small course corrections.
    const exit=b.exitDoor&&this.held&&d>35&&!aim&&!stop&&pace===max&&demand>0;
    const cruise=!this.slow&&pace===max&&Math.cos(diff)>(this.held?-.32:.22);
    const flow=next&&this.held&&!this.slow&&!stop&&!aim&&d<30&&
      Math.cos(angleDiff(bearing(b,next)-predicted))>-.35&&(d<9||Math.abs(bend)<2.25);
    const f=!wallRisk&&(flow||exit||pressing&&Math.cos(diff)>.25&&this.shotPace>=max||cruise)?1:demand;
    const lateral=(vs+gain*(vs-this.side))/sprintSide;
    const s=this.manual&&!this.slow&&!stop&&!aim?this.strafe:Math.abs(lateral)<.45?0:Math.sign(lateral);
    if(f*this.forward<0||s*this.side<0)this.brakeTicks++;
    this.drive(f,s);
    this.face(yaw,!!aim);
    return this.velocity();
  }
}

// For the graph lines only, test the next stick request before committing it.
// The initial state, turn budget, acceleration and swept collision tests are
// the same as for a hand-drawn route. An opening door still controls passage.
function approachState(m){
 return {forward:m.forward,side:m.side,stick:m.stick,held:m.held,boost:m.boost,boostTicks:m.boostTicks,yaw:m.yaw,
    turnRadians:m.turnRadians,turnTicks:m.turnTicks,aimTicks:m.aimTicks,turned:m.turned};
}
function steerClear(controller,b,m,pre,goal,aim){
 if(!goal||!pre||pre.yaw===null||Math.hypot(m.vx,m.vz)<.01)return;
 const first=controller.legalStep(b,m.vx,m.vz,goal);
 const steps=7;
 if(first&&controller.legalStep(b,m.vx*steps,m.vz*steps,goal))return;
 const v=Object.create(BondMotion.prototype),want=m.yaw,desire=m.lastInput,side=m.stick;
 const distance=World.dist(b,goal);
 let best=null,bestCost=Infinity;
 const test=(f,s,angle)=>{
   Object.assign(v,pre);
   v.drive(f,s);v.face(angle,!!aim);v.velocity();
   let q=controller.legalStep(b,v.vx,v.vz,goal);
   if(!q)return;
   let t=1;
   for(;t<steps;t++){
     let p=controller.legalStep(q,v.vx,v.vz,goal);
     if(!p)break;
     q=p;
   }
   const cost=(steps-t)*30+Math.hypot(v.vx-m.vx,v.vz-m.vz)+Math.abs(angleDiff(v.yaw-want))*(aim?22:2)+
     (World.dist(q,goal)-distance)*.06+(pre.held&&f<=60/70?.15:0);
   if(cost<bestCost){bestCost=cost;best={f,s,angle}}
 };
 for(let angle of [want,pre.yaw-yawRate,pre.yaw+yawRate,pre.yaw]){
   test(desire,side,angle);test(1,-1,angle);test(1,1,angle);test(-1,-1,angle);test(-1,1,angle);
 }
 if(!best)return;
 Object.assign(m,pre);
 m.drive(best.f,best.s);m.face(best.angle,!!aim);
 controller.speed=m.velocity();
}
function signature(route){
 return JSON.stringify(route.map(s=>[s.x,s.z,s.t,s.actions.map(a=>[a.type,a.id,a.item,a.target,a.shots,a.part,a.onSight,a.seconds])]));
}
const graphLines=new Set(["[[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-130,-1420,1668,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",15,null,null,1,\"head\",true,null]]],[-123,-1350,1667,[[\"kill\",9,null,null,1,\"head\",true,null]]],[213,-1252,1626,[]],[-213,-1009,1453,[]],[-218,-1498,1331,[]],[48,-1536,944,[]],[-219,-1567,938,[]],[-262,-1324,1298,[[\"kill\",20,null,null,1,\"head\",true,null]]],[-219,-1567,938,[]],[-176,-1831,721,[]],[-121.33333333333333,-1668,611,[]],[-92,-2300,811,[[\"kill\",28,null,null,1,\"head\",true,null]]],[70.42691726995898,-2303.429130142845,573,[]],[136,-1659,725,[]],[185.023,-1673.184,717,[]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[239,-964,1620,[]],[150,-105,1818,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[48,-98,1820,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-436,126,12,[]]]","[[15,105,264,[]],[222,-982,1620,[]],[-213,-1009,1453,[]],[45,-1533,944,[]],[-194,-1579,937,[]],[-208,-1273,1290,[[\"kill\",20,null,null,1,\"head\",true,null]]],[202.4679,-962.015,1234,[[\"kill\",22,null,null,1,\"head\",true,null]]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[213,-1252,1626,[]],[-66,-1250,1652,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",9,null,null,1,\"head\",true,null]]],[-135,-1410,1668,[[\"kill\",15,null,null,1,\"head\",true,null]]],[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-223,-172,1832,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[-10,-52,1827,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-436,126,12,[]]]","[[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-130,-1420,1668,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",15,null,null,1,\"head\",true,null]]],[-123,-1350,1667,[[\"kill\",9,null,null,1,\"head\",true,null]]],[213,-1252,1626,[]],[-213,-1009,1453,[]],[-218,-1498,1331,[]],[48,-1536,944,[]],[-219,-1567,938,[]],[-262,-1324,1298,[[\"kill\",20,null,null,1,\"head\",true,null]]],[-219,-1567,938,[]],[-176,-1831,721,[]],[-121.33333333333333,-1668,611,[]],[-92,-2300,811,[[\"kill\",28,null,null,1,\"head\",true,null]]],[70.42691726995898,-2303.429130142845,573,[]],[136,-1659,725,[]],[185.023,-1673.184,717,[]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[239,-964,1620,[]],[112,-78,1822,[[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-170,-120,1833,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[-436,126,12,[]]]","[[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-110,-1445,1668,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",9,null,null,1,\"head\",true,null]]],[-130,-1420,1668,[[\"kill\",15,null,null,1,\"head\",true,null]]],[213,-1252,1626,[]],[-213,-1009,1453,[]],[-218,-1498,1331,[]],[48,-1536,944,[]],[-219,-1567,938,[]],[-266,-1341,1298,[[\"kill\",20,null,null,1,\"head\",true,null]]],[-219,-1567,938,[]],[-176,-1831,721,[]],[-121.33333333333333,-1668,611,[]],[-92,-2300,811,[[\"kill\",28,null,null,1,\"head\",true,null]]],[70.42691726995898,-2303.429130142845,573,[]],[136,-1659,725,[]],[185.023,-1673.184,717,[]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[239,-964,1620,[]],[44,-90,1820,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[22,-88,1820,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-436,126,12,[]]]","[[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-110,-1445,1668,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",9,null,null,1,\"head\",true,null]]],[-130,-1420,1668,[[\"kill\",15,null,null,1,\"head\",true,null]]],[213,-1252,1626,[]],[-213,-1009,1453,[]],[-218,-1498,1331,[]],[48,-1536,944,[]],[-219,-1567,938,[]],[-266,-1341,1298,[[\"kill\",20,null,null,1,\"head\",true,null]]],[-219,-1567,938,[]],[-176,-1831,721,[]],[-121.33333333333333,-1668,611,[]],[-92,-2300,811,[[\"kill\",28,null,null,1,\"head\",true,null]]],[70.42691726995898,-2303.429130142845,573,[]],[136,-1659,725,[]],[185.023,-1673.184,717,[]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[239,-964,1620,[]],[120,-64,1822,[[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-170,-120,1833,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[-436,126,12,[]]]","[[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-130,-1420,1668,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",15,null,null,1,\"head\",true,null]]],[-123,-1350,1667,[[\"kill\",9,null,null,1,\"head\",true,null]]],[213,-1252,1626,[]],[-213,-1009,1453,[]],[-218,-1498,1331,[]],[48,-1536,944,[]],[-219,-1567,938,[]],[-262,-1324,1298,[[\"kill\",20,null,null,1,\"head\",true,null]]],[-219,-1567,938,[]],[-176,-1831,721,[]],[-121.33333333333333,-1668,611,[]],[-92,-2300,811,[[\"kill\",28,null,null,1,\"head\",true,null]]],[70.42691726995898,-2303.429130142845,573,[]],[136,-1659,725,[]],[185.023,-1673.184,717,[]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[194,-1090,1251,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",22,null,null,1,\"head\",true,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[239,-964,1620,[]],[135,-108,1818,[[\"kill\",1,null,null,1,\"head\",true,null]]],[112,-78,1822,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-436,126,12,[]]]","[[15,105,264,[]],[235,-970,1620,[]],[-236,-1275,1456,[]],[45,-1533,944,[]],[-194,-1579,937,[]],[-265,-1334,1298,[[\"kill\",20,null,null,1,\"head\",true,null]]],[-219,-1567,938,[]],[-176,-1831,721,[]],[-121.33333333333333,-1668,611,[]],[-92,-2300,811,[[\"kill\",28,null,null,1,\"head\",true,null]]],[70.42691726995898,-2303.429130142845,573,[]],[136,-1659,725,[]],[185.023,-1673.184,717,[]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[192.9424,-1255.835,1648,[]],[-45,-1275,1652,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",9,null,null,1,\"head\",true,null]]],[-135,-1410,1668,[[\"kill\",15,null,null,1,\"head\",true,null]]],[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-223,-172,1832,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[-10,-52,1827,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-436,126,12,[]]]","[[-223,-172,1832,[[\"kill\",1,null,null,1,\"head\",true,null]]],[48,-98,1820,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[231,-976,1620,[]],[-221,-1014,1453,[]],[-213,-1276,1456,[]],[232,-1117,1348,[]],[165,-2024,711,[[\"defuse\",null,null,\"engine\",null,null,null,null]]],[185.023,-1673.184,717,[]],[70.42691726995898,-2303.429130142845,573,[]],[60,-2325,573,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",28,null,null,1,\"head\",true,null]]],[-93,-1656,741,[]],[-176,-1831,721,[]],[-219,-1567,938,[]],[-208,-1273,1290,[[\"kill\",20,null,null,1,\"head\",true,null]]],[-219,-1567,938,[]],[48,-1536,944,[]],[-218,-1498,1331,[]],[-213,-1009,1453,[]],[234,-1260,1627,[]],[-128,-1270,1652,[[\"kill\",9,null,null,1,\"head\",true,null]]],[-135,-1410,1668,[[\"kill\",15,null,null,1,\"head\",true,null]]],[-269,-1624,342,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-436,126,12,[]]]","[[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-130,-1420,1668,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",15,null,null,1,\"head\",true,null]]],[-123,-1350,1667,[[\"kill\",9,null,null,1,\"head\",true,null]]],[213,-1252,1626,[]],[-213,-1009,1453,[]],[-218,-1498,1331,[]],[48,-1536,944,[]],[-219,-1567,938,[]],[-184,-1230,1270,[[\"kill\",20,null,null,1,\"head\",true,null]]],[194,-1090,1251,[[\"kill\",22,null,null,1,\"head\",true,null]]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[239,-964,1620,[]],[112,-78,1822,[[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-84,-116,1830,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[-436,126,12,[]]]","[[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-130,-1420,1668,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",15,null,null,1,\"head\",true,null]]],[-123,-1350,1667,[[\"kill\",9,null,null,1,\"head\",true,null]]],[213,-1252,1626,[]],[-213,-1009,1453,[]],[-218,-1498,1331,[]],[48,-1536,944,[]],[-219,-1567,938,[]],[-184,-1230,1270,[[\"kill\",20,null,null,1,\"head\",true,null]]],[198,-942,1307,[]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[239,-964,1620,[]],[112,-78,1822,[[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-84,-116,1830,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[-436,126,12,[]]]","[[-270,-1631,399,[[\"equip\",null,\"Tracker\",null,null,null,null,0],[\"bug\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"quick\",null,null,null,null,null,null,null],[\"wait\",null,null,null,null,null,null,0.83]]],[-130,-1420,1668,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",15,null,null,1,\"head\",true,null]]],[-123,-1350,1667,[[\"kill\",9,null,null,1,\"head\",true,null]]],[213,-1252,1626,[]],[-213,-1009,1453,[]],[-218,-1498,1331,[]],[48,-1536,944,[]],[-219,-1567,938,[]],[-184,-1230,1270,[[\"kill\",20,null,null,1,\"head\",true,null]]],[198,-942,1307,[]],[165,-2024,711,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"engine\",null,null,null,null]]],[232,-1117,1348,[]],[-185,-1276,1404,[]],[-213,-1009,1453,[]],[239,-964,1620,[]],[150,-105,1818,[[\"switch\",null,\"D5K\",null,null,null,null,null],[\"kill\",1,null,null,1,\"head\",true,null]]],[112,-78,1822,[[\"equip\",null,\"Defuser\",null,null,null,null,0],[\"defuse\",null,null,\"bridge\",null,null,null,null]]],[-436,126,12,[]]]"]);
class Simulation {
  constructor(route,settings,record=true){
    this.route=route;this.cfg=settings;this.record=record;
    if(record)this.legs=[];
    this.rng=new GERandom(settings.seed);
    this.execution=new GERandom((settings.seed^0xc5a31b47)>>>0);
    this.tick=0;this.index=0;this.events=[];this.lines=[];
    this.required=settings.difficulty==='SA'?4:5;
    this.item='D5K';this.noise=0;this.hits=0;this.missed=0;this.escaped=0;
    this.watchCount=settings.previous||0;this.watchTime=0;this.watchEnd=0;
    this.gadgets={};this.contests=0;this.detours=0;this.landings=[];
    this.doors=World.doors.map(d=>new Door(d));this.doorWait=0;
    this.shots=0;this.heard=0;this.kills=0;this.recentObservers=0;this.witnessAlerts=0;
    this.bond={...World.pads[176],id:-1,path:[],state:'ready',radius:bondRadius};
    if(settings.physics){
      this.motion=new BondMotion();
      // Only the published graph plans use the clearance preview. Recognise
      // their coordinates and actions after compilation, including worker use.
      if(graphLines.has(signature(route)))this.motion.graphLine=true;
    }
    this.people=stage.actors.map(([id,pad,ai,partner,hearing,vision,flags])=>({
      ...World.pads[pad],id,ai,partner,hearing,vision,canClone:!!(flags&4),state:ai===1026?'captive':ai===1027?'aiming':'idle',
      next:0,path:[],blocked:0,lastVisible:0,rolls:0,radius:npcRadius,contests:0
    }));
    this.actor=Object.fromEntries(this.people.map(a=>[a.id,a]));
    this.hostages=hostageIds.map(id=>this.actor[id]);
    for(const h of this.hostages)h.traffic={blocked:0,retry:0,detour:0,guards:0};
    this.bodies=[this.bond,...this.people];
    if(settings.intro){
      // Frigate ai_2 switches a wounded taker to the ordinary guard list.
      // Start at the end of the cutscene with T1 investigating the boat.
      const g=this.actor[pairIds[0]];
      g.ai=2;g.firstHit=0;
      this.log('Intro · T1 wounded, H1 still captive');
      this.alert(g,false,'hit');
      g.notifyIndex=0;
      this.notifyWitnesses(g);
    }
    this.begin();
  }
  log(message){if(this.record)this.events.push({time:this.tick/60,message});}
  begin(){
    const stop=this.route[this.index];
    if(!stop){
      this.bond.state='finished';this.finish=this.tick;this.log('Route finished');return;
    }
    if(this.motion&&this.index>this.motion.manualLeg)this.motion.manual=false;
    this.bond.path=stop.points.slice();this.bond.state='moving';this.action=0;
    if(!World.walkable(this.bond,this.bond.path[0],bondRadius)){
      const path=World.path(this.bond,stop.points.at(-1),bondRadius);
      if(path.length)this.bond.path=path;
    }
    const exit=this.tracker?.exit;
    if(exit&&this.motion&&this.bond.path.some(p=>p.z>exit.z)&&
       World.walkable(this.bond,exit,bondRadius)){
      const onward=World.path(exit,stop.points.at(-1),bondRadius);
      if(onward.length)this.bond.path=[exit,...onward];
    }
    const distance=stop.arrival==null?stop.length:this.bond.path.reduce((d,p,i)=>
      d+World.dist(p,this.bond.path[i-1]||this.bond),0);
    if(this.motion){
      if(this.record)this.legs.push({depart:this.tick,distance});
      this.holdUntil=0;
      return;
    }
    const leg=legTiming(stop,this.tick,distance,this.cfg.speed);
    if(this.record)this.legs.push(leg);
    if(leg.late)this.log('Waypoint '+(this.index+1)+' target passed · using auto speed');
    this.speed=leg.speed||this.cfg.speed;
    this.holdUntil=stop.arrival!=null&&distance<1e-6?stop.arrival*60:0;
    if(this.cfg.jitter)this.speed*=1+this.cfg.jitter/100*(this.execution.next()/2147483648-1);
  }
  clearSight(a,b){
    return World.trace(a,b)&&!this.doors.some(d=>d.blocks(a,b))&&!World.obstruction(a,b,0,165*scale,0);
  }
  // A player can see over low furniture. Never plan or fire a taker
  // shot across its footprint. Filter by the occupied floor, not eye height.
  shotCover(a,g){
    return pairIds.includes(g.id)&&World.obstruction(a,g,0);
  }
  // For a running burst that reaches its stop behind cover, look for
  // the first clean lane a short distance along the next leg. Keep
  // steering and collision active. Never advance the next action early.
  runout(act){
    const b=this.bond,g=this.actor[act?.id],next=this.route[this.index+1];
    if(!this.motion||!next||!this.movingShot(act)||!sound[this.item]||
       this.action+1!==this.route[this.index].actions.length||!g||g.dead||
       !this.shotCover(b,g)||this.round)return;
    if(this.lane?.act===act)return this.tick<this.lane.until?this.lane.p:null;
    let a=this.route[this.index].points.at(-1),left=90;
    for(const q of next.points){
      const dist=World.dist(a,q);
      for(let k=4;k<=Math.min(left,dist);k+=4){
        const p=World.mix(a,q,k/dist);
        p.t=World.stepTile(a,p,q);
        if(World.contains(World.tiles[p.t],p)&&World.walkable(b,p,b.radius)&&
           this.firingLane(p,g)&&!this.doors.some(d=>d.blocks(b,p))){
          this.lane={act,p,until:this.tick+30};return p;
        }
      }
      if((left-=dist)<0)break;
      a=q;
    }
  }
  firingLane(a,g){
    return !this.shotCover(a,g)&&this.visible(a,g);
  }
  visible(a,b){
    if(!this.clearSight(a,b))return false;
    const dx=b.x-a.x,dz=b.z-a.z,len=dx*dx+dz*dz;
    if(!len)return true;
    for(const g of this.people){
      if(g===a||g===b||g.dead||g.state==='escaped'||g.magic)continue;
      const f=((g.x-a.x)*dx+(g.z-a.z)*dz)/len;
      if(f<=0||f>=1)continue;
      const y=World.tiles[a.t].y+(World.tiles[b.t].y-World.tiles[a.t].y)*f;
      if(Math.abs(y-World.tiles[g.t].y)<45&&
        (g.x-a.x-f*dx)**2+(g.z-a.z-f*dz)**2<(20*scale)**2)return false;
    }
    return true;
  }
  remember(g,heard=false){
    const {x,z,t}=this.bond;
    if(heard)g.lastHeard=this.tick;
    else g.lastSeen=this.tick;
    g.target={x,z,t};
  }
  sees(g,clear){
    // chrCheckTargetInSight, speedrating=0 and no 007 slider.
    if(!recentTarget(this.tick,g.lastSeen)){
      const dx=this.bond.x-g.x,dz=this.bond.z-g.z;
      const d=hearingDistance(this.bond,g)*scale;
      const angle=Math.acos(Math.min(1,Math.max(-1,(g.dx*dx+g.dz*dz)/(Math.hypot(dx,dz)||1))));
      // Frigate uses the fogless table. The rendering far plane is not a sight cap.
      if(angle>=110*Math.PI/180||d>=Math.max(200,100*g.vision)*scale)return false;
      let difficulty=Math.floor(d/scale*30/16000);
      if(angle>Math.PI/4)difficulty*=1+Math.floor((angle-Math.PI/4)*12/Math.PI);
      if(this.rng.next()%(1+difficulty))return false;
    }
    if(!(clear??this.visible(g,this.bond)))return false;
    this.remember(g);return true;
  }
  stageSight(g){
    // Frigate ai_1 and ai_2 try direct LOS first. A failed check still
    // runs IFISeeBond and can consume a detection roll before failing LOS.
    return this.visible(g,this.bond)||this.sees(g,false);
  }
  notifyWitnesses(victim){
    // chrlvIterateGuardSeeShotDie processes four in-range slots per update.
    // chrlvMaybeSameRoom excludes the rear arc. Other bodies do not block this test.
    let checked=0;
    while(victim.notifyIndex<this.people.length&&checked<4){
      const g=this.people[victim.notifyIndex++];
      if(g.state==='removed'||g.state==='escaped')continue;
      const x=victim.x-g.x,z=victim.z-g.z;
      if(Math.hypot(x,z,propY(victim)-propY(g))>=2000*scale)continue;
      checked++;
      if(g===victim||g.dead||g.ai===1027||g.ai===1026&&g.state!=='surrender')continue;
      if(g.dx*x+g.dz*z<=Math.cos(100*Math.PI/180)*Math.hypot(x,z)||!this.clearSight(g,victim))continue;
      if(victim.dead)g.sawDeath=this.tick;
      if(g.state!=='idle')continue;
      this.witnessAlerts++;
      this.log(label(g.id)+' saw '+label(victim.id)+(victim.dead?' die':' get shot'));
      this.alert(g,false,'witness');
    }
    if(victim.notifyIndex>=this.people.length)victim.notifyIndex=null;
  }
  markAlert(g,cause){
    g.alertCause=cause;g.alertTick=this.tick;
  }
  standDown(g){
    g.state='idle';g.next=this.tick+6;
    g.alertCause=null;g.pursuing=null;g.path=[];g.segment=null;g.waiting=null;
    g.magic=false;g.traveled=0;g.startTravel=false;g.blocked=0;
  }
  alert(g,heard=false,cause='near miss'){
    if(heard){
      // chrCheckGuardsHeardSound records a timestamp even during other actions.
      // Only the standard list tests it. A running guard keeps the plotted course.
      this.remember(g,true);
      g.lastSound={item:this.item,distance:Math.round(hearingDistance(this.bond,g))};
      return;
    }
    if(g.state!=='idle')return;
    if(cause==='near miss'){g.nearMiss=true;return;}
    g.state='alert';
    this.markAlert(g,cause);
    g.pointed=true;

    this.log(label(g.id)+' alerted · '+cause);
  }
  line(a,b,kind){
    if(this.record)this.lines.push({a:{...a},b:{...b},kind,until:this.tick+9});
  }
  backClearance(g,angle){
    // Two 150-unit probes behind the victim for the wall stagger branch.
    const x=scale*Math.sin(angle),z=scale*Math.cos(angle);
    let p=g;
    for(let d=2;d<=150;d+=2){
      const q={x:g.x+d*x,z:g.z+d*z};
      q.t=World.stepTile(p,q,g);
      if(!World.contains(World.tiles[q.t],q)||!World.walkable(p,q,0)||
        this.doors.some(door=>door.blocks(p,q))||
        this.bodies.some(other=>other!==g&&!other.dead&&other.state!=='escaped'&&
          Math.abs(floorY(other)-floorY(q))<75&&World.dist(other,q)<other.radius))return d-2;
      p=q;
    }
    return 150;
  }
  deathClip(g,part){
    // triggered_on_shot_hit tests a front hit before rolling the normal pool.
    const front=(this.bond.x-g.x)*g.dx+(this.bond.z-g.z)*g.dz>0;
    if(front&&this.rng.next()%20===0){
      const back=Math.atan2(-g.dx,-g.dz);
      const l=this.backClearance(g,back-Math.PI/18),r=this.backClearance(g,back+Math.PI/18);
      if(l<150&&r<150&&Math.abs(l-r)<10)
        return stage.deaths.stagger[this.rng.next()&1];
    }
    const list=stage.deaths[part];
    const [name,flip,frames,speed]=list[this.rng.next()%list.length];
    return [name,flip,name==='death_neck'&&this.rng.next()%100?241:frames,speed];
  }
  fire(action,round){
    const b=this.bond,kill=action.type==='kill',target=kill&&this.actor[action.id];
    if(kill&&!sound[this.item]){
      this.missed++;this.log('Shot skipped · '+label(action.id)+' · equip a gun first ('+this.item+' equipped)');
      return false;
    }
    if(round===1&&kill)this.burstWide=false;
    // A recorded burst continues into empty space if the target left the lane.
    if(kill&&this.burstWide)return this.fire({type:'miss',shots:action.shots},round);
    const cover=target&&this.shotCover(b,target);
    if(!sound[this.item]||kill&&(!target||target.dead||cover||
       (!action.ignoreSight||pairIds.includes(target.id))&&!this.visible(b,target))){
      if(round>1&&target?.state==='hit'){
        // Frigate ai_2 transfers a wounded taker to the standard guard list.
        target.ai=2;target.state='idle';target.next=this.tick+dt;
        this.alert(target,false,'hit');
      }
      if(kill&&!cover&&action.fireWide&&sound[this.item]){
        this.burstWide=true;
        this.missed++;this.log(label(action.id)+' out of sight · firing wide');
        return this.fire({type:'miss',shots:action.shots},round);
      }
      this.log('Shot skipped · '+(cover?label(target.id)+' blocked by '+cover.model:
        target?label(target.id)+' unavailable or obscured':'equip a weapon'));
      this.missed++;return false;
    }
    const down=!kill&&(action.mode==='approach'||action.mode==='floor');
    // An untargeted horizontal shot follows the current facing in physics mode.
    const angle=kill||down?0:this.motion?Math.PI/2-(this.motion.yaw??0):this.execution.next()/4294967296*Math.PI*2;
    const end=kill?target:down?b:{x:b.x+800*Math.cos(angle),z:b.z+800*Math.sin(angle)};
    if(this.tracker&&!this.motion&&!down)this.tracker.yaw=bearing(b,end);
    // Keep the colour cycle continuous across overlapping muzzle flashes.
    if(!(this.firingUntil>this.tick))this.firingStart=this.tick;
    this.firingUntil=this.tick+9;
    this.shots++;
    const lethal=kill&&round===defaultShots(action);
    if(kill&&round===1){
      target.firstHit??=this.tick;
      target.notifyIndex=0;
      if(!lethal)this.rng.next(); // one initial nonlethal flinch per modelled burst
      if(target.ai===1027){this.threaten(target);target.state='hit';}
    }
    if(lethal){
      this.kills++;
      const [name,flip,last,speed]=this.deathClip(target,action.part||'head');
      target.dead=true;target.state='dying';target.notifyIndex=0;
      target.animEnd=this.tick+Math.ceil(last/speed/dt)*dt;
      // ACT_DEAD starts at -1. Its first update initializes the fade counter.
      target.fadeStart=target.animEnd+dt;
      target.remove=target.fadeStart+fadeTicks;
      target.animation=name+(flip?' mirrored':'');target.shot=this.tick;
      this.log(label(target.id)+' hit · '+name.slice(6).replaceAll('_',' '));
    }
    this.noise=handNoise(this.noise,this.item,true);
    const radius=this.noise*100;
    this.log(this.item+' · '+round+'/'+defaultShots(action)+(kill?' at '+label(target.id):down?' into deck':' wide')+
      ' · sound '+Math.round(radius)+' units');
    for(const g of this.people){
      if(g.dead||g.state==='escaped')continue;
      const dx=g.x-b.x,dz=g.z-b.z;
      const u=((end.x-b.x)*dx+(end.z-b.z)*dz)/(World.dist(b,end)**2||1);
      const near=u>0&&u<=1&&World.dist(g,World.mix(b,end,u))<32&&this.visible(b,g);
      if(g.ai!==1026&&hearingDistance(b,g)<radius*g.hearing)this.alert(g,true);
      if(g.ai===1026){
        if(near&&g.state==='running'&&!inEscapeRange(g)){
          g.state='surrender';g.next=this.tick+surrenderTicks;g.flip=this.rng.next()&1;
          this.log(label(g.id)+' surrendered');
        }
      }else if(g.ai===1027){
        if(near)this.threaten(g);
      }else if(near)this.alert(g);
    }
    return true;
  }
  blocker(a,p,landing=false,origin=a,guardsOnly=false){
    // A magic traveller still occupies its last prop position. Test only the
    // destination on landing, and the entire swept centre line during walking.
    const dx=p.x-origin.x,dz=p.z-origin.z,len2=dx*dx+dz*dz;
    for(const other of this.bodies){
      if(other===a||other.dead||other.state==='escaped')continue;
      // Route playback lets Bond slip past guards. All NPC pairs still compete.
      if(a===this.bond&&guardsOnly!==(other.ai!==1026))continue;
      const r=a.radius+other.radius;
      if(Math.abs(other.x-p.x)>r+(landing?0:Math.abs(dx))||
         Math.abs(other.z-p.z)>r+(landing?0:Math.abs(dz)))continue;
      const f=landing||!len2?1:Math.min(1,((other.x-origin.x)*dx+(other.z-origin.z)*dz)/len2);
      if(f<=0)continue;
      if((other.x-origin.x-dx*f)**2+(other.z-origin.z-dz*f)**2>=r*r)continue;
      const near=World.mix(origin,p,f);
      near.t=landing?p.t:World.stepTile(origin,near,p);
      if(Math.abs(floorY(other)-floorY(near))>75)continue;
      if(World.trace(near,other)||World.trace(other,near))return other;
    }
  }
  slipPast(a,p,goal){
    if(this.tick<a.nextBump||World.dist(p,goal)<1)return;
    const guard=this.blocker(a,p,false,a,true);
    if(!guard||guard.magic)return;
    a.nextBump=this.tick+30;
    a.bump=guard.bump=this.tick;
    // One glancing step, then resume the same leg. Allow contact in tight spaces.
    const dx=p.x-a.x,dz=p.z-a.z;
    const side=dx*(guard.z-a.z)>dz*(guard.x-a.x)?-1:1;
    for(const k of [side,-side]){
      const q={x:a.x+.8*dx-.6*k*dz,z:a.z+.8*dz+.6*k*dx};
      q.t=World.stepTile(a,q,goal);
      if(!World.contains(World.tiles[q.t],q)||!World.walkable(a,q,a.radius)||
        !World.walkable(q,goal,a.radius)||this.blocker(a,q)||
        this.doors.some(d=>d.obstructs(a,q)||d.blocks(a,q)))continue;
      Object.assign(p,q);return;
    }
  }
  yieldSpace(other,a,goal){
    if(other.id<0||other.ai===1027||other.state==='captive'||other.magic)return false;
    const theta=Math.atan2(goal.z-a.z,goal.x-a.x);
    const cross=(other.z-a.z)*Math.cos(theta)-(other.x-a.x)*Math.sin(theta);
    const sign=cross>0?1:-1;
    for(const angle of [1.4,1,.45,0,-1.4,-1]){
      const p={x:other.x+5*Math.cos(theta+sign*angle),z:other.z+5*Math.sin(theta+sign*angle)};
      p.t=World.stepTile(other,p,other);
      if(!World.contains(World.tiles[p.t],p)||!World.walkable(other,p,other.radius)||this.blocker(other,p)||
         this.doors.some(d=>d.blocks(other,p))||
         other.path.length&&!World.walkable(p,other.path[0],other.radius))continue;
      Object.assign(other,p);other.arrivalY=undefined;other.segment=null;other.bump=this.tick;
      return true;
    }
    return false;
  }
  localRoute(a){
    // Search the nearby walkable floor when several bodies block a single arc.
    // Rejoin a visible stretch ahead, retaining the destination and route events.
    const goal=a.path[0],queue=[a],prev=new Map(),seen=new Set([0]);
    for(let i=0;i<queue.length&&i<220;i++){
      const q=queue[i];
      if(i&&World.dist(q,goal)<World.dist(a,goal)-6&&World.walkable(q,goal,a.radius)){
        const test=World.mix(q,goal,Math.min(1,55/World.dist(q,goal)));
        test.t=World.stepTile(q,test,goal);
        if(!this.blocker(a,test,false,q)){
          for(let p=q;p!==a;p=prev.get(p))a.path.unshift(p);
          this.detours++;a.blocked=0;return true;
        }
      }
      for(let j=0;j<8;j++){
        const x=q.x+7*Math.round(Math.cos(j*Math.PI/4)),z=q.z+7*Math.round(Math.sin(j*Math.PI/4));
        const key=Math.round(x-a.x)*1000+Math.round(z-a.z);
        if(seen.has(key))continue;
        const p={x,z,avoid:true};p.t=World.stepTile(q,p,goal);
        if(!World.contains(World.tiles[p.t],p)||!World.walkable(q,p,a.radius)||this.blocker(a,p,false,q))continue;
        seen.add(key);prev.set(p,q);queue.push(p);
      }
    }
    return false;
  }
  avoid(a,other,goal,elapsed=dt){
    a.blocked=(a.blocked||0)+elapsed;a.bump=this.tick;
    const separation=a.radius+other.radius, len=World.dist(a,goal);
    // Bypass an occupied intermediate node only if the next leg is walkable.
    if(a.path.length>1&&World.dist(other,goal)<separation&&World.walkable(a,a.path[1],a.radius)){
      a.path.shift();return;
    }
    if(a.id===-1&&a.path.length===1&&len<=separation&&World.walkable(a,goal,a.radius)){
      a.path.shift();return;
    }
    if(a.blocked%60===0&&this.localRoute(a))return;
    if((a.id<0||a.blocked>=24)&&this.yieldSpace(other,a,goal))return;
    if(a.blocked>dt&&a.blocked%12)return;
    // Walk a collision-free arc on either side, testing every chord including
    // the return to the original route. Never disable a collider on timeout.
    const angle=Math.atan2(a.z-other.z,a.x-other.x);
    let best;
    for(const sign of [-1,1]){
      const arc=[];
      let from=a;
      for(let i=0;i<=10;i++){
        const theta=angle+sign*i*Math.PI/8;
        const p={x:other.x+(separation+1)*Math.cos(theta),z:other.z+(separation+1)*Math.sin(theta),avoid:true};
        p.t=World.stepTile(from,p,goal);
        if(!World.contains(World.tiles[p.t],p)||!World.walkable(from,p,a.radius)||this.blocker(a,p,false,from))break;
        if(World.walkable(a,p,a.radius)&&!this.blocker(a,p))arc.length=0;
        arc.push(p);from=p;
        const forward=World.mix(p,goal,Math.min(1,2*separation/(World.dist(p,goal)||1)));
        forward.t=World.stepTile(p,forward,goal);
        if(World.dist(a,p)>1&&World.walkable(p,goal,a.radius)&&!this.blocker(a,forward,false,p)){
          if(!best||arc.length<best.length)best=arc;
          break;
        }
      }
    }
    if(best){
      a.path.unshift(...best);this.detours++;
      a.blocked=0;return;
    }
    // Stay blocked in a narrow doorway. Retry as the obstruction moves.
    if(a.blocked%30===0&&a.id!==-1){
      const alternative=World.path(a,goal,a.radius);
      if(alternative.length>1)a.path.splice(0,1,...alternative);
    }
  }
  doorway(a,p,goal,elapsed=dt){
    for(const door of this.doors){
      const d=door.d;
      if(Math.abs(floorY(a)-floorY(d))>=85||World.dist(a,d)>200*scale+door.width/2)continue;
      const vertical=d.a.x===d.b.x,key=vertical?'x':'z';
      const before=a[key]-d[key],after=p[key]-d[key];
      const approaching=(before*after<=0||Math.abs(after)<Math.abs(before))&&
        (World.crosses(a,goal,d)||World.crosses(a,p,d));
      if(!approaching&&!door.position)continue;
      const blocked=door.obstructs(a,p);
      if((approaching||blocked)&&door.request(a)&&a.id<0)this.log('Opening door '+(d.i+1));
      if(blocked||approaching&&!door.clear(a.radius)&&(before*after<=0||Math.abs(after)<a.radius+2.25)){
        if(a.id<0){
          if(a.waiting!==door)this.log('Waiting for door '+(d.i+1));
          a.waiting=door;this.doorWait+=elapsed;
        }
        return true;
      }
    }
    a.waiting=null;
    return false;
  }
  hiddenSegment(a,p){
    if(!p||p.avoid)return false;
    if(a.segment!==p||a.sourceTile!==a.t||!a.magic){
      a.segment=p;a.sourceTile=a.t;
      a.rooms=roomView.segment(a,p);
    }
    return a.rooms.length>0&&a.rooms.length<20&&a.rooms.every(r=>!this.rendered.has(r));
  }
  plotTravel(a){
    // plot_course_for_actor initializes a fresh ACT_GOPOS. The old
    // timestamp belongs to the previous action, even on a replot.
    if(!this.rendered)roomView.update(this);
    a.lastVisible=-1;a.traveled=0;a.segment=null;a.prev=null;a.turn=0;
    a.lastMove=this.tick;a.restart=0;
    a.magic=!a.onScreen&&this.hiddenSegment(a,a.path[0]);
    a.startTravel=false;
  }
  travelMode(a,goal){
    // chrlvTickGoPos tests the timer before advancing the waypoint.
    // A switch to magic in this branch cannot be undone on the same tick.
    if(!this.rendered)roomView.update(this);
    if(a.startTravel)this.plotTravel(a);
    if(a.magic){
      if(a.onScreen||!this.hiddenSegment(a,goal)){
        a.magic=false;a.traveled=0;a.lastVisible=this.tick;a.prev=null;a.restart=0;
        return false;
      }
    }else if(a.lastVisible+180<this.tick&&this.hiddenSegment(a,goal)){
      a.magic=true;a.traveled=0;
    }
    return true;
  }
  move(a,speed){
    const elapsed=dt;
    let budget=speed*elapsed;
    let faced=false;
    if(a!==this.bond&&a.path.length){
      if(a.age!=null)a.age++;
      if(!this.travelMode(a,a.path[0]))return;
      if(a.magic){
        a.lastMove=this.tick;
        if(a.turn)budget*=.8;
      }
    }
    if(a!==this.bond&&a.age!=null&&!a.magic){
      // chrlvTickGoPos advances walking actors within 30 units of a pad.
      // Preserve generated corners and require a clear onward segment.
      if(a.path.length>1&&a.path[0].padY!=null&&
        arrivedLaterally(a.prev||a,a,a.path[0])&&World.walkable(a,a.path[1],a.radius))a.path.shift();
      if(a.ai!==1026&&a.path.length===1&&a.pursuing&&arrivedLaterally(a.prev||a,a,a.pursuing)){
        a.path=[];return;
      }
      a.prev={x:a.x,z:a.z};
      // chrlvTickGoPos periodically skips one or two visible waypoints.
      // Keep avoidance points and offscreen pad-to-pad travel intact.
      const skip=a.age%10===5?2:a.age%10===0?1:0;
      if(skip&&!a.magic&&!a.startTravel&&a.path.length>skip&&
        a.path.slice(0,skip+1).every(p=>!p.avoid)&&
        World.trace(a,a.path[skip],null,null,1.2*a.radius)&&
        !World.obstruction(a,a.path[skip],1.2*a.radius))a.path.splice(0,skip);
    }
    while(a.path.length&&budget>1e-7){
      const goal=a.path[0],len=World.dist(a,goal);
      if(len<1e-6){Object.assign(a,{x:goal.x,z:goal.z,t:goal.t});a.path.shift();continue;}
      // WAYMODE_MAGIC advances segment distance while prop coordinates stay put.
      if(a.id!==-1){
        if(a.magic){
          a.dx=(goal.x-a.x)/len;a.dz=(goal.z-a.z)/len;
        }else if(!faced&&a.age!=null){
          faceWaypoint(a,goal);faced=true;
          if(a.turn){speed*=.8;budget=speed*dt;}
        }
        if(a.magic){
          a.traveled+=budget;
          if(a.traveled<len)return;
          budget=len;
        }else a.traveled=0;
      }
      // Bound swept steps even for manually specified, very short leg times.
      // Rounding on the last targeted step must not cost another update.
      const reach=a===this.bond&&this.route[this.index]?.arrival!=null&&Math.abs(budget-len)<1e-7?len:budget;
      const f=Math.min(1,reach/len,a.magic?1:12/len),p=World.mix(a,goal,f);
      if(a.id===-1||a.age==null){a.dx=(goal.x-a.x)/len;a.dz=(goal.z-a.z)/len;}
      p.t=f===1?goal.t:World.stepTile(a,p,goal);
      if(!a.magic&&World.obstruction(a,p,a.radius)){
        const around=World.path(a,goal,a.radius);
        if(around.length>1)a.path.splice(0,1,...around);
        return;
      }
      if(!a.magic&&this.doorway(a,p,goal,elapsed))return;
      if(a===this.bond)this.slipPast(a,p,goal);
      const other=this.blocker(a,p,a.magic);
      const occupied=a.magic&&(World.obstruction(p,p,a.radius)||this.doors.some(d=>{
        if(Math.abs(floorY(d.d)-floorY(p))>=85||d.position>=d.perim)return false;
        const {a:u,b:v}=d.leaf(),dx=v.x-u.x,dz=v.z-u.z;
        const k=Math.max(0,Math.min(1,((p.x-u.x)*dx+(p.z-u.z)*dz)/(dx*dx+dz*dz)));
        return Math.hypot(p.x-u.x-k*dx,p.z-u.z-k*dz)<a.radius+1.125;
      }));
      if(other||occupied){
        if(a.traffic){
          // A rejected landing discards the entire offscreen journey. During
          // ordinary walking only the unspent part of this update is lost.
          const lost=(a.magic?a.traveled:budget)/speed;
          a.traffic[a.magic?'retry':'blocked']+=lost;
          if(other&&other.id>=0&&other.ai!==1026)a.traffic.guards+=lost;
        }
        if(a.magic){
          a.lastVisible=this.tick;a.magic=false;a.traveled=0;a.bump=this.tick;a.restart=0;a.prev=null;
          this.contests++;a.contests++;
          if(this.record&&a.ai===1026)this.landings.push({goal,id:a.id,until:this.tick+50});
          const id=World.pads.indexOf(goal);
          this.log(label(a.id)+' blocked by '+(!other?'object or door':other.id<0?'Bond':label(other.id))+
            (id<0?' at landing':' at pad '+id.toString(16).toUpperCase())+' · walking');
        }else this.avoid(a,other,goal,elapsed);
        return;
      }
      if(a.traffic&&goal.avoid){
        // Charge only distance actually walked in excess of progress towards
        // the next original waypoint. A planned arc can be abandoned midway.
        const next=a.path.find(p=>!p.avoid);
        if(next)a.traffic.detour+=Math.max(0,len*f+World.dist(p,next)-World.dist(a,next))/speed;
      }
      a.arrivalY=a.magic?goal.padY:undefined;
      Object.assign(a,p);budget-=len*f;
      if(a!==this.bond)a.lastMove=this.tick;
      if(a.magic)a.traveled=0;
      if(f===1){a.path.shift();a.blocked=0;a.restart=0;}
    }
  }
  watchAction(act){
    const {enter,out,total}=watchTiming(act,this.watchCount++);
    this.ready=this.watchEnd=this.tick+total;
    if(act.type==='quick'){
      this.watchPhase='Quick pause';
      this.log('Quick pause · '+total+' ticks');
    }else{
      this.watchPhase='Watch in';
      this.watchExit=this.tick+enter;
      this.watchItem=act.item;
      this.log('Watch · '+act.item+' · '+enter+' ticks in, '+out+' out');
      if(!enter)this.closeWatch();
    }
  }
  closeWatch(){
    // Menu selection is instantaneous in mission time, including for old
    // routes that recorded real-world menu dwell in the seconds field.
    this.item=this.watchItem;
    this.watchPhase='Watch out';
    this.watchExit=null;
  }
  canThrow(){
    const b=this.bond;
    // The video throw arcs over the superstructure from the outside landing.
    return World.trace(b,gadgets.heli)||([44,46].includes(World.tiles[b.t].room)&&b.z < -1621);
  }
  trackerVisible(){
    const b=this.bond;
    if(this.tracker?.backpedal&&this.motion&&roomOf(b)===8){
      // The floor trace ends at the sill. Check the projected room through
      // the open doorway and the camera angle while backing into the ship.
      return this.rendered.has(heliRoom)&&
        Math.abs(angleDiff(this.motion.yaw-bearing(b,gadgets.heli)))<=Math.atan(viewSlope)&&
        !this.doors.some(d=>d.blocks(b,gadgets.heli));
    }
    return heliRoomInView(b,this.motion?.yaw??this.tracker?.yaw)&&
      !this.doors.some(d=>d.blocks(b,gadgets.heli));
  }
  resolveTracker(){
    if(!this.tracker)return;
    if(this.tick>=this.tracker.due){
      if(this.trackerVisible()){
        this.gadgets.heli=this.tick;
        this.log('Bug landed · helicopter room in view');
      }else{
        this.bugMiss=this.tick;
        this.log('Bug missed · helicopter room out of view at landing');
      }
    }else if(this.boat!=null||this.tick>=this.cfg.limit*60){
      this.bugMiss=this.tick;
      this.log('Bug missed · mission ended before landing');
    }else return;
    this.tracker=null;
  }
  gadget(act){
    const bug=act.type==='bug',b=this.bond;
    const key=bug?'heli':act.target,goal=gadgets[key],item=bug?'Tracker':'Defuser';
    const name=bug?'Bug throw':'Defuse '+key;
    const range=World.dist(b,goal);
    let reason='';
    if(this.item!==item)reason='equip '+item;
    else if(this.gadgets[key]!=null)reason='already marked';
    else if(bug&&this.tracker)reason='already in flight';
    else if(!bug&&(range>=200*scale||Math.abs(propY(b)-goal.padY)>=200*scale))reason='out of reach';
    else if(bug&&!this.canThrow())reason='throw from outside';
    else if(!bug&&(!World.trace(b,goal)||this.doors.some(d=>d.blocks(b,goal))))reason='obstructed';
    if(reason){this.log(name+' skipped · '+reason);return;}
    if(bug){
      this.bugThrow=this.tick;
      this.tracker={due:this.tick+trackerFlightTicks,yaw:bearing(b,goal),backpedal:!!act.backpedal};
      if(act.backpedal&&this.motion&&roomOf(b)===44){
        // Stay behind the open door's sight line until the bug lands.
        for(const [x,z] of [[-246,-1350],[-269,-1405],[-269,-1480]]){
          const p={x,z};
          p.t=World.tiles.findIndex(t=>t.room===8&&World.contains(t,p));
          if(p.t>=0&&World.walkable(b,p,bondRadius)&&
             !this.doors.some(d=>d.blocks(p,gadgets.heli))){
            this.tracker.exit=p;break;
          }
        }
      }
      this.log('Bug thrown · landing in '+trackerFlightTicks/60+' s');
      if(this.record)this.lines.push({a:{...b},b:goal,kind:'gadget',until:this.tracker.due});
      return;
    }
    this.gadgets[key]=this.tick;
    this.log(name+' marked');
    if(this.record)this.lines.push({a:{...b},b:goal,kind:'gadget',until:this.tick+45});
  }
  shotTarget(act){
    if(act?.type!=='kill'||this.round&&this.burstWide)return;
    const target=this.actor[act.id];
    if(target&&!target.dead&&(act.ignoreSight&&!pairIds.includes(target.id)||this.firingLane(this.bond,target)))return target;
  }
  movingShot(act){
    return act?.type==='kill'&&(!act.ignoreSight||pairIds.includes(act.id))&&(act.onSight??!!this.motion);
  }
  aimWindow(act,target){
    if(act.type!=='kill'||act.ignoreSight&&!pairIds.includes(act.id))return 0;
    // chrpropScoreAutoAimTarget, US lv.c. Approximate projected body
    // width by the actor diameter at the current distance.
    const distance=World.dist(this.bond,target);
    const factor=this.cfg.difficulty==='SA'?.75:.2;
    const limit=Math.min(viewSlope*.5,1.5*factor*2*target.radius/Math.max(distance,.01));
    return Math.atan(limit);
  }
  behind(target){
    const b=this.bond,goal=b.path[0];
    if(!goal||this.round)return false;
    // A guard who has retreated behind the runner should not drag
    // the camera back down a passage. Reassess at the next corner.
    return World.dist(b,target)>100&&Math.cos(bearing(b,target)-bearing(b,goal))<-.35;
  }
  aimTarget(act,item){
    if(this.bond.path.length&&!this.movingShot(act))return;
    if(act?.type==='bug'&&item==='Tracker'&&!this.tracker&&this.gadgets.heli==null&&this.canThrow())return gadgets.heli;
    if(sound[item]){
      const target=this.shotTarget(act);
      if(target&&!this.behind(target))return target;
    }
  }
// Query a swept step. stepTile returns the old tile if lookup fails,
  // so check containment as well as the connected-floor and prop tests.
  legalStep(a,dx,dz,goal){
    const p={x:a.x+dx,z:a.z+dz};
    if(goal?.t==null)goal=a;
    p.t=World.stepTile(a,p,goal);
    return World.contains(World.tiles[p.t],p)&&World.walkable(a,p,bondRadius)?p:null;
  }
  slideStep(b,dx,dz,goal){
    // Find first contact, then spend only the tangential part of the
    // remaining displacement. Check the full chord as well as both pieces.
    let lo=0,hi=1,contact=b;
    for(let i=0;i<9;i++){
      const mid=(lo+hi)/2,p=this.legalStep(b,mid*dx,mid*dz,goal);
      if(p){lo=mid;contact=p;}else hi=mid;
    }
    const probe={x:b.x+dx,z:b.z+dz};
    probe.t=World.stepTile(b,probe,goal);
    let best=contact,score=0;
    const tryTangent=(u,v)=>{
      const len=Math.hypot(u,v);
      if(!len)return;
      u/=len;v/=len;
      const along=(u*dx+v*dz)*(1-lo);
      if(Math.abs(along)<=score+1e-6)return;
      const p=this.legalStep(contact,u*along,v*along,goal);
      if(p&&World.walkable(b,p,bondRadius)){best=p;score=Math.abs(along);}
    };
    const o=World.obstruction(b,probe,bondRadius);
    if(o){
      const x=contact.x-o.x,z=contact.z-o.z;
      if(Math.abs(x*o.ux+z*o.uz)>=o.w+bondRadius-.02)tryTangent(-o.uz,o.ux);
      if(Math.abs(z*o.ux-x*o.uz)>=o.h+bondRadius-.02)tryTangent(o.ux,o.uz);
    }
    for(const e of World.walls(World.tiles[contact.t])){
      const u=e.b.x-e.a.x,v=e.b.z-e.a.z;
      const k=Math.max(0,Math.min(1,((contact.x-e.a.x)*u+(contact.z-e.a.z)*v)/(u*u+v*v||1)));
      const nx=contact.x-e.a.x-k*u,nz=contact.z-e.a.z-k*v;
      if(Math.hypot(nx,nz)<=bondRadius+.06&&nx*dx+nz*dz<0)tryTangent(-nz,nx);
    }
    if(score>0)this.motion.slideTicks++;
    return best;
  }
  plansCrossing(b,door){
    const d=door.d,key=d.a.x===d.b.x?'x':'z';
    let from=b,side=Math.sign(b[key]-d[key]),touch=false;
    // Follow the live leg, including detours, and continue over nearby
    // stop boundaries. Don't request a door for a later trip back here.
    for(let i=this.index;i<this.route.length;i++){
      for(const p of i===this.index?b.path:this.route[i].points){
        const after=Math.sign(p[key]-d[key]);
        if(World.crosses(from,p,d)){
          if(after&&(!side||after!==side))return true;
          touch=!after;
        }else if(after)touch=false;
        if(after)side=after;
        if(Math.abs(floorY(p)-floorY(d))>=85||World.dist(p,d)>200*scale+door.width/2)return false;
        from=p;
      }
    }
    return touch;
  }
  openAhead(b,tick){
    this.motion.doorTick=tick+1;
    let approach=false;
    for(const door of this.doors){
      const d=door.d;
      if(door.position!==door.max||!door.target){
        const how=door.inRange(b);
        if(how&&this.plansCrossing(b,door)){
          if(door.request(b)&&this.record)this.events.push({time:tick/60,message:
            'Opening door '+(d.i+1)+' · '+(World.dist(b,d)/scale).toFixed(1)+' units · '+how});
          approach=true;
        }
      }
      // Keep driving through the exit until the trailing edge clears the
      // swing area. Steering corrections at the next node can otherwise
      // briefly release the stick even on a straight passage.
      if(door===b.pressing&&door.target&&door.position<door.max)approach=true;
      if(door===b.exitDoor&&(!door.target||World.dist(b,d)>door.width+b.radius))b.exitDoor=null;
      door.update(tick+1,this.bodies,1);
    }
    return approach;
  }
  doorStep(b,p,goal){
    const door=this.doors.find(d=>d.clipsBond(b,p));
    if(!door){b.waiting=null;b.pressing=null;return p;}
    b.exitDoor=b.pressing=door;
    const m=this.motion;
    m.doorContactTicks=(m.doorContactTicks||0)+1;
    if(m.lastInput===1)m.doorPressTicks=(m.doorPressTicks||0)+1;
    // Advance to first contact, then allow the component parallel to the
    // leaf. No extra movement budget or resets of the input filters.
    let lo=0,hi=1,best=b;
    const dx=p.x-b.x,dz=p.z-b.z;
    for(let i=0;i<9;i++){
      const f=(lo+hi)/2,q=this.legalStep(b,f*dx,f*dz,goal);
      if(q&&!this.doors.some(d=>d.clipsBond(b,q))){best=q;lo=f;}else hi=f;
    }
    const leaf=door.leaf(),u=(leaf.b.x-leaf.a.x)/door.width,v=(leaf.b.z-leaf.a.z)/door.width;
    const along=(dx*u+dz*v)*(1-lo);
    if(Math.abs(along)>.001){
      const q=this.legalStep(b,best.x-b.x+u*along,best.z-b.z+v*along,goal);
      if(q&&!this.doors.some(d=>d.clipsBond(b,q))){best=q;m.slideTicks++;}
    }
    if(World.dist(b,best)<.05){
      if(b.waiting!==door&&this.record)this.events.push({time:m.doorTick/60,message:'Waiting for door '+(door.d.i+1)});
      b.waiting=door;this.doorWait++;
    }else b.waiting=null;
    return best;
  }
  logPassage(b,p){
    for(const door of this.doors){
      const d=door.d,key=d.a.x===d.b.x?'x':'z';
      if(p[key]!==d[key]&&World.crosses(b,p,d))this.events.push({time:this.motion.doorTick/60,
        message:'Through door '+(d.i+1)+' · '+(100*door.position/door.max).toFixed(1)+
        '% open · '+this.motion.held+' ticks forward · ×'+this.motion.boost.toFixed(2)});
    }
  }

  motionStep(b,m,goal){
    let p=this.legalStep(b,m.vx,m.vz,goal)||this.slideStep(b,m.vx,m.vz,goal);
    if(p===b)return;
    p=this.doorStep(b,p,goal);
    if(p===b)return;
    // Use a tangential glancing step at a guard. Keep the existing
    // narrow-passage contact rule and hard blocking by hostages.
    const guard=this.blocker(b,p,false,b,true);
    if(guard&&!guard.magic&&!(b.nextBump>this.tick)){
      const nx=b.x-guard.x,nz=b.z-guard.z;
      const dot=((p.x-b.x)*nx+(p.z-b.z)*nz)/(nx*nx+nz*nz||1);
      if(dot<0){
        const q=this.legalStep(b,p.x-b.x-nx*dot,p.z-b.z-nz*dot,goal);
        if(q&&World.dist(q,b)>.3&&!this.doors.some(d=>d.clipsBond(b,q))){
          p=q;b.bump=guard.bump=this.tick;b.nextBump=this.tick+30;
        }
      }
    }
    const other=this.blocker(b,p);
    if(other){
      // Use the original checked yield behaviour and slide at contact.
      if(b.path.length&&this.yieldSpace(other,b,goal))return;
      if(b.path.length&&m.stale>15&&m.stale%12===0&&this.detour(b,other))return;
      const nx=b.x-other.x,nz=b.z-other.z;
      const dot=((p.x-b.x)*nx+(p.z-b.z)*nz)/(nx*nx+nz*nz||1);
      const q=this.legalStep(b,p.x-b.x-nx*dot,p.z-b.z-nz*dot,goal);
      if(q&&World.dist(q,b)>.05&&!this.blocker(b,q)&&!this.doors.some(d=>d.clipsBond(b,q)))p=q;
      else{
        if(b.path.length&&++m.blocked>=6){
          m.blocked=0;
          this.makeRoom(b,other,goal);
        }
        return;
      }
    }
    if(this.record)this.logPassage(b,p);
    m.blocked=0;
    b.dx=m.vx/(this.speed||1);b.dz=m.vz/(this.speed||1);
    Object.assign(b,p);b.blocked=0;
  }
  detour(b,actor){
    // A running hostage may occupy a generated portal. Seek a free
    // connection beyond it, retaining every user-defined stop.
    for(let i=0;i<b.path.length;i++){
      const dest=b.path[i];
      if(World.dist(actor,dest)<b.radius+actor.radius)continue;
      const saved=b.path;
      b.path=saved.slice(i);
      if(this.localRoute(b))return true;
      b.path=saved;
      break;
    }
    return false;
  }
  makeRoom(b,actor,goal){
    // Aim for walkable space beside the blocker. If the passage is
    // too narrow, back up to give the other actor room to pass.
    const theta=bearing(actor,b);
    let best,cost=Infinity;
    for(const a of [1.1,-1.1,.75,-.75,.4,-.4,0]){
      const r=actor.radius+b.radius+7;
      const x=actor.x+r*Math.sin(theta+a),z=actor.z+r*Math.cos(theta+a);
      const p=this.legalStep(b,x-b.x,z-b.z,goal);
      if(!p||this.blocker(b,p)||this.doors.some(d=>d.blocks(b,p)))continue;
      const score=World.dist(p,goal);
      if(score<cost){cost=score;best=p;}
    }
    if(best){
      best.avoid=true;
      if(b.path[0]?.avoid)b.path.shift();
      b.path.unshift(best);this.detours++;
    }
  }
  // Compare inputs from the same incoming velocity. Use the real yaw,
  // acceleration, radius and wall slide on a private copy. Forecast only
  // static geometry. Actors, actions and moving doors stay on the live clock.
  planBend(b,m,goal,next,look,brake){
    const last=b.path.length===1;
    if(!goal||!next||last&&brake||m.manual||m.slow||b.waiting||goal.avoid||
       pipePoint(goal)||pipePoint(next)||[boatRoom,rampRoom].includes(roomOf(b)))return;
    const d=World.dist(b,goal),length=World.dist(goal,next);
    if(d>94||d<22||length<30||Math.hypot(m.vx,m.vz)<3||
       Math.abs(floorY(b)-floorY(goal))>45||Math.abs(floorY(goal)-floorY(next))>45)return;
    const course=bearing(goal,next),turn=angleDiff(course-bearing(b,goal));
    if(Math.abs(turn)<.82||Math.abs(turn)>2.65)return;
    const phase=d>47?1:2;
    if(m.preview===goal&&m.phase>=phase)return;
    m.preview=goal;m.phase=phase;
    // Test a family of feasible inputs across the stop boundary. Grade
    // the exit as well as the approach. No forecasts advance actors,
    // doors, the timing clock or the head speed samples.
    const shadow=Object.create(this),ux=Math.sin(course),uz=Math.cos(course);
    const exit=Math.min(length-8,76);
    const cost=bend=>{
      const v=shadow.motion=Object.assign(new BondMotion(),m,{bend});
      const q={...b,path:last?[goal]:b.path.slice()};
      let passed=false,loss=0,worst=0;
      for(let i=0;i<52;i++){
        const r=World.dist(q,goal);
        if(!passed&&r<=(last?9:38)&&World.walkable(q,last?goal:next,b.radius)){
          // Action scheduling can take several ticks at the end of a
          // leg. Avoid entering the radius with momentum across the
          // opening, even if an immediate switch would look fast.
          if(last&&length<72){
            const drift=(q.x-goal.x+v.vx*5)*uz-(q.z-goal.z+v.vz*5)*ux;
            loss+=Math.max(0,Math.abs(drift)-6)*1.5;
          }
          passed=true;q.path=last?[next]:q.path.slice(1);
        }
        const p=passed?next:goal;
        const speed=v.steer(q,p,passed?q.path[1]:next,passed?null:look,false);
        const step=shadow.legalStep(q,v.vx,v.vz,p)||shadow.slideStep(q,v.vx,v.vz,p);
        loss+=Math.max(0,speed-World.dist(q,step))+(World.dist(q,step)<speed-.03?3:0);
        Object.assign(q,step);
        if(!passed&&World.dist(q,goal)>r+.4)return Infinity;
        if(passed){
          const dx=q.x-goal.x,dz=q.z-goal.z;
          const along=dx*ux+dz*uz,cross=Math.abs(dx*uz-dz*ux);
          worst=Math.max(worst,cross);
          if(along>=exit&&World.walkable(q,next,b.radius))
            return i+1+(exit-along)/Math.max(1,speed)+loss*.4+worst*.14+cross*.13;
        }
      }
      return Infinity;
    };
    let best=m.bend?.goal===goal?m.bend:null,value=cost(best);
    const initial=value;
    const sign=Math.sign(turn);
    for(const start of (phase===1?[42,54,66,78,94]:[14,21,28,36,47])){
      const controls=[[sign,1],[-sign,1],[sign,0],[sign,-1],
        ...[12,24,40,52].map(n=>[-sign,1,start-n]),
        ...[10,20,30].map(n=>[-sign,1,start-n,true]),
        [-sign,0,start-15,true],[-sign,-1,start-15,true]];
      if(last&&length<72)controls.push([0,0],[0,-1],[-sign,-1],[-sign,0],[-sign,-1,start-8,true],
        [-sign,-1,start-22,true],[-sign,0,start-22,true]);
      for(const [side,f,release,setup] of controls){
        const plan={goal,start,course,side,f,release,setup},score=cost(plan);
        if(score+.15<value){best=plan;value=score;}
      }
    }
    m.bend=best;
    this.onBend?.(goal,best,initial,value);
  }
  cornerChoice(b,m,goal,next,look){
    if(!goal||!next||m.corner===goal||m.manual||b.path.length<2||
       b.waiting||pipePoint(goal)||roomOf(b)===boatRoom||roomOf(b)===rampRoom)return;
    const entrance=pipePoint(next),d=World.dist(b,goal);
    if(d>(entrance?65:55))return;
    if(!entrance){
      const f={x:b.x+m.vx*6,z:b.z+m.vz*6};
      f.t=World.stepTile(b,f,goal);
      if(World.walkable(b,f,b.radius)||World.walkable(b,goal,b.radius)&&
         (d>=30||World.walkable(b,next,b.radius)))return;
    }
    m.corner=goal;
    const run=control=>{
      const shadow=Object.create(this);
      const v=shadow.motion=Object.assign(new BondMotion(),m,{control});
      const q={...b,path:b.path.slice()};
      let lost=0,passed=false;
      const length=World.dist(goal,next),exit=Math.min(length,32);
      for(let t=0;t<44;t++){
        if(!passed&&World.dist(q,goal)<=38&&World.walkable(q,next,b.radius)){
          passed=true;q.path.shift();v.slow=false;
        }
        const p=passed?next:goal;
        v.steer(q,p,passed?q.path[1]:next,look,false);
        const step=shadow.legalStep(q,v.vx,v.vz,p)||shadow.slideStep(q,v.vx,v.vz,p);
        const dist=World.dist(q,step);
        if(dist<.45)lost++;
        Object.assign(q,step);
        if(passed){
          const progress=length-World.dist(q,next);
          if(progress>=exit-2&&World.walkable(q,next,b.radius))
            return t+1+lost*.1;
        }
      }
      return 44+lost*.1+(World.dist(q,next)-(length-exit))/5+(passed?0:8);
    };
    const costs=[run(0),run(1),run(2)];
    m.control=costs.indexOf(Math.min(...costs));
    this.onCorner?.(goal,m.control,costs);
  }
  advanceMotion(){
    const b=this.bond,m=this.motion,stop=this.route[this.index];
    const actions=stop.actions,cycle=actions[this.action]?.type==='switch';
    const act=actions[this.action+(cycle?1:0)];
    const item=cycle?actions[this.action].item:this.item;
    const brake=actions.some(a=>['wait','equip','quick','defuse','bug'].includes(a.type)||
      a.type==='kill'&&!this.movingShot(a)||a.type==='miss'&&a.mode!=='approach');
    for(let i=0;i<dt;i++){
      while(b.path.length){
        const goal=b.path[0],last=b.path.length===1,d=World.dist(b,goal);
        if(goal===this.tracker?.exit)break;
        const tight=last&&brake||m.slow||goal.avoid;
        if(d>(tight?2.2:last?9:38)||Math.abs(floorY(b)-floorY(goal))>70)break;
        if(last){
          if(!World.walkable(b,goal,b.radius)||this.doors.some(door=>door.blocks(b,goal)))break;
          // Arrive under control. A short coast is still simulated after
          // release, including during the watch and the tracker hold.
          if(brake&&Math.hypot(m.forward,m.side)*scale>.85)break;
        }else if(!World.walkable(b,b.path[1],b.radius)&&d>1)break;
        b.path.shift();m.slow=false;
      }
      const goal=b.path[0],next=b.path[1]??this.route[this.index+1]?.points[0];
      const aim=this.tick>this.watchEnd&&this.aimTarget(act,item);
      // Set up the coming shot while steering. Visibility and actual
      // alignment are checked separately by the weapon scheduler.
      const future=this.route[this.index+1]?.actions;
      const upcoming=!act&&!brake&&!goal&&
        future?.[future[0]?.type==='switch'?1:0];
      const focus=this.movingShot(act||upcoming)&&sound[item]&&this.actor[(act||upcoming).id];
      m.focus=focus&&!focus.dead&&!this.behind(focus)?{alive:true,bearing:bearing(b,focus)}:null;
      let look=aim;
      if(!look&&m.focus&&upcoming&&this.firingLane(b,focus)&&World.dist(b,focus)<400)look=focus;
      // Begin the camera turn on the approach to the last portal if the
      // planned shot is clear at the stop. Firing still needs live sight.
      if(!look&&m.focus&&!upcoming&&b.path.length===2&&pairIds.includes(focus.id)&&
         World.dist(b,goal)<100&&World.dist(goal,next)<72&&
         Math.abs(angleDiff(m.focus.bearing-bearing(b,goal)))<1.5&&this.firingLane(next,focus))look=focus;
      if(!look&&m.focus&&!upcoming&&goal&&b.path.length===1&&World.dist(b,goal)<115&&
          Math.abs(angleDiff(m.focus.bearing-bearing(b,goal)))<1.85&&World.dist(goal,focus)<650&&
          (this.firingLane(b,focus)||this.firingLane(goal,focus)))look=focus;
      if(goal!==m.tracked){
        m.tracked=goal;m.best=Infinity;m.stale=0;m.slow=false;
      }
      if(goal){
        const d=World.dist(b,goal);
        if(d<m.best-.2){m.best=d;m.stale=0;}
        else if(!b.waiting)m.stale++;
        const landing=World.tiles[b.t].room===rampRoom||World.tiles[b.t].room===boatRoom;
        if(m.stale>=(landing?14:3))m.slow=true;
        if((landing?m.stale>=32&&m.stale%32===0:m.stale>=2&&(m.stale-2)%10===0)&&!World.walkable(b,goal,b.radius)){
          const around=World.path(b,goal,b.radius);
          if(around.length>1){b.path.splice(0,1,...around);i--;continue;}
        }
      }
      const approach=this.openAhead(b,this.tick-dt+i);
      const x=b.x,z=b.z;
      // Carry inputs across a fly-through stop, including weapon recovery.
      // Only the scheduler can advance the route and trigger actions.
      const through=!goal&&!brake&&next&&World.dist(b,next)>8&&World.walkable(b,next,b.radius);
      const lane=!goal&&!brake&&this.runout(act);
      let target=goal||lane||(through?next:null);
      if(lane)look=this.actor[act.id];
      // An open leaf can face the runner end-on when somebody opened it
      // from the other side. Steer toward the latch side of the gap.
      const gate=b.waiting;
      m.pinned=gate&&!gate.vertical&&gate.position===gate.max?(m.pinned||0)+1:0;
      // A leaf swinging towards Bond can leave him on its back side.
      // First slide out past its free end, then turn towards the gap.
      if(m.pinned>=4&&target&&World.crosses(b,target,gate.leaf())){
        const {a,b:end}=gate.leaf(),dx=(end.x-a.x)/gate.width,dz=(end.z-a.z)/gate.width;
        const r=b.radius+4;
        m.around={gate,dx,dz,end,until:m.doorTick+50,
          p:{x:end.x+dx*r,z:end.z+dz*r,t:b.t}};
      }
      if(m.pinned>=4&&target){
        const d=gate.d,u=(d.b.x-d.a.x)/gate.width,v=(d.b.z-d.a.z)/gate.width;
        const offset=(d.x-b.x)*u+(d.z-b.z)*v+Math.max(0,gate.width/2-b.radius-1);
        if(offset>0){
          m.gap??={};
          target=Object.assign(m.gap,{x:b.x+u*(offset+5),z:b.z+v*(offset+5),t:b.t});
        }
      }
      if(m.around){
        const {gate,dx,dz,end,until,p}=m.around;
        const along=(b.x-end.x)*dx+(b.z-end.z)*dz;
        if(!target||gate.position!==gate.max||m.doorTick>=until||along>b.radius+2)m.around=null;
        else target=p;
      }
      // Avoid running past the target while yaw is still catching up.
      // Limit forward progress only if the predicted turn takes longer
      // than the remaining approach at current speed.
      m.shotPace=Infinity;
      if(aim&&act?.type==='kill'&&target&&!this.round){
        const turn=Math.max(0,Math.abs(angleDiff(bearing(b,aim)-m.yaw))-this.aimWindow(act,aim))/yawRate;
        const along=World.dist(b,aim)*Math.cos(bearing(b,aim)-bearing(b,target));
        if(turn>2&&along>0)m.shotPace=Math.max(2,(along-b.radius)/(scale*turn));
      }
      const pressing=approach&&target&&!(b.path.length===1&&brake&&World.dist(b,target)<35)&&
        (b.waiting||m.stale<3);
      const retreat=this.tracker?.backpedal&&target&&!look&&!brake&&
        Math.cos(bearing(b,target)-bearing(b,gadgets.heli))<-.5;
      if(!retreat&&!pressing&&target===goal&&goal){
        this.planBend(b,m,goal,next,look,brake);
        if(m.bend?.goal!==goal)this.cornerChoice(b,m,goal,next,look);
      }
      const pre=m.graphLine?approachState(m):null;
      this.speed=retreat?m.retreat(b,target,this.tracker.due-m.doorTick+1):
        m.steer(b,target,target===m.gap||m.around?null:goal?next:null,look,b.path.length===1&&brake,pressing);
      if(pre)steerClear(this,b,m,pre,target||stop.points.at(-1),look);
      m.sampleHead();
      if(target||this.speed>1e-5)m.travelTicks++;
      if(this.speed>1e-5)this.motionStep(b,m,target||stop.points.at(-1));
      if(aim)m.face(bearing(b,aim),true);
      const d=Math.hypot(b.x-x,b.z-z);
      if(d>1e-7){m.distance+=d;m.movingTicks++;}
      if(m.trail&&d>1e-5)m.trail.push({x:b.x,z:b.z,t:b.t});
      if(this.leftBoat&&World.tiles[b.t].room===boatRoom)break;
    }
  }

  player(){
    const b=this.bond,stop=this.route[this.index];
    if(!stop)return;
    if(this.tick<this.holdUntil)return;
    if(this.motion)this.advanceMotion();
    else if(b.path.length){
      const x=b.x,z=b.z;
      this.move(b,this.speed);
      // Route timing has no turning model. Infer facing from displacement.
      if(this.tracker&&(x!==b.x||z!==b.z))this.tracker.yaw=Math.atan2(b.x-x,b.z-z);
    }
    const room=World.tiles[b.t].room;
    if(room!==boatRoom&&room!==rampRoom)this.leftBoat=true;
    if(this.leftBoat&&room===boatRoom){
      if(this.record)this.legs[this.index].arrived=this.tick;
      this.boat=this.finish=this.tick;
      this.index=this.route.length;
      b.path=[];b.waiting=null;b.state='finished';
      this.log('Back in Boat at '+clockLabel(this.boat/60));
      return;
    }
    if(this.record&&!b.path.length)this.legs[this.index].arrived??=this.tick;
    if(this.tick<this.ready)return;
    if(b.path.length){
      // Lead a floor burst so its last round lands at the stop. Keep moving
      // between rounds and respect actual movement delays and weapon cadence.
      const next=stop.actions[this.action];
      const following=stop.actions[this.action+1];
      if(next?.type==='switch'&&(following?.mode==='approach'||this.movingShot(following))){
        this.item=next.item;this.action++;this.log('Cycle to '+this.item);
      }
      const burst=stop.actions[this.action];
      if(this.movingShot(burst)){
        if(!this.round&&(!this.firingLane(b,this.actor[burst.id])||this.motion&&this.behind(this.actor[burst.id])))return;
      }else if(burst?.type!=='miss'||burst.mode!=='approach')return;
      else if(!this.round){
        const length=b.path.reduce((d,p,i)=>d+World.dist(p,b.path[i-1]||b),0);
        if(length>this.speed*(burst.interval||shotInterval(this.item))*(defaultShots(burst)-1)+1e-6)return;
      }
    }else if(b.state==='moving'){
      this.log('Waypoint '+(this.index+1));b.state='acting';
    }
    const act=stop.actions[this.action];
    if(!act){this.index++;this.begin();return;}
    if(this.motion){
      const target=this.aimTarget(act,this.item);
      if(!b.path.length&&!target&&this.lane?.act===act&&this.runout(act))return;
      // Release the trigger briefly if cover crosses a burst. Never
      // count a round without sight, or shorten the weapon interval.
      if(this.round&&this.movingShot(act)&&!target&&!this.burstWide&&sound[this.item]&&
          !this.actor[act.id].dead&&this.tick<this.ready+8)return;
      if(target&&Math.abs(angleDiff(bearing(b,target)-this.motion.yaw))>this.aimWindow(act,target)+1e-7)return;
    }
    this.action++;
    if(act.type==='strafe'){
      if(this.motion){
        const m=this.motion;m.strafe*=-1;m.switches++;m.manual=true;m.manualLeg=this.index+1;
        this.log('Change strafe · '+(m.strafe>0?'right':'left'));
      }else this.log('Change strafe · requires Realistic physics');
    }
    else if(act.type==='wait'){this.ready=this.tick+Math.round(act.seconds*60);this.log('Wait '+act.seconds+' s');}
    else if(act.type==='equip'||act.type==='quick')this.watchAction(act);
    else if(act.type==='bug'||act.type==='defuse')this.gadget(act);
    else if(act.type==='switch'){
      this.item=act.item;this.log('Cycle to '+this.item);
    }else{
      this.round=(this.round||0)+1;
      if(this.fire(act,this.round)&&this.round<defaultShots(act))this.action--;
      else this.round=0;
      this.ready=this.tick+Math.max(shotInterval(this.item),act.interval||0);
    }
  }
  threaten(g){
    if(g.state!=='aiming')return;
    g.state='threat';g.next=this.tick+(this.required===5?120:150);
    this.log(label(g.id)+' spotted Bond');
  }
  // Action clocks use game ticks. AI sleeps through the clip and stand blend.
  reaction(g,state,name,duration,merge=16,extra={}){
    const end=this.tick+dt*Math.ceil(duration/dt);
    g.state=state;g.next=end+sleepTicks(merge);
    g.reaction={name,start:this.tick,end,merge,...extra};
    if(this.record)this.log(label(g.id)+' · '+name.replaceAll('_',' '));
  }
  combatStep(g,x,z){
    const p={x:g.x+x,z:g.z+z};
    p.t=World.stepTile(g,p,g);
    if(!World.contains(World.tiles[p.t],p)||!World.walkable(g,p,g.radius)||
       this.blocker(g,p)||this.doors.some(d=>d.blocks(g,p)||d.obstructs(g,p)))return false;
    Object.assign(g,p);return true;
  }
  lateral(g,kind,range){
    // Hops and steps use model heading. Rolls and side runs use the target.
    const target=kind==='roll'||kind==='jog',b=this.bond;
    const heading=target?Math.atan2(b.x-g.x,b.z-g.z):Math.atan2(g.dx,g.dz);
    const initial=this.rng.next()&1?1:-1;
    for(const side of [initial,-initial]){
      const x=side*Math.cos(heading)*range*scale,z=-side*Math.sin(heading)*range*scale;
      const probe={...g};
      // Test the full clearance probe without moving the live actor.
      const steps=Math.ceil(range/15);
      let clear=true;
      for(let i=0;i<steps;i++){
        const p={x:probe.x+x/steps,z:probe.z+z/steps};
        p.t=World.stepTile(probe,p,g);
        if(!World.contains(World.tiles[p.t],p)||!World.walkable(probe,p,g.radius)||
           this.blocker(g,p,false,probe)||this.doors.some(d=>d.blocks(probe,p)||d.obstructs(probe,p))){
          clear=false;break;
        }
        Object.assign(probe,p);
      }
      if(clear)return {x,z,side};
    }
    return null;
  }
  fireClip(g,clip,shift){
    const [name,start,end,first,last]=clip;
    this.rng.next(); // hand selection
    this.rng.next(); // automatic weapon burst field
    // Short rolls slow to 0.1 inside the firing window.
    const slow=shift?Math.max(0,60-2*(last-first)):0;
    const windup=2*(first-start),extra=dt*Math.ceil(.8*slow/dt);
    // The two short rolls switch to the right-roll recovery at frame 104.
    const recovery=shift&&stage.fire.roll.indexOf(clip)>=2
      ? (stage.fire.roll[1][2]-stage.fire.roll[1][4])/.7 : 2*(end-last);
    this.reaction(g,'taking aim',name,2*(last-start)+extra+recovery,16,{
      first:windup,last:2*(last-start)+extra,shift,travel:windup
    });
  }
  attack(g){
    const b=this.bond,dx=b.x-g.x,dz=b.z-g.z;
    const d=Math.hypot(dx,dz,propY(g)-propY(b))/scale;
    const angle=Math.atan2(dx,dz)-Math.atan2(g.dx,g.dz),front=Math.cos(angle);
    const interrupted=g.state==='chasing';
    const point=!interrupted&&!g.pointed&&this.rng.byte()<=32;
    g.pointed=true;g.path=[];g.segment=null;g.pursuing=null;g.blocked=0;g.waiting=null;
    g.magic=false;g.startTravel=false;g.traveled=0;g.lastVisible=this.tick;g.turn=0;
    if(interrupted&&this.record)this.log(label(g.id)+' spotted Bond · stopped pursuit');
    // PointAtBond tests the original facing, even on a successful AI roll.
    if(point){
      if(front>Math.cos(Math.PI/18))this.reaction(g,'pointing','spotting_bond',(52-10)/.6,26);
      else {g.state='alert';g.next=this.tick+dt;}
      return;
    }
    // m_AttackBond. Each TRY can fail. Walk and run share the same byte.
    this.rng.next(); // TRYThrowingGrenade, grenadeprob=0 on Frigate
    const lateral=Math.abs(front)>Math.SQRT1_2,ready=this.tick-(g.lastWalk||0)>=181;
    let shift;
    if(this.rng.byte()<=10&&d>=200&&(shift=this.lateral(g,'roll',200))){
      const index=(shift.side<0?0:1)+(this.rng.next()&1?0:2);
      return this.fireClip(g,stage.fire.roll[index],shift);
    }
    if(this.rng.byte()<=10&&lateral&&(shift=this.lateral(g,'hop',200))){
      const variant=this.rng.next()&1;
      const frames=shift.side<0?(variant?49-5:173-130):(variant?63-20:136-91);
      return this.reaction(g,'jumping','side_hop',frames/.5,16,{shift});
    }
    if(this.rng.byte()<=25&&lateral&&(shift=this.lateral(g,'step',100))){
      const slide=this.rng.next()&1;
      return this.reaction(g,'sidestepping',slide?'slide':'side_step',
        slide?((shift.side<0?34:32)-5)/.7:(27-5)/.55,10,{shift});
    }
    if(this.rng.byte()<=50&&ready&&(shift=this.lateral(g,'jog',200+200*this.rng.next()/4294967295))){
      const length=Math.hypot(shift.x,shift.z),travel=length-30*scale;
      shift.x*=travel/length;shift.z*=travel/length;
      return this.reaction(g,'sidestepping','side_run',travel/guardSpeed,16,{shift,jog:true});
    }
    const walk=this.rng.byte();
    if(walk<=127&&ready&&d>=1000){
      const duration=120+this.rng.next()%(this.required===5?400:200);
      this.rng.next(); // attackwalk hand
      return this.reaction(g,'advancing',walk<=64?'fire_walking':'fire_running',duration+1,16,{
        advance:runSpeed(walk<=64?stage.motion.walkFire:stage.motion.runFire),first:31,last:duration+1
      });
    }
    const group=this.rng.byte()>127?'crouched_rifle':'rifle';
    const sector=Math.round(angle*16/Math.PI)&31;
    const pool=stage.fire[group+stage[group][sector]];
    let i=this.rng.next()%pool.length;
    if(pool[i]===g.lastClip)i=(i+1)%pool.length;
    this.fireClip(g,g.lastClip=pool[i]);
  }
  tickReaction(g){
    const r=g.reaction,b=this.bond,age=this.tick-r.start;
    if(this.tick<r.end){
      if(r.first!=null)faceWaypoint(g,b);
      if(r.jog&&r.shift)faceWaypoint(g,{x:g.x+r.shift.x,z:g.z+r.shift.z});
      if(r.shift){
        const duration=r.travel||r.end-r.start;
        const fraction=(Math.min(age,duration)-Math.min(age-dt,duration))/duration;
        if(fraction>0&&!this.combatStep(g,r.shift.x*fraction,r.shift.z*fraction)){
          r.shift=null;
          if(r.jog)r.end=this.tick;
        }
        if(r.jog)g.lastWalk=this.tick;
      }
      if(r.advance){
        g.lastWalk=this.tick;
        if((Math.abs(g.x-b.x)<300*scale&&Math.abs(g.z-b.z)<300*scale)||
           !this.combatStep(g,g.dx*r.advance*dt,g.dz*r.advance*dt))r.end=this.tick;
      }
      if(this.tick<r.end){
        if(age>=r.first&&age<r.last){
          // chrlvTickAttackCommon cuts to recovery after ten firing frames
          // if the last valid aim trails the fire command by over 30 ticks.
          if(!r.advance&&age>r.first+20&&this.tick-dt-(r.aimedAt||0)>30){
            r.end-=r.last-age;r.last=age;g.next=r.end+sleepTicks(r.merge);
            g.state='recovering';return;
          }
          // chrlvFireWeapon increments firecount per firing update. Both
          // Frigate automatics use RATE 4 and require recent target sight.
          if(this.tick-(g.lastSeen||0)<=120){
            g.fireCount=(g.fireCount||0)+1;
            if(g.fireCount%4===0){
              if(g.state!=='firing'&&this.record)this.log(label(g.id)+' opened fire');
              g.state='firing';this.hits++;
              if(this.visible(g,b)){
                this.remember(g);
                const x=b.x-g.x,z=b.z-g.z,d=Math.hypot(x,z,propY(g)-propY(b))/scale;
                const limit=Math.PI/(d>1600?167.5:d>800?83.5:d>400?42:d>200?21:12.5);
                if(g.dx*x+g.dz*z>Math.cos(limit)*Math.hypot(x,z))r.aimedAt=this.tick;
              }else r.aimedAt=this.tick; // blind fire branch in chrlvFireWeapon
            }
          }
        }else if(age>=r.last)g.state='recovering';
        return;
      }
    }
    if(!r.blending){
      r.blending=true;g.state='recovering';g.next=this.tick+sleepTicks(r.merge);
      g.wallCount=180+this.rng.next()%120;
    }
    if(this.tick<g.next)return;
    g.reaction=null;
    if(r.surprise)return this.pursue(g);
    if(this.sees(g))return this.attack(g);
    this.pursue(g);
  }
  pursue(g){
    // chrGoToBond samples Bond's position when plotting the course.
    const {x,z,t}=this.bond,goal={x,z,t};
    g.pointed=true;
    const path=this.recentObservers<10?World.npcPath(g,goal):[];
    if(!path.length){
      this.standDown(g);return;
    }
    if(this.record&&g.state==='recovering')this.log(label(g.id)+' lost sight · pursuing Bond');
    g.state='chasing';g.pursuing=goal;g.path=path;g.startTravel=true;
    g.turn=0;g.age=this.rng.next()%100; // plot_course_for_actor
    g.segment=null;g.traveled=0;g.blocked=0;
    this.plotTravel(g);
  }
  // chrlvTickGoPos and chrlvPlotCourseRelated. Replot to the sampled
  // destination, not Bond's live position. Age is randomized on a replot.
  checkCourse(g){
    const q=g.path[0];
    if(g.magic||!q||!g.pursuing)return;
    if(g.restartGoal!==q||!g.restart){
      const distance=Math.abs(q.x-g.x)+Math.abs(q.z-g.z);
      g.restart=Math.min(65535,300+2*Math.trunc(distance/(guardSpeed*(g.turn ? .8 : 1))));
      g.restartGoal=q;
    }else g.restart-=dt;
    if(g.lastMove>=this.tick-60&&g.restart>0)return;
    const path=World.npcPath(g,g.pursuing);
    if(!path.length)return;
    g.path=path;g.age=this.rng.next()%100;g.blocked=0;
    this.plotTravel(g);
  }
  guard(g){
    const b=this.bond,time=this.tick;
    if(g.notifyIndex!=null)this.notifyWitnesses(g);
    if(g.dead){
      if(g.state==='dying'&&time>=g.animEnd){
        g.state='fading';
        if(this.record)this.log(label(g.id)+' fading');
      }
      if(g.state==='fading'&&time>=g.remove){
        g.state='removed';
      }
      return;
    }
    if(g.ai===1027){
      if(g.state==='aiming'&&this.stageSight(g))this.threaten(g);
      if(g.state==='threat'&&time>g.next+10){
        const h=this.actor[g.partner];
        h.state='killed';h.dead=true;this.line(g,h,'guard');this.log(label(h.id)+' killed');
        g.ai=2;g.state='alert';g.next=time+20;this.remember(g);
      }
      return;
    }
    if(g.reaction)return this.tickReaction(g);
    // m_RunToBond yields once per update, checking sight before moving again.
    if(g.state==='chasing'&&g.path.length&&this.recentObservers<10){
      if(this.sees(g))return this.attack(g);
      g.lastWalk=time; // chrlvTickGoPos also runs during offscreen travel
      this.checkCourse(g);
      this.move(g,guardSpeed);
      return;
    }
    // m_RunToBond returns to the beginning of the caller's list on stopping.
    // AI_Return is not an AI_Yield. Recheck sight and hearing on this update.
    const stopped=g.state==='chasing';
    if(stopped)this.standDown(g);
    else if(time<g.next)return;
    const seen=this.sees(g);
    if(g.state==='idle'){
      // m_StandardGuard checks IFISeeBond before IFIHeardBondRecently.
      const sound=g.ai===2&&recentTarget(time,g.lastHeard)&&g.lastSound;
      const near=g.nearMiss;g.nearMiss=false;
      if(seen){
        const repeat=g.alertTick!=null;
        this.markAlert(g,'seen');
        this.log(label(g.id)+(repeat?' re-alerted':' alerted')+' · spotted Bond');
        if(g.ai===5)g.ai=2;
        return this.attack(g);
      }
      if(sound&&this.recentObservers<10&&
         (World.dist(g,b)>=30*scale||Math.abs(floorY(g)-floorY(b))>=75)){
        this.markAlert(g,'heard');this.heard++;
        this.log(label(g.id)+' alerted · heard '+sound.item+' at '+sound.distance+' units'+
          (time-g.lastHeard>=20?' · '+((time-g.lastHeard)/60).toFixed(2)+'s ago':''));
        // m_TryCloneSendOrRunToBond falls through to RunToBond for every
        // Frigate guard. No GuardRecord has GUARD_SETUP_FLAG_CHR_CLONE.
        return this.pursue(g);
      }
      if(stopped)return;
      if(near){
        this.markAlert(g,'near miss');g.ai=2;
        this.log(label(g.id)+' alerted · near miss');
        if(this.rng.byte()>127)return this.attack(g);
        const end=[38,66,96][this.rng.next()%3];
        const flip=this.rng.next()&1;
        return this.reaction(g,'startled','look_around',(end-17)/.6,16,{surprise:true,flip});
      }
      // m_StandardGuard calls m_IdleAnimations on bytes 0 and 1. An idle
      // animation still allows detection but suppresses the next idle roll.
      if(g.ai===2&&!(time<g.idleUntil)&&this.rng.byte()<=1){
        const roll=this.rng.byte();
        const frames=roll>250?137:roll>200?56:roll>150?123:roll>100?183:roll>50?294:193;
        g.idleUntil=time+frames*2;
      }
      // chrlvTickStand and chrlvTickAnim set a random sleep of 14–18 ticks.
      g.next=time+sleepTicks(14+this.rng.next()%5);
      return;
    }
    if(g.ai===5)g.ai=2; // m_SimpleGuardDeaf returns to standard guard after activation.
    if(seen)return this.attack(g);
    this.pursue(g);
  }
  run(h,resume=false,byte=this.rng.byte()){
    const newRun=h.state!=='running';
    h.startTravel=true;
    h.pad=destination(byte,resume);h.rolls++;
    if(h.rolls===1){h.firstPad=h.pad;h.firstRoll=byte;}
    h.path=World.escapePath(h,h.pad);h.state='running';h.age=this.rng.next()%100;
    h.turn=0;h.segment=null;h.traveled=0;
    this.plotTravel(h);
    // get_sound_at_range chooses a side for an unarmed runner on animation start.
    if(newRun)h.flip=this.rng.next()&1;
    this.log(label(h.id)+' → '+h.pad.toString(16).toUpperCase());
  }
  hostage(h){
    if(h.state==='captive'){
      if(this.tick<h.next)return;
      // ai_1 polls for its partner to disappear while ACT_SURRENDER sleeps.
      if(!h.next){
        h.flip=this.rng.next()&1;
        h.next=this.tick+surrenderTicks;return;
      }
      h.next=this.tick+surrenderTicks;
      if(!h.noticed&&this.stageSight(h)){h.noticed=true;return;}
      if(this.actor[h.partner].state!=='removed')return;
      h.release=this.tick;this.log(label(h.id)+' released');this.run(h);
    }else if(h.state==='surrender'){
      if(this.tick<h.next)return;
      // ai_3 rolls before the checks for a witnessed death or stopped motion.
      const byte=this.rng.byte();
      if(byte>220||h.sawDeath!=null)this.run(h);
      else this.run(h,true,byte);
      h.sawDeath=null;
    }else if(h.state==='running'){
      // AI runs before chrlvTickGoPos. An arrival is read on the next update.
      if(inEscapeRange(h)){
        if(!this.visible(h,this.bond)){
          h.escape=this.tick;h.state='escaped';this.escaped++;
          this.log(label(h.id)+' escaped');
          if(this.escaped===this.required)this.objective=this.tick;
          return;
        }
        this.run(h);
      }else if(!h.path.length)this.run(h);
    }else return;
    this.move(h,hostageSpeed);
  }
  step(){
    if(this.done)return;
    // Only Bond's next action is gated. The world ticks through both phases.
    if(this.tick<this.watchEnd)this.watchTime+=dt;
    this.tick+=dt;
    if(this.tick===this.watchExit)this.closeWatch();
    if(this.record){
      this.lines=this.lines.filter(l=>l.until>this.tick);
      this.landings=this.landings.filter(l=>l.until>this.tick);
    }
    if(!this.motion||!this.route[this.index]||this.tick<this.holdUntil)
      for(const d of this.doors)d.update(this.tick,this.bodies);
    const shots=this.shots;
    this.player();
    roomView.update(this);
    if(this.tracker)this.resolveTracker();
    if(this.shots===shots)this.noise=handNoise(this.noise,this.item,false);
    for(const a of this.people)if(a.ai!==1026)this.guard(a);
    // US CHRLV_SEEN_RECENT_CHECK. chrGoToBond consults the previous count.
    this.recentObservers=0;
    for(const g of this.people)if(g.state!=='removed'&&g.lastSeen>0&&this.tick-g.lastSeen<120)this.recentObservers++;
    for(const h of this.hostages)this.hostage(h);
    // chr.c updates PROPFLAG_ONSCREEN after the action tick. Only a
    // visible, non-magic travelling character stamps the course timer.
    for(const a of this.people){
      a.onScreen=!a.dead&&a.state!=='escaped'&&this.inFrame(a);
      if(a.onScreen&&!a.magic&&(a.state==='chasing'||a.state==='running'))a.lastVisible=this.tick;
    }
    this.done=this.tick>=this.cfg.limit*60||(this.finish!=null&&!this.tracker&&this.hostages.every(h=>
      h.escape!=null||h.dead||h.state==='captive'&&!this.actor[h.partner].dead&&this.actor[h.partner].state==='aiming'));
  }
  result(){
    const sec=n=>n==null?null:n/60;
    const row={seed:this.cfg.seed,difficulty:this.cfg.difficulty,speed:this.cfg.speed,jitter:this.cfg.jitter,
      limit:this.cfg.limit,objective:sec(this.objective),route:sec(this.finish),boat:sec(this.boat),watch:0,
      hostageWait:this.finish==null||this.objective==null?null:sec(Math.max(0,this.objective-this.finish)),
      watchTransitions:sec(this.watchTime),priorPauses:this.cfg.previous||0,contests:this.contests,detours:this.detours,
      bugThrow:sec(this.bugThrow),bug:sec(this.gadgets.heli),bugMiss:sec(this.bugMiss),
      bridge:sec(this.gadgets.bridge),engine:sec(this.gadgets.engine),
      elapsed:sec(this.tick),skipped:this.missed,guardShots:this.hits,draws:this.rng.draws,
      doorWait:sec(this.doorWait),shots:this.shots,kills:this.kills,heard:this.heard,witnessAlerts:this.witnessAlerts,intro:!!this.cfg.intro};
    if(this.motion){
      const m=this.motion;
      Object.assign(row,{physics:true,speed:null,jitter:null,turnTicks:m.turnTicks,slideTicks:m.slideTicks,brakeTicks:m.brakeTicks,
        doorPressTicks:m.doorPressTicks||0,doorContactTicks:m.doorContactTicks||0,
        aimTicks:m.aimTicks,strafeChanges:m.switches,
        turnDegrees:m.turnRadians*180/Math.PI,boostTicks:m.boostTicks,
        movingSpeed:m.distance/scale/(m.movingTicks||1),travelSpeed:m.distance/scale/(m.travelTicks||1),
        overallSpeed:m.distance/scale/((this.boat??this.finish??this.tick)||1)});
    }
    for(const h of this.hostages){
      const g=this.actor[h.partner],k=label(h.id);
      const {blocked,retry,detour,guards}=h.traffic;
      const measured=n=>h.release==null?null:sec(n);
      Object.assign(row,{[k+'FirstHit']:sec(g.firstHit),[k+'Shot']:sec(g.shot),[k+'Anim']:g.animation,
        [k+'AnimEnd']:sec(g.animEnd),[k+'FadeStart']:sec(g.fadeStart),[k+'Removed']:g.state==='removed'?sec(g.remove):null,[k+'Release']:sec(h.release),
        [k+'FirstRoll']:h.firstRoll,[k+'FirstPad']:h.firstPad,[k+'Pad']:h.pad,[k+'Rolls']:h.rolls,[k+'Contests']:h.contests,[k+'Escape']:sec(h.escape),[k+'State']:h.state,
        [k+'Travel']:h.escape==null?null:measured(h.escape-h.release),
        [k+'Blocked']:measured(blocked),[k+'PadRetry']:measured(retry),[k+'Detour']:measured(detour),
        [k+'Traffic']:measured(blocked+retry+detour),[k+'GuardBlock']:measured(guards)});
    }
    return row;
  }
}
