'use strict';
const $=id=>document.getElementById(id);
const canvas=$('map'),ctx=canvas.getContext('2d');
const {tiles,pads,doors,exits,dist,contains}=World;
const names=['Upper','Main','Lower','Hold'];
let doorColor,light,mint,gold,red,exitColor,waypointColor,hostageFill;
function applyTheme(){
  light=!$('dark').checked;
  document.documentElement.dataset.theme=light?'light':'dark';
  const css=getComputedStyle(document.documentElement);
  [doorColor,mint,gold,red,exitColor,waypointColor,hostageFill]=['door','mint','amber','red','purple','waypoint','hostage'].map(key=>css.getPropertyValue('--'+key).trim());
}
try{$('dark').checked=localStorage.getItem('frigate.theme')==='dark';}catch{}
applyTheme();
$('dark').onchange=()=>{
  applyTheme();draw();
  try{localStorage.setItem('frigate.theme',light?'light':'dark');}catch{}
};
const picker=$('bondColor');
try{
  const saved=localStorage.getItem('frigate.bondColor.v3');
  if(!['#69d4ec','#c1ff00','#b1e943'].includes(saved)&&/^#[0-9a-f]{6}$/i.test(saved))picker.value=saved;
}catch{} // Local files may have storage disabled.
let bondColor=picker.value;
function syncColour(){
  bondColor=picker.value;
  $('bondPalette').style.color=bondColor;
  $('bondPalette').style.setProperty('--bond',bondColor);
  for(const b of $('swatches').children)b.setAttribute('aria-pressed',String(b.value===bondColor));
}
picker.oninput=()=>{
  syncColour();
  draw();
  try{localStorage.setItem('frigate.bondColor.v3',bondColor);}catch{}
};
for(const [name,hex] of Object.entries({
  White:'#ffffff',Mint:'#62e8bf',Blue:'#839fff',Lilac:'#c2a5ff',
  Cyan:'#74dcf3',Gold:'#ffce68',Orange:'#ff985b',Rose:'#ff8cb4'
})){
  const b=document.createElement('button');
  b.textContent=name;b.value=hex;b.style.setProperty('--chip',hex);
  b.onclick=()=>{picker.value=hex;picker.oninput();$('colours').close();};
  $('swatches').append(b);
}
syncColour();
$('bondPalette').onclick=()=>$('colours').showModal();
picker.onchange=()=>{picker.oninput();$('colours').close();};

let route=recordRoute(),selected=-1,compiled,sim,playing=false,moving=false,deck=-1,zoom=1,pan={x:0,y:0};
let rows=[],snapshot,worker,replayBest,cancelled=false,busy=false;
let width,height,views=[],hits=[],noticeTimer;
// Retain recent click scales for lossless link compression across deck/zoom changes.
const clickScales=new Set();
function rememberScale(s){
  if(!Number.isFinite(s)||s<=0)return;
  clickScales.add(s);
  if(clickScales.size>64)clickScales.delete(clickScales.values().next().value);
}
function notice(msg){
  $('notice').textContent=msg;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$('notice').textContent='',3800);
}
// Preserve exact legacy settings through the two-decimal input until edited.
let savedPace=6;
function setPace(speed){
  savedPace=speed;
  $('speed').value=(speed/scale).toFixed(2);
}
function config(){
  return {difficulty:$('difficulty').value,intro:$('intro').checked,
    ...($('movement').value==='physics'?{physics:true}:{}),
    ...Object.fromEntries(['speed','jitter','seed','limit','previous','burst'].map(k=>{
    const el=$(k);
    let v=Math.min(+el.max,Math.max(+el.min,Number(el.value)));
    if(k==='speed'){
      if(savedPace==null||v!==Number((savedPace/scale).toFixed(2)))setPace(Math.min(12,Math.max(1,v*scale)));
      return [k,savedPace];
    }
    if(k==='seed'||k==='previous'||k==='burst')v=Math.floor(v);
    el.value=v;
    return [k,v];
  }))};
}
function tab(id){
  for(const [i,k] of ['editor','logs','results'].entries()){
    $(k).hidden=id!==k;
    $(['routeTab','logTab','statsTab'][i]).classList.toggle('on',id===k);
  }
  document.querySelector('.scroll').scrollTop=0;
  draw();status();
}
let previous=null,carry=0;
// STAN coordinates are game coordinates multiplied by Frigate's level scale.
const speedText=v=>(v/scale).toFixed(2)+' units/tick';
function showSpeedUnits(){
  const v=+$('speed').value,j=+$('jitter').value/100;
  const physics=$('movement').value==='physics';
  $('speed').disabled=$('jitter').disabled=$('timingNote').hidden=physics;
  $('speedUnits').hidden=physics;
  $('speedUnits').textContent=physics?'Physics determines travel speed. The bonus builds after 3 seconds of sustained forward input.':
    'Automatic travel · '+(j?(v*(1-j)).toFixed(2)+'–'+(v*(1+j)).toFixed(2):v.toFixed(2))+' units/tick.';
}
let replayPace;
function stepPlayback(){
  const b=sim.bond,x=b.x,z=b.z,travelling=b.path.length>0;
  if(sim.done)return;
  const start=sim.motion?.distance;
  sim.step();
  replayPace.current=sim.motion?(sim.motion.distance-start)/dt:Math.hypot(b.x-x,b.z-z)/dt;
  if(!travelling)return;
  replayPace.travel+=dt;
  const d=replayPace.current*dt;
  if(d>1e-7){replayPace.distance+=d;replayPace.moving+=dt;}
}
function showReplayPace(){
  const m=sim.motion;
  const {distance,moving,travel}=m?{distance:m.distance,moving:m.movingTicks,travel:m.travelTicks}:replayPace;
  const total=sim.boat??sim.finish??sim.tick;
  const rows=[['Moving',moving],['Travel',travel],['Overall',total]];
  $('paceReadout').innerHTML=(m?'<div title="Mean potential X/Z speed before collisions over the last 60 game ticks"><b>Head speed · 60f</b><span id="head60">'+m.head60.toFixed(2)+' units/tick</span></div>':'')+rows.map(([name,t])=>'<div><b>'+name+'</b><span>'+
    (t?speedText(distance/t):'—')+'</span></div>').join('')+
    '<div><b>Distance</b><span>'+Math.round(distance/scale)+' units</span></div>'+
    (m?'<div><b>Steering</b><span>'+m.slideTicks+' slide · '+m.brakeTicks+' brake ticks</span></div>'+
      '<div><b>Yaw</b><span>'+Math.round(m.turnRadians*180/Math.PI)+'° · '+m.turnTicks+' ticks</span></div>'+
      '<div title="Turns for shots and the bug are included in yaw and can overlap movement."><b>Aim</b><span>'+m.aimTicks+' ticks · '+m.switches+' planned strafe changes</span></div>'+
      '<div><b>Forward bonus</b><span>×'+m.boost.toFixed(2)+' · '+m.boostTicks+' ticks at max</span></div>':'');
}
function run(on){
  previous=null;carry=0;
  playing=on;
  $('play').textContent=on?'Ⅱ Pause':'▶ Play';
}
function reset(){
  run(false);
  sim=new Simulation(compiled,config());
  if(sim.motion)sim.motion.trail=[{x:sim.bond.x,z:sim.bond.z,t:sim.bond.t}];
  replayPace={distance:0,moving:0,travel:0,current:0};
  showSpeedUnits();
  $('seek').max=sim.cfg.limit;
  draw();status();
}
function update(){
  moving=false;replayBest=null;
  compiled=compile(route);
  let prev=pads[176];
  for(const s of compiled){
    s.lines=[];
    for(const p of s.points){
      World.trace(prev,p,null,s.lines);
      prev=p;
    }
  }
  reset();edit();
}
function displayTime(t){return t==null?'—':(t/60).toFixed(2)+'s';}
function status(){
  $('time').textContent=clockLabel(sim.tick/60)+'.'+String(Math.round(sim.tick%60*100/60)).padStart(2,'0');
  $('boat').hidden=sim.boat==null;
  if(sim.boat!=null)$('boat').textContent='Back in Boat at '+clockLabel(sim.boat/60);
  const door=sim.bond.waiting;
  $('live').classList.toggle('waiting',!!door);
  const trackerText=sim.tracker?'Bug '+displayTime(sim.tracker.due-sim.tick)+' · '+(sim.trackerVisible()?'room in view':'room out of view'):
    sim.gadgets.heli!=null?'Bug landed':sim.bugMiss!=null?'Bug missed':'';
  $('live').textContent=(trackerText?trackerText+' · ':'')+(door?'Waiting · door '+(door.d.i+1):sim.finish!=null?'Route '+displayTime(sim.finish):sim.item)+
    ' · '+speedText(replayPace.current)+' · '+sim.shots+' shots · '+sim.kills+' kills · '+sim.heard+' sound alerts · Noise '+sim.noise.toFixed(2);
  $('seek').value=sim.tick/60;
  const state=sim.done?'Ended':sim.boat!=null?'In boat':sim.tick<sim.watchEnd?sim.watchPhase:sim.bond.state;
  $('tracker').innerHTML=sim.hostages.map(h=>{
    const k=label(h.id),best=replayBest?.[k];
    const time=h.escape!=null?displayTime(h.escape):h.state+(h.magic&&h.state==='running'?' *':'');
    const gap=h.escape!=null&&best!=null?'<small title="Extra travel time since release compared with the best in this batch">+'+
      displayTime(h.escape-h.release-Math.round(best*60))+' vs best</small>':'';
    return '<div><b class="host">'+k+'</b><span>'+time+'</span>'+gap+'</div>';
  }).join('')+
    '<div><b class="player">'+sim.escaped+' / '+sim.required+'</b><span>'+(sim.objective?displayTime(sim.objective):state)+'</span></div>';
  if(!$('logs').hidden){
    showReplayPace();
    $('status').textContent=sim.item+' · '+displayTime(sim.doorWait)+' waiting for doors'+(sim.motion?' · '+(sim.motion.doorPressTicks||0)+' of '+(sim.motion.doorContactTicks||0)+' door contact ticks at full stick':'')+' · '+sim.contests+' blocked landings · '+sim.detours+' detours · '+sim.hits+' guard shots · '+sim.rng.draws+' draws';
    $('events').innerHTML=sim.events.slice(-200).reverse().map(e=>'<div><time>'+e.time.toFixed(2)+'</time>'+e.message+'</div>').join('');
  }
}
// Only run as far as the selected stop. Reuse the prefix while selecting
// earlier stops and yield between chunks so long routes stay editable.
let preview,previewFrame;
function previewTiming(stop,index){
  const field=$('arrival'),duration=$('duration'),info=$('legInfo'),warning=$('legWarning');
  if(sim.motion){
    field.disabled=duration.disabled=true;
    field.closest('.row').style.display='none';
  }
  if(preview?.route!==compiled||preview.cfg.seed!==sim.cfg.seed)
    preview=new Simulation(compiled,sim.cfg);
  function show(){
    const leg=preview.legs[index];
    if(!leg){
      info.textContent=preview.done||preview.finish!=null?'Stop unreachable before route end or time limit.':'Calculating departure…';
      return;
    }
    if(preview.motion){
      const elapsed=leg.arrived==null?null:leg.arrived-leg.depart;
      info.textContent='Physics · Depart '+displayTime(leg.depart)+
        (elapsed==null?' · Calculating arrival…':' · Arrive '+displayTime(leg.arrived)+
          (elapsed>0?' · '+speedText(leg.distance/elapsed)+' planned distance / travel time':''));
      return;
    }
    const arrival=field.value===''?null:clamp(field.value);
    const timing=legTiming({arrival,seconds:stop.seconds},leg.depart,leg.distance,preview.cfg.speed);
    const {ticks,speed,late}=timing;
    duration.disabled=arrival!=null;
    if(duration!==document.activeElement)duration.value=arrival==null?stop.seconds:Math.max(0,ticks/60).toFixed(2);
    const result=arrival=== (stop.arrival??null)?leg.arrived:null;
    if(result!=null)field.placeholder=(result/60).toFixed(2);
    info.textContent='Depart '+displayTime(leg.depart)+' · '+displayTime(Math.max(0,ticks))+' travel · '+
      speedText(speed)+(result!=null?' · Arrive '+displayTime(result):'');
    const gameSpeed=speed/World.scale;
    warning.className=late||gameSpeed>13.5?'danger':'caution';
    warning.textContent=late?'No time left after the previous actions. Using auto speed.':
      gameSpeed>13.5?'Above the 13.5 units/tick reference.':
      gameSpeed>10?'Above the 10 units/tick reference.':'';
    if(arrival!=null&&arrival>preview.cfg.limit)warning.textContent+=' Target exceeds the simulation limit.';
  }
  function advance(){
    const until=performance.now()+6;
    while(!preview.done&&preview.finish==null&&preview.legs[index]?.arrived==null){
      preview.step();
      if(performance.now()>=until){previewFrame=requestAnimationFrame(advance);break;}
    }
    show();
  }
  field.oninput=show;
  field.onchange=()=>{
    if(field.value==='')delete stop.arrival;
    else stop.arrival=clamp(field.value);
    update();
  };
  show();previewFrame=requestAnimationFrame(advance);
}
function edit(){
  cancelAnimationFrame(previewFrame);
  const s=route[selected];
  let heldItem='D5K';
  const warnings=[];
  for(const [i,p] of route.entries())for(const a of p.actions){
    if(a.type==='equip'||a.type==='switch')heldItem=a.item;
    if(a.type==='kill'&&!sound[heldItem])warnings.push('Stop '+(i+1)+' · '+label(a.id)+' · '+heldItem+' equipped. Select a gun before firing.');
  }
  $('loadout').hidden=!warnings.length;
  $('loadout').textContent=warnings.join(' ');
  $('count').textContent=route.length+' waypoints';
  $('stops').innerHTML=compiled.map((p,i)=>'<button class="stop '+(i===selected?'on':'')+'" aria-pressed="'+(i===selected)+'" data-i="'+i+'"><b>'+(i+1)+'</b><span>'+
    names[tiles[p.t].deck]+' · '+(p.actions.map(a=>a.type==='kill'?label(a.id)+' ×'+defaultShots(a):
      a.type==='miss'?(a.mode==='approach'?'Moving':a.mode==='floor'?'Floor':'Miss')+' ×'+defaultShots(a):
      a.type==='strafe'?'Change strafe':a.type==='wait'?'Wait '+a.seconds+'s':['switch','equip'].includes(a.type)?a.item:a.type).join(', ')||'Move')+
    '</span><em>'+(sim.motion?Math.round(p.length/scale)+' units':(p.arrival!=null?'At '+p.arrival.toFixed(2):(p.seconds||p.length/sim.cfg.speed/60).toFixed(2))+'s')+'</em></button>').join('');
  $('edit').replaceChildren();
  if(!s)return;
  $('edit').innerHTML='<div class="row"><strong>Stop '+(selected+1)+'</strong><span class="flex"></span><button id="earlier" title="Move earlier">↑</button><button id="later" title="Move later">↓</button><button id="relocate">Move</button><button id="delete">Delete</button></div>'+
    '<em>X '+Math.round(s.x/scale)+' &nbsp; Z '+Math.round(s.z/scale)+' &nbsp; Tile '+tiles[s.t].id.toString(16).toUpperCase()+'</em>'+
    '<div class="row"><label>Arrive at · s <input id="arrival" min="0" max="600" step=".01" type="number" placeholder="Auto" value="'+(s.arrival??'')+'"></label>'+
    '<label>Travel · s <input id="duration" min="0" max="600" step=".01" type="number" value="'+s.seconds+'"></label></div>'+
    '<div id="legInfo"></div><div id="legWarning" role="status"></div>'+
    (sim.motion?'':'<em>Clear arrival to edit travel. Zero travel uses auto speed.</em>')+
    '<h3>Waypoint actions</h3><div id="actions"></div><div class="row"><button id="kill">+ Kill</button><button id="miss">+ Miss</button><button id="strafe" title="Set the opposite strafe for the next leg in physics">+ Change strafe</button><button id="cycle">+ Cycle gun</button><button id="wait">+ Wait</button><button id="equip">+ Watch</button><button id="quick">+ Quick pause</button><button id="bug">+ Bug throw</button><button id="defuse">+ Defuse</button></div>';
  $('duration').onchange=e=>{s.seconds=clamp(e.target.value);update();};
  previewTiming(s,selected);
  for(const [id,delta] of [['earlier',-1],['later',1]]){
    $(id).disabled=!route[selected+delta];
    $(id).onclick=()=>{
      route.splice(selected,1);selected+=delta;route.splice(selected,0,s);
      update();select(selected);
    };
  }
  $('relocate').onclick=()=>{moving=!moving;$('relocate').textContent=moving?'Cancel move':'Move';if(moving)notice('Choose a new floor position for this stop');};
  $('delete').onclick=()=>{route.splice(selected,1);selected=-1;update();};
  const targets=sim.people.filter(g=>g.ai!==1026).map(g=>({
    id:g.id,clear:!g.dead&&sim.firingLane(s,g),distance:dist(s,g)
  })).sort((a,b)=>b.clear-a.clear||a.distance-b.distance);
  $('kill').onclick=()=>{
    const target=targets.find(g=>!s.actions.some(a=>a.type==='kill'&&a.id===g.id))||targets[0];
    add({type:'kill',id:target.id,part:'head',shots:config().burst});
    $('actions').querySelectorAll('.victim')[s.actions.filter(a=>a.type==='kill').length-1].focus();
  };
  $('miss').onclick=()=>add({type:'miss'});
  $('strafe').onclick=()=>add({type:'strafe'});
  $('cycle').onclick=()=>add({type:'switch',item:'D5K'});
  $('wait').onclick=()=>add({type:'wait',seconds:1});
  $('equip').onclick=()=>add({type:'equip',item:'PP7',seconds:0});
  $('quick').onclick=()=>add({type:'quick'});
  $('bug').onclick=()=>add({type:'bug'});
  $('defuse').onclick=()=>add({type:'defuse',target:dist(s,gadgets.bridge)<dist(s,gadgets.engine)?'bridge':'engine'});
  let pauses=sim.cfg.previous+route.slice(0,selected).flatMap(r=>r.actions).filter(a=>['quick','equip'].includes(a.type)).length;
  s.actions.forEach((a,i)=>{
    const el=document.createElement('div');el.className='row action';
    el.innerHTML='<span>'+(a.type==='kill'?'Kill '+label(a.id):({strafe:'Change strafe',switch:'Cycle',equip:'Watch',miss:'',wait:'Wait',quick:'Quick pause · '+displayTime(quickTicks),bug:'Bug throw',defuse:'Defuse'})[a.type])+'</span>';
    if(a.type==='kill'){
      const target=document.createElement('select');
      target.className='victim';target.setAttribute('aria-label','Kill target');
      target.title='Clear shots from this stop at current guard positions appear first';
      for(const g of targets)target.add(new Option(label(g.id)+(g.clear?' · clear':''),g.id));
      target.value=a.id;target.onchange=()=>{a.id=+target.value;if(pairIds.includes(a.id))delete a.ignoreSight;delete a.fireWide;update();};
      if(a.fireWide&&!a.ignoreSight){
        const note=document.createElement('em');note.style.cssText='width:100%;order:1';
        note.textContent='Fires wide if the guard is out of sight.';el.append(note);
      }
      el.firstChild.textContent='Kill ';el.firstChild.append(target);
    }
    if(a.type==='miss'){
      const mode=document.createElement('select');
      mode.setAttribute('aria-label','Miss direction and timing');
      mode.add(new Option('Fire wide','wide'));mode.add(new Option('Floor here','floor'));
      mode.add(new Option('Floor on approach','approach'));
      mode.value=a.mode||'wide';mode.onchange=()=>{a.mode=mode.value;update();};el.append(mode);
      if(a.mode==='approach'){
        const note=document.createElement('em');note.style.cssText='width:100%;order:1';
        note.textContent=i===0||i===1&&s.actions[0].type==='switch'?
          (a.interval?'Moving burst · '+a.interval+' ticks between shots.':'Fires while moving toward this stop.'):'Move this first or just after an initial gun cycle to fire before arrival.';
        el.append(note);
      }
    }
    if(['kill','equip','defuse','switch'].includes(a.type)){
      const key=a.type==='kill'?'part':a.type==='defuse'?'target':'item';
      const sel=document.createElement('select');
      for(const v of (key==='part'?['head','chest']:key==='target'?['bridge','engine']:a.type==='switch'?Object.keys(sound):items))sel.add(new Option(v,v));
      sel.value=a[key];sel.onchange=()=>{a[key]=sel.value;update();};el.append(sel);
    }
    if(a.type==='kill'||a.type==='miss'){
      const field=document.createElement('label'),n=document.createElement('input');
      n.type='number';n.min=1;n.max=maxShots;n.step=1;n.value=defaultShots(a);
      n.onchange=()=>{a.shots=Math.min(maxShots,Math.max(1,Math.floor(+n.value)));update();};
      field.append('Shots ',n);el.append(field);
    }
    if(a.type==='kill'){
      const field=document.createElement('label'),toggle=document.createElement('input');
      toggle.type='checkbox';toggle.checked=!!sim.movingShot(a);toggle.disabled=!!a.ignoreSight&&!pairIds.includes(a.id);
      toggle.onchange=()=>{a.onSight=toggle.checked;update();};
      field.title='In physics, turn and steer once the guard is visible. Leave unchecked to aim only at the stop.';
      field.append(toggle,' Fire on approach');el.append(field);
      const ignore=document.createElement('label'),override=document.createElement('input');
      override.type='checkbox';override.checked=!!a.ignoreSight;override.className='ignoreSight';
      override.onchange=()=>{if(override.checked)a.ignoreSight=true;else delete a.ignoreSight;update();};
      ignore.title='Fire at the waypoint even if the target is obscured. Overrides Fire on approach for this kill.';
      ignore.append(override,' Ignore line of sight');if(!pairIds.includes(a.id))el.append(ignore);
    }
    if(a.type==='bug'){
      const field=document.createElement('label'),toggle=document.createElement('input');
      toggle.type='checkbox';toggle.checked=!!a.backpedal;
      toggle.onchange=()=>{a.backpedal=toggle.checked;update();};
      field.append(toggle,' Run backwards during flight');field.title='Realistic physics · keep the helicopter in view on the way back inside.';
      el.append(field);
    }
    if(a.type==='wait'){
      const n=document.createElement('input');n.type='number';n.min=0;n.step=.01;n.value=a.seconds;
      n.onchange=()=>{a.seconds=clamp(n.value);update();};el.append(n,'s');
    }
    if(a.type==='quick')pauses++;
    if(a.type==='equip'){
      const {enter,out,total}=watchTiming(a,pauses++);
      const box=document.createElement('div');box.style.cssText='width:100%;order:1;color:var(--sub)';
      box.innerHTML='<label>In + out <input type="number" min="0" max="600" step=".01" placeholder="Auto" value="'+
        (a.ticks==null?'':(a.ticks/60).toFixed(2))+'"> s</label> · '+displayTime(total)+' mission time'+
        '<br><em>Est. '+displayTime(enter)+' in · '+displayTime(out)+' out · Menu skipped</em>';
      const roundtrip=box.querySelector('input');
      roundtrip.onchange=()=>{if(roundtrip.value==='')delete a.ticks;else a.ticks=Math.round(60*clamp(roundtrip.value));update();};
      el.append(box);
    }
    const gap=document.createElement('span');gap.className='flex';el.append(gap);
    for(const symbol of ['↑','×']){
      const b=document.createElement('button');b.textContent=symbol;b.disabled=symbol==='↑'&&!i;
      b.onclick=()=>{s.actions.splice(i,1);if(symbol==='↑')s.actions.splice(i-1,0,a);update();};
      el.append(b);
    }
    $('actions').append(el);
  });
}
const items=[...Object.keys(sound),'Tracker','Defuser'];
const clamp=v=>Math.min(600,Math.max(0,+v||0));
function add(action){
  if(!route[selected])return notice('Choose a waypoint first');
  route[selected].actions.push(action);update();tab('editor');
  $('actions').lastChild.scrollIntoView({block:'nearest'});
}
function select(i){
  selected=i;moving=false;
  const point=route[i],level=tiles[point.t].deck;
  const view=views.find(v=>v.i===level),q=view&&project(point,view);
  if(!q||q.x<8||q.x>width-8||q.y<view.top+8||q.y>view.top+view.h-8){
    $('follow').checked=false;
    setDeck(deck<0?-1:level);
  }
  edit();tab('editor');
  document.querySelector('.stop.on')?.scrollIntoView({block:'nearest'});
}
$('stops').onclick=e=>{
  const b=e.target.closest('.stop');
  if(!b)return;
  const i=+b.dataset.i;
  if(i===selected){
    selected=-1;moving=false;
    edit();draw();
  }else select(i);
  $('stops').children[i]?.focus({preventScroll:true});
};
function setDeck(d,keepView=false){
  deck=d;
  if(!keepView){zoom=1;pan={x:0,y:0};}
  Array.from($('decks').children).forEach((el,i)=>el.classList.toggle('on',i===deck+1));
}
function fit(d=deck){
  setDeck($('follow').checked?tiles[sim.bond.t].deck:d);
  draw();
}
$('follow').onchange=()=>fit(-1);
for(const [i,name] of ['All decks',...names].entries()){
  const b=document.createElement('button');b.textContent=name;
  b.onclick=()=>{$('follow').checked=false;fit(i-1);};
  $('decks').append(b);
}
function line(a,b,color,w=1){
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=w;ctx.stroke();
}
function dot(p,r,color,edge='#0b131c'){
  ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  ctx.lineWidth=1.5;ctx.strokeStyle=edge;ctx.stroke();
}
const firingColours=['#ef3934','#ff8b24','#ffe343'];
function bondMarker(p,projectedRadius){
  // Only the on-screen dot has a minimum size. Physics uses the 30-unit radius.
  const radius=Math.max(5.5,projectedRadius);
  const watch=sim.tick<sim.watchEnd;
  const firing=!watch&&sim.firingUntil>sim.tick;
  const disc=(r,fill)=>{
    ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);ctx.fillStyle=fill;ctx.fill();
  };
  ctx.save();
  const outline=light?1.75:1.1;
  if(sim.motion?.yaw!=null){
    // Top-down projection has screen right along -Z and down along +X.
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.PI-sim.motion.yaw);
    ctx.beginPath();ctx.moveTo(radius+8,0);ctx.lineTo(radius-1,-4);ctx.lineTo(radius-1,4);ctx.closePath();
    ctx.fillStyle=bondColor;ctx.fill();ctx.lineWidth=outline;ctx.strokeStyle='#070d13';ctx.stroke();ctx.restore();
  }
  disc(radius,'#070d13');
  disc(radius-outline,bondColor);
  if(watch||firing){
    const phase=Math.floor((sim.tick-sim.firingStart)/3)%firingColours.length;
    disc(radius-outline-1.1,watch?'#99a3ac':firingColours[phase]);
  }
  ctx.restore();
}
function title(p,word,color,size=11){
  ctx.font='bold '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=color;ctx.fillText(word,p.x,p.y);
}
function trafficTag(p,word,color,darkBackground){
  if(light||darkBackground){
    ctx.fillStyle=light?'rgba(255,255,255,0.5)':darkBackground;
    ctx.fillRect(p.x-36,p.y-8,72,16);
  }
  title(p,word,color,10);
}
function project(p,v){
  return {x:v.cx-(p.z-v.z)*v.s,y:v.cy+(p.x-v.x)*v.s};
}
// Keep the opening legible when a waypoint covers the doorway on the overview.
function doorDetail(door){
  const d=door.d,progress=door.position/door.max;
  const v={cx:width-88,cy:height-77,x:d.x,z:d.z,s:57/door.width};
  const at=p=>project(p,v),a=at(d.a),b=at(d.b);
  ctx.save();
  ctx.beginPath();ctx.rect(width-168,height-166,160,158);ctx.clip();
  ctx.fillStyle=light?'#fffffff5':'#101f2df5';ctx.fill();
  ctx.strokeStyle='#42566a';ctx.lineWidth=2;ctx.stroke();
  const wall=(p,q)=>line(p,{x:2*p.x-q.x,y:2*p.y-q.y},light?'#566d7d':'#93acbd',5);
  wall(a,b);wall(b,a);line(a,b,'#41596c',2);
  const end=door.vertical?World.mix(a,b,1-progress):at(door.leaf().b);
  line(a,end,doorColor,4);dot(a,3,doorColor,doorColor);
  const bond=at(sim.bond);
  bondMarker(bond,sim.bond.radius*v.s);
  ctx.fillStyle=light?'#ffffff':'#101f2d';ctx.fillRect(width-166,height-165,156,20);
  title({x:v.cx,y:height-154},'Door '+(d.i+1)+' · '+Math.round(progress*100)+'% open',doorColor);
  ctx.restore();
}
const deckBounds=names.map((_,i)=>{
  const points=tiles.filter(t=>!t.flat&&t.deck===i).flatMap(t=>t.v);
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z);
  return {left:Math.max(...zs),right:Math.min(...zs),top:Math.min(...xs),bottom:Math.max(...xs)};
});
function constrainView(v){
  const b=deckBounds[v.i],w=width/2,h=v.h/2;
  // Keep a small gutter when reaching an edge. A dimension that already
  // fits cannot be dragged, even if the other dimension still overflows.
  const range=(lo,hi,size)=>zoom<=1||hi-lo<=2*size?[0,0]:
    [Math.min(0,size-12-hi),Math.max(0,12-size-lo)];
  const [x0,x1]=range((v.z-b.left)*v.s,(v.z-b.right)*v.s,w);
  const [y0,y1]=range((b.top-v.x)*v.s,(b.bottom-v.x)*v.s,h);
  v.limits={x0,x1,y0,y1};
  v.cx=w+Math.max(x0,Math.min(x1,pan.x));
  v.cy=v.top+h+Math.max(y0,Math.min(y1,pan.y));
}
function draw(){
  if(!width||!sim)return;
  const current=tiles[sim.bond.t].deck;
  const follow=$('follow').checked;
  if(follow&&deck!==current)setDeck(current,true);
  hits=[];views=[];
  const all=deck<0,ratio=canvas.width/width;
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=light?'#f5f9fa':'#0b141e';ctx.fillRect(0,0,width,height);

  const h=all?height/4:height;
  for(let i=0;i<4;i++){
    if(!all&&i!==deck)continue;
    const floor=tiles.filter(t=>!t.flat&&t.deck===i);
    const top=all?i*h:0;
    const [z,span]=[[-1260,2520],[-740,4760],[-1660,4140],[-1020,2770]][i];
    const v={i,top,h,x:i===3?-120:0,z,cx:width/2+pan.x,cy:top+h/2+pan.y,
      s:zoom*Math.min((width-76)/span,(h-16)/(i===3?740:830))};
    if(follow){
      v.x=sim.bond.x;v.z=sim.bond.z;
      v.s=zoom*Math.max(.38,Math.min(.62,width/1060,h/820));
    }
    constrainView(v);views.push(v);
    const at=p=>project(p,v),on=p=>tiles[p.t].deck===i;
    ctx.save();ctx.beginPath();ctx.rect(0,top,width,h);ctx.clip();
    line({x:0,y:top},{x:width,y:top},light?'#cad9df':'#273746');
    for(const t of floor){
      ctx.beginPath();
      for(const p of t.v){const q=at(p);ctx.lineTo(q.x,q.y);}
      ctx.closePath();ctx.fillStyle=(light?['#dbe7ed','#d3e2e9','#e0ebef']:['#263d50','#23394a','#2c4355'])[t.room%3];ctx.fill();
      ctx.strokeStyle=$('tiles').checked?'#526477':ctx.fillStyle;ctx.lineWidth=.8;ctx.stroke();
    }
    for(const t of floor)for(const e of t.edges){
      if(e.to==null)line(at(e.a),at(e.b),light?'#566d7d':'#93acbd',1.1);

    }
    for(const o of World.objects.filter(on)){
      ctx.beginPath();
      for(const p of o.corners){const q=at(p);ctx.lineTo(q.x,q.y);}
      ctx.closePath();ctx.fillStyle=light?'#51637829':'#09142166';ctx.fill();
      ctx.strokeStyle=light?'#51637888':'#bdd7e488';ctx.lineWidth=1;
      if(o.proxy)ctx.setLineDash([4,3]);
      ctx.stroke();ctx.setLineDash([]);
    }
    for(const door of sim.doors){
      const d=door.d;if(!on(d))continue;
      const a=at(d.a),b=at(d.b),moving=door.target!==door.position;
      if(door.position)line(a,b,'#547485',2);
      const end=door.vertical?World.mix(d.a,d.b,1-door.position/door.max):door.leaf().b;
      line(a,at(end),doorColor,moving?4:3);
      if(!door.vertical&&(moving||v.s>.65))dot(a,2.6,doorColor,doorColor);
    }
    for(const id of exits){
      const p=pads[id];if(!on(p))continue;
      const q=at(p);dot(q,6,light?'#faf6ff':'#241a3b',exitColor);dot(q,2,exitColor,exitColor);
      hits.push({...q,exit:id,desc:'Exit '+id.toString(16).toUpperCase()});
    }
    ctx.save();
    ctx.strokeStyle=light?'#506575':'#d5dbe1';ctx.lineCap='round';ctx.setLineDash([.1,6]);
    for(const [j,s] of compiled.entries()){
      // Keep the dot spacing continuous across tile boundaries.
      ctx.beginPath();ctx.lineWidth=j===selected?3:2.1;
      let prev;
      for(const seg of s.lines){
        if(seg.deck!==i){prev=null;continue;}
        const a=at(seg.a),b=at(seg.b);
        if(!prev||Math.hypot(a.x-prev.x,a.y-prev.y)>.01)ctx.moveTo(a.x,a.y);
        ctx.lineTo(b.x,b.y);prev=b;
      }
      ctx.stroke();
    }
    ctx.restore();
    if(sim.motion?.trail&&$('trail').checked){
      ctx.save();ctx.beginPath();ctx.lineWidth=2.25;ctx.lineJoin='round';
      ctx.strokeStyle=light?'#007967':'#54e9cd';
      let connected=false;
      for(const point of sim.motion.trail){
        if(!on(point)){connected=false;continue;}
        const q=at(point);
        if(connected)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);
        connected=true;
      }
      ctx.stroke();ctx.restore();
    }
    // Draw route markers below every character, including at shared positions.
    route.forEach((p,j)=>{
      if(!on(p))return;
      const q=at(p);
      dot(q,4,waypointColor+'55',waypointColor);
      const actions=p.actions.filter(a=>a.type==='bug'||a.type==='defuse')
        .map(a=>a.type==='bug'?'Bug throw':'Defuse '+a.target);
      hits.push({...q,stop:j,desc:['Waypoint '+(j+1),...actions].join(' · ')});
    });
    const s=route[selected];
    if($('vision').checked&&s&&on(s)){
      for(const g of sim.people.filter(on))if(!g.dead&&g.ai!==1026&&sim.firingLane(s,g))line(at(s),at(g),'#ffbc7870');
    }
    const occupied=[],ids=[];
    if(on(sim.bond))occupied.push(at(sim.bond));
    for(const [key,p] of Object.entries(gadgets)){
      if(!on(p))continue;
      const q=at(p),color=sim.gadgets[key]!=null?mint:light?'#7852a0':'#d6afff';
      if(key==='heli'){
        ctx.save();ctx.translate(q.x,q.y);ctx.rotate(Math.atan2(p.dx,-p.dz));
        const size=Math.max(10,70*v.s);
        ctx.scale(size,size);ctx.fillStyle=color;ctx.strokeStyle=color;
        ctx.lineWidth=.09;ctx.beginPath();ctx.moveTo(-1.4,-.3);ctx.lineTo(-1.4,.3);
        ctx.moveTo(-1.4,0);ctx.lineTo(0,0);ctx.stroke();
        ctx.beginPath();ctx.ellipse(0,0,.78,.3,0,0,2*Math.PI);ctx.fill();
        ctx.beginPath();ctx.arc(0,0,.94,0,2*Math.PI);ctx.lineWidth=.04;ctx.stroke();
        ctx.strokeStyle='#8b6ba7';ctx.beginPath();ctx.moveTo(-.3,-.88);ctx.lineTo(.3,.88);ctx.stroke();ctx.restore();
        title({x:q.x,y:q.y-size-9},sim.tracker?'IN FLIGHT':sim.gadgets.heli!=null?'BUG LANDED':sim.bugMiss!=null?'BUG MISSED':'HELI',color,10);
      }else{
        occupied.push(q,{x:q.x+16,y:q.y});
        ctx.fillStyle=color;ctx.fillRect(q.x-5,q.y-5,10,10);
        title({x:q.x+16,y:q.y},key==='bridge'?'B1':'B2',color,10);
      }
    }
    for(const l of sim.lines)if(on(l.a))line(at(l.a),at(l.b),l.kind==='gadget'?light?'#7852a0':'#d6afff':'#ff7a66a0',1.4);
    for(const g of sim.people.filter(on)){
      if(g.state==='removed'||g.state==='escaped')continue;
      ctx.save();
      if(g.state==='fading')ctx.globalAlpha=Math.min(1,(g.remove-sim.tick)/fadeTicks);
      const q=at(g),host=g.ai===1026,taker=pairIds.includes(g.id);
      occupied.push(q);
      if($('vision').checked&&s&&!on(s)&&!host&&!g.dead&&sim.firingLane(s,g))
        dot(q,10,'#ffbc7820','#ffbc78');
      const color=g.dead?'#738294':host?gold:red;
      if($('traffic').checked&&!g.dead){
        const bump=host&&sim.tick-g.bump<40;
        if(g.magic&&g.path.length){
          const end=at(g.path[0]);
          ctx.setLineDash([3,4]);line(q,end,color,1);ctx.setLineDash([]);
          dot(end,3,light?'#f5f9fa':'#0b141e',color);
          if(g.path[0]===g.segment){
            const progress=Math.min(1,g.traveled/(dist(g,g.segment)||1));
            ctx.beginPath();ctx.arc(q.x,q.y,9,-Math.PI/2,progress*2*Math.PI-Math.PI/2);
            ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
          }
        }
        ctx.beginPath();ctx.arc(q.x,q.y,bump?Math.max(10,g.radius*v.s):g.radius*v.s,0,2*Math.PI);
        ctx.strokeStyle=bump?gold:color+'99';ctx.lineWidth=bump?2:1;ctx.stroke();
      }
      const r=host||taker?6:4;
      if(host)dot(q,r,g.dead?color:hostageFill);
      else{
        ctx.save();ctx.translate(q.x,q.y);
        if(!taker)ctx.rotate(Math.atan2(g.dx,-g.dz));
        ctx.beginPath();ctx.moveTo(taker?r:r+2,0);ctx.lineTo(taker?0:-r,r);
        if(taker)ctx.lineTo(-r,0);ctx.lineTo(taker?0:-r,-r);ctx.closePath();
        ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#08121e';ctx.lineWidth=1;ctx.stroke();ctx.restore();
      }
      if(host||taker||v.s>.7)ids.push({q,host,taker,id:g.id,color,alpha:ctx.globalAlpha});
      ctx.restore();
      hits.push({...q,g,desc:label(g.id)+(g.firstHit===0?' · wounded in intro':'')+' · '+g.state+(g.magic?' · magic':'')+' · ID '+g.id+
        (g.ai===5?' · deaf':'')+(g.alertCause?' · '+g.alertCause+' '+displayTime(g.alertTick):'')+
        (g.pad?' · '+g.pad.toString(16).toUpperCase():'')});
    }
    // Place the persistent IDs first, clear of nearby markers and each other.
    const placed=[];
    ids.sort((a,b)=>Number(b.taker||b.host)-Number(a.taker||a.host));
    for(const {q,host,taker,id,color,alpha} of ids){
      if(q.x<0||q.x>width||q.y<top||q.y>top+h)continue;
      const dy=host?-13:13;
      const offsets=[[0,dy],[0,-dy],[18,0],[-18,0],[15,dy],[-15,dy],[15,-dy],[-15,-dy]];
      const pos=offsets.map(([x,y])=>({x:q.x+x,y:q.y+y})).find(p=>
        p.x>=10&&p.x<=width-10&&p.y>=top+6&&p.y<=top+h-6&&
        !occupied.some(m=>Math.abs(m.x-p.x)<16&&Math.abs(m.y-p.y)<12)&&
        !placed.some(t=>Math.abs(t.x-p.x)<21&&Math.abs(t.y-p.y)<12));
      if(!pos&&!host&&!taker)continue;
      const t=pos||{x:q.x,y:q.y+dy};
      placed.push(t);
      ctx.save();ctx.globalAlpha=alpha;title(t,label(id),color,10);ctx.restore();
    }
    // Separate simultaneous alerts, especially guards sharing a narrow corridor.
    const labels=[];
    const placeTag=(x,y)=>{
      for(const step of [0,-1,1,-2,2,-3,3]){
        const tag={x,y:y+step*17};
        if(tag.y<top+8||tag.y>top+h-8)continue;
        if(labels.some(t=>Math.abs(t.x-x)<74&&Math.abs(t.y-tag.y)<17))continue;
        if(placed.some(t=>Math.abs(t.x-x)<46&&Math.abs(t.y-tag.y)<14))continue;
        if(on(sim.bond)){
          const b=at(sim.bond);
          if(Math.abs(b.x-x)<42&&Math.abs(b.y-tag.y)<17)continue;
        }
        labels.push(tag);return tag;
      }
    };
    if($('traffic').checked)for(const g of sim.people){
      if(g.dead||!on(g)||!g.alertCause||sim.tick-g.alertTick>=45)continue;
      const q=at(g);
      if(q.x<0||q.x>width||q.y<top||q.y>top+h)continue;
      const color=red;
      ctx.beginPath();ctx.arc(q.x,q.y,10,0,2*Math.PI);
      ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();
      const side=q.x<85?1:q.x>width-85?-1:q.x<width/2?-1:1;
      const tag=placeTag(q.x+side*53,q.y);
      if(!tag)continue;
      line({x:q.x+side*10,y:q.y},light?{x:tag.x-side*36,y:tag.y}:tag,color);
      trafficTag(tag,label(g.id)+' '+g.alertCause,color,'#12202bed');
    }
    const showSelection=!$('editor').hidden&&s&&on(s);
    if((playing||sim.tick>0)&&route[sim.index]&&on(route[sim.index])&&!(showSelection&&sim.index===selected)){
      const q=at(route[sim.index]);
      title({x:q.x+(q.x>width-22?-11:11),y:q.y+(q.y<v.top+14?9:-9)},String(sim.index+1),mint,10);
    }
    if(on(sim.bond)){
      const q=at(sim.bond);
      bondMarker(q,sim.bond.radius*v.s);
    }
    if($('traffic').checked)for(const hit of sim.landings){
      if(!on(hit.goal))continue;
      const q=at(hit.goal);
      if(q.x<0||q.x>width||q.y<top||q.y>top+h)continue;
      dot(q,12,light?'rgba(255,244,222,0.5)':'#57321288',gold);title(q,'×',gold,16);
      const tag=placeTag(Math.max(38,Math.min(width-38,q.x)),q.y-19);
      if(tag)trafficTag(tag,label(hit.id)+' blocked',gold);
    }
    if(showSelection){
      // Offset the number so characters at the stop and Bond's facing stay visible.
      const q=at(s),text=String(selected+1),r=text.length>2?13:10;
      const badge={x:q.x+(q.x>width-r-19?-17:17),y:q.y+(q.y<top+r+16?14:-14)};
      const ink=light?'#fff':'#0b141e';
      line(q,badge,mint,1.5);
      dot(q,6,'transparent',mint);
      dot(badge,r,mint,ink);
      title(badge,text,ink,11);
    }
    ctx.restore();
    title({x:40,y:top+15},names[i].toUpperCase(),light?'#435f73':'#a1b7cc',10);
  }
  if(views.length){
    pan.x=Math.min(Math.max(...views.map(v=>v.limits.x1)),Math.max(pan.x,Math.min(...views.map(v=>v.limits.x0))));
    pan.y=Math.min(Math.max(...views.map(v=>v.limits.y1)),Math.max(pan.y,Math.min(...views.map(v=>v.limits.y0))));
  }
  const active=sim.bond.waiting||sim.doors.find(door=>door.target>door.position&&
    Math.abs(floorY(door.d)-floorY(sim.bond))<85&&dist(door.d,sim.bond)<100);
  if(active&&width>510)doorDetail(active);
  if(drag?.moved&&drag.stop!=null){
    const q=drag.preview;
    dot(q,10,q.p&&World.walkable(q.p,q.p,bondRadius)?waypointColor:red);
  }
}
function position(e,hover=false){
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  const v=views.find(v=>y>=v.top&&y<v.top+v.h);
  if(!v)return {};
  const p={x:v.x+(y-v.cy)/v.s,z:v.z-(x-v.cx)/v.s};
  const tile=tiles.find(t=>t.deck===v.i&&contains(t,p));
  const hit=hits.filter(h=>(hover||h.exit==null)&&Math.hypot(h.x-x,h.y-y)<(h.g?9:8)).sort((a,b)=>
    Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y)||Number(!!b.g)-Number(!!a.g))[0];
  return {x,y,v,hit,p:tile?{...p,t:tile.t}:null};
}
let drag;
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  const stop=moving||e.shiftKey?undefined:position(e).hit?.stop;
  drag={x:e.clientX,y:e.clientY,stop,pan:{...pan}};
  $('tooltip').hidden=true;
};
canvas.onpointermove=e=>{
  if(drag){
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)>4||drag.moved){
      drag.moved=true;
      if(drag.stop!=null){
        run(false);drag.preview=position(e);
        if(!drag.preview.v)drag.preview={x:-20,y:-20};
      }else if(zoom>1)pan={x:drag.pan.x+dx,y:drag.pan.y+dy};
      else return;
      draw();
    }
    return;
  }
  const {x,y,hit,p,v}=position(e,true),tip=$('tooltip');
  const object=!hit&&p&&World.obstruction(p,p);
  const door=!hit&&!object&&v&&sim.doors.find(door=>{
    if(tiles[door.d.t].deck!==v.i)return false;
    const leaf=door.leaf(),a=project(leaf.a,v),b=project(leaf.b,v);
    const dx=b.x-a.x,dy=b.y-a.y;
    const u=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
    return Math.hypot(x-a.x-u*dx,y-a.y-u*dy)<4;
  });
  tip.hidden=!hit&&!object&&!door;
  if(hit||object||door){
    tip.style.left=Math.min(x+12,width-210)+'px';tip.style.top=Math.max(0,y-36)+'px';
    tip.textContent=hit?hit.desc:door?'Door '+(door.d.i+1)+' · prop '+door.d.index+' · pad '+door.d.pad:
      object.model.replaceAll('_',' ')+' · prop '+object.index+(object.proxy?' · estimated':'');
  }
  $('coords').textContent=p?'X '+Math.round(p.x/scale)+' · Z '+Math.round(p.z/scale)+' · Room '+tiles[p.t].room:'Scroll to zoom · Zoom in to pan';
};
canvas.onpointerleave=()=>$('tooltip').hidden=true;
canvas.onpointercancel=()=>{drag=null;draw();};
canvas.onpointerup=e=>{
  const was=drag;drag=null;
  if(!was||was.moved&&was.stop==null)return;
  if(was.moved)draw();
  const {hit,p,v}=position(e);
  if(p)rememberScale(v.s);
  if(!was.moved&&!moving&&hit&&!e.shiftKey){
    if(hit.stop!=null)return select(hit.stop);
    if(hit.g.ai===1026)return notice('Hostage · Shift-click to place a stop underneath');
    return add({type:'kill',id:hit.g.id,part:'head',shots:config().burst});
  }
  if(!p)return notice('Choose a walkable tile. Scroll to zoom in.');
  const prior=structuredClone(route),old=selected;
  if(was.moved){selected=was.stop;Object.assign(route[selected],p);}
  else if(moving)Object.assign(route[selected],p);
  else selected=route.push({...p,seconds:0,actions:[]})-1;
  try{update();select(selected);}catch(err){route=prior;selected=old;update();notice(err.message);}
};
canvas.onwheel=e=>{
  e.preventDefault();const {x,y,v}=position(e);if(!v)return;
  const next=Math.min(12,Math.max(1,zoom*Math.exp(-e.deltaY*.0016)));
  pan.x+=(x-v.cx)*(1-next/zoom);pan.y+=(y-v.cy)*(1-next/zoom);
  zoom=next;if(zoom===1)pan={x:0,y:0};draw();
};
new ResizeObserver(()=>{
  width=canvas.clientWidth;height=canvas.clientHeight;
  canvas.width=Math.round(width*devicePixelRatio);canvas.height=Math.round(height*devicePixelRatio);draw();
}).observe(canvas);
