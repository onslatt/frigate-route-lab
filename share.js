'use strict';

// Increment the model ID for changes that can affect seeded results.
// The fragment version describes the encoding, independent of the model.
const modelId='9.5.1', fragmentPrefix='#r=2.',legacyPrefix='#r=1.';
const publishedSite='https://onslatt.github.io/frigate-route-lab/';
const maxLinkData=131072, maxRouteBytes=1024*1024;

// V2 carries a template number, changed options and (only for edits) stops.
// Match by content so saved copies and imports benefit too. Never round map
// coordinates or times. Each decoded stop must be independently editable.
const templates=['','ace00','engine','fast00','aceSA','introSA'].map(key=>{
  const spec=presetsV2[key]||{name:'Custom route',difficulty:'00A',target:63};
  const route=key?recordRouteV2(key):[];
  const defaults={name:spec.name,target:spec.target,kind:'route',play:false,model:'1',
    difficulty:spec.difficulty,intro:!!spec.intro,speed:6,jitter:0,seed:123,limit:120,previous:0,burst:3,physics:undefined};
  return {key,route,defaults,stops:route.map(s=>JSON.stringify(s))};
});
function compactPlan(data){
  const stops=data.route.map(s=>JSON.stringify(s));
  const values={...data,...data.settings};
  let best,bestLength=Infinity;
  for(const [id,base] of templates.entries()){
    const changes={};
    Object.keys(base.defaults).forEach((k,i)=>{
      if(values[k]!==base.defaults[k])changes[i]=values[k]??null;
    });
    const packed=[id];
    if(stops.length!==base.stops.length||stops.some((s,i)=>s!==base.stops[i])){
      const rows=data.route.map((s,i)=>{
        if(stops[i]===base.stops[i])return null;
        const exact=base.stops.indexOf(stops[i]);
        if(exact>=0)return exact;
        const p=base.route.findIndex(b=>b.x===s.x&&b.z===s.z&&b.t===s.t);
        const row=[p<0?[s.x,s.z,s.t]:p,s.seconds];
        if(s.actions.length||s.arrival!=null)row.push(s.actions);
        if(s.arrival!=null)row.push(s.arrival);
        return row;
      });
      packed.push(changes,rows);
    }else if(Object.keys(changes).length)packed.push(changes);
    const length=JSON.stringify(packed).length;
    if(length<bestLength){best=packed;bestLength=length;}
  }
  return best;
}
function expandPlan(packed){
  const invalid=()=>{throw Error('Invalid or incomplete link.');};
  if(!Array.isArray(packed)||packed.length>3)invalid();
  const [id,changes={},rows]=packed,base=templates[id];
  if(!Number.isInteger(id)||!base||!changes||typeof changes!=='object'||Array.isArray(changes))invalid();
  const values={...base.defaults},keys=Object.keys(values);
  for(const [i,v] of Object.entries(changes)){
    if(!/^\d+$/.test(i)||!keys[i])invalid();
    if(v===null)delete values[keys[i]];
    else values[keys[i]]=v;
  }
  const {name,target,kind,play,model,...settings}=values;
  let route;
  if(rows===undefined)route=structuredClone(base.route);
  else{
    if(!Array.isArray(rows)||rows.length>maxRouteStops)invalid();
    const ref=i=>Number.isInteger(i)&&base.route[i]||invalid();
    route=rows.map((row,i)=>{
      if(row===null||Number.isInteger(row))return structuredClone(ref(row??i));
      if(!Array.isArray(row)||row.length<2||row.length>4)invalid();
      const [pos,seconds,actions=[],arrival]=row;
      const {x,z,t}=Array.isArray(pos)?{x:pos[0],z:pos[1],t:pos[2]}:ref(pos);
      return {x,z,t,seconds,actions,...(arrival==null?{}:{arrival})};
    });
  }
  return {version:1,preset:base.key,name,target,settings,route,kind,play,model};
}
// Custom stops use exact binary coordinates. Common times fit in centiseconds,
// with an unrounded float64 escape for any other value. Field order and enum
// positions below belong to the v2 wire format.
const actionFields=[
  ['kill','id','shots','part','onSight','fireWide'],['miss','shots','mode','interval'],
  ['switch','item'],['equip','item','seconds','ticks'],['wait','seconds'],
  ['quick'],['bug','backpedal'],['defuse','target']
];
const actionEnums={part:['head','chest'],mode:['wide','floor','approach'],
  item:['D5K','PP7','Phantom','Tracker','Defuser'],target:['bridge','engine'],
  backpedal:[false,true],onSight:[false,true],fireWide:[false,true]};
// Clicks on the same map scale share a pixel grid. Store offsets only when
// reversing the projection yields the exact original doubles on both axes.
function unprojectClick(dx,dz,t,scale){
  const deck=tiles[t].deck;
  return [(deck===3?-120:0)+dx/scale,[-1260,-740,-1660,-1020][deck]+dz/scale,t];
}
function clickOffsets([x,z,t],scales){
  const [x0,z0]=unprojectClick(0,0,t,1);
  for(const scale of scales){
    const dx=Math.round((x-x0)*scale),dz=Math.round((z-z0)*scale);
    if(Math.max(Math.abs(dx),Math.abs(dz))>32767)continue;
    const [px,pz]=unprojectClick(dx,dz,t,scale);
    if(px===x&&pz===z)return {dx,dz,scale};
  }
}
function packBytes([id,changes,rows]){
  const encoder=new TextEncoder();
  if(!rows)return encoder.encode(JSON.stringify(changes?[id,changes]:[id]));
  const bytes=[...encoder.encode(JSON.stringify([id,changes,rows.length])),0];
  const buffer=new DataView(new ArrayBuffer(8));
  const scales=[...new Set([...clickScales,...views.map(v=>v.s)])].flatMap(s=>[s*32,s*8,s*64]);
  const grids=[];
  const word=n=>bytes.push(n>>>8,n&255);
  function real(n){
    buffer.setFloat64(0,n);
    for(let i=0;i<8;i++)bytes.push(buffer.getUint8(i));
  }
  function time(n){
    const cs=Math.round(n*100);
    if(cs>=0&&cs<65535&&cs/100===n)word(cs);
    else{word(65535);real(n);}
  }
  function action(a){
    if(a.type==='strafe'){bytes.push(0xa1);return;}
    const type=actionFields.findIndex(([name])=>name===a.type);
    const fields=actionFields[type].slice(1);
    const mask=fields.reduce((m,k,i)=>a[k]==null?m:m|(1<<i),0);
    bytes.push((type<<5)|mask);
    for(const k of fields){
      if(a[k]==null)continue;
      if(k==='seconds')time(a[k]);
      else if(k==='ticks')word(a[k]);
      else bytes.push(actionEnums[k]?actionEnums[k].indexOf(a[k]):a[k]);
    }
  }
  for(const row of rows){
    if(row===null){bytes.push(0);continue;}
    if(Number.isInteger(row)){bytes.push(1+row);continue;}
    const [pos,seconds,actions=[],arrival]=row;
    const ref=Number.isInteger(pos);
    const ints=!ref&&pos.slice(0,2).every(n=>Number.isInteger(n)&&n>=-32768&&n<=32767);
    const grid=!ref&&!ints&&clickOffsets(pos,scales);
    // The original five kill fields occupy every bit of the action mask.
    // Use the reserved row flag for an optional byte per kill in this row.
    const sightFlags=actions.some(a=>a.type==='kill'&&a.ignoreSight);
    bytes.push(128|(ref?1:0)|(ints?2:0)|(seconds?4:0)|(actions.length?8:0)|(arrival!=null?16:0)|(grid?32:0)|(sightFlags?64:0));
    if(ref)bytes.push(pos);
    else if(grid){
      const index=grids.indexOf(grid.scale);
      if(index<0){bytes.push(255);real(grid.scale);grids.push(grid.scale);}
      else bytes.push(index);
      word(grid.dx&65535);word(grid.dz&65535);word(pos[2]);
    }
    else{
      const [x,z,t]=pos;
      if(ints){word(x&65535);word(z&65535);}else{real(x);real(z);}
      word(t);
    }
    if(seconds)time(seconds);
    if(actions.length){
      if(actions.length>65535)throw Error('Too many actions for a link.');
      if(actions.length<255)bytes.push(actions.length);
      else{bytes.push(255);word(actions.length);}
      actions.forEach(action);
      if(sightFlags)for(const a of actions)if(a.type==='kill')bytes.push(a.ignoreSight?1:0);
    }
    if(arrival!=null)time(arrival);
  }
  return Uint8Array.from(bytes);
}
function unpackBytes(bytes){
  const split=bytes.indexOf(0),decoder=new TextDecoder('utf-8',{fatal:true});
  if(split<0)return JSON.parse(decoder.decode(bytes));
  const [id,changes,count]=JSON.parse(decoder.decode(bytes.subarray(0,split)));
  const invalid=()=>{throw Error('Invalid or incomplete link.');};
  if(!Number.isInteger(count)||count<1||count>maxRouteStops)invalid();
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const grids=[];
  let offset=split+1;
  const byte=()=>view.getUint8(offset++);
  const word=()=>{const value=view.getUint16(offset);offset+=2;return value;};
  const signed=()=>word()<<16>>16;
  const real=()=>{const value=view.getFloat64(offset);offset+=8;return value;};
  const time=()=>{const n=word();return n===65535?real():n/100;};
  function action(){
    const code=byte();
    if(code===0xa1)return {type:'strafe'};
    const [type,...fields]=actionFields[code>>5],a={type};
    if((code&31)>=(1<<fields.length))invalid();
    fields.forEach((k,i)=>{
      if(!(code&(1<<i)))return;
      if(k==='seconds')a[k]=time();
      else if(k==='ticks')a[k]=word();
      else if(actionEnums[k])a[k]=actionEnums[k][byte()]??invalid();
      else a[k]=byte();
    });
    return a;
  }
  function row(){
    const flags=byte();
    if(flags<128)return flags?flags-1:null;
    let pos;
    if(flags&32){
      const index=byte(),scale=index===255?real():grids[index];
      if(!Number.isFinite(scale)||scale<=0)invalid();
      if(index===255)grids.push(scale);
      pos=unprojectClick(signed(),signed(),word(),scale);
    }else if(flags&1)pos=byte();
    else pos=flags&2?[signed(),signed(),word()]:[real(),real(),word()];
    const seconds=flags&4?time():0;
    const n=flags&8?byte():0;
    const actions=Array.from({length:n===255?word():n},action);
    if(flags&64)for(const a of actions)if(a.type==='kill'){
      const ignore=byte();
      if(ignore>1)invalid();
      if(ignore)a.ignoreSight=true;
    }
    return [pos,seconds,actions,flags&16?time():null];
  }
  const rows=Array.from({length:count},row);
  if(offset!==bytes.length)invalid();
  for(const s of grids)rememberScale(s/32);
  return [id,changes,rows];
}
async function encodeRoute(data){
  const bytes=packBytes(compactPlan(data));
  const tooLong='This route is too large for a link. Use Save route to download JSON.';
  if(bytes.length>maxRouteBytes)throw Error(tooLong);
  let compressed=bytes;
  if(bytes.length>32&&window.CompressionStream){
    const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    const zipped=new Uint8Array(await new Response(stream).arrayBuffer());
    if(zipped.length<bytes.length)compressed=zipped;
  }
  let binary='';
  for(let i=0;i<compressed.length;i+=8192)binary+=String.fromCharCode(...compressed.subarray(i,i+8192));
  const token=btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  if(token.length>maxLinkData)throw Error(tooLong);
  const site=location.protocol==='file:'?publishedSite:location.origin+location.pathname;
  return site+fragmentPrefix+token;
}

async function inflateLink(bytes,format){
  if(!window.DecompressionStream)throw Error('Open this link in a browser with decompression support.');
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format)).getReader();
  const chunks=[];
  let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>maxRouteBytes){await reader.cancel();throw Error('Route data exceeds the link limit.');}
    chunks.push(value);
  }
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
async function decodeRoute(hash){
  const legacy=hash.startsWith(legacyPrefix);
  if(!legacy&&!hash.startsWith(fragmentPrefix))throw Error('Unsupported share link version.');
  const token=hash.slice((legacy?legacyPrefix:fragmentPrefix).length);
  if(token.length>maxLinkData||!/^[A-Za-z0-9_-]+$/.test(token))throw Error('Invalid or incomplete link.');
  const binary=atob(token.replaceAll('-','+').replaceAll('_','/'));
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  // Plain V2 arrays start with '['. Compressed arrays have a zlib header.
  const raw=!legacy&&binary[0]==='['?bytes:await inflateLink(bytes,legacy?'gzip':'deflate');
  const data=legacy?JSON.parse(new TextDecoder().decode(raw)):expandPlan(unpackBytes(raw));
  if(!['route','replay'].includes(data.kind)||typeof data.play!=='boolean'||
     typeof data.model!=='string'||!data.route?.length||typeof data.settings?.intro!=='boolean'||
     !Number.isFinite(data.target)||data.target<0||data.target>600)throw Error('Incomplete route.');
  for(const key of ['speed','jitter','limit','previous','burst','seed']){
    if(!Object.hasOwn(data.settings,key)){
      if(data.kind==='replay')throw Error('Missing replay settings.');
      data.settings[key]=key==='speed'?6:Number($(key).defaultValue);
    }
  }
  return data;
}

let shareSource,linkRequest=0;
function namedLink(data,url){
  // Keep user-supplied names inside one Markdown label and avoid mentions.
  const name=data.name.replace(/[\[\]<>@*_~`|\\\r\n]/g,' ').replace(/\s+/g,' ').trim()||'Frigate route';
  const label=data.kind==='replay'?name+' · Replay seed '+data.settings.seed:name;
  return '['+label+']('+url.replaceAll('(','%28').replaceAll(')','%29')+')';
}
function replayShareButton(seed){
  const button=document.createElement('button');
  button.className='shareReplay';button.textContent='Share replay';
  button.setAttribute('aria-label','Share replay for seed '+seed);
  button.onclick=()=>openShare(trialPlan(seed),true);
  return button;
}
function openShare(source,replay=false){
  if(!source.route.length){notice('Add a waypoint before sharing.');return;}
  if(source.route.length>maxRouteStops){notice('Routes can have up to '+maxRouteStops+' waypoints.');return;}
  shareSource={...source,kind:replay?'replay':'route',model:modelId};
  $('shareTitle').textContent=replay?'Share replay':'Share route';
  $('shareName').value=controlLabel(source.name||presets[source.preset]?.name||'Custom route',source.settings.intro);
  for(const id of ['shareSettings','shareSeed']){
    $(id).checked=true;$(id).disabled=replay;
  }
  $('sharePlay').checked=replay;
  $('shareDialog').showModal();
  refreshLink();
}
async function refreshLink(){
  const request=++linkRequest, data=structuredClone(shareSource);
  data.name=$('shareName').value.trim()||'Custom route';
  data.play=$('sharePlay').checked;
  if(!$('shareSettings').checked){
    for(const key of ['speed','jitter','limit','previous','burst','physics'])delete data.settings[key];
  }
  if(!$('shareSeed').checked)delete data.settings.seed;
  const count=data.route.length;
  $('shareSummary').textContent=data.settings.difficulty+' · '+count+' waypoint'+(count===1?'':'s')+
    (data.settings.seed==null?'':' · Seed '+data.settings.seed);
  $('shareDetails').textContent=data.kind==='replay'?'The replay starts at mission time zero with this trial’s settings and seed.':
    'The link always includes difficulty, intro and time target. Omitted settings use the simulator defaults.';
  const status=$('shareStatus'),field=$('shareLink');
  status.className='';status.textContent='Preparing link…';field.value='';
  $('copyLink').disabled=true;
  try{
    const url=await encodeRoute(data);
    if(request!==linkRequest)return;
    field.value=$('shareMarkdown').checked?namedLink(data,url):url;
    $('copyLink').disabled=false;
    status.textContent=field.value.length.toLocaleString()+' characters'+(field.value.length>2000?
      ' · Long link. Use JSON if it won’t fit.':'');
  }catch(err){
    if(request!==linkRequest)return;
    status.className='error';status.textContent=err.message;
  }
}
$('share').onclick=()=>openShare(plan());
for(const id of ['shareName','shareSettings','shareSeed','sharePlay','shareMarkdown'])$(id).oninput=refreshLink;
$('shareLink').onclick=e=>e.target.select();
$('copyLink').onclick=async()=>{
  const field=$('shareLink'),request=linkRequest;
  try{
    await navigator.clipboard.writeText(field.value);
    if(request===linkRequest)$('shareStatus').textContent='Link copied';
  }catch{
    if(request!==linkRequest)return;
    field.focus();field.select();
    $('shareStatus').textContent='Link selected. Use Copy or Ctrl/Cmd+C.';
  }
};

// Local saves use the same validated plan as imports. Never write to storage
// merely because someone opened a link.
const savedPrefix='frigate.saved.v1.';
const library=document.createElement('optgroup');
library.label='Saved routes';$('preset').append(library);
function listSaved(){
  library.replaceChildren();
  try{
    const names=Object.keys(localStorage).filter(k=>k.startsWith(savedPrefix)).map(k=>k.slice(savedPrefix.length)).sort();
    for(const name of names){
      let intro=false;
      try{intro=JSON.parse(localStorage.getItem(savedPrefix+name))?.settings?.intro;}catch{}
      library.append(new Option(controlLabel(name,intro),'saved:'+name));
    }
  }catch{} // JSON downloads remain available without browser storage.
  library.hidden=!library.children.length;
}
function selectSaved(name){
  setRouteName(name);
  $('preset').value='saved:'+name;
  $('demo').disabled=false;
}
function loadSavedRoute(key){
  const name=key.slice(6);
  try{
    const data=JSON.parse(localStorage.getItem(savedPrefix+name));
    restore(data);selectSaved(name);showModelWarning(data.model);tab('editor');
  }catch{
    $('preset').value='';$('demo').disabled=true;
    notice('Could not open the saved route in this browser.');
  }
}
function saveDialog(event){
  const saveToEditor=event.currentTarget===$('keepRoute');
  $('saveError').hidden=true;
  $('deleteLocal').hidden=!$('preset').value.startsWith('saved:');
  $('filename').value=(routeName||$('filename').value).slice(0,100);
  $('filename').onkeydown=e=>{
    if(saveToEditor&&e.key==='Enter'&&!e.isComposing){
      e.preventDefault();$('saveLocal').click();
    }
  };
  $('saveDialog').showModal();$('filename').select();
}
$('save').onclick=$('keepRoute').onclick=saveDialog;
$('saveLocal').onclick=()=>{
  const name=$('filename').value.trim();
  if(!name){$('filename').focus();return;}
  if(route.length>maxRouteStops){
    $('saveError').hidden=false;
    $('saveError').textContent='Routes can have up to '+maxRouteStops+' waypoints.';
    return;
  }
  try{
    const key=savedPrefix+name;
    if(localStorage.getItem(key)!=null&&!confirm('Replace the saved route “'+name+'” in this browser?'))return;
    localStorage.setItem(key,JSON.stringify({...plan(),name,model:modelId}));
    listSaved();selectSaved(name);$('saveDialog').close();notice('Saved to this browser’s route selector.');
  }catch{
    $('saveError').hidden=false;
    $('saveError').textContent='Browser storage is full or unavailable. Download JSON to keep a copy.';
  }
};
$('deleteLocal').onclick=()=>{
  if(!$('preset').value.startsWith('saved:')||!confirm('Remove “'+routeName+'” from this browser? The current route stays open.'))return;
  try{
    localStorage.removeItem(savedPrefix+routeName);
    listSaved();$('preset').value='';$('demo').disabled=true;$('saveDialog').close();
  }catch{$('saveError').hidden=false;$('saveError').textContent='Browser storage is unavailable.';}
};
listSaved();

function showModelWarning(id){
  $('versionNotice').hidden=!id||id===modelId;
  $('versionNotice').textContent='This route was made with another simulator version. Replay results may differ.';
}
let opening=0;
async function openLinkedRoute(){
  const hash=location.hash,request=++opening;
  if(!hash.startsWith('#r='))return;
  try{
    const data=await decodeRoute(hash);
    if(request!==opening||location.hash!==hash)return;
    restore({...data,preset:''});
    $('sharedName').textContent=(data.kind==='replay'?'Replay · ':'')+(routeName||'Shared route');
    custom.textContent=$('sharedName').textContent;
    $('sharedRoute').hidden=false;
    showModelWarning(data.model);
    tab('editor');
    if(data.play)run(true);
  }catch(err){
    if(request!==opening)return;
    $('versionNotice').hidden=false;
    $('versionNotice').textContent='Could not open this shared link. '+err.message;
    tab('editor');
  }
}
window.addEventListener('hashchange',openLinkedRoute);
openLinkedRoute();
