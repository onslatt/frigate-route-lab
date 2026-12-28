importScripts('stage.js','world.js?v=9.5.1-bridge2','simulation.js?v=9.5.1-bridge2');
onmessage=({data:{snapshot,n}})=>{
  const route=compile(snapshot.route);
  for(let i=0;i<n;i++){
    const trial=new Simulation(route,{...snapshot.settings,seed:snapshot.settings.seed+i},false);
    while(!trial.done)trial.step();
    postMessage(trial.result());
  }
};
