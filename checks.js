// Standalone regression checks. Open checks.html locally or under GitHub Pages.
function checks(){
  let count=0;
  function assert(condition,message){if(!condition)throw Error(message);count++;}
  const {tiles,pads,trace,path,exits}=World;
  assert(tiles.length===1844&&stage.actors.length===47&&stage.doors.length===29,'stage counts');
  assert(World.doors.length===22&&World.doors.every(d=>tiles[d.t].id===stage.doors[d.i][6]),'door room links');
  assert(World.objects.length===64&&World.objects.filter(o=>!o.proxy).length===59,'prop placements');
  for(const o of World.objects)assert(World.obstruction(o,o),'solid centre of '+o.model+' '+o.index);
  for(const [from,to] of [[69,68],[157,131]]){
    let start=pads[from];
    for(const point of path(start,pads[to],bondRadius)){
      assert(!World.doors.some(d=>[105,108].includes(d.index)&&World.crosses(start,point,d)),'no misplaced upper door');
      start=point;
    }
  }
  assert(!World.doors.some(d=>[105,108].includes(d.index)),'misaligned setups excluded from collision and drawing');
  assert(World.doors.some(d=>d.index===107)&&World.doors.some(d=>d.index===103),'actual exterior doors retained');
  assert(World.obstruction(pads[135],pads[83],bondRadius)?.model.startsWith('bridge_console'),'bridge console blocks shortcut');
  for(const radius of [bondRadius,npcRadius]){
    let start=pads[135];
    const around=path(start,pads[83],radius);
    assert(around.length>1,'console detour');
    for(const p of around){
      assert(World.walkable(start,p,radius),'clear detour segments');
      start=p;
    }
  }
  let rejected=false;
  try{compile([{...pads[60],seconds:0,actions:[]}]);}catch(e){rejected=e.message.includes('overlaps');}
  assert(rejected,'cannot place waypoint inside console');
  assert(String(pairIds)==='1,9,15,22,20,28','pairing');
  assert(String(stage.motion.guard)==='2700,24'&&String(stage.motion.hostage)==='2850,26','extracted run cycles');
  for(const [id,pad] of stage.actors)assert(World.contains(tiles[pads[pad].t],pads[pad]),'spawn '+id);
  // Independently emulate the 64-bit MIPS shifts in src/random.s.
  for(const seed of [0,123,0x80000000,0xfffffffe]){
    const rng=new GERandom(seed),u=x=>BigInt.asUintN(64,x);
    let s=BigInt(seed)+1n;
    for(let i=0;i<512;i++){
      const v=((u(s<<63n)>>31n)|(u(s<<31n)>>32n))^(u(s<<44n)>>32n);
      s=v^((v>>20n)&4095n);
      assert(rng.next()===Number(s&4294967295n)&&rng.state===Number(s),'RNG '+seed+' '+i);
    }
  }
  const bytes=Array.from({length:256},(_,i)=>i);
  assert(exits.map(id=>bytes.filter(b=>destination(b)===id).length).join()==='41,40,40,40,40,55','selector');
  assert(exits.map(id=>bytes.filter(b=>b<=220&&destination(b,true)===id).length).join()==='0,81,40,40,40,20','resume selector');
  function connected(from,to,points){
    assert(points.length&&points.at(-1).t===pads[to].t&&points.every((p,i)=>World.walkable(points[i-1]||pads[from],p,npcRadius)),
      'disconnected '+from+' to '+to);
  }
  for(const h of hostageIds)for(const id of exits)connected(h,id,World.escapePath(pads[h],id));
  const all=[176,...hostageIds,...pairIds];
  for(let i=0;i<108;i++)for(let j=0;j<108;j++){
    const r=World.waypointRoute(i,j);
    assert(r[0]===i&&r.at(-1)===j&&r.slice(1).every((node,k)=>stage.paths[r[k]].includes(node)),'navigation graph');
  }
  for(const i of all)for(const j of all)connected(i,j,path(pads[i],pads[j]));
  const route=compile(example());
  const settings={seed:123,speed:6,limit:120,difficulty:'00A',jitter:0};
  {
    const s=new Simulation([],{...settings,physics:true});
    const door=s.doors.find(v=>v.d.i===15),d=door.d,b=s.bond;
    const at=(x,z,t=d.t)=>({x:x+d.x,z:z+d.z,t,radius:bondRadius});
    assert(!door.inRange(at(0,200*scale+.0001))&&door.inRange(at(0,199.99*scale))==='centre',
      'front approach range in game units');
    assert(door.inRange(at(76,67))==='pad'&&!door.inRange(at(76,67,pads[176].t))&&
      !door.inRange(at(76,71))&&!door.inRange(at(89,67)),'room and pad edges');
    assert(!door.inRange(at(0,0,World.doors.find(d=>d.i===22).t)),'other deck');
    s.route=[{points:[pads[138]],actions:[]},{points:[pads[73]],actions:[]}];
    Object.assign(b,at(0,201*scale));b.path=[pads[138]];
    s.openAhead(b,0);
    assert(!door.target,'outside activation range');
    Object.assign(b,at(0,199*scale));
    s.route.pop();s.openAhead(b,1);
    assert(!door.target,'passing near an unused door');
    b.path=[at(0,0),pads[138]];s.openAhead(b,2);
    assert(!door.target,'touch and return');
    b.path=[pads[138]];s.route.push({points:[pads[73]],actions:[]});
    s.motion.yaw=0;s.openAhead(b,3);
    assert(door.target&&door.position===door.accel&&s.motion.yaw===0,'open beyond an intermediate stop on first eligible tick without turning');
    door.position=0;
    assert(door.clipsBond(at(0,38),at(0,-38)),'swept collision with closed door');
    door.position=45;
    assert(!door.clear(b.radius)&&!door.clipsBond(at(-5,3),at(-5,-2))&&
      door.clipsBond(at(4,4),at(4,-1)),'rotated leaf clears latch side first');
    const shutter=s.doors.find(v=>v.vertical);
    const a={...shutter.d,z:shutter.d.z+20,radius:b.radius},p={...a,z:a.z-40};
    assert(shutter.clipsBond(a,p),'closed shutter');
    shutter.position=shutter.perim;
    assert(!shutter.clipsBond(a,p),'shutter clearance threshold');
    for(const [start,end] of [[138,73],[73,138]]){
      const trial=new Simulation([],{...settings,physics:true});
      const m=trial.motion,player=trial.bond,gate=trial.doors.find(v=>v.d.i===15);
      trial.people=[];trial.bodies=[player];
      Object.assign(player,pads[start]);player.path=[pads[end]];
      trial.route=[{points:[pads[end]],actions:[]}];
      for(let i=0;i<230;i++)m.input(true);
      const step=trial.motionStep;
      let crossed=false,held=m.held;
      trial.motionStep=function(b,m,g){
        const before={x:b.x,z:b.z,t:b.t,radius:b.radius};
        step.call(this,b,m,g);
        assert(!gate.clipsBond(before,b),'no leaf penetration');
        if(!crossed){
          assert(m.held===++held&&m.boost===1.25,'sustained boost on contact');
          if(World.crosses(before,b,gate.d)){
            assert(gate.position>0&&gate.position<gate.max,'crossing before full swing');
            crossed=true;
          }
        }
      };
      for(let i=0;i<30&&!crossed;i++){trial.tick+=dt;trial.advanceMotion();}
      assert(crossed&&m.doorPressTicks>0&&m.boostTicks>0,'forced contact and crossing from both sides');
    }
  }

  {
    const test=new Simulation([],{...settings,physics:true,difficulty:'SA'});
    const b=test.bond,g=test.actor[8],action={type:'kill',id:g.id};
    Object.assign(g,{x:b.x+320,z:b.z,t:b.t});
    const sa=test.aimWindow(action,g);
    test.cfg.difficulty='00A';
    const oo=test.aimWindow(action,g);
    assert(sa>oo&&oo>0&&Math.abs(Math.tan(sa)/Math.tan(oo)-3.75)<1e-7,'US auto-aim difficulty scaling');
    assert(!test.aimWindow({...action,ignoreSight:true},g)&&!test.aimWindow({type:'bug'},g),'no assist for forced shots or tracker');
    assert(test.movingShot(action)&&!test.movingShot({...action,onSight:false}),'explicit stop overrides default');
    test.item='Defuser';
    assert(!test.fire(action,1)&&!test.shots&&test.missed===1&&test.events.at(-1).message.includes('Defuser'),'device prevents a kill');
    const change=new Simulation([{points:[pads[176]],actions:[{type:'strafe'}]},
      {points:[pads[143]],actions:[]}],{...settings,physics:true});
    change.bond.path=[];change.motion.strafe=1;change.motion.stick=1;
    change.tick=2;change.player();
    assert(change.motion.strafe===-1&&change.motion.manual&&!change.shots,'manual change executes once');
    change.begin();
    const mv=new BondMotion();mv.strafe=-1;mv.stick=1;mv.input(true);
    assert(!mv.stick,'reversal must cross neutral');
    const start=recordRoute('aceSA');
    assert(start.length===24&&start[7].actions[0].id===30&&start[3].actions.filter(a=>a.type==='quick').length===2,'matched SA preset');
    const opening=new Simulation(compile(start),{...settings,...videoSA.settings});
    while(!opening.done&&!opening.watchCount)opening.step();
    assert(opening.motion.boostTicks>0&&opening.watchItem==='Tracker'&&opening.shots===1&&opening.kills===1,'ramp to first pause at sustained pace');
  }

  {
    const s=new Simulation([],{...settings,physics:true}),b=s.bond,t=s.actor[1];
    const point=(x,z,y=355)=>{
      const t=World.tiles.findIndex(q=>!q.flat&&Math.abs(q.y-y)<12&&World.contains(q,{x,z}));
      assert(t>=0,'test point on deck');return {x,z,t};
    };
    Object.assign(b,point(235,-256));
    assert(s.shotCover(b,t)?.model.startsWith('bridge_console'),'console footprint');
    assert(!s.firingLane(b,t),'blocked marker in editor');
    const act={type:'kill',id:1,part:'head',shots:1,ignoreSight:true,fireWide:true};
    assert(!s.fire(act,1)&&!t.dead&&!s.shots&&s.missed===1,'no forced or fallback fire through console');
    const g=s.actor[15];
    assert(s.shotCover(point(-146,-1544),g)?.model==='metal_chair1','low chair');
    assert(!s.shotCover(point(-54,-1508),g),'clean lane beyond chair');
    const test=new Simulation(compile(recordRoute('aceSA')),{...videoSA.settings,physics:true});
    const step=test.motionStep;
    let exitX=-Infinity,peak=0,ticks=0;
    test.motionStep=function(b,m,g){
      const old={x:b.x,z:b.z,t:b.t},v=this.speed;
      step.call(this,b,m,g);
      assert(World.dist(b,old)<=v+1e-6,'no gain from wall or door');
      if(b.z<90&&b.z>0&&b.x>-330){exitX=Math.max(exitX,b.x);ticks++;}
      if(b.z<0&&b.z>-500)peak=Math.max(peak,m.boost);
    };
    while(test.index===0&&!test.done)test.step();
    assert(ticks>10&&exitX<=-300&&test.index===1&&peak===1.25,'early turn into port passage under boost');
  }

  {
    const s=new Simulation([],{...settings,physics:true}),g=s.actor[16];
    const goal={...g,x:g.x+4};
    s.tick=500;s.rendered=new Set();g.path=[goal];g.onScreen=false;
    s.plotTravel(g);
    assert(g.magic&&g.lastVisible===-1,'offscreen fresh pursuit can start magic immediately');
    g.onScreen=true;s.plotTravel(g);
    assert(!g.magic,'onscreen flag prevents immediate plot');
    g.onScreen=false;g.lastVisible=500;s.tick=680;
    assert(s.travelMode(g,goal)&&!g.magic,'strict NTSC boundary 180');
    s.tick=681;assert(s.travelMode(g,goal)&&g.magic,'strict NTSC boundary 181');
    s.tick=683;s.rendered.add(roomOf(g));
    assert(!s.travelMode(g,goal)&&!g.magic&&g.lastVisible===683,'rendered segment cancels travel');
    s.tick=900;assert(s.travelMode(g,goal)&&!g.magic&&g.lastVisible===683,'room visibility alone does not refresh prop time');
    s.rendered.clear();g.onScreen=true;
    assert(s.travelMode(g,goal)&&g.magic,'new entry gets one tick');
    s.tick+=2;
    assert(!s.travelMode(g,goal)&&!g.magic&&g.lastVisible===902,'on-screen prop interrupts existing magic');
    const related=roomView.rooms[roomOf(g)].links[0].to;
    const adjacent=World.tiles.find(t=>t.room===related);
    s.rendered.add(related);
    assert(!s.hiddenSegment(g,adjacent),'adjacent rendered room blocks magic');
    assert(roomView.rooms.reduce((n,r)=>n+r.links.length,0)===188,'94 portal links');
    assert(arrivedLaterally({x:0,z:0},{x:35,z:0},{x:18,z:0},5)&&
      !arrivedLaterally({x:0,z:0},{x:35,z:0},{x:18,z:5},5),'swept waypoint range');
  }

  {
    const ace=recordRoute('ace00'),engineRoute=recordRoute('engine'),failed=recordRoute('fast00');
    for(const [r,ns] of [[engineRoute,[2,13,17]],[failed,[4,11,14]]])
      for(const n of ns)assert(!r[n-1].actions.some(a=>['miss','kill'].includes(a.type)),'no fire at '+n);
    for(const p of [ace[16],engineRoute[18]]){
      assert(p.actions.find(a=>a.id===15)?.onSight===false&&roomOf(p)===9,'T3 shot inside room');
    }
    for(const [key,route] of [['ace00',ace],['engine',engineRoute]]){
      const s=new Simulation(compile(route),{...presets[key],physics:true,seed:123,previous:0,burst:3,limit:120});
      const m=s.motion,step=s.motionStep,sample=m.sampleHead,window=[];
      let reverse=0,seen=0,lost=0,first=0,over=0,blocked=false;
      m.sampleHead=function(){
        sample.call(this);
        window.push(s.speed/scale);
        if(window.length>60)window.shift();
        assert(Math.abs(this.head60-window.reduce((x,y)=>x+y,0)/window.length)<1e-8,'60 tick head speed');
      };
      s.motionStep=function(b,m,g){
        const before={x:b.x,z:b.z};
        step.call(this,b,m,g);
        const loss=s.speed-World.dist(before,b);
        if(loss>1&&m.head60>10)blocked=true;
        if(this.index===1&&before.x>185&&before.z>=-150){first++;lost+=loss;}
        if(key==='ace00'&&this.index>=14&&this.index<=15&&b.x>205&&b.x<260)
          over=Math.max(over,-1260-b.z);
      };
      while(!s.done&&!s.boat){
        s.step();
        if(s.tracker){
          if(s.trackerVisible())seen++;
          if(m.forward<0)reverse++;
        }
      }
      assert(first>25&&lost<.01,'clear fast turn after waypoint 1');
      assert(over<=10,'no deep doorway overshoot');
      assert(blocked,'potential speed maintained at contact');
      const r=s.result();
      assert(seen===trackerFlightTicks/dt&&reverse>=50&&r.bug&&r.H3Shot&&r.boat,'backwards throw, T3 and return');
    }
  }

  checkPhysics();
  function checkPhysics(){
    // Physics is independent of fitted travel times, speed and per-leg jitter.
    const motion=new BondMotion();
    for(let i=0;i<179;i++)motion.input(true);
    assert(motion.boost===1,'no early boost');
    motion.input(true);
    assert(Math.abs(motion.boost-1.01)<1e-8,'boost onset');
    for(let i=0;i<80;i++)motion.input(true);
    assert(motion.boost===1.25&&motion.forward>0&&motion.side>0,'sustained fixed strafe');
    const prior=motion.forward;
    motion.input(false);
    assert(motion.forward===prior*.93&&motion.boost===1.24&&motion.held===0,'momentum and bonus decay');
const straight=new BondMotion();
    straight.yaw=0;
    for(let i=0;i<160;i++)straight.input(true);
    assert(Math.abs(straight.velocity()/scale-11.90)<.05,'emulator mean diagonal speed');
    for(let i=0;i<180;i++)straight.input(true);
    assert(Math.abs(straight.velocity()/scale-13.44)<.03,'emulator mean boosted diagonal');
    const oldSide=straight.side;
    straight.strafe=-1;straight.input(true);
    assert(!straight.stick&&straight.side===oldSide*.93,'digital reversal through neutral');
    straight.input(true);
    assert(straight.stick===-1&&straight.side>0,'lateral inertia on reversal');
    const turn=new BondMotion();
    turn.yaw=0;
    for(let i=0;i<140;i++)turn.input(true);
    let x=0,z=0;
    for(let i=0;i<26;i++){
      const old=turn.yaw;
      turn.input(true);turn.face(Math.PI);turn.face(Math.PI,true);turn.velocity();
      assert(Math.abs(turn.yaw-old-yawRate)<1e-8,'shared yaw budget');
      x+=turn.vx/scale;z+=turn.vz/scale;
    }
    assert(Math.abs(Math.hypot(x,z)-278)<4,'full stick arc chord near recorded 91 degree turn');
    const inertial=new Simulation([{points:[pads[176]],actions:[{type:'wait',seconds:1}]}],{...settings,physics:true});
    const start={...inertial.bond},free=inertial.motion;
    free.yaw=bearing(start,pads[176])+Math.PI/4;free.forward=2;
    inertial.tick=2;inertial.player();
    assert(World.dist(start,inertial.bond)>1&&free.forward<2,'residual motion during wait');
    // No path constraint on an unobstructed step, even when velocity
    // and the destination disagree.
    const at={...inertial.bond};
    free.vx=.25;free.vz=.5;inertial.speed=Math.hypot(.25,.5);
    inertial.motionStep(inertial.bond,free,{...at,x:at.x-10});
    assert(inertial.bond.x===at.x+.25&&inertial.bond.z===at.z+.5,'unprojected displacement');
    const probe=new Simulation(compile(recordRoute('ace00')),{...settings,physics:true});
    const apply=probe.motionStep;
    let samples=0;
    probe.motionStep=function(b,m,goal){
      const last={x:b.x,z:b.z,t:b.t};
      apply.call(this,b,m,goal);
      assert(World.dist(last,b)<=this.speed+1e-6,'collision cannot add speed');
      assert(World.contains(tiles[b.t],b)&&World.walkable(last,b,b.radius),'swept motion stays on the connected floor');
      samples++;
    };
    while(!probe.done&&!probe.boat)probe.step();
    assert(probe.boat&&samples>500&&probe.motion.slideTicks&&probe.motion.brakeTicks,'complete route with braking and sliding');

    // With a stationary target straight behind Bond, the first legal shot
    // needs 52 ticks at 3.5 degrees/tick on the two-tick action scheduler.
    const shot=new Simulation([{points:[pads[176]],actions:[{type:'kill',id:10,shots:1,ignoreSight:true}]}],
      {...settings,physics:true});
    shot.motion.yaw=0;
    Object.assign(shot.actor[10],{x:shot.bond.x,z:shot.bond.z-20,t:shot.bond.t});
    for(let tick=2;tick<=52;tick+=2){
      shot.tick=tick;shot.player();
      assert(shot.shots===(tick===52?1:0),'shot waits for bearing');
    }
    assert(shot.motion.aimTicks===52&&Math.abs(Math.abs(shot.motion.yaw)-Math.PI)<1e-8,'turn through 180 degrees');
    // Run the same straight with and without approach fire. The guard
    // becomes visible four ticks in, before the first corner.
    const corner=compile([{...pads[143],seconds:0,actions:[]}])[0].points[0];
    for(const onSight of [false,true]){
      const s=new Simulation([{points:[corner],actions:[{type:'kill',id:10,shots:2,onSight}]}],
        {...settings,physics:true});
      const b=s.bond,m=s.motion,g=s.actor[10];
      Object.assign(g,{x:corner.x+15,z:corner.z+95,t:corner.t});
      s.visible=()=>s.tick>4;
      for(let tick=2;tick<=100&&s.shots<2;tick+=2){
        const shots=s.shots,runTicks=m.held;
        s.tick=tick;s.player();
        if(tick<=4||!onSight&&b.path.length)assert(!s.shots&&(onSight||!m.aimTicks),'never shoot before line of sight or an explicit stop');
        if(onSight&&tick>4&&b.path.length)assert(m.aimTicks>0&&m.travelTicks>0,'steer while tracking');
        if(s.shots>shots)assert(!!b.path.length===onSight&&Math.abs(angleDiff(m.yaw-bearing(b,g)))<=s.aimWindow(s.route[0].actions[0],g)+1e-7,
          'moving and stationary rounds use the current bearing');
      }
      assert(s.shots===2&&m.aimTicks>0,'complete aligned burst');
    }
    const tracker=new Simulation([{points:[pads[176]],actions:[{type:'bug'}]}],{...settings,physics:true});
    Object.assign(tracker.bond,pads[157]);tracker.bond.path=[];tracker.item='Tracker';
    const heading=bearing(tracker.bond,gadgets.heli);
    tracker.motion.yaw=heading-Math.PI/2;
    for(let tick=2;tick<=26;tick+=2){
      tracker.tick=tick;tracker.player();
      assert(tracker.bugThrow===(tick===26?26:undefined)&&tracker.gadgets.heli==null,'bug release waits for helicopter bearing');
    }
    assert(Math.abs(angleDiff(tracker.motion.yaw-heading))<1e-7,'bug throw points at helicopter');
    assert(heliRoomInView(tracker.bond,heading+.8)&&Math.tan(.8)>viewSlope,'edge of helipad in view without centre');
    assert(!heliRoomInView(tracker.bond,heading+Math.PI),'room behind player');
    for(const turnBack of [false,true]){
      const test=new Simulation([], {...settings,physics:true});
      Object.assign(test.bond,pads[157]);
      test.item='Tracker';test.motion.yaw=heading;
      test.gadget({type:'bug'});
      test.motion.yaw=heading+Math.PI;
      while(test.tick<118)test.step();
      assert(test.tracker&&test.result().bug===null&&test.bugMiss==null,'turning during flight is allowed');
      if(turnBack)test.motion.yaw=heading;
      test.step();
      assert(!test.tracker&&test.result().bug===(turnBack?2:null)&&test.result().bugMiss===(turnBack?null:2),
        'only the landing frame determines tracker success');
      test.motion.yaw=heading;test.step();
      assert((test.gadgets.heli!=null)===turnBack,'turning back late cannot recover a miss');
    }
    const hold=new Simulation([{points:[pads[176]],actions:[{type:'bug'},{type:'quick'},{type:'quick'},
      {type:'wait',seconds:.83}]}],{...settings,physics:true});
    Object.assign(hold.bond,pads[157]);hold.bond.path=[];hold.motion.yaw=heading;hold.item='Tracker';
    while(!hold.done)hold.step();
    assert(hold.gadgets.heli-hold.bugThrow===120&&hold.finish===hold.gadgets.heli&&
      hold.watchCount===2&&hold.watchTime===68,'both quick pauses fit in the two-second hold');
    const physicsTrial=(path,speed,jitter,record)=>{
      const s=new Simulation(compile(path),{...settings,speed,jitter,physics:true},record);
      while(!s.done)s.step();
      return s.result();
    };
    const original=recordRoute('ace00');
    const timed=physicsTrial(original,2,40,true);
    for(const stop of original){stop.arrival=.1;stop.seconds=.02;}
    assert(timed.boat>0&&timed.turnTicks>0&&timed.doorPressTicks>0&&timed.boostTicks>0&&timed.movingSpeed>timed.overallSpeed&&
      JSON.stringify(timed)===JSON.stringify(physicsTrial(original,12,0,false)),'physics playback and batch parity');
  }
  const schedule=compile([
    {...recordRoute()[0],arrival:10,actions:[{type:'wait',seconds:1},{type:'quick'}]},
    {...pads[143],arrival:14,actions:[],seconds:0}
  ]);
  const timed=new Simulation(schedule,settings),batchTimed=new Simulation(schedule,settings,false);
  for(const s of [timed,batchTimed])while(!s.done&&s.finish==null)s.step();
  assert(timed.legs[0].arrived===600&&timed.legs[1].depart===694&&timed.legs[1].ticks===146,
    'arrival subtracts wait and watch transition');
  assert(timed.legs[1].arrived===840&&timed.finish===batchTimed.finish,'arrival and batch agree');
  const late=legTiming({arrival:10},620,100,6);
  assert(late.late&&late.speed===6,'missed target falls back to auto');
  assert(legTiming({arrival:11},600,660,6).speed===11&&legTiming({arrival:11},600,840,6).speed===14,
    'speed calculation in units per tick');
  function trial(record,options={},plan=route){
    const s=new Simulation(plan,{...settings,...options},record);
    const positions=new Map();
    while(!s.done){
      s.step();
      if(record)for(const a of s.bodies){
        assert(World.contains(tiles[a.t],a),'off tile '+a.id+' at '+s.tick);
        const old=positions.get(a.id);
        if(old&&old.x===a.x&&old.z===a.z&&old.t===a.t)continue;
        assert(!World.obstruction(a,a,a.radius),'inside prop '+a.id+' at '+s.tick);
        if(a===s.bond)assert(World.walkable(a,a,bondRadius),'Bond wall clearance at '+s.tick);
        positions.set(a.id,{x:a.x,z:a.z,t:a.t});
      }
    }
    return s;
  }
  for(const difficulty of ['SA','00A']){
    const s=trial(true,{difficulty}),fast=trial(false,{difficulty});
    assert(JSON.stringify(s.result())===JSON.stringify(fast.result()),'fast/replay parity');
    const times=s.hostages.map(h=>h.escape).sort((a,b)=>a-b);
    assert(s.objective!=null&&s.objective===times[difficulty==='SA'?3:4],'threshold');
    assert(s.hostages.every(h=>h.escape>h.release&&h.release>s.actor[h.partner].shot),'event order');
    assert(s.hits>0&&s.events.some(e=>e.message.includes('alerted')),'guards');
    assert(s.events.some(e=>e.message.includes('Opening door')),'doors');
  }
  const fail=example([4]);fail[0].actions=[{type:'wait',seconds:4},{type:'kill',id:22,part:'head'}];
  assert(trial(false,{},compile(fail)).actor[49].dead,'taker deadline');
  const preset=compile(recordRouteV2("ace00")),video=trial(true,{},preset),row=video.result();
  function checkPipeWait(run){
    const i=run.route.findIndex(stop=>stop.actions.some(a=>a.type==='wait')&&World.dist(stop,World.pipeCentre)<.01);
    assert(i>0&&run.route[i].t===World.pipeCentre.t&&run.route[i].actions[0].seconds===1.5,'editable wait between pipes');
    const before=run.route[i].points.at(-2),after=run.route[i+1].points[0];
    assert(before.x>140&&after.x<140&&run.route[i].x===140&&run.route[i].z===-1127,'centred crossing');
    const event=run.events.find(e=>e.message==='Wait 1.5 s');
    assert(event&&event.time>run.result().engine&&event.time+1.5<run.result().bridge,'pipe delay after B2');
  }
  checkPipeWait(video);
  function checkApproach(s){
    const first=s.events.find(e=>e.message==='T4 spotted Bond');
    const stop=s.route.findIndex(w=>w.actions.some(a=>a.type==='kill'&&a.id===22));
    assert(first&&first.time===s.result().H4FirstHit&&first.time===s.result().H4Shot&&
      first.time<s.events.find(e=>e.message==='Waypoint '+(stop+1)).time,
      'shoot T4 on sight during the approach');
  }
  checkApproach(video);
  for(const h of video.hostages.filter(h=>h.release!=null)){
    const g=video.actor[h.partner];
    assert(g.animEnd>g.shot&&g.fadeStart===g.animEnd+dt&&g.remove===g.fadeStart+90&&
      g.remove<=h.release&&h.release-g.remove<surrenderTicks&&(h.release-dt)%18===0,
      'taker animation, fade and release '+g.id);
    assert(destination(h.firstRoll)===h.firstPad,'first destination byte '+h.id);
  }
  // A moving guard can leave a scripted firing lane before Bond arrives.
  function checkBursts(path,result,shots,kills,skippedIds,partial=0){
    const actions=path.flatMap(stop=>stop.actions);
    const planned=actions.filter(a=>['kill','miss'].includes(a.type));
    const skipped=planned.filter(a=>a.type==='kill'&&skippedIds.includes(a.id));
    const rounds=xs=>xs.reduce((n,a)=>n+defaultShots(a),0);
    assert(rounds(planned)===shots&&planned.filter(a=>a.type==='kill').length===kills,'planned video totals');
    assert(result.skipped===skippedIds.length&&result.kills===kills-skippedIds.length&&
      result.shots===shots+partial-rounds(skipped.filter(a=>!a.fireWide)),'seed 123 live burst totals');
  }
  assert(video.index===25&&Math.floor(row.route)===presets.ace00.target&&row.boat===row.route&&row.objective>row.boat&&
    video.events.filter(e=>e.message==='Back in Boat at 1:03').length===1,'boat trigger and continued escape timing');
  const departure=new Simulation(preset,settings);
  while(departure.tick<60)departure.step();
  assert(!departure.leftBoat&&departure.boat==null&&tiles[departure.bond.t].room===rampRoom,'no boat trigger on departure');
  assert(trial(false,{},preset.slice(0,1)).result().boat===null,'a finish away from the boat is not a boat return');
  for(const [from,to] of [[11,30],[30,11]]){
    const shot=new Simulation([],settings);
    Object.assign(shot.bond,pads[from]);
    assert(tiles[pads[from].t].deck!==tiles[pads[to].t].deck&&
      shot.fire({type:'kill',id:to,shots:1},1)&&shot.actor[to].dead,'shot across linked decks '+from);
    assert(shot.firingUntil>shot.tick&&!shot.lines.length,'firing flash without shot lines');
  }
  checkBursts(preset,row,41,9,[11,10,8],1);
  assert(video.events.filter(e=>e.message.includes(' at G8')).length===1,'first round before G8 left the lane');
  assert(!video.actor[11].dead&&!video.actor[10].dead&&!video.actor[8].dead,'return corridor sight at seed 123');
  assert(row.engine<row.bugThrow&&row.bugThrow<row.bridge&&row.bridge<row.route,'video device order');
  assert(row.bug===null&&row.bugMiss===row.bugThrow+2,'original video layout turns away before landing');
  assert(row.H5Shot<row.H4Shot&&row.H4Shot<row.H2Shot&&row.H2Shot<row.H3Shot&&
    row.H3Shot<row.H1Shot&&row.H6Shot===null,'video taker order');
  assert(row.heard>0&&row.doorWait>0&&row.H5FirstHit<row.H5Shot,'burst, noise and door metrics');
  assert(Math.abs(row.H1Travel-(row.H1Escape-row.H1Release))<1e-9&&row.H6Travel===null,'travel starts at release');
  assert(row.H1Detour>0&&row.H1Blocked>0&&row.H1PadRetry>0&&row.H1GuardBlock>0&&row.H1GuardBlock<=row.H1Traffic&&
    Math.abs(row.H1Traffic-row.H1Blocked-row.H1PadRetry-row.H1Detour)<1e-9,'traffic components');
  const ranked=stats([11,10,9,8,7,6,5,4,3,2,1,null]);
  assert(ranked.n===11&&ranked.min===1&&ranked.p10===2&&ranked.mean===6&&ranked.median===6,'nearest-rank P10');
  assert(stats([null]).p10===null&&stats([0]).min===0&&stats([3]).p10===3,'empty and singleton samples');
  const chart=distributions([[12,17,null],[13,17],[]],13,5);
  assert(readyByDisplay([{route:63.99,objective:63},{route:64,objective:63},{route:62,objective:64},
    {route:62,objective:null},{route:null,objective:55},{route:62,objective:63.99}],63)===2&&
    clockLabel(63)==='1:03'&&percent(.0001)==='0.01%','whole-second display and missing times');
  assert(Math.abs(row.hostageWait-(row.objective-row.route))<1e-8,'waiting after boat return');
  assert(chart.start===12&&chart.end===17&&chart.peak===.5&&chart.groups[0].bins.join()==='1,0,0,0,1'&&
    chart.groups[1].bins.join()==='0,1,0,0,1'&&chart.groups[0].total===3&&chart.groups[1].met===1&&
    chart.groups[2].iqr===null,'shared scales, inclusive target, empty and incomplete batches');
  const samples=[
    {...row,seed:0,H1Release:10,H1Escape:20,H1Travel:10},
    {...row,seed:1,H1Release:30,H1Escape:38,H1Travel:8},
    {...row,seed:2,H1Release:12,H1Escape:null,H1Travel:null,H1Traffic:100}
  ];
  const timing=hostageStats(samples,'H1');
  assert(timing.first===0&&timing.quickest===1&&timing.times.min===20&&timing.travel.min===8,'different fastest seeds');
  assert(timing.gap===1&&timing.traffic===row.H1Traffic&&timing.travel.n===2,'completed escapes only');
  const empty=hostageStats(samples,'H6');
  assert(empty.gap===null&&empty.traffic===null&&empty.first===null,'unreleased hostage');
  const csv=batchCSV(samples).split('\r\n').map(line=>line.split(','));
  const column=field=>csv.slice(1).map(line=>line[csv[0].indexOf(field)]).join(',');
  assert(column('H1BestTravel')==='8,8,8'&&column('H1Gap')==='2,0,'&&column('H6Gap')===',,','batch CSV gaps');
  assert(JSON.stringify(row)===JSON.stringify(trial(false,{},preset).result()),'video replay parity');
  for(const [key,shots,kills,order] of [
    ['engine',47,9,'5621'],['fast00',44,16,'54231'],
    ['aceSA',37,10,'2541'],['introSA',57,14,'1254']
  ]){
    const spec=presets[key],path=compile(recordRouteV2(key));
    const run=trial(true,spec,path),result=run.result();
    checkPipeWait(run);
    if(key!=='engine')checkApproach(run);
    assert(result.boat!=null&&result.boat===result.route&&tiles[run.bond.t].room===boatRoom,key+' boat exit room');
    assert(JSON.stringify(result)===JSON.stringify(trial(false,spec,path).result()),key+' replay parity');
    assert(result.route!=null&&Math.floor(result.route)===spec.target,key+' boat return');
    checkBursts(path,result,shots,kills,{fast00:[33,11,0,2],engine:[10,15],aceSA:[15],introSA:[15]}[key]||[]);
    if(key==='engine'){
      const deck=run.events.filter(e=>e.message.includes('into deck'));
      assert(deck.length===12&&deck[0].message.includes('1/9')&&deck[8].message.includes('9/9')&&
        deck[8].time<4.5&&deck[9].time>result.bugThrow&&deck[11].time<result.H1Shot,'engine bridge bursts');
    }
    if(key==='engine'||key==='aceSA')assert((key==='engine'?result.H1PadRetry>0:result.H1PadRetry===0)&&result.H1GuardBlock>0&&
      Math.abs(result.H1Traffic-result.H1Blocked-result.H1PadRetry-result.H1Detour)<1e-9,
      'discarded magic progress, guard delay and walking time');
    if(key==='aceSA'||spec.intro)assert(result.H3Shot==null&&run.events.some(e=>e.message.includes('T3 blocked by metal_chair1')),'timed chair obstruction');
    const takers=pairIds.map(id=>run.actor[id]).filter(g=>g.dead).sort((a,b)=>a.shot-b.shot);
    assert(takers.map(g=>label(g.id)[1]).join('')===order,key+' taker order');
    assert(result.bugThrow>0&&result.engine>0&&Math.max(result.bugThrow,result.engine)<result.bridge&&
      result.bridge<result.route&&(result.engine<result.bugThrow)===(spec.difficulty==='00A'),key+' device order');
    assert(result.bug===null&&Math.abs(result.bugMiss-result.bugThrow-2)<1e-8,key+' leaves room before landing');
    if(spec.intro){
      assert(result.H1FirstHit===0&&result.H1Shot>result.bugThrow&&result.H1Release>result.H1Shot&&
        result.H1Shot<result.H2Shot,'intro first hit and corridor kill');
      const initial=new Simulation(path,{...settings,...spec});
      assert(initial.actor[1].ai===2&&initial.hostages[0].state==='captive','intro wound keeps H1 captive');
      assert(initial.heard===0&&initial.witnessAlerts===2&&[0,2].every(id=>initial.actor[id].state==='alert'&&
        initial.events.some(e=>e.message==='G'+id+' saw T1 get shot')),'intro witnesses respond without sound');
    }
  }
  assert(defaultShots({type:'kill'})===3&&defaultShots({type:'miss'})===1,'legacy shot defaults');
  const scene=new Simulation([],settings),victim=scene.actor[1];
  const observers=scene.people.filter(g=>g.ai===2).slice(0,5);
  scene.people=[victim,...observers];
  Object.assign(victim,pads[73],{notifyIndex:0,dead:true});
  for(const g of observers)Object.assign(g,pads[138]);
  const face=(g,sign=1)=>{
    const len=World.dist(g,victim);
    g.dx=sign*(victim.x-g.x)/len;g.dz=sign*(victim.z-g.z)/len;
  };
  observers.forEach(g=>face(g));
  scene.notifyWitnesses(victim);
  assert(scene.witnessAlerts===0&&victim.notifyIndex===4,'closed door obscures victim, four slots per scan');
  scene.doors=[];face(observers[3],-1);scene.notifyWitnesses(victim);
  assert(scene.witnessAlerts===1&&observers[3].state==='idle'&&observers[4].state==='alert'&&
    observers[4].sawDeath===scene.tick&&victim.notifyIndex===null,'death witness, behind guard and scan continuation');
  const injury=new Simulation([],settings),taker=injury.actor[1],captive=injury.actor[44];
  const twoShots={type:'kill',id:1,shots:2,part:'chest'};
  Object.assign(injury.bond,{x:114,z:-94,t:World.tiles.find(t=>t.deck===0&&World.contains(t,{x:114,z:-94})).t});
  injury.visible=()=>true;
  injury.tick=2;injury.fire(twoShots,1);
  injury.visible=()=>false;
  injury.tick=6;injury.fire(twoShots,2);
  assert(taker.ai===2&&!taker.dead&&taker.state==='alert'&&captive.state==='captive',
    'an interrupted burst leaves a wounded taker active and the hostage captive');
  // Pin the boundary bytes independently of the full-route RNG stream.
  for(const [roll,frames] of [[0,38],[1,66],[2,96]]){
    const s=new Simulation([],settings),g=s.actor[0];
    s.tick=300;s.sees=()=>false;g.next=304;s.alert(g);
    s.rng.byte=()=>127;s.rng.next=()=>roll;
    s.guard(g);
    assert(g.state==='idle'&&!g.reaction,'near miss waits for script wake');
    s.tick=304;s.guard(g);
    const duration=dt*Math.ceil((frames-17)/(.6*dt));
    assert(g.state==='startled'&&g.reaction.end===304+duration&&!s.hits,'look around '+frames);
    s.tick=g.reaction.end;s.guard(g);
    assert(g.state==='recovering'&&g.next===s.tick+18,'look around recovery');
    s.tick=g.next;s.guard(g);
    assert(g.state==='chasing'&&g.pointed,'startle then pursue');
  }
  for(const angle of [0,11]){
    const s=new Simulation([],settings),g=s.actor[0];
    s.tick=200;s.rng.byte=()=>32;
    Object.assign(g,{dx:0,dz:1});
    Object.assign(s.bond,{x:g.x+100*Math.tan(angle*Math.PI/180),z:g.z+100});
    s.attack(g);
    assert(g.pointed&&!s.hits&&(angle?g.state==='alert'&&!g.reaction:
      g.state==='pointing'&&g.reaction.end===270&&g.next===298),'point facing '+angle);
  }
  for(const [roll,action] of [[64,'fire_walking'],[65,'fire_running'],[127,'fire_running'],[128,'fire_standing_fast']]){
    const s=new Simulation([],settings),g=s.actor[0];
    s.tick=300;g.pointed=true;g.dx=0;g.dz=1;
    Object.assign(s.bond,{x:g.x,z:g.z+1100*scale,t:g.t});
    const bytes=[255,255,255,255,roll,127];
    s.rng.byte=()=>bytes.shift();s.attack(g);
    assert(g.reaction.name===action&&!s.hits&&bytes.length===(roll===128?0:1),'walk and run byte '+roll);
  }
  const cadence=new Simulation([],settings),idle=cadence.actor[0];
  cadence.sees=()=>false;
  cadence.tick=dt;cadence.guard(idle);
  const before=cadence.rng.draws;
  assert([16,18,20].includes(idle.next-dt),'standing guard random sleep');
  cadence.tick=idle.next-dt;cadence.guard(idle);
  assert(cadence.rng.draws===before,'no extra idle rolls while asleep');
  cadence.tick+=dt;cadence.guard(idle);
  assert(cadence.rng.draws>before,'standing guard wakes for next action');
  // Isolate hearing from sight and near misses. The second Phantom round reaches the listener.
  const noise=new Simulation([],settings);
  assert(noise.people.filter(g=>g.ai===5).length===19&&noise.people.filter(g=>g.ai===2).length===16,
    'Frigate deaf and standard guard lists');
  assert(stage.actors.every(a=>a[5]===100&&a[6]===0)&&noise.people.every(g=>!g.canClone),
    'Frigate setup has no guard with the 0x04 clone flag');
  const far=new Simulation([],settings),lookout=far.actor[0];
  Object.assign(lookout,pads[136]);Object.assign(far.bond,pads[164]);
  const range=World.dist(lookout,far.bond);
  lookout.dx=(far.bond.x-lookout.x)/range;lookout.dz=(far.bond.z-lookout.z)/range;
  lookout.vision=30;
  assert(range>3000*scale&&!far.sees(lookout),'shorter setup vision excludes distant target');
  lookout.vision=100;
  assert(far.sees(lookout),'clear exterior sight beyond the 3000-unit render distance');
  const listener=noise.people.find(g=>g.ai===2),deaf=noise.people.find(g=>g.ai===5);
  noise.people=[listener,deaf];noise.visible=()=>false;
  for(const g of noise.people)Object.assign(g,pads[176],{x:noise.bond.x+220});
  noise.item='Phantom';noise.noise=sound.Phantom[0];noise.tick=dt;
  const burst={type:'miss',shots:2};
  noise.fire(burst,1);
  assert(noise.heard===0&&listener.state==='idle','outside first sound radius');
  noise.fire(burst,2);
  assert(listener.lastHeard===dt&&deaf.lastHeard===dt,'sound timestamps are independent of the active AI list');
  noise.guard(listener);noise.guard(deaf);
  assert(noise.heard===1&&listener.alertCause==='heard'&&deaf.state==='idle','weapon hearing and AI list');
  const cycle=new Simulation([],settings),observer=cycle.actor[0];
  cycle.tick=10;cycle.alert(observer,true);
  cycle.sees=g=>{cycle.remember(g);return true;};
  cycle.guard(observer);
  assert(observer.alertCause==='seen'&&cycle.heard===0,'sight wins a simultaneous hearing check');
  cycle.tick=24;cycle.alert(observer,true);
  assert(observer.lastHeard===24&&observer.alertCause==='seen'&&observer.alertTick===10&&observer.lastSound,
    'later shots update memory only');
  cycle.sees=()=>false;
  observer.reaction=null;observer.state='chasing';observer.path=[];observer.next=0;cycle.tick=630;
  cycle.guard(observer);
  assert(observer.state==='idle'&&observer.alertCause===null,'ending pursuit clears first alert');
  cycle.tick=640;cycle.alert(observer,true);cycle.guard(observer);
  assert(observer.alertCause==='heard'&&observer.alertTick===640&&cycle.heard===1,'fresh pursuit can start with sound');
  cycle.tick=652;cycle.sees=()=>true;cycle.guard(observer);
  assert(observer.reaction&&observer.alertCause==='heard'&&observer.alertTick===640,
    'seeing Bond during a sound pursuit retains the original label');
  // Stop on the old course after a second shot. Simulate a failed replot, then
  // retry on the next standard-list check without producing another shot.
  const retry=new Simulation([],{...settings,physics:true}),sentinel=retry.actor[0];
  retry.visible=()=>false;retry.tick=10;retry.alert(sentinel,true);retry.guard(sentinel);
  const oldGoal=sentinel.pursuing;
  retry.tick=80;Object.assign(retry.bond,pads[73]);retry.item='Phantom';retry.alert(sentinel,true);
  assert(sentinel.pursuing===oldGoal&&sentinel.lastHeard===80,'recent noise leaves course intact');
  sentinel.path=[];retry.recentObservers=10;retry.tick=100;retry.guard(sentinel);
  assert(sentinel.state==='idle'&&sentinel.lastHeard===80&&!sentinel.pursuing,'standing down keeps hearing memory');
  retry.recentObservers=0;retry.tick=678;retry.guard(sentinel);
  assert(sentinel.state==='chasing'&&sentinel.alertTick===678&&sentinel.alertCause==='heard'&&
    sentinel.pursuing.t===pads[73].t&&retry.heard===2,'remembered shot restarts pursuit before ten seconds');
  sentinel.path=[];retry.tick=680;retry.guard(sentinel);
  assert(sentinel.state==='idle'&&!sentinel.alertCause,'hearing expires at exactly ten seconds');
  sentinel.lastSeen=90;sentinel.dx=0;sentinel.dz=0;sentinel.vision=0;
  retry.tick=688;assert(!retry.sees(sentinel,false),'recent sight still requires an open line');
  retry.tick=690;assert(!retry.sees(sentinel,true),'vision range applies again at ten seconds');
  sentinel.lastSeen=92;retry.visible=()=>true;retry.guard(sentinel);
  assert(sentinel.alertCause==='seen'&&sentinel.alertTick===690&&sentinel.lastSeen===690,
    'recent visual contact bypasses range and restarts the attack');
  const passBy=new Simulation([],settings),resting=passBy.actor[10];
  Object.assign(resting,{t:passBy.bond.t,x:passBy.bond.x-40*scale,z:passBy.bond.z,dx:1,dz:0,next:734,alertTick:20,lastSeen:40});
  passBy.visible=()=>true;
  passBy.tick=720;passBy.guard(resting);
  assert(resting.state==='idle'&&resting.lastSeen===40,'close pass respects standing sleep');
  passBy.tick=734;passBy.guard(resting);
  assert(resting.alertTick===734&&resting.alertCause==='seen','scheduled sight re-alerts a standing guard');
  assert(stage.actors.every(a=>a[4]===1),'Frigate hearing multipliers');
  assert(Math.abs(handNoise(1,'PP7',true)-(3-2/60))<1e-6,'decay before hearing');
  assert(handNoise(8,'D5K',false)>7&&handNoise(8,'D5K',true)<7,'cap only when firing');
  assert(handNoise(1,'PP7',false)===1&&handNoise(0,'D5K',false)===0,'weapon noise floors');
  const vertical=new Simulation([],settings),ear=vertical.actor[0],shot={type:'miss',mode:'floor'};
  vertical.people=[ear];vertical.visible=()=>false;
  Object.assign(vertical.bond,pads[171],{x:ear.x,z:ear.z});
  vertical.item='PP7';vertical.noise=1;vertical.fire(shot,1);
  assert(ear.state==='idle'&&hearingDistance(vertical.bond,ear)>vertical.noise*100,'vertical separation rejects shot');
  ear.hearing=.5;vertical.fire(shot,1);
  assert(ear.state==='idle','reduced hearing scale');
  ear.hearing=1;vertical.fire(shot,1);
  assert(ear.lastSound&&ear.lastSeen==null&&ear.target.t===pads[171].t,'sound locates Bond without line of sight');
  // A new sound must not replace the destination at the next pursuit update.
  const chase=new Simulation([],settings),guard=chase.actor[0];
  chase.people=[guard];chase.tick=30;chase.remember(guard);
  const original=guard.target,steps=[pads[81]],next=90;
  Object.assign(guard,{state:'chasing',path:steps,pursuing:original,segment:steps[0],next});
  Object.assign(chase.bond,pads[171]);chase.tick=32;chase.alert(guard,true);
  assert(guard.target.t===pads[171].t&&guard.pursuing===original&&guard.path===steps&&
    guard.segment===steps[0]&&guard.next===next&&guard.lastSeen===30&&guard.lastHeard===32,
    'heard shot preserves active pursuit');
  // A long, clear line on the exterior deck. Check before next, in magic mode.
  Object.assign(guard,pads[143],{magic:true,traveled:32});
  Object.assign(chase.bond,pads[144]);
  assert(World.dist(guard,chase.bond)>520&&chase.tick<guard.next,'long-range sight test setup');
  chase.rng.byte=()=>255; // force kneeling after the pursuit
  chase.guard(guard);
  assert(guard.state==='taking aim'&&chase.hits===0&&!guard.path.length&&!guard.magic&&!guard.segment&&
    !guard.traveled&&World.dist(guard,pads[143])===0,'sighting interrupts pursuit before movement');
  const first=guard.reaction.start+guard.reaction.first;
  assert(guard.reaction.name.includes('kneel')&&guard.reaction.first>=68,'kneeling windup');
  while(chase.tick<first+4){chase.tick+=dt;chase.guard(guard);}
  assert(!chase.hits,'no automatic shot before fourth firing update');
  chase.tick+=dt;chase.guard(guard);
  assert(chase.hits===1&&guard.state==='firing','first automatic shot');
  const seenAt=guard.lastSeen;
  Object.assign(chase.bond,pads[73]);
  while(chase.tick<guard.reaction.end){chase.tick+=dt;chase.guard(guard);}
  const volley=chase.hits;
  chase.tick=guard.next-2;chase.guard(guard);
  assert(guard.state==='recovering'&&chase.hits===volley,'finish attack before chasing');
  chase.tick=guard.next;chase.guard(guard);
  assert(guard.state==='chasing'&&guard.path.length&&guard.pursuing.t===pads[73].t&&
    chase.hits===volley,'lost sight resumes pursuit');
  guard.path=[];Object.assign(chase.bond,pads[100]);chase.tick+=dt;
  chase.alert(guard,true);chase.guard(guard);
  assert(guard.pursuing.t===pads[100].t&&guard.lastSeen===seenAt,'stopped guard investigates a new sound');
  const menuRoute=example([]);
  menuRoute[0].actions=[{type:'miss',mode:'floor',shots:3},{type:'equip',item:'Defuser',ticks:0,seconds:.5}];
  const menuSim=new Simulation(compile(menuRoute),settings,false);
  while(!menuSim.watchCount&&!menuSim.done)menuSim.step();
  const residual=menuSim.noise;
  assert(menuSim.item==='Defuser'&&menuSim.watchTime===0&&residual>0,'instant item change retains hand noise');
  menuSim.step();
  assert(menuSim.noise>0&&menuSim.noise<residual,'noise continues decaying with defuser');
  // Compare the same approach and stop time with and without the four PP7 shots.
  const lure=new Simulation(preset,settings),quietRoute=recordRouteV2("ace00");
  quietRoute[0].actions.splice(0,2,{type:'wait',seconds:shotInterval('PP7')/60});
  const quiet=new Simulation(compile(quietRoute),settings,false),origins=[];
  while(lure.shots<4&&!lure.done){
    const count=lure.shots;lure.step();
    if(lure.shots>count){
      origins.push(lure.bond.x);
      if(lure.shots<4)assert(lure.heard===0,'bridge out of range before fourth shot');
    }
  }
  assert(origins.length===4&&new Set(origins).size===4&&Math.abs(lure.noise-8.3725)<.001,'moving burst and PP7 buildup');
  for(const id of [0,2]){
    const g=lure.actor[id];
    assert(g.lastHeard===lure.tick&&!g.lastSeen&&g.target.t===preset[0].t&&World.dist(g.target,preset[0])<.01,
      'bridge guard hears fourth PP7 round '+id);
  }
  while(lure.item==='PP7'&&!lure.done)lure.step();
  assert(lure.noise>7&&lure.noise<8.3726,'PP7 noise carries into D5K');
  while(lure.tick<360)lure.step();
  assert([0,2].every(id=>lure.actor[id].state==='chasing'),'guards investigate shot');
  const fastLure=new Simulation(compile(recordRouteV2('fast00')),{...settings,...presets.fast00});
  while(fastLure.tick<360)fastLure.step();
  assert(fastLure.shots===4&&fastLure.item==='D5K'&&[0,2].every(id=>
    fastLure.actor[id].lastHeard===186&&fastLure.actor[id].state==='chasing'&&
    fastLure.events.some(e=>e.message.includes('G'+id+' alerted · heard PP7'))),'1:00 PP7 bridge lure');
  for(const test of [lure,quiet,fastLure]){
    const bridge=test.route.findIndex(stop=>stop.actions.some(a=>a.type==='kill'&&a.id===1));
    while(test.index<bridge&&!test.done)test.step();
    assert(bridge>0&&test.index===bridge,'reach bridge approach');
  }

  for(const id of [0,2]){
    assert([lure,fastLure].every(s=>World.dist(s.actor[id],pads[id])>250),'lured away before bridge return '+id);
    assert(quiet.actor[id].state==='idle'&&World.dist(quiet.actor[id],pads[id])===0,'quiet control stays on bridge '+id);
  }
  // Cross the first upper door in one deliberately excessive movement budget.
  for(const [start,end] of [[138,73],[73,138]]){
    const room=new Simulation([],settings),door=room.doors.find(d=>d.d.i===15),player=room.bond;
    room.bodies=[player];Object.assign(player,pads[start]);player.path=[pads[end]];
    room.move(player,999);
    assert(player.waiting===door&&door.position===0&&door.blocks(player,pads[end]),'closed door holds Bond');
    for(let i=0;i<25;i++){
      room.tick+=dt;door.update(room.tick,room.bodies);room.move(player,999);
      if(!door.clear(player.radius))assert((player.z-door.d.z)*(pads[start].z-door.d.z)>0,'no early crossing');
      if(i===5)assert(door.position>0&&door.position<door.max&&
        (door.leaf().b.z-door.d.z)*(pads[end].z-door.d.z)>0,'leaf swings away from player');
    }
    assert(!player.path.length&&room.doorWait>0&&door.position===door.max,'cross after clearance');
    door.update(door.closeAt+dt,[{...player,...door.d}]);
    assert(door.target===door.max,'occupied door remains open');
    room.tick=door.closeAt;
    for(let i=0;i<25;i++)door.update(room.tick+=dt,[]);
    assert(door.position===0,'unoccupied door closes');
  }
  const shutter=video.doors.find(d=>d.vertical);
  assert(shutter.vertical&&shutter.perim>0&&shutter.perim<shutter.max,'shutter setup');
  const watch=example([]);watch[0].actions=[{type:'equip',item:'PP7',seconds:2},{type:'miss'},{type:'kill',id:1,part:'head'}];
  const s=trial(false,{},compile(watch));
  assert(s.missed===1&&!s.actor[1].dead,'default blocked target');
  assert(s.watchTime===222&&s.tick>=222,'watch transitions advance mission time');
  const forced=structuredClone(watch);forced[0].actions[2].id=8;
  forced[0].actions[2].ignoreSight=true;
  const ignored=trial(false,{},compile(forced));
  assert(ignored.kills===1&&ignored.missed===0&&ignored.actor[8].dead&&ignored.shots===4,
    'only the selected obstructed burst bypasses sight');
  assert(!ignored.fire(forced[0].actions[2],1)&&ignored.kills===1,'override still rejects dead guards');
  const noGun=new Simulation([],settings);
  noGun.item='Defuser';
  assert(!noGun.fire(forced[0].actions[2],1)&&!noGun.actor[8].dead,'override requires a weapon');
  const gated=compile([{...recordRoute()[0],actions:[{...forced[0].actions[2],onSight:true,shots:1}]}]);
  const atStop=trial(true,{},gated);
  assert(atStop.actor[8].shot===atStop.legs[0].arrived,'ignore sight fires at the waypoint, never on departure');
  const pauses=example([]);
  pauses[0].actions=[{type:'quick'},{type:'equip',item:'Defuser',seconds:.5}];
  const quick=trial(false,{},compile(pauses));
  assert(quick.watchTime===34+202&&quick.watchCount===2&&quick.item==='Defuser','quick pause speeds next opening');
  assert(trial(false,{previous:6},compile(pauses)).watchTime===34+146,'watch speed cap');
  for(const [prior,total] of [222,202,188,174,162,148,146,146].entries()){
    const plan=watchTiming({type:'equip'},prior);
    assert(plan.total===total&&plan.enter+plan.out===total&&plan.enter>0&&plan.out>0,'watch timing '+prior);
  }
  const cyclePlan=example([]);
  cyclePlan[0].actions=[{type:'equip',item:'Tracker',seconds:600},{type:'equip',item:'Defuser',seconds:1}];
  const cycleSim=new Simulation(compile(cyclePlan),settings);
  const counts={};
  for(const method of ['guard','hostage']){
    const original=cycleSim[method];
    cycleSim[method]=function(actor){
      counts[method+this.watchPhase]=(counts[method+this.watchPhase]||0)+1;
      return original.call(this,actor);
    };
  }
  while(!cycleSim.watchCount&&!cycleSim.done)cycleSim.step();
  const startTick=cycleSim.tick;
  for(let i=dt;i<=424;i+=dt){
    cycleSim.step();
    assert(cycleSim.tick===startTick+i,'no menu dwell in playback');
    if(i===114)assert(cycleSim.item==='D5K','entry still active');
    if(i===116)assert(cycleSim.item==='Tracker'&&cycleSim.watchPhase==='Watch out','select on exit');
  }
  for(const method of ['guard','hostage'])for(const phase of ['Watch in','Watch out'])
    assert(counts[method+phase]>0,method+' updates during '+phase);
  assert(cycleSim.watchTime===424&&cycleSim.item==='Defuser'&&cycleSim.finish===cycleSim.tick,'two full pauses');
  cyclePlan[0].actions.forEach(a=>a.seconds=0);
  const noDwell=trial(false,{},compile(cyclePlan));
  assert(noDwell.finish===cycleSim.finish&&noDwell.rng.draws===cycleSim.rng.draws,'menu seconds never change mission or RNG');
  const isolated=new Simulation([],settings),h=isolated.actor[44];
  h.state='running';h.pad=0x91;h.path=World.escapePath(h,h.pad);h.startTravel=true;
  while(!h.escape&&isolated.tick<600){isolated.tick+=dt;isolated.hostage(h);}
  assert(h.magic&&h.escape&&h.x===93&&h.z===-560&&!trace(h,pads[0x91]),'H1 through-wall escape');
  assert(!inEscapeRange({...h,arrivalY:159}),'vertical distance matters');
  assert(!inEscapeRange({...h,x:pads[145].x+500*scale+.001,z:pads[145].z}),'outside radius');
  const crowd=new Simulation([],settings),a=crowd.actor[44],b=crowd.actor[0];
  assert(crowd.people.every(p=>p.radius===20*scale)&&crowd.bond.radius===30*scale,'collision radii');
  const pass=new Simulation([],settings),player=pass.bond,standing=pass.actor[0];
  Object.assign(player,pads[79]);Object.assign(standing,pads[78]);
  pass.doors=[];pass.bodies=[player,standing];player.path=[pads[78]];pass.move(player,100);
  assert(!player.path.length&&World.dist(player,standing)===0&&!pass.detours,'Bond passes a guard without changing route');
  Object.assign(player,pads[143]);Object.assign(standing,pads[144]);player.path=[pads[144]];
  pass.tick=60;
  while(player.bump!==pass.tick&&pass.tick<300){pass.tick+=dt;pass.move(player,6);}
  assert(player.bump===pass.tick&&player.path[0]===pads[144]&&
    World.dist(player,pads[143])+World.dist(player,standing)>World.dist(pads[143],standing)+.1,'brief sidestep');
  Object.assign(a,pads[79]);Object.assign(b,pads[78]);b.magic=true;a.path=[pads[78]];
  crowd.tick=240;
  crowd.move(a,100);
  assert(!a.magic&&a.contests===1&&a.z===pads[79].z&&a.path[0]===pads[78],'blocked by unloaded occupant');
  assert(crowd.landings.length===1&&crowd.landings[0].id===a.id,'hostage blocked landing highlighted');
  const jam=new Simulation([],settings),walkerGuard=jam.actor[2];
  Object.assign(walkerGuard,pads[79]);Object.assign(jam.actor[0],pads[78]);
  walkerGuard.path=[pads[78]];jam.tick=240;jam.move(walkerGuard,100);
  assert(walkerGuard.contests===1&&jam.contests===1&&!jam.landings.length,'guard landing counts without highlight');
  assert(a.traffic.retry===dt&&a.traffic.guards===dt&&a.traffic.blocked===0,'one rejected landing');
  crowd.tick+=2;crowd.move(a,2.55);
  assert(!a.magic&&a.z<pads[79].z&&a.z>pads[78].z,'walking after failed teleport');
  for(let i=0;i<40;i++){
    crowd.tick+=2;crowd.move(a,2.55);
    assert(World.dist(a,b)>=40*scale,'no overlap after waiting');
  }
  const clear=new Simulation([],settings),walker=clear.actor[44];
  Object.assign(walker,pads[79]);walker.path=[pads[78]];clear.tick=240;clear.move(walker,100);
  assert(walker.magic&&walker.z===pads[78].z&&!walker.contests,'uncontested magic arrival');
  assert(Object.values(walker.traffic).every(v=>v===0),'uncontested arrival is free');
  const devices=new Simulation([],settings);
  for(const key of ['bridge','engine','heli']){
    const action=key==='heli'?{type:'bug'}:{type:'defuse',target:key};
    devices.item='PP7';Object.assign(devices.bond,gadgets[key]);devices.gadget(action);
    assert(devices.gadgets[key]==null,'wrong item');
    devices.item=key==='heli'?'Tracker':'Defuser';devices.tick+=60;devices.gadget(action);
    if(key==='heli'){
      assert(devices.gadgets.heli==null&&devices.bugThrow===180,'tracker starts in flight');
      devices.tick+=120;devices.resolveTracker();
    }
    assert(devices.gadgets[key]===devices.tick,'gadget '+key);
  }
  assert(devices.result().bugThrow===3&&devices.result().bug===5&&devices.result().bridge===1&&devices.result().engine===2,'CSV gadget times');
  const batch=Array.from({length:12},(_,seed)=>trial(false,{seed}).result().objective);
  assert(new Set(batch).size>1,'variation across seeds');
  return count+' checks passed. Model consistency only. No emulator comparison.';
}
