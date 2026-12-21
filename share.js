'use strict';

// Increment the model ID for changes that can affect seeded results.
// The fragment version describes the encoding, independent of the model.
const modelId='1', fragmentPrefix='#r=1.';
const publishedSite='https://onslatt.github.io/frigate-route-lab/';
const maxLinkData=131072, maxRouteBytes=1024*1024;

async function encodeRoute(data){
  if(!window.CompressionStream)throw Error('This browser cannot compress links. Use Save route to download JSON.');
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  const tooLong='This route is too large for a link. Use Save route to download JSON.';
  if(bytes.length>maxRouteBytes)throw Error(tooLong);
  const stream=new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const compressed=new Uint8Array(await new Response(stream).arrayBuffer());
  let binary='';
  for(let i=0;i<compressed.length;i+=8192)binary+=String.fromCharCode(...compressed.subarray(i,i+8192));
  const token=btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  if(token.length>maxLinkData)throw Error(tooLong);
  const site=location.protocol==='file:'?publishedSite:location.origin+location.pathname;
  return site+fragmentPrefix+token;
}

async function decodeRoute(hash){
  if(!hash.startsWith(fragmentPrefix))throw Error('Unsupported share link version.');
  if(!window.DecompressionStream)throw Error('Open this link in a browser with gzip decompression support.');
  const token=hash.slice(fragmentPrefix.length);
  if(token.length>maxLinkData||!/^[A-Za-z0-9_-]+$/.test(token))throw Error('Invalid or incomplete link.');
  const binary=atob(token.replaceAll('-','+').replaceAll('_','/'));
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks=[];
  let size=0;
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>maxRouteBytes){await reader.cancel();throw Error('Route data exceeds the link limit.');}
    chunks.push(value);
  }
  const data=JSON.parse(await new Blob(chunks).text());
  if(!['route','replay'].includes(data.kind)||typeof data.play!=='boolean'||
     typeof data.model!=='string'||!data.route?.length||typeof data.settings?.intro!=='boolean'||
     !Number.isFinite(data.target)||data.target<0||data.target>600)throw Error('Incomplete route.');
  for(const key of ['speed','jitter','limit','previous','burst','seed']){
    if(!Object.hasOwn(data.settings,key)){
      if(data.kind==='replay')throw Error('Missing replay settings.');
      data.settings[key]=Number($(key).defaultValue);
    }
  }
  return data;
}

let shareSource,linkRequest=0;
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
  $('shareName').value=source.name||presets[source.preset]?.name||'Custom route';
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
    for(const key of ['speed','jitter','limit','previous','burst'])delete data.settings[key];
  }
  if(!$('shareSeed').checked)delete data.settings.seed;
  const count=data.route.length;
  $('shareSummary').textContent=data.settings.difficulty+' · '+count+' waypoint'+(count===1?'':'s')+
    (data.settings.seed==null?'':' · Seed '+data.settings.seed);
  $('shareDetails').textContent=data.kind==='replay'?'The replay starts at mission time zero with this trial’s settings and seed.':
    'The link always includes difficulty, intro and time target. Omitted settings use the simulator defaults.';
  const status=$('shareStatus'),field=$('shareLink');
  status.className='';status.textContent='Preparing link…';field.value='';$('copyLink').disabled=true;
  try{
    const url=await encodeRoute(data);
    if(request!==linkRequest)return;
    field.value=url;$('copyLink').disabled=false;
    status.textContent=url.length>2000?'Long link · Some apps may truncate it.':url.length.toLocaleString()+' characters';
  }catch(err){
    if(request!==linkRequest)return;
    status.className='error';status.textContent=err.message;
  }
}
$('share').onclick=()=>openShare(plan());
for(const id of ['shareName','shareSettings','shareSeed','sharePlay'])$(id).oninput=refreshLink;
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
    for(const name of names)library.append(new Option(name,'saved:'+name));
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
