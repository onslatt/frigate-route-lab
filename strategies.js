'use strict';
function controlLabel(name,intro){
  return intro&&!name.includes('(2.3)')?name.slice(0,94).trimEnd()+' (2.3)':name;
}
// Two quick pauses run during flight. The first starts one update after release.
function trackerHold(){
  const seconds=Number(((trackerFlightTicks-dt-2*quickTicks)/60).toFixed(2));
  return [{type:'quick'},{type:'quick'},{type:'wait',seconds}];
}
// Keep the original URL keys working. The menu uses the merged Strat Ideas catalog.
// All legs use automatic speed. Go straight to the boat after the last objective.
const searchStrategies=(()=>{
  const stop=(point,...actions)=>{
    const {x,z,t}=typeof point==='number'?World.pads[point]:point;
    return {x,z,t,seconds:0,actions};
  };
  const kill=(id,shots=2,onSight=true,part='chest')=>({type:'kill',id,shots,part,onSight});
  const equip=item=>({type:'equip',item,seconds:0});
  const wait=seconds=>({type:'wait',seconds});
  const gun=()=>({type:'switch',item:'D5K'});
  const tracker=(...after)=>stop(157,equip('Tracker'),{type:'bug'},...trackerHold(),...after);
  const engine=(...before)=>stop(defusePosition('engine'),...before,{type:'defuse',target:'engine'});
  const bridge=()=>stop(defusePosition('bridge'),{type:'defuse',target:'bridge'});
  const pipe=()=>stop(World.pipeCentre,wait(1.5));
  const bombs=()=>[engine(equip('Defuser')),pipe(),bridge()];
  function upper(detour){
    const n=detour?1:2;
    return [
      stop(83,kill(1,n)),stop(detour?71:70,kill(9,n)),stop(68,kill(15,n)),
      stop(World.tiles[1289],kill(20,n)),stop(detour?108:World.tiles[736],kill(28,n)),
      ...(detour?[stop(World.tiles[1084],wait(4/60))]:[]),
      ...bombs(),tracker(),stop(176)
    ];
  }
  function earlyBug(clear){
    const n=clear?2:1;
    return [
      stop(83,kill(1,n)),tracker(),stop(67,gun(),kill(15,n)),stop(69,kill(9,n)),
      ...(clear?[stop(88,kill(31,1,true,'head')),stop(100,kill(19))]:[]),
      stop(103,kill(20,n)),...bombs(),stop(176)
    ];
  }
  function intro(){
    return [
      stop(143),stop(131),stop(62,kill(8)),tracker(gun()),
      stop({x:-248,z:-1577,t:World.pads[66].t},kill(2,2,false),kill(0,2,false),kill(1,2,false)),
      stop(67,kill(15)),stop(69,kill(9)),stop(73),stop(88,kill(31)),stop(100,kill(19)),
      stop(103,kill(20)),stop(119,kill(22)),stop(117,equip('Defuser')),stop(114),
      engine(),stop(120),pipe(),stop(89),stop(73),stop(140),stop(82),bridge(),stop(135),stop(176)
    ];
  }
  function strategy(id,target,seed,route){
    const difficulty=id.startsWith('00-')?'00A':'SA';
    return [id,{version:1,preset:id,name:controlLabel(id.replaceAll('-',' '),id.startsWith('SA-Intro-')),target,route,
      settings:{difficulty,intro:id.startsWith('SA-Intro-'),seed,limit:180,speed:5.5,jitter:10,previous:0,burst:3}}];
  }
  return Object.fromEntries([
    strategy('00-Upper-pairs',60,7021288,upper(false)),
    strategy('00-Upper-detour',63,7020702,upper(true)),
    strategy('SA-Clear',54,7020448,earlyBug(true)),
    strategy('SA-Bug-wait',57,7020707,earlyBug(false)),
    strategy('SA-Intro-short',54,7020885,intro()),
    strategy('SA-Intro-long',57,7021692,intro())
  ]);
})();

// The original video template stays calibrated. This copy uses the search settings.
const autoPresets=(()=>{
  const route=recordRouteV2('ace00');
  for(const s of route){
    delete s.arrival;
    s.seconds=0;
    for(const a of s.actions)if(a.type==='equip'){delete a.ticks;a.seconds=0;}
  }
  const aceAuto={version:1,preset:'aceAuto',name:'Perfect Ace · automatic',target:63,route,
    settings:{difficulty:'00A',intro:false,seed:25969657,limit:180,speed:5.5,jitter:10,previous:0,burst:3}};
  return {...searchStrategies,aceAuto};
})();
