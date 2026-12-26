'use strict';
function download(name,data,type){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([data],{type}));
  a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
let routeName='';
autoPresets.aceSA=videoSA;
autoPresets.aceHold={"version":2,"preset":"aceHold","name":"00A ace00-hold","target":63,"settings":{"difficulty":"00A","intro":false,"physics":true,"speed":12.288462771174816,"jitter":0,"seed":3302569611,"limit":180,"previous":0,"burst":3},"route":[{"x":15,"z":105,"t":264,"seconds":0,"actions":[{"type":"switch","item":"PP7"},{"type":"miss","shots":4,"mode":"approach"},{"type":"switch","item":"D5K"}]},{"x":229,"z":-987,"t":1620,"seconds":0,"actions":[{"type":"miss","shots":1}]},{"x":-236,"z":-1275,"t":1456,"seconds":0,"actions":[]},{"x":-194,"z":-1579,"t":937,"seconds":0,"actions":[{"type":"miss","shots":1}]},{"x":-269,"z":-1308,"t":1299,"seconds":0,"actions":[{"type":"kill","id":20,"shots":6,"part":"chest"}]},{"x":194,"z":-1091,"t":1251,"seconds":0,"actions":[{"type":"kill","id":22,"shots":1,"part":"chest","onSight":true}]},{"x":196,"z":-1175,"t":1093,"seconds":0,"actions":[{"type":"kill","id":24,"shots":3,"part":"chest"}]},{"x":186,"z":-1569,"t":1078,"seconds":0,"actions":[]},{"x":188,"z":-1663,"t":724,"seconds":0,"actions":[{"type":"equip","item":"Defuser","seconds":0}]},{"x":165,"z":-2040,"t":711,"seconds":0,"actions":[{"type":"defuse","target":"engine"},{"type":"switch","item":"Phantom"}]},{"x":264,"z":-1395,"t":1080,"seconds":0,"actions":[{"type":"miss","shots":4,"mode":"floor"}]},{"x":140,"z":-1127,"t":1440,"seconds":0,"actions":[{"type":"wait","seconds":1.5}]},{"x":-158,"z":-1275,"t":1405,"seconds":0,"actions":[]},{"x":229,"z":-987,"t":1620,"seconds":0,"actions":[{"type":"switch","item":"D5K"},{"type":"kill","id":11,"shots":4,"part":"chest"}]},{"x":234,"z":-1260,"t":1627,"seconds":0,"actions":[{"type":"kill","id":10,"shots":3,"part":"chest"}]},{"x":-133,"z":-1258,"t":1652,"seconds":0,"actions":[{"type":"kill","id":9,"shots":3,"part":"chest"}]},{"x":-131,"z":-1345,"t":1667,"seconds":0,"actions":[{"type":"kill","id":15,"shots":4,"part":"chest"}]},{"x":-153,"z":-1563,"t":1671,"seconds":0,"actions":[{"type":"kill","id":8,"shots":3,"part":"chest"}]},{"x":-270,"z":-1651,"t":399,"seconds":0,"actions":[{"type":"equip","item":"Tracker","seconds":0},{"type":"bug"},{"type":"quick"},{"type":"quick"},{"type":"wait","seconds":0.83},{"type":"switch","item":"D5K"}]},{"x":-234,"z":-890,"t":167,"seconds":0,"actions":[]},{"x":-237,"z":-284,"t":171,"seconds":0,"actions":[{"type":"switch","item":"Phantom"}]},{"x":-176,"z":-114,"t":1833,"seconds":0,"actions":[{"type":"kill","id":1,"shots":4,"part":"chest"}]},{"x":60,"z":-68,"t":1819,"seconds":0,"actions":[{"type":"equip","item":"Defuser","seconds":0},{"type":"defuse","target":"bridge"}]},{"x":-237,"z":-284,"t":171,"seconds":0,"actions":[]},{"x":-436,"z":126,"t":12,"seconds":0,"actions":[]}]};
presets.aceSA={...presets.aceSA,name:'SA · 0:57 · Perfect Ace (video)'};
const isPreset=key=>Object.hasOwn(presets,key)||Object.hasOwn(autoPresets,key);
function plan(){
  const key=$('preset').value;
  return {version:1,preset:isPreset(key)?key:'',name:routeName,
    target:clamp($('target').value),settings:config(),route:structuredClone(route)};
}
function setRouteName(name=''){
  routeName=name;
  custom.textContent='Custom route';
  $('sharedRoute').hidden=true;$('versionNotice').hidden=true;
  $('filename').value=name||'frigate-route';
}
const maxRouteStops=1000;
const validDuration=n=>Number.isFinite(n)&&n>=0&&n<=600;
function validateRoute(data){
  if(data.version===2&&Number.isFinite(data.settings?.speed)){
    data={...data,version:1,settings:{...data.settings,speed:data.settings.speed*scale}};
  }
  if(data.version!==1||!Array.isArray(data.route)||data.route.length>maxRouteStops||
    !['00A','SA'].includes(data.settings?.difficulty)||
    (data.name!=null&&(typeof data.name!=='string'||data.name.length>100))||
    (data.preset!=null&&typeof data.preset!=='string'))throw Error('Invalid route file');
  data.settings.previous??=0;
  data.settings.intro??=false;
  if(typeof data.settings.intro!=='boolean')throw Error('Invalid intro setting');
  if(data.settings.physics!==undefined&&typeof data.settings.physics!=='boolean')throw Error('Invalid movement mode');
  data.settings.burst??=killShots;
  for(const key of ['speed','jitter','seed','limit','previous','burst']){
    const n=data.settings[key];
    if(!Number.isFinite(n)||(key==='speed'?(n<1||n>12):(n<+$(key).min||n>+$(key).max)))throw Error('Invalid '+key);
  }
  for(const s of data.route){
    if(!Number.isFinite(s.x)||!Number.isFinite(s.z)||!Number.isInteger(s.t)||!tiles[s.t]||
      !contains(tiles[s.t],s)||!validDuration(s.seconds)||!Array.isArray(s.actions))throw Error('Invalid waypoint');
    if(s.arrival!=null&&!validDuration(s.arrival))throw Error('Invalid arrival time');
    for(const a of s.actions){
      if(a.onSight!=null&&(a.type!=='kill'||typeof a.onSight!=='boolean'))throw Error('Invalid approach shot');
      if(a.ignoreSight!==undefined&&(a.type!=='kill'||typeof a.ignoreSight!=='boolean'))throw Error('Invalid line of sight override');
      if(a.interval!=null&&(a.type!=='miss'||!Number.isInteger(a.interval)||a.interval<1||a.interval>60))throw Error('Invalid shot interval');
      if(a.fireWide!=null&&(a.type!=='kill'||typeof a.fireWide!=='boolean'))throw Error('Invalid fallback shot');
      if(a.mode!=null&&(a.type!=='miss'||!['wide','floor','approach'].includes(a.mode)))throw Error('Invalid shot mode');
      if(a.shots!=null&&(!Number.isInteger(a.shots)||a.shots<1||a.shots>maxShots))throw Error('Invalid shot count');
      if(!(a.type==='strafe'||a.type==='miss'||a.type==='quick'||a.type==='bug'||a.type==='defuse'&&['bridge','engine'].includes(a.target)||
        a.type==='switch'&&typeof a.item==='string'&&Object.hasOwn(sound,a.item)||
        a.type==='wait'&&validDuration(a.seconds)||
        a.type==='equip'&&validDuration(a.seconds)&&items.includes(a.item)&&(a.ticks==null||Number.isInteger(a.ticks)&&a.ticks>=0&&a.ticks<=36000)||
        a.type==='kill'&&Number.isInteger(a.id)&&sim.actor[a.id]&&!hostageIds.includes(a.id)&&['head','chest'].includes(a.part)))
        throw Error('Invalid action');
    }
  }
  // Older presets used the bomb centres themselves as waypoints.
  for(const stop of data.route)for(const a of stop.actions){
    if(a.type==='defuse'&&stop.t===gadgets[a.target].t&&dist(stop,gadgets[a.target])<.01)
      Object.assign(stop,defusePosition(a.target));
  }
  return data;
}
function restore(data){
  data=validateRoute(data);
  compile(data.route);
  setRouteName(data.name?controlLabel(data.name,data.settings.intro):'');
  // A legacy search link can still be reloaded without listing it in the menu.
  if(Object.hasOwn(searchStrategies,data.preset)&&!Array.from($('preset').options).some(o=>o.value===data.preset)){
    const option=new Option(searchStrategies[data.preset].name,data.preset);
    option.hidden=true;$('preset').add(option);
  }
  $('preset').value=isPreset(data.preset)?data.preset:'';
  $('demo').disabled=!$('preset').value;
  $('intro').checked=data.settings.intro;
  if(validDuration(data.target))setTarget(data.target);
  $('movement').value=data.settings.physics?'physics':'timed';
  setPace(data.settings.speed);
  for(const k of ['jitter','seed','limit','difficulty','previous','burst'])$(k).value=data.settings[k];
  route=structuredClone(data.route);selected=-1;update();fit(-1);
}
$('saveCancel').onclick=()=>$('saveDialog').close();
$('saveForm').onsubmit=e=>{
  e.preventDefault();
  const name=$('filename').value.trim().replace(/\.json$/i,'').replace(/[<>:"/\\|?*]/g,'_').replace(/[. ]+$/,'');
  if(!name)return $('filename').focus();
  $('filename').value=name;
  const file={...plan(),version:2,name};
  file.settings.speed/=scale;
  download(name+'.json',JSON.stringify(file,null,2),'application/json');
  $('saveDialog').close();
};
$('load').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  if(!e.target.files.length)return;
  if(e.target.files.length>1){
    const files=Array.from(e.target.files);
    e.target.value='';
    return strategyLibrary.add(files);
  }
  try{const file=e.target.files[0];restore(JSON.parse(await file.text()));$('filename').value=file.name.replace(/\.json$/i,'');tab('editor');}
  catch(err){notice('Import failed · '+err.message);}
  e.target.value='';
};
$('routeTab').onclick=()=>tab('editor');
$('logTab').onclick=()=>tab('logs');
$('statsTab').onclick=()=>tab('results');
$('batch').onclick=()=>{
  tab('results');
  if(matchMedia('(max-width:800px)').matches)document.querySelector('aside').scrollIntoView();
};
for(const [key,preset] of Object.entries(presets))$('preset').add(new Option(preset.name,key));
const benchmarkGroup=document.createElement('optgroup');
benchmarkGroup.label='Benchmarks';
benchmarkGroup.append(new Option('00A · 1:03 · Perfect Ace (tracker hold)','aceHold'));
benchmarkGroup.append(new Option('00A · 1:03 · Perfect Ace (auto)','aceAuto'));
$('preset').append(benchmarkGroup);
const custom=new Option('Custom route','');custom.disabled=true;$('preset').add(custom);
function setTarget(seconds){
  if(+$('target').value===seconds)return;
  $('target').value=seconds;
  if(rows.length&&!busy)report();
}
function loadRoute(stops,key=''){
  setRouteName();
  const preset=presets[key];
  $('preset').value=key;
  $('demo').disabled=!preset;
  $('intro').checked=!!preset?.intro;
  if(preset){
    $('difficulty').value=preset.difficulty;
    setTarget(preset.target);
  }
  route=stops;selected=-1;update();fit(-1);
}
$('preset').onchange=$('demo').onclick=()=>{
  const key=$('preset').value;
  if(key.startsWith('folder:'))return strategyLibrary.open(key);
  if(key.startsWith('saved:'))return loadSavedRoute(key);
  if(Object.hasOwn(autoPresets,key)){
    const preset=structuredClone(autoPresets[key]);
    preset.settings.physics=$('movement').value==='physics';
    restore(preset);
  }
  else loadRoute(recordRoute(key),key);
  tab('editor');
};
$('example').onclick=()=>loadRoute(example());
$('burst').onchange=config;
$('clear').onclick=()=>loadRoute([]);
$('newRoute').onclick=()=>{
  loadRoute([]);tab('editor');
  $('follow').checked=false;fit(-1);
  notice('Click the map to place waypoint 1.');
};
$('fit').onclick=()=>fit();
$('tiles').onchange=$('vision').onchange=$('traffic').onchange=$('trail').onchange=draw;
const viewOptions=$('viewOptions');
function closeOutsideViewOptions(e){
  if(viewOptions.open&&!viewOptions.contains(e.target))viewOptions.open=false;
}
document.addEventListener('pointerdown',closeOutsideViewOptions);
document.addEventListener('focusin',closeOutsideViewOptions);
viewOptions.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&viewOptions.open){
    viewOptions.open=false;
    viewOptions.querySelector('summary').focus();
  }
});
for(const key of ['movement','speed','jitter','seed','limit','difficulty','previous','intro'])$(key).onchange=update;
$('speed').oninput=()=>{savedPace=null;showSpeedUnits();};
$('jitter').oninput=showSpeedUnits;
$('roll').onclick=()=>{$('seed').value=(config().seed+1)%4294967295;replayBest=null;reset();edit();};
$('reset').onclick=reset;
$('play').onclick=()=>{if(sim.done)reset();run(!playing);};
$('step').onclick=()=>{run(false);stepPlayback();draw();status();};
$('seek').oninput=()=>run(false);
$('seek').onchange=e=>{
  const target=+e.target.value*60;
  reset();
  while(!sim.done&&sim.tick<target)stepPlayback();
  draw();status();
};
function frame(now){
  if(playing&&previous!=null){
    carry+=Math.min(100,now-previous)*.06*parseFloat($('rate').value);
    while(carry>=dt&&!sim.done){stepPlayback();carry-=dt;}
    if(sim.done){run(false);carry=0;}
    draw();status();
  }
  previous=playing?now:null;requestAnimationFrame(frame);
}
const seconds=x=>Number.isFinite(x)?x.toFixed(2):'—';
function trialPlan(seed){
  return {...snapshot,target:clamp($('target').value),settings:{...snapshot.settings,seed}};
}
function replay(seed){
  restore(trialPlan(seed));
  replayBest=Object.fromEntries(hostageIds.map(id=>{
    const k=label(id);
    return [k,stats(rows.map(r=>r[k+'Travel'])).min];
  }));
  run(true);
  if(matchMedia('(max-width:800px)').matches)document.querySelector('.workspace').scrollIntoView();
}
function hostageTables(){
  const hosts=hostageIds.map(id=>hostageStats(rows,label(id)));
  const best=(time,seed)=>seed==null?'—':'<button class="best" data-seed="'+seed+
    '" title="Replay seed '+seed+'">'+seconds(time)+'</button>';
  const table=(titles,cells)=>'<table><thead><tr><th>Host</th>'+
    titles.map(t=>'<th>'+t+'</th>').join('')+'</tr></thead><tbody>'+
    hosts.map(h=>'<tr><th scope="row">'+h.k+'</th>'+
      cells(h).map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  $('perHost').innerHTML='<h3>Escape time · mission seconds</h3>'+
    table(['Count','Min','P10','Mean'],h=>[h.times.n,best(h.times.min,h.first),seconds(h.times.p10),seconds(h.times.mean)])+
    '<h3>After release · seconds <button id="timingHelp" aria-label="Explain escape times and traffic" title="Explain times and traffic">?</button></h3>'+
    table(['Best','P10','Avg gap','Traffic'],h=>[best(h.travel.min,h.quickest),seconds(h.travel.p10),seconds(h.gap),seconds(h.traffic)])+
    '<details><summary>Traffic breakdown · mean seconds</summary>'+
    table(['Blocked','Pad retry','Detour','Guards'],h=>[h.blocked,h.retry,h.detour,h.guards].map(seconds))+
    '<p>Guards is the portion of blocked and retry time caused by guards.</p></details>'+
    '<p>Click a highlighted time to replay that seed. Each row includes only that hostage’s escapes.</p>';
  $('timingHelp').onclick=()=>$('timingInfo').showModal();
  for(const b of $('perHost').querySelectorAll('.best'))b.onclick=()=>replay(+b.dataset.seed);
}
function report(){
  const {a,n,min,mean,median,p10}=stats(rows.map(r=>r.objective));
  const target=Math.min(clamp($('target').value),snapshot.settings.limit);
  $('target').value=target;
  const met=a.filter(x=>x<=target).length;
  const byFinish=rows.filter(r=>r.route!=null&&r.objective!=null&&r.objective<=r.route).length;
  const finishLabel=rows.some(r=>r.boat!=null)?'boat return':'route end';
  const landed=rows.filter(r=>r.bug!=null&&r.bug<=(r.boat??Infinity)).length;
  const complete=rows.filter(r=>r.boat!=null&&[r.bug,r.bridge,r.engine,r.objective].every(t=>t!=null&&t<=r.boat));
  const skipped=rows.filter(r=>r.skipped>0).length;
  const best=rows.find(r=>min!=null&&r.objective===min);
  $('summary').innerHTML='<b class="player">'+n+' / '+rows.length+' reached '+rows[0].difficulty+' threshold</b>'+
    '<div>'+landed+' / '+rows.length+' tracker landings</div>'+
    '<div>'+complete.length+' / '+rows.length+' full missions by boat return</div>'+
    (Number.isInteger(target)?'<div>'+complete.filter(r=>r.boat<target+1).length+' / '+rows.length+' full missions at '+clockLabel(target)+' or faster</div>':'')+
    '<div>'+met+' / '+rows.length+' by '+target+'s ('+percent(met/rows.length)+')</div>'+
    '<div>'+byFinish+' / '+rows.length+' by '+finishLabel+' ('+percent(byFinish/rows.length)+')</div>'+
    (Number.isInteger(target)?'<div title="Both before '+(target+1)+' seconds. Excludes gadget checks.">'+
      readyByDisplay(rows,target)+' / '+rows.length+' · with wait, '+clockLabel(target)+' or faster</div>':'')+
    (skipped?'<div>'+skipped+' / '+rows.length+' trials skipped or interrupted a burst</div>':'')+
    '<p>Successful trials only · seconds<br>Min '+seconds(min)+' · P10 '+seconds(p10)+
    '<br>Median '+seconds(median)+' · Mean '+seconds(mean)+'</p>'+
    (best?'<button id="fastest">▶ Replay fastest objective · Seed '+best.seed+'</button>':'');
  if(best){
    $('fastest').onclick=()=>replay(best.seed);
    $('summary').append(replayShareButton(best.seed));
  }
  $('chartAxis').replaceChildren();$('chart').replaceChildren();
  $('chart').style.height=n?'80px':'0';
  if(n){
    const min=Math.floor(a[0]),span=Math.max(1,Math.ceil(a.at(-1))-min);
    const bins=Array(16).fill(0);
    for(const t of a)bins[Math.min(15,Math.floor((t-min)/span*16))]++;
    bins.forEach((v,i)=>{
      const bar=document.createElement('div');
      bar.style.height=v/Math.max(...bins)*100+'%';
      bar.title=(min+span*i/16).toFixed(2)+'–'+(min+span*(i+1)/16).toFixed(2)+'s · '+v+' trials';
      $('chart').append(bar);
    });
    drawAxis($('chartAxis'),min,min+span);
  }
  hostageTables();
  const list=$('trials');list.innerHTML='<h3>Replay a trial</h3>';
  let count=0;
  function more(){
    const end=Math.min(rows.length,count+50);
    for(;count<end;count++){
      const r=rows[count],button=document.createElement('button');button.className='trial';
      button.innerHTML='▶ Seed '+r.seed+'<span></span>'+(r.objective==null?'Incomplete':r.objective.toFixed(2)+'s');
      button.onclick=()=>replay(r.seed);
      const row=document.createElement('div');row.className='trialRow';
      row.append(button,replayShareButton(r.seed));list.append(row);
    }
    if(count<rows.length){
      const b=document.createElement('button');b.textContent='More trials';b.onclick=()=>{b.remove();more();};list.append(b);
    }
  }
  more();
}
$('target').onchange=()=>{if(!busy&&rows.length)report();};
function finishBatch(note){
  busy=false;
  worker?.terminate();worker=null;
  $('cancel').hidden=true;$('start').disabled=false;
  $('csv').disabled=$('pin').disabled=!rows.length;
  const source=snapshot.name||presets[snapshot.preset]?.name||'Custom';
  $('batchState').textContent=note+' · '+source+' · '+rows.length+' trials · '+snapshot.settings.difficulty+
    ' · '+(snapshot.settings.physics?'Physics':'Route timing')+' · '+snapshot.route.length+' stops · seed '+snapshot.settings.seed;
  if(rows.length)report();
}
$('start').onclick=async()=>{
  if(busy)return;
  run(false);snapshot=plan();
  const n=Math.max(1,Math.min(10000,Math.floor(+$('runs').value)));
  $('runs').value=n;
  if(snapshot.settings.seed+n>4294967295)return notice('Select a smaller seed');
  replayBest=null;status();
  rows=[];busy=true;cancelled=false;
  for(const id of ['trials','summary','chart','chartAxis','perHost'])$(id).replaceChildren();
  $('chart').style.height='0';
  $('cancel').hidden=false;$('start').disabled=$('csv').disabled=$('pin').disabled=true;
  $('progress').value=0;
  const receive=r=>{
    rows.push(r);$('progress').value=rows.length/n;
    $('batchState').textContent='Simulating '+rows.length+' / '+n;
    if(rows.length===n)finishBatch('Complete');
  };
  $('batchState').textContent='Simulating 0 / '+n;
  if(location.protocol!=='file:'&&window.Worker){
    worker=new Worker('worker.js?v=9.2');
    worker.onmessage=e=>receive(e.data);
    worker.onerror=()=>finishBatch('Worker failed');
    worker.postMessage({n,snapshot});return;
  }
  // file:// cannot load workers in some browsers. Yield between short chunks.
  const path=compile(snapshot.route);
  const job=snapshot;
  for(let i=0;i<n;i++){
    const model=new Simulation(path,{...job.settings,seed:job.settings.seed+i},false);
    while(!model.done){
      for(let k=0;k<150&&!model.done;k++)model.step();
      await new Promise(resolve=>setTimeout(resolve,0));
      if(job!==snapshot||cancelled)return;
    }
    receive(model.result());
  }
};
$('cancel').onclick=()=>{cancelled=true;finishBatch('Stopped');};
const comparisons=[],targets={hostageWait:0};
for(const id of hostageIds){
  const h=label(id);
  for(const [field,title] of [['Escape','escape'],['Release','release'],['Travel','after release']])
    $('measure').add(new Option(h+' · '+title,h+field));
}
function drawAxis(axis,start,end,divisions=4){
  axis.replaceChildren();
  for(let i=0;i<=divisions;i++){
    const tick=document.createElement('span');
    tick.style.left=i/divisions*100+'%';
    tick.textContent=+(start+(end-start)*i/divisions).toFixed(2)+(i===divisions?'s':'');
    axis.append(tick);
  }
}
function drawDistribution(chart,series,{start,end,step,peak},target){
  chart.replaceChildren();
  const axis=chart.nextElementSibling;
  axis.replaceChildren();
  if(!series.some(g=>g.n)){chart.textContent='No times recorded';return;}
  series[0].bins.forEach((_,j)=>{
    const bin=document.createElement('div');
    bin.className='bin';
    const range=seconds(start+step*j)+'–'+seconds(start+step*(j+1))+'s';
    const counts=[];
    series.forEach((g,i)=>{
      const bar=document.createElement('span'),v=g.bins[j];
      bar.style.height=v/g.total/peak*100+'%';
      counts.push((series.length>1?(i?'Second ':'First '):'')+v+' / '+g.total+' ('+percent(v/g.total)+')');
      bin.append(bar);
    });
    bin.title=range+' · '+counts.join(' · ');
    chart.append(bin);
  });
  if(target>=start&&target<=end){
    const line=document.createElement('i');
    line.style.left=(target-start)/(end-start)*100+'%';line.title='Target '+target+'s';
    chart.append(line);
  }
  drawAxis(axis,start,end,series.length===2&&innerWidth>=600?8:4);
}
let pair=[];
function compareRoutes(){
  const target=clamp($('compareTarget').value),key=$('measure').value;
  targets[key]=target;
  $('compareTarget').value=target;

  $('compare').textContent=comparisons.length?'Compare ('+comparisons.length+')':'Compare';
  $('compare').disabled=!comparisons.length;
  $('pinned').replaceChildren();
  if(!comparisons.length){$('comparison').close();return;}
  const view=$('chartView');
  view.options[1].disabled=comparisons.length<2;
  if(comparisons.length<2)view.value='cards';
  const paired=view.value==='paired';
  $('pairPanel').hidden=!paired;
  for(let i=0;i<2;i++){
    if(!comparisons.includes(pair[i]))pair[i]=comparisons.find(c=>c!==pair[1-i]);
    const select=$(i?'pairB':'pairA');
    select.replaceChildren(...comparisons.map((c,j)=>new Option((j+1)+' · '+c.name,j)));
    select.selectedIndex=comparisons.indexOf(pair[i]);
    select.onchange=()=>{
      const next=comparisons[select.selectedIndex];
      if(next===pair[1-i])pair[1-i]=pair[i];
      pair[i]=next;
      compareRoutes();
    };
  }
  const visible=paired?pair:comparisons;
  const scale=distributions(visible.map(c=>c.times[key]),target);
  const {groups,start,end,peak}=scale;
  if(paired)drawDistribution($('pairChart'),groups,scale,target);
  $('compareNote').textContent=(key==='hostageWait'?'Zero means enough hostages escaped by route end. ':'')+
    (peak?'Shared scales · '+start+'–'+end+'s · 0–'+percent(peak)+' of all trials per bar. ':'No recorded times. ')+
    'IQR measures the spread of the middle 50% of recorded times.';
  groups.forEach((g,i)=>{
    const c=visible[i],saved=c.plan,settings=saved.settings;
    const card=document.createElement('article');
    const cells=[['Recorded',g.n+' / '+g.total],['Min',seconds(g.min)],['P10',seconds(g.p10)],
      ['Median',seconds(g.median)],['IQR',seconds(g.iqr)],['Mean',seconds(g.mean)]];
    if(key==='objective'){
      cells.push([c.boat?'By boat return':'By route end',percent(c.byFinish)]);
      if(Number.isInteger(target)){
        const ready=readyByDisplay(c.times.route.map((route,j)=>({route,objective:c.times.objective[j]})),target);
        cells.push(['With wait ≤ '+clockLabel(target),percent(ready/g.total)]);
      }
      cells.push(['Trials with a skipped burst',percent(c.skipped)]);
    }
    card.innerHTML='<input aria-label="Comparison name" maxlength="80"><p></p>'+
      '<strong>'+percent(g.met/g.total)+' by '+target+'s</strong> · '+g.met+' / '+g.total+
      (paired?'':'<div class="histogram"></div><div class="axis"></div>')+
      '<table>'+cells.map(([name,value])=>'<tr><th>'+name+'</th><td>'+value+'</td></tr>').join('')+'</table>'+
      '<div class="row"><button class="load">Load route</button><span class="flex"></span><button class="remove">Delete</button></div>';
    const name=card.querySelector('input');
    name.value=c.name;name.oninput=()=>{
      c.name=name.value;
      const j=comparisons.indexOf(c);
      for(const id of ['pairA','pairB'])$(id).options[j].text=(j+1)+' · '+c.name;
    };
    card.querySelector('p').append(settings.difficulty+' · '+(settings.physics?'Physics':'Route timing')+' · Seed '+settings.seed+' · Limit '+settings.limit+'s',document.createElement('br'),c.order);
    if(!paired)drawDistribution(card.querySelector('.histogram'),[g],scale,target);
    card.querySelector('.load').onclick=()=>{$('comparison').close();restore(saved);tab('editor');};
    card.querySelector('.remove').onclick=()=>{comparisons.splice(comparisons.indexOf(c),1);compareRoutes();};
    $('pinned').append(card);
  });
}
$('chartView').onchange=compareRoutes;
$('measure').onchange=()=>{
  $('compareTarget').value=targets[$('measure').value]??targets.objective;
  compareRoutes();
};
$('compareTarget').onchange=compareRoutes;
$('compare').onclick=()=>{compareRoutes();$('comparison').showModal();};
$('pin').onclick=()=>{
  const target=clamp($('target').value);
  const order=snapshot.route.flatMap(s=>s.actions.filter(a=>a.type==='kill'&&pairIds.includes(a.id)).map(a=>label(a.id)));
  const times={};
  for(const {value} of $('measure').options)times[value]=rows.map(r=>r[value]);
  comparisons.push({times,plan:{...snapshot,target},order:order.join(' → ')||'No takers',
    name:snapshot.name||presets[snapshot.preset]?.name||'Custom route',
    byFinish:rows.filter(r=>r.hostageWait===0).length/rows.length,
    boat:rows.some(r=>r.boat!=null),
    skipped:rows.filter(r=>r.skipped>0).length/rows.length});
  if($('chartView').value==='paired')pair[1]=comparisons.at(-1);
  if(comparisons.length===1){
    for(const key in targets)delete targets[key];
    targets.hostageWait=0;
    $('measure').value='objective';
    $('compareTarget').value=target;
  }
  $('compare').disabled=false;$('compare').click();
  $('pinned').scrollLeft=$('pinned').scrollWidth;
};
$('csv').onclick=()=>{
  const source=snapshot.preset||'custom';
  download('frigate-'+snapshot.settings.difficulty+'-'+source+'-'+snapshot.settings.seed+'.csv',
    batchCSV(rows.map(r=>({...r,speed:r.speed==null?null:r.speed/scale,physics:!!snapshot.settings.physics,preset:source}))),'text/csv');
};
if(new URLSearchParams(location.search).get('movement')==='timed')$('movement').value='timed';
update();fit();
const searchParams=new URLSearchParams(location.search),initialStrategy=searchParams.get('strategy')??(searchParams.get('movement')==='timed'?'ace00':'aceHold');
if(!location.hash&&Object.hasOwn(autoPresets,initialStrategy)){
  const initial=structuredClone(autoPresets[initialStrategy]);
  const speed=Number(searchParams.get('speed'));
  if([4.5,4.6,4.7,4.8,4.9,5,5.25,5.5].includes(speed))initial.settings.speed=speed;
  const pace=Number(searchParams.get('pace'));
  if(pace*scale>=1&&pace*scale<=12)initial.settings.speed=pace*scale;
  initial.settings.physics=searchParams.get('movement')!=='timed';
  restore(initial);
}else if(!location.hash&&Object.hasOwn(presets,initialStrategy)){
  $('movement').value=searchParams.get('movement')==='timed'?'timed':'physics';
  loadRoute(recordRoute(initialStrategy),initialStrategy);
}
requestAnimationFrame(frame);
