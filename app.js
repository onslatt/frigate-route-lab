'use strict';
const $=id=>document.getElementById(id);
const canvas=$('map'),ctx=canvas.getContext('2d');
const {tiles,pads,doors,exits,dist,contains}=World;
const names=['Upper','Main','Lower','Hold'];
const mint='#62e8bf',gold='#ffcc70',red='#ff786f',blue='#71bdff';
const picker=$('bondColor');
try{
  const saved=localStorage.getItem('frigate.bondColor.v3');
  if(saved!=='#c1ff00'&&/^#[0-9a-f]{6}$/i.test(saved))picker.value=saved;
}catch{} // Local files may have storage disabled.
let bondColor=picker.value;
picker.parentElement.style.color=bondColor;
picker.oninput=()=>{
  bondColor=picker.value;
  picker.parentElement.style.color=bondColor;
  draw();
  try{localStorage.setItem('frigate.bondColor.v3',bondColor);}catch{}
};
const waypointColor='#baf7e3';
let route=recordRoute(),selected=0,compiled,sim,playing=false,moving=false,deck=-1,zoom=1,pan={x:0,y:0};
let rows=[],snapshot,worker,replayBest,cancelled=false,busy=false;
let width,height,views=[],hits=[],noticeTimer;
function notice(msg){
  $('notice').textContent=msg;clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>$('notice').textContent='',3800);
}
function config(){
  return {difficulty:$('difficulty').value,intro:$('intro').checked,...Object.fromEntries(['speed','jitter','seed','limit','previous','burst'].map(k=>{
    const el=$(k);
    let v=Math.min(+el.max,Math.max(+el.min,Number(el.value)));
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
  status();
}
function run(on){
  playing=on;
  $('play').textContent=on?'Ⅱ Pause':'▶ Play';
}
function reset(){
  run(false);
  sim=new Simulation(compiled,config());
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
  $('time').textContent=displayTime(sim.tick);
  const door=sim.bond.waiting;
  $('live').classList.toggle('waiting',!!door);
  $('live').textContent=(door?'Waiting · door '+(door.d.i+1):sim.finish!=null?'Route '+displayTime(sim.finish):sim.item)+
    ' · '+sim.shots+' shots · '+sim.kills+' kills · '+sim.heard+' sound alerts · Noise '+sim.noise.toFixed(2);
  $('seek').value=sim.tick/60;
  const state=sim.done?'Ended':sim.pause>0?'Menu':sim.tick<sim.watchEnd?'Watch':sim.bond.state;
  $('tracker').innerHTML=sim.hostages.map(h=>{
    const k=label(h.id),best=replayBest?.[k];
    const time=h.escape!=null?displayTime(h.escape):h.state+(h.magic&&h.state==='running'?' *':'');
    const gap=h.escape!=null&&best!=null?'<small title="Extra travel time since release compared with the best in this batch">+'+
      displayTime(h.escape-h.release-Math.round(best*60))+' vs best</small>':'';
    return '<div><b class="host">'+k+'</b><span>'+time+'</span>'+gap+'</div>';
  }).join('')+
    '<div><b class="player">'+sim.escaped+' / '+sim.required+'</b><span>'+(sim.objective?displayTime(sim.objective):state)+'</span></div>';
  if(!$('logs').hidden){
    $('status').textContent=sim.item+' · '+displayTime(sim.doorWait)+' waiting for doors · '+sim.contests+' blocked landings · '+sim.detours+' detours · '+sim.hits+' guard shots · '+sim.rng.draws+' draws';
    $('events').innerHTML=sim.events.slice(-200).reverse().map(e=>'<div><time>'+e.time.toFixed(2)+'</time>'+e.message+'</div>').join('');
  }
}
function edit(){
  const s=route[selected];
  $('count').textContent=route.length+' waypoints';
  $('stops').innerHTML=compiled.map((p,i)=>'<button class="stop '+(i===selected?'on':'')+'" data-i="'+i+'"><b>'+(i+1)+'</b><span>'+
    names[tiles[p.t].deck]+' · '+(p.actions.map(a=>a.type==='kill'?label(a.id)+' ×'+defaultShots(a):
      a.type==='miss'?(a.mode==='approach'?'Moving':a.mode==='floor'?'Floor':'Miss')+' ×'+defaultShots(a):
      ['switch','equip'].includes(a.type)?a.item:a.type).join(', ')||'Move')+
    '</span><em>'+(p.seconds||p.length/sim.cfg.speed/60).toFixed(2)+'s</em></button>').join('');
  $('edit').replaceChildren();
  if(!s)return;
  $('edit').innerHTML='<div class="row"><strong>Stop '+(selected+1)+'</strong><span class="flex"></span><button id="earlier" title="Move earlier">↑</button><button id="later" title="Move later">↓</button><button id="relocate">Move</button><button id="delete">Delete</button></div>'+
    '<em>X '+Math.round(s.x)+' &nbsp; Z '+Math.round(s.z)+' &nbsp; Tile '+tiles[s.t].id.toString(16).toUpperCase()+'</em>'+
    '<div class="row"><label>Travel seconds <input id="duration" min="0" max="600" step=".01" type="number" value="'+s.seconds+'"></label><em>0 = auto</em></div>'+
    '<h3>Waypoint actions</h3><div id="actions"></div><div class="row"><button id="kill">+ Kill</button><button id="miss">+ Miss</button><button id="cycle">+ Cycle gun</button><button id="wait">+ Wait</button><button id="equip">+ Watch</button><button id="quick">+ Quick pause</button><button id="bug">+ Bug throw</button><button id="defuse">+ Defuse</button></div>'+
    '<p>Cycle guns directly. Use Watch for the Tracker or Defuser. Each shot makes noise. The last shot of a kill burst is lethal.</p>';
  $('duration').onchange=e=>{s.seconds=clamp(e.target.value);update();};
  for(const [id,delta] of [['earlier',-1],['later',1]]){
    $(id).disabled=!route[selected+delta];
    $(id).onclick=()=>{
      route.splice(selected,1);selected+=delta;route.splice(selected,0,s);
      update();select(selected);
    };
  }
  $('relocate').onclick=()=>{moving=!moving;$('relocate').textContent=moving?'Cancel move':'Move';if(moving)notice('Choose a new floor position for this stop');};
  $('delete').onclick=()=>{route.splice(selected,1);selected=Math.min(selected,route.length-1);update();};
  const targets=sim.people.filter(g=>g.ai!==1026).map(g=>({
    id:g.id,clear:!g.dead&&sim.visible(s,g),distance:dist(s,g)
  })).sort((a,b)=>b.clear-a.clear||a.distance-b.distance);
  $('kill').onclick=()=>{
    const target=targets.find(g=>!s.actions.some(a=>a.type==='kill'&&a.id===g.id))||targets[0];
    add({type:'kill',id:target.id,part:'head',shots:config().burst});
    $('actions').querySelectorAll('.victim')[s.actions.filter(a=>a.type==='kill').length-1].focus();
  };
  $('miss').onclick=()=>add({type:'miss'});
  $('cycle').onclick=()=>add({type:'switch',item:'D5K'});
  $('wait').onclick=()=>add({type:'wait',seconds:1});
  $('equip').onclick=()=>add({type:'equip',item:'PP7',seconds:0});
  $('quick').onclick=()=>add({type:'quick'});
  $('bug').onclick=()=>add({type:'bug'});
  $('defuse').onclick=()=>add({type:'defuse',target:dist(s,gadgets.bridge)<dist(s,gadgets.engine)?'bridge':'engine'});
  let pauses=sim.cfg.previous+route.slice(0,selected).flatMap(r=>r.actions).filter(a=>['quick','equip'].includes(a.type)).length;
  s.actions.forEach((a,i)=>{
    const el=document.createElement('div');el.className='row action';
    el.innerHTML='<span>'+(a.type==='kill'?'Kill '+label(a.id):({switch:'Cycle',equip:'Watch',miss:'',wait:'Wait',quick:'Quick pause · 34 ticks',bug:'Bug throw',defuse:'Defuse'})[a.type])+'</span>';
    if(a.type==='kill'){
      const target=document.createElement('select');
      target.className='victim';target.setAttribute('aria-label','Kill target');
      target.title='Clear shots from this stop at current guard positions appear first';
      for(const g of targets)target.add(new Option(label(g.id)+(g.clear?' · clear':''),g.id));
      target.value=a.id;target.onchange=()=>{a.id=+target.value;update();};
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
          'Fires while moving toward this stop.':'Move this first or just after an initial gun cycle to fire before arrival.';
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
      toggle.type='checkbox';toggle.checked=!!a.onSight;
      toggle.onchange=()=>{a.onSight=toggle.checked;update();};
      field.title='Start the burst on the way to this stop when the target becomes visible. Put this action first.';
      field.append(toggle,' Fire on approach');el.append(field);
    }
    if(a.type==='wait'){
      const n=document.createElement('input');n.type='number';n.min=0;n.step=.1;n.value=a.seconds;
      n.onchange=()=>{a.seconds=clamp(n.value);update();};el.append(n,'s');
    }
    if(a.type==='quick')pauses++;
    if(a.type==='equip'){
      const ticks=transition(a,pauses++);
      const box=document.createElement('div');box.style.cssText='width:100%;order:1;color:#b3c5d3';
      box.innerHTML='In + out <input type="number" min="0" max="600" step=".01" placeholder="Auto" value="'+
        (a.ticks==null?'':(a.ticks/60).toFixed(2))+'"> s · Menu <input type="number" min="0" max="600" step=".01" value="'+a.seconds+'"> s'+
        '<br><em>'+(a.ticks==null?'Auto':'Custom')+' · '+(Math.ceil(ticks/dt)*dt/60).toFixed(2)+'s mission time + frozen menu</em>';
      const [roundtrip,menu]=box.querySelectorAll('input');
      roundtrip.onchange=()=>{if(roundtrip.value==='')delete a.ticks;else a.ticks=Math.round(60*clamp(roundtrip.value));update();};
      menu.onchange=()=>{a.seconds=clamp(menu.value);update();};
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
  selected=i;moving=false;edit();draw();tab('editor');
  document.querySelector('.stop.on')?.scrollIntoView({block:'nearest'});
}
$('stops').onclick=e=>{const b=e.target.closest('button');if(b)select(+b.dataset.i);};
function setDeck(d){
  deck=d;zoom=1;pan={x:0,y:0};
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
function bondMarker(p,radius){
  ctx.save();
  ctx.shadowColor=bondColor;ctx.shadowBlur=5;
  dot(p,Math.max(11,radius),bondColor+'25',bondColor);
  ctx.shadowBlur=0;
  dot(p,9,'#06111a');
  const watch=sim.pause>0||sim.tick<sim.watchEnd;
  const firing=!watch&&sim.lines.some(l=>l.kind==='bond'&&l.until>sim.tick);
  if(firing){
    ctx.shadowColor='#ff4020';ctx.shadowBlur=16;
    dot(p,9,'#ff8020','#ff5020');
    ctx.shadowColor='#ffb000';ctx.shadowBlur=8;
  }
  dot(p,7,watch?'#929ba5':firing?'#fff774':bondColor,firing?'#ff9a15':'#0b131c');
  ctx.restore();
}
function title(p,word,color,size=11){
  ctx.font='bold '+size+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle=color;ctx.fillText(word,p.x,p.y);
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
  ctx.fillStyle='#101f2df5';ctx.fill();
  ctx.strokeStyle='#42566a';ctx.lineWidth=2;ctx.stroke();
  const wall=(p,q)=>line(p,{x:2*p.x-q.x,y:2*p.y-q.y},'#93acbd',5);
  wall(a,b);wall(b,a);line(a,b,'#41596c',2);
  const end=door.vertical?World.mix(a,b,1-progress):at(door.leaf().b);
  line(a,end,gold,4);dot(a,3,gold);
  const bond=at(sim.bond);
  bondMarker(bond,sim.bond.radius*v.s);
  ctx.fillStyle='#101f2d';ctx.fillRect(width-166,height-165,156,20);
  title({x:v.cx,y:height-154},'Door '+(d.i+1)+' · '+Math.round(progress*100)+'% open',gold);
  ctx.restore();
}
function draw(){
  if(!width||!sim)return;
  const current=tiles[sim.bond.t].deck;
  if($('follow').checked&&deck!==current)setDeck(current);
  hits=[];views=[];
  const all=deck<0,ratio=canvas.width/width;
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle='#0b141e';ctx.fillRect(0,0,width,height);
  for(let x=0;x<width;x+=32)for(let y=0;y<height;y+=32){ctx.fillStyle='#243343';ctx.fillRect(x,y,1.2,1.2);}
  const h=all?height/4:height;
  for(let i=0;i<4;i++){
    if(!all&&i!==deck)continue;
    const floor=tiles.filter(t=>!t.flat&&t.deck===i);
    const top=all?i*h:0;
    const [z,span]=[[-1260,2520],[-740,4760],[-1660,4140],[-1020,2770]][i];
    const v={i,top,h,x:i===3?-120:0,z,cx:width/2+pan.x,cy:top+h/2+pan.y,
      s:zoom*Math.min((width-76)/span,(h-16)/(i===3?740:830))};
    views.push(v);
    const at=p=>project(p,v),on=p=>tiles[p.t].deck===i;
    ctx.save();ctx.beginPath();ctx.rect(0,top,width,h);ctx.clip();
    line({x:0,y:top},{x:width,y:top},'#273746');
    for(const t of floor){
      ctx.beginPath();
      for(const p of t.v){const q=at(p);ctx.lineTo(q.x,q.y);}
      ctx.closePath();ctx.fillStyle=['#263d50','#23394a','#2c4355'][t.room%3];ctx.fill();
      ctx.strokeStyle=$('tiles').checked?'#526477':ctx.fillStyle;ctx.lineWidth=.8;ctx.stroke();
    }
    for(const t of floor)for(const e of t.edges){
      if(e.to==null)line(at(e.a),at(e.b),'#93acbd',1.1);
      else if(tiles[e.to].deck!==i)line(at(e.a),at(e.b),'#b295ef',3);
    }
    for(const o of World.objects.filter(on)){
      ctx.beginPath();
      for(const p of o.corners){const q=at(p);ctx.lineTo(q.x,q.y);}
      ctx.closePath();ctx.fillStyle='#09142166';ctx.fill();
      ctx.strokeStyle='#bdd7e488';ctx.lineWidth=1;
      if(o.proxy)ctx.setLineDash([4,3]);
      ctx.stroke();ctx.setLineDash([]);
    }
    for(const door of sim.doors){
      const d=door.d;if(!on(d))continue;
      const a=at(d.a),b=at(d.b),moving=door.target!==door.position;
      if(door.position)line(a,b,'#547485',2);
      const end=door.vertical?World.mix(d.a,d.b,1-door.position/door.max):door.leaf().b;
      line(a,at(end),moving?gold:door.position?'#8aa7b8':'#ffdca2',moving?4:3);
      if(!door.vertical&&(moving||v.s>.65))dot(a,2.6,gold);
    }
    for(const id of exits){
      const p=pads[id];if(!on(p))continue;
      const q=at(p);dot(q,6,'#102840',blue);dot(q,2,blue,blue);
      hits.push({...q,exit:id,desc:'Exit '+id.toString(16).toUpperCase()});
    }
    ctx.save();
    ctx.strokeStyle='#d5dbe1';ctx.lineCap='round';ctx.setLineDash([.1,6]);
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
    // Draw route markers below every character, including at shared positions.
    route.forEach((p,j)=>{
      if(!on(p))return;
      const q=at(p);
      if(j===selected)dot(q,7,'#10284055',waypointColor);
      dot(q,4,waypointColor+'55',waypointColor);
      const actions=p.actions.filter(a=>a.type==='bug'||a.type==='defuse')
        .map(a=>a.type==='bug'?'Bug throw':'Defuse '+a.target);
      hits.push({...q,stop:j,desc:['Waypoint '+(j+1),...actions].join(' · ')});
    });
    const s=route[selected];
    if($('vision').checked&&s&&on(s)){
      for(const g of sim.people.filter(on))if(!g.dead&&g.ai!==1026&&sim.visible(s,g))line(at(s),at(g),'#ffbc7870');
    }
    for(const [key,p] of Object.entries(gadgets)){
      if(!on(p))continue;
      const q=at(p),color=sim.gadgets[key]!=null?mint:'#d6afff';
      if(key==='heli'){
        ctx.save();ctx.translate(q.x,q.y);ctx.rotate(Math.atan2(p.dx,-p.dz));
        const size=Math.max(10,70*v.s);
        ctx.scale(size,size);ctx.fillStyle=color;ctx.strokeStyle=color;
        ctx.lineWidth=.09;ctx.beginPath();ctx.moveTo(-1.4,-.3);ctx.lineTo(-1.4,.3);
        ctx.moveTo(-1.4,0);ctx.lineTo(0,0);ctx.stroke();
        ctx.beginPath();ctx.ellipse(0,0,.78,.3,0,0,2*Math.PI);ctx.fill();
        ctx.beginPath();ctx.arc(0,0,.94,0,2*Math.PI);ctx.lineWidth=.04;ctx.stroke();
        ctx.strokeStyle='#8b6ba7';ctx.beginPath();ctx.moveTo(-.3,-.88);ctx.lineTo(.3,.88);ctx.stroke();ctx.restore();
        title({x:q.x,y:q.y-size-9},'HELI',color,10);
      }else{
        ctx.fillStyle=color;ctx.fillRect(q.x-5,q.y-5,10,10);
        title({x:q.x+16,y:q.y},key==='bridge'?'B1':'B2',color,10);
      }
    }
    for(const l of sim.lines)if(on(l.a))line(at(l.a),at(l.b),l.kind==='gadget'?'#d6afff':l.kind==='bond'?bondColor:'#ff7a66a0',1.4);
    for(const g of sim.people.filter(on)){
      if(g.state==='removed'||g.state==='escaped')continue;
      ctx.save();
      if(g.state==='fading')ctx.globalAlpha=Math.min(1,(g.remove-sim.tick)/fadeTicks);
      const q=at(g),host=g.ai===1026,taker=pairIds.includes(g.id);
      if($('vision').checked&&s&&!on(s)&&!host&&!g.dead&&sim.visible(s,g))
        dot(q,10,'#ffbc7820','#ffbc78');
      const color=g.dead?'#738294':host?gold:taker?red:'#f7a28d';
      if($('traffic').checked&&!g.dead){
        const bump=sim.tick-g.bump<40;
        if(g.magic&&g.path.length){
          const end=at(g.path[0]);
          ctx.setLineDash([3,4]);line(q,end,color,1);ctx.setLineDash([]);
          dot(end,3,'#0b141e',color);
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
      if(host)dot(q,r,color);
      else{
        ctx.save();ctx.translate(q.x,q.y);ctx.rotate(Math.atan2(g.dx,-g.dz));
        ctx.beginPath();ctx.moveTo(r+2,0);ctx.lineTo(taker?0:-r,r);
        if(taker)ctx.lineTo(-r,0);ctx.lineTo(taker?0:-r,-r);ctx.closePath();
        ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#08121e';ctx.lineWidth=1;ctx.stroke();ctx.restore();
      }
      if(host||taker||v.s>.7){
        const t={x:q.x,y:q.y+(host?-13:13)};
        ctx.fillStyle='#101a25dc';ctx.fillRect(t.x-11,t.y-6,22,12);
        title(t,label(g.id),color,10);
      }
      ctx.restore();
      hits.push({...q,g,desc:label(g.id)+(g.firstHit===0?' · wounded in intro':'')+' · '+g.state+(g.magic?' · magic':'')+' · ID '+g.id+
        (g.lastHeard?' · heard '+displayTime(g.lastHeard):'')+(g.pad?' · '+g.pad.toString(16).toUpperCase():'')});
    }
    if($('traffic').checked)for(const g of sim.people){
      if(g.dead||!on(g)||g.lastHeard==null||sim.tick-g.lastHeard>=30)continue;
      const q=at(g);
      ctx.beginPath();ctx.arc(q.x,q.y,10,0,2*Math.PI);
      ctx.strokeStyle=gold;ctx.lineWidth=2;ctx.stroke();
      const side=q.x<width/2?-1:1;
      const tag={x:q.x+side*64,y:q.y};
      line({x:q.x+side*10,y:q.y},tag,gold);
      ctx.fillStyle='#30261c';ctx.fillRect(tag.x-29,tag.y-8,58,16);
      title(tag,label(g.id)+' heard',gold,10);
    }
    if((playing||sim.tick>0)&&route[sim.index]&&on(route[sim.index])){
      const q=at(route[sim.index]),y=q.y<v.top+34?q.y+22:q.y-22;
      ctx.fillStyle='#062519';ctx.fillRect(q.x-13,y-9,26,18);
      title({x:q.x,y},String(sim.index+1),'#75ff99',13);
    }
    if(on(sim.bond)){
      const q=at(sim.bond);
      bondMarker(q,$('traffic').checked?sim.bond.radius*v.s:11);
    }
    if($('traffic').checked)for(const hit of sim.landings){
      if(!on(hit.goal))continue;
      const q=at(hit.goal);
      dot(q,12,'#57321288',gold);title(q,'×',gold,16);
      title({x:q.x,y:q.y-19},label(hit.id)+' blocked',gold);
    }
    ctx.restore();
    title({x:40,y:top+15},names[i].toUpperCase(),'#a1b7cc',10);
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
      }else pan={x:drag.pan.x+dx,y:drag.pan.y+dy};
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
  $('coords').textContent=p?'X '+Math.round(p.x)+' · Z '+Math.round(p.z)+' · Room '+tiles[p.t].room:'Scroll to zoom · Drag to pan';
};
canvas.onpointerleave=()=>$('tooltip').hidden=true;
canvas.onpointercancel=()=>{drag=null;draw();};
canvas.onpointerup=e=>{
  const was=drag;drag=null;
  if(!was||was.moved&&was.stop==null)return;
  if(was.moved)draw();
  const {hit,p}=position(e);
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
