'use strict';
// The US end screen (front.c) reports integer missiontimer / 60.
// This proxy includes waiting at the last stop. Gadgets are tracked separately.
function readyByDisplay(rows,target){
  return rows.filter(r=>r.route!=null&&r.objective!=null&&Math.floor(Math.max(r.route,r.objective))<=target).length;
}
function clockLabel(seconds){
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
function percent(x){
  return (100*x).toFixed(x>0&&x<.01||x>.99&&x<1?2:1)+'%';
}
// Keep full precision until display. The nearest rank is an observed time.
function stats(list){
  const a=list.filter(Number.isFinite).sort((x,y)=>x-y),n=a.length;
  const rank=p=>a[Math.ceil(n*p)-1]??null;
  return {a,n,min:a[0]??null,p10:rank(.1),median:rank(.5),
    mean:n?a.reduce((s,x)=>s+x,0)/n:null};
}

// All columns share bin edges. Use the entire batch as denominator so a
// route with one quick completion cannot look like a consistently fast one.
function distributions(series,target,count=24){
  const groups=series.map(values=>({...stats(values),total:values.length}));
  const nonempty=groups.filter(g=>g.n);
  const start=nonempty.length?Math.floor(Math.min(...nonempty.map(g=>g.min))):0;
  const end=nonempty.length?Math.max(start+1,Math.ceil(Math.max(...nonempty.map(g=>g.a.at(-1))))):1;
  const step=(end-start)/count;
  let peak=0;
  for(const g of groups){
    g.bins=Array(count).fill(0);
    g.met=0;
    for(const x of g.a){
      const bin=Math.min(count-1,Math.floor((x-start)/step));
      peak=Math.max(peak,++g.bins[bin]/g.total);
      if(x<=target)g.met++;
    }
    g.iqr=g.n?g.a[Math.ceil(g.n*.75)-1]-g.a[Math.ceil(g.n*.25)-1]:null;
  }
  return {groups,start,end,step,peak};
}

function hostageStats(rows,k){
  // Use the same successful escapes for all travel and traffic averages.
  const escapes=rows.filter(r=>Number.isFinite(r[k+'Escape']));
  const times=stats(escapes.map(r=>r[k+'Escape']));
  const travel=stats(escapes.map(r=>r[k+'Travel']));
  const mean=field=>escapes.length?escapes.reduce((s,r)=>s+r[k+field],0)/escapes.length:null;
  const fastest=(field,t)=>t==null?null:escapes.find(r=>r[k+field]===t).seed;
  return {k,times,travel,first:fastest('Escape',times.min),quickest:fastest('Travel',travel.min),
    gap:travel.n?Math.max(0,travel.mean-travel.min):null,
    traffic:mean('Traffic'),blocked:mean('Blocked'),retry:mean('PadRetry'),
    detour:mean('Detour'),guards:mean('GuardBlock')};
}

function batchCSV(rows){
  // These fields depend on the complete batch, so keep replay rows intact.
  const keys=Object.keys(rows[0]);
  const hosts=hostageIds.map(id=>hostageStats(rows,label(id)));
  const header=keys.concat(hosts.flatMap(({k})=>[k+'BestTravel',k+'Gap']));
  return [header.join(','),...rows.map(r=>{
    const values=keys.map(k=>r[k]);
    for(const {k,travel} of hosts){
      const duration=r[k+'Travel'];
      values.push(travel.min,duration==null?null:Math.round((duration-travel.min)*60)/60);
    }
    return values.join(',');
  })].join('\r\n');
}
