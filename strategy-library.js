'use strict';
// Separate the read-only published catalog from this browser's copies and Saved routes.
const strategyLibrary=(()=>{
  const panel=$('strategyDialog'),list=$('strategyList'),preset=$('preset');
  const storageKey='frigate.strategyFolder.v1.'+location.pathname.replace(/index\.html$/,'');
  const site=new Map(),local=new Map();
  const groups=[['local','My strategies',local],['site','Strat Ideas',site]];
  const starts=['00A','00A intro','SA','SA intro'];
  const start=data=>data.settings.difficulty+(data.settings.intro?' intro':'');
  const publishedOrder=new Map(offlineRoutes.map(([path],i)=>[path,i]));
  const order=(a,b)=>starts.indexOf(start(a[1]))-starts.indexOf(start(b[1]))||
    (publishedOrder.get(a[0])??Infinity)-(publishedOrder.get(b[0])??Infinity)||
    a[0].localeCompare(b[0],undefined,{numeric:true});
  let siteStatus='Loading Strat Ideas…',localStatus='',storageStatus='';
  function status(){
    $('strategyStatus').textContent=[localStatus,storageStatus,siteStatus].filter(Boolean).join(' ');
  }
  function make(tag,text,cls){
    const node=document.createElement(tag);
    node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function entry(path,raw){
    if(!raw||!Array.isArray(raw.route)||!raw.route.length)throw Error('No route stops');
    const name=raw.name?.trim()||path.split('/').pop().replace(/\.json$/i,'').slice(0,100);
    const data=validateRoute({...raw,name,preset:''});
    data.name=controlLabel(name,data.settings.intro);
    return data;
  }
  function missionOrder(data){
    const events=[];
    for(const stop of data.route)for(const action of stop.actions){
      if(action.type==='kill'&&pairIds.includes(action.id))events.push(label(action.id));
      if(action.type==='defuse')events.push(action.target);
      if(action.type==='bug')events.push('tracker');
    }
    return events.length?[start(data),...events].join('/'):null;
  }
  function prepareIdea(data){
    // Standardize the flight hold on public copies only. Private imports retain
    // their exact action lists so the editor can also test missed throws.
    for(const {actions} of data.route){
      for(let i=0;i<actions.length;i++){
        // A backwards exit needs the live flight window. Preserve its planned actions.
        if(actions[i].type!=='bug'||actions[i].backpedal)continue;
        let next=i+1;
        while(['wait','quick'].includes(actions[next]?.type))next++;
        actions.splice(i+1,next-i-1,...trackerHold());
      }
    }
    return data;
  }
  function persist(){
    try{
      localStorage.setItem(storageKey,JSON.stringify([...local]));
      storageStatus='';
    }catch{storageStatus='Storage unavailable or full. Changes only apply to this tab.';}
  }
  function remove(path){
    if(!confirm('Remove “'+path+'” from My strategies in this browser?'))return;
    if(preset.value==='folder:local/'+path){preset.value='';$('demo').disabled=true;}
    local.delete(path);persist();localStatus='';refresh();
  }
  function open(key,play=false){
    const path=key.slice(key.indexOf('/')+1);
    const data=(key.startsWith('folder:site/')?site:local).get(path);
    try{
      if(!data)throw Error('This entry is no longer available.');
      restore(structuredClone(data));
      preset.value=key;$('demo').disabled=false;
      showModelWarning(data.model);
      tab('editor');
      if(panel.open)panel.close();
      if(play)run(true);
      if(matchMedia('(max-width:800px)').matches)document.querySelector('.workspace').scrollIntoView();
    }catch(err){
      const msg='Could not open '+path+' · '+err.message;
      if(panel.open){localStatus=msg;status();}
      else{preset.value='';$('demo').disabled=true;notice(msg);}
    }
  }
  function render(){
    const query=$('strategySearch').value.trim().toLowerCase(),filter=$('strategyFilter').value;
    list.replaceChildren();
    for(const [scope,title,collection] of groups){
      const matches=[...collection].filter(([path,d])=>
        (!filter||(filter==='00A'?d.settings.difficulty==='00A':start(d)===filter))&&
        (d.name+' '+path+' '+start(d)).toLowerCase().includes(query)).sort(order);
      if(!matches.length)continue;
      list.append(make('h3',title+' · '+matches.length));
      for(const [path,d] of matches){
        const key='folder:'+scope+'/'+path;
        const card=make('div','','strategyItem'),info=make('div','','strategyInfo');
        const name=make('strong',scope==='site'?d.settings.difficulty+' · '+d.name.replace(/^(00A|SA) /,''):d.name);
        name.title=path;info.append(name);
        const details=[start(d),d.settings.physics?'Realistic physics':'Route timing',d.route.length+' stops'];
        if(Number.isFinite(d.target))details.push('Goal '+clockLabel(d.target));
        info.append(make('div',details.join(' · ')));
        if(path.replace(/\.json$/i,'')!==d.name)info.append(make('div',path));
        card.append(info);
        for(const play of [false,true]){
          const label=play?'Play':'Open',button=make('button',label,play?'primary':'');
          button.setAttribute('aria-label',label+' '+d.name);
          button.onclick=()=>open(key,play);card.append(button);
        }
        if(scope==='local'){
          const button=make('button','×','removeLocal');
          button.title='Remove local copy';button.setAttribute('aria-label','Remove '+path);
          button.onclick=()=>remove(path);card.append(button);
        }
        list.append(card);
      }
    }
    if(!list.children.length)list.append(make('p',query||filter?'No matching strategies.':'No strategies loaded yet.'));
    status();
  }
  function refresh(){
    const selected=preset.value;
    for(const g of preset.querySelectorAll('[data-strategies]'))g.remove();
    for(const [scope,title,collection] of groups){
      if(!collection.size)continue;
      const group=document.createElement('optgroup');
      group.label=title;group.dataset.strategies=scope;
      for(const [path,d] of [...collection].sort(order)){
        const label=scope==='site'?d.name:controlLabel(path.replace(/\.json$/i,''),d.settings.intro);
        const title=label.replace(/^(00A|SA) /,'');
        group.append(new Option((scope==='site'?d.settings.difficulty:start(d))+' · '+title,'folder:'+scope+'/'+path));
      }
      preset.insertBefore(group,benchmarkGroup);
    }
    preset.value=selected;
    render();
  }
  function show(){
    if(!panel.open){run(false);panel.showModal();}
    render();
  }
  async function add(files){
    show();
    const json=Array.from(files).filter(f=>/\.json$/i.test(f.name));
    if(!json.length){localStatus='Choose a folder containing route JSON files.';status();return;}
    let added=0,same=0;
    const failed=[];
    for(const f of json){
      const path=f.webkitRelativePath||f.name;
      try{
        const data=entry(path,JSON.parse((await f.text()).replace(/^\uFEFF/,'')));
        let key=path,n=1;
        while(local.has(key)&&JSON.stringify(local.get(key))!==JSON.stringify(data))
          key=path.replace(/\.json$/i,' ('+(++n)+').json');
        if(local.has(key)){same++;continue;}
        local.set(key,data);added++;
      }catch{failed.push(path);}
    }
    if(added)persist();
    localStatus=added+' added.'+(same?' '+same+' already here.':'')+
      (failed.length?' Skipped '+failed.length+' invalid file(s) · '+failed.slice(0,3).join(', '):'');
    $('strategyFilter').value='';$('strategySearch').value='';refresh();
  }
  // A partial Pages upload can leave the two pre-fix JSON files on the server.
  // Use the bundle only when the complete file matches the retired revision.
  function publishedFile(path,raw){
    if(!/^00A T5 T[46] E T2 T3 H T1 B[.]json$/.test(path))return raw;
    const bundled=offlineRoutes[publishedOrder.get(path)]?.[1];
    if(!bundled)return raw;
    const prior=structuredClone(bundled);
    Object.assign(prior.route.at(-2),{x:-10,z:-52,t:1827});
    return JSON.stringify(raw)===JSON.stringify(prior)?bundled:raw;
  }
  async function published(){
    let entries=offlineRoutes;
    if(location.protocol!=='file:'){
      try{
        const response=await fetch('strategy-index.txt',{cache:'no-cache'});
        if(!response.ok)throw Error('Missing catalog');
        const lines=(await response.text()).split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
        if(lines.shift()!=='Frigate strategies v1')throw Error('Unbuilt catalog');
        const paths=lines.map(line=>JSON.parse(line));
        entries=[];
        let failures=0;
        // Bound parallel requests, including on larger collections.
        for(let i=0;i<paths.length;i+=6){
          await Promise.all(paths.slice(i,i+6).map(async path=>{
            try{
              const parts=path.split('/');
              if(!/\.json$/i.test(path)||parts.some(p=>!p||p==='.'||p==='..'))throw Error('Invalid path');
              const response=await fetch('strategies/'+parts.map(encodeURIComponent).join('/'),{cache:'no-cache'});
              if(!response.ok)throw Error('Unavailable');
              entries.push([path,publishedFile(path,await response.json())]);
            }catch{failures++;}
          }));
        }
        siteStatus=failures?failures+' published file(s) could not be read.':'';
      }catch{siteStatus='Using the bundled strategies. Automatic updates need the GitHub Pages Jekyll build.';}
    }else siteStatus='';
    let invalid=0;
    // Keep the curated version even when old files remain on the host.
    // Sort before grouping so network completion order never decides a tie.
    const curated=new Set(offlineRoutes.map(([path])=>path)),seen=new Set();
    const sorted=entries.slice().sort(([a],[b])=>Number(curated.has(b))-Number(curated.has(a))||a.localeCompare(b));
    const retired=new Set(["00a all six.json","00a bridge approach.json","00a skip t4.json","00a upper pairs.json","sa console.json"]);
    for(const [path,raw] of sorted){
      if(retired.has(path.split('/').pop().toLowerCase()))continue;
      try{
        const data=entry(path,structuredClone(raw)),key=missionOrder(data);
        if(key&&seen.has(key))continue;
        site.set(path,prepareIdea(data));
        if(key)seen.add(key);
      }catch{invalid++;}
    }
    if(invalid)siteStatus+=' Skipped '+invalid+' invalid published route(s).';
    refresh();
  }
  try{
    const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
    for(const [path,data] of saved){
      try{local.set(path,entry(path,data));}catch{}
    }
  }catch{storageStatus='Local copies could not be read.';}
  $('browseStrategies').onclick=show;
  $('strategySearch').oninput=render;
  $('strategyFilter').onchange=render;
  $('addFolder').hidden=!('webkitdirectory' in $('localFolder'));
  for(const [button,input] of [['addFolder','localFolder'],['addFiles','localFiles']]){
    $(button).onclick=()=>$(input).click();
    $(input).onchange=()=>{
      const files=Array.from($(input).files);$(input).value='';
      if(files.length)return add(files);
    };
  }
  panel.addEventListener('dragover',e=>{e.preventDefault();panel.classList.add('dragging');});
  panel.addEventListener('dragleave',()=>panel.classList.remove('dragging'));
  panel.addEventListener('drop',e=>{
    e.preventDefault();panel.classList.remove('dragging');add(e.dataTransfer.files);
  });
  panel.addEventListener('paste',e=>{
    if(e.clipboardData.files.length){e.preventDefault();add(e.clipboardData.files);}
    else{
      const text=e.clipboardData.getData('text/plain').trim();
      if(text.startsWith('{')&&text.includes('"route"')){
        e.preventDefault();add([new File([text],'Pasted route.json')]);
      }
    }
  });
  refresh();
  const ready=published();
  return {add,open,ready};
})();
