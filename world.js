// Coordinates are unscaled stage units. A point carries a tile index to disambiguate decks.
const World = (() => {
  const scale=.44757429, npcRadius=20*scale, height=180*scale;
  const dist = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  const mix = (a,b,f) => ({x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f});
  const side = (p,a,b) => (p.x-a.x)*(b.z-a.z)-(p.z-a.z)*(b.x-a.x);
  const slots = new Map(), names = new Map();
  let slot=16;
  const tiles = stage.tiles.map(([id,room,...raw],t)=>{
    names.set(id,t);
    slots.set(slot,t);
    const v=[];
    for(let i=0;i<raw.length;i+=4) v.push({x:raw[i],y:raw[i+1],z:raw[i+2],link:raw[i+3]});
    slot+=v.length+1;
    const mean=k=>v.reduce((s,p)=>s+p[k],0)/v.length;
    return {id,room,t,v,x:mean('x'),z:mean('z'),y:mean('y')};
  });
  for(const tile of tiles){
    const v=tile.v;
    tile.edges=v.map((a,i)=>{
      const b=v[(i+1)%v.length];
      return {a,b,to:slots.get(a.link),sign:Math.sign(side(tile,a,b))};
    });
    tile.deck=tile.y>255?0:tile.y>105?1:tile.y>-40?2:3;
    tile.flat=tile.edges.every(e=>Math.abs(side(tile,e.a,e.b))<1e-7);
    tile.concave=!tile.flat&&tile.edges.some(e=>v.some(p=>side(p,e.a,e.b)*e.sign< -1e-6));
  }
  // Vertical risers project to lines. Contract them while retaining the overlapping
  // interval of each portal (a stair can split into several different tiles).
  for(const tile of tiles.filter(t=>!t.flat)){
    tile.edges=tile.edges.flatMap(e=>{
      if(!tiles[e.to]?.flat)return [e];
      const k=Math.abs(e.a.x-e.b.x)>Math.abs(e.a.z-e.b.z)?'x':'z';
      const u=p=>(p[k]-e.a[k])/(e.b[k]-e.a[k]);
      const out=[], seen=new Set([tile.t]);
      function visit(i,lo,hi){
        if(seen.has(i)||hi-lo<1e-7)return;
        if(!tiles[i].flat){
          out.push({...e,a:mix(e.a,e.b,lo),b:mix(e.a,e.b,hi),to:i});
          return;
        }
        seen.add(i);
        for(const f of tiles[i].edges)if(f.to!=null)
          visit(f.to,Math.max(lo,Math.min(u(f.a),u(f.b))),Math.min(hi,Math.max(u(f.a),u(f.b))));
        seen.delete(i);
      }
      visit(e.to,0,1);
      return out.length?out:[{...e,to:undefined}];
    });
  }
  function contains(tile,p){
    if(tile.concave){
      let inside=false;
      for(const {a,b} of tile.edges){
        if(Math.abs(side(p,a,b))<1e-6&&(p.x-a.x)*(p.x-b.x)+(p.z-a.z)*(p.z-b.z)<=1e-6)return true;
        if((a.z>p.z)!==(b.z>p.z)&&p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x)inside=!inside;
      }
      return inside;
    }
    return !tile.flat && tile.edges.every(e=>side(p,e.a,e.b)*e.sign>=-1e-6);
  }
  function locate([x,y,z,dx,dy,dz,id]){
    let t=names.get(id);
    if(t==null || !contains(tiles[t],{x,z})){
      const h=tiles[t]?.y??y;
      const options=tiles.filter(t=>contains(t,{x,z})).sort((a,b)=>Math.abs(a.y-h)-Math.abs(b.y-h));
      if(options.length)t=options[0].t;
    }
    return {x,z,t,dx,dz,padY:y};
  }
  const pads=stage.pads.map(locate);
  // setupDoor starts on the named STAN tile, even if another floor at this
  // X/Z is closer to the object height. Do not move a prop to that other room.
  const doors=stage.doors.map((d,i)=>{
    const p=locate(d), at=u=>({x:p.x+d[7]*u,z:p.z+d[8]*u});
    const center=at((d[9]+d[10])/2);
    return {...center,t:p.t,i,a:at(d[9]),b:at(d[10]),bottom:p.padY+d[18],top:p.padY+d[19],index:d[20],pad:d[21]};
  }).filter(d=>d.bottom<tiles[d.t].y+height&&d.top>tiles[d.t].y);
  const objects=stage.objects.map(([index,model,pad,x,y,z,dx,dy,dz,id,...box])=>{
    const p=locate([x,y,z,dx,dy,dz,id]);
    const l=Math.hypot(dx,dz),ux=dz/l,uz=-dx/l;
    // The console, desk, chair, crate and engine axes come from their bound
    // pads. Only the aircraft and deck weapons lack boxes in the setup.
    const proxy=box.length===1;
    if(proxy){
      y=tiles[p.t].y;
      const r=box[0]*scale, w=r*(model==='tiger' ? .17 : .34), h=r*(model==='tiger' ? .48 : .38);
      box=[-w,w,0,r,-h,h];
    }
    const [left,right,base,top,back,front]=box;
    const at=(u,v)=>({x:x+u*ux-v*uz,z:z+u*uz+v*ux});
    const point=at((left+right)/2,(back+front)/2);
    const w=(right-left)/2,h=(front-back)/2;
    return {...point,index,model,pad,proxy,t:p.t,ux,uz,w,h,
      bottom:y+base,top:y+top,extent:Math.hypot(w,h),
      corners:[at(left,back),at(left,front),at(right,front),at(right,back)]};
  });
  function obstruction(a,b,r=0,base=0,span=height){
    const y=tiles[a.t].y+base,dy=tiles[b.t].y-tiles[a.t].y;
    const dx=b.x-a.x,dz=b.z-a.z;
    for(const o of objects){
      if(o.top<=Math.min(y,y+dy)||o.bottom>=Math.max(y,y+dy)+span)continue;
      const x=a.x-o.x,z=a.z-o.z,extent=o.extent+Math.SQRT2*r;
      if(Math.abs(x)>extent+Math.abs(dx)||Math.abs(z)>extent+Math.abs(dz))continue;
      let lo=0,hi=1;
      // Intersect the entire segment in the pad's local coordinate frame.
      for(let i=0;i<2;i++){
        const u=i?-o.uz:o.ux,v=i?o.ux:o.uz;
        const s=x*u+z*v,d=dx*u+dz*v,limit=(i?o.h:o.w)+r;
        if(Math.abs(d)<1e-9){if(Math.abs(s)>limit){hi=-1;break;}}
        else{
          const f=(-limit-s)/d,g=(limit-s)/d;
          lo=Math.max(lo,Math.min(f,g));hi=Math.min(hi,Math.max(f,g));
          if(lo>hi)break;
        }
      }
      if(lo<=hi&&o.bottom<Math.max(y+dy*lo,y+dy*hi)+span&&o.top>Math.min(y+dy*lo,y+dy*hi))return o;
    }
  }
  // Follow the segment across linked STAN edges. A wall or another floor rejects it.
  function trace(a,b,rooms,segments,clearance=0){
    let t=a.t, last=-1e-7;
    for(let n=0;n<150;n++){
      const tile=tiles[t];
      if(clearance&&clipsWall(tile,a,b,clearance))return false;
      if(rooms)rooms.add(tile.room);
      if(t===b.t){
        if(segments)segments.push({a:mix(a,b,Math.max(0,last)),b,deck:tile.deck});
        return true;
      }
      let exit=Infinity, to;
      for(const e of tile.edges){
        const end=side(b,e.a,e.b)*e.sign;
        if(end>1e-7)continue;
        const start=side(a,e.a,e.b)*e.sign;
        if(start<=end)continue;
        const f=start/(start-end);
        if(f>last+1e-9 && f<exit){
          const p=mix(a,b,f);
          if((p.x-e.a.x)*(p.x-e.b.x)+(p.z-e.a.z)*(p.z-e.b.z)>1e-5)continue;
          exit=f;to=e.to;
        }
      }
      if(to==null||exit>1.0000001)return false;
      if(segments)segments.push({a:mix(a,b,Math.max(0,last)),b:mix(a,b,exit),deck:tile.deck});
      last=exit;t=to;
    }
    return false;
  }
  function crosses(a,b,d){
    return Math.abs(tiles[a.t].y-tiles[d.t].y)<85 &&
      side(a,d.a,d.b)*side(b,d.a,d.b)<=0 && side(d.a,a,b)*side(d.b,a,b)<=0 &&
      Math.abs(side(a,d.a,d.b)-side(b,d.a,d.b))>1e-5;
  }
  function search(nodes,start,end,neighbors){
    if(start===end)return [start];
    const open=new Set([start]),cost=[],score=[],prev=[];
    cost[start]=score[start]=0;
    while(open.size){
      let i;
      for(const j of open)if(i==null||score[j]<score[i])i=j;
      if(i===end){
        const path=[i];
        while(i!==start)path.push(i=prev[i]);
        return path.reverse();
      }
      open.delete(i);
      for(const j of neighbors(i)){
        const g=cost[i]+dist(nodes[i],nodes[j]);
        if(g>=(cost[j]??Infinity))continue;
        cost[j]=g;score[j]=g+dist(nodes[j],nodes[end]);prev[j]=i;open.add(j);
      }
    }
    return [];
  }
  const neighbors=tiles.map(t=>t.edges.map(e=>e.to).filter(i=>i!=null));
  const routes=new Map();
  function floorPath(a,b){
    if(trace(a,b))return [b];
    const key=a.t*tiles.length+b.t;
    if(routes.size>25000)routes.clear();
    if(!routes.has(key))routes.set(key,search(tiles,a.t,b.t,i=>neighbors[i]));
    const route=routes.get(key);
    if(!route.length)return [];
    const points=[];
    for(let j=1;j<route.length;j++){
      const t=route[j], e=tiles[route[j-1]].edges.find(e=>e.to===t);
      const mid=mix(e.a,e.b,.5);
      for(const k of [route[j-1],t])points.push({...mix(mid,tiles[k],.025),t:k});
    }
    points.push(b);
    const out=[];
    for(let k=0;k<points.length;){
      let l=points.length-1;
      while(l>k&&!trace(a,points[l]))l--;
      out.push(a=points[l]);k=l+1;
    }
    return out;
  }
  function distanceSquared(p,a,b){
    const x=b.x-a.x,z=b.z-a.z;
    const u=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)));
    return (p.x-a.x-u*x)**2+(p.z-a.z-u*z)**2;
  }
  // Only look across linked portals. Other decks can share exactly the same XZ.
  function walls(tile){
    if(tile.walls)return tile.walls;
    const queue=[tile],seen=new Set(queue),out=[];
    const range=Math.max(...tile.v.map(p=>dist(p,tile)))+14;
    for(const t of queue)for(const e of t.edges){
      if(distanceSquared(tile,e.a,e.b)>range*range)continue;
      if(e.to==null)out.push(e);
      else if(!seen.has(tiles[e.to])){seen.add(tiles[e.to]);queue.push(tiles[e.to]);}
    }
    return tile.walls=out;
  }
  const pipeLine=x=>-1127+(x-140)*.12;
  const pipeGap=[108,140,172].map(x=>{
    const p={x,z:pipeLine(x)};
    p.t=tiles.find(t=>(t.room===16||t.room===18)&&contains(t,p)).t;
    return p;
  });
  function clipsWall(tile,a,b,r){
    for(const e of walls(tile)){
      const u=e.a,v=e.b;
      // The middle pipe slit in room 16 is narrower than Bond. Only the
      // short centred crossing can pass the two facing pipe edges.
      const gap=p=>p.x>=105&&p.x<=177&&Math.abs(p.z-pipeLine(p.x))<2;
      if(tile.y===181&&u.x>=129&&u.x<=149&&v.x>=129&&v.x<=149&&
        u.z>=-1149&&u.z<=-1105&&v.z>=-1149&&v.z<=-1105&&gap(a)&&gap(b))continue;
      if(distanceSquared(a,u,v)<r*r||distanceSquared(b,u,v)<r*r||
        distanceSquared(u,a,b)<r*r||distanceSquared(v,a,b)<r*r)return true;
    }
    return false;
  }
  const walkable=(a,b,r)=>trace(a,b,null,null,r>npcRadius?r:0)&&!obstruction(a,b,r);
  const cornerCache=new Map();
  function corners(radius){
    if(cornerCache.has(radius))return cornerCache.get(radius);
    const out=[];
    for(const o of objects){
      const sides=[[-1,-1],[-1,1],[1,-1],[1,1]];
      // A long engine housing spans several separate STAN passages.
      for(let d=40;d<2*o.w;d+=40)sides.push([d/o.w-1,-1],[d/o.w-1,1]);
      for(let d=40;d<2*o.h;d+=40)sides.push([-1,d/o.h-1],[1,d/o.h-1]);
      for(const [u,v] of sides){
        const x=u*(o.w+radius+1),z=v*(o.h+radius+1);
        const p={x:o.x+x*o.ux-z*o.uz,z:o.z+x*o.uz+z*o.ux};
        const tile=tiles.find(t=>Math.abs(t.y-tiles[o.t].y)<35&&contains(t,p));
        if(!tile)continue;
        p.t=tile.t;
        if(!obstruction(p,p,radius))out.push(p);
      }
    }
    cornerCache.set(radius,out);
    return out;
  }
  let graph;
  function bondPath(a,b,r){
    if(!walkable(a,a,r)||!walkable(b,b,r))return [];
    const clear=(p,q)=>walkable(p,q,r);
    if(clear(a,b))return [b];
    if(!graph){
      const points=[],bins=new Map(),links=[],used=new Set();
      const key=(x,z)=>Math.floor(x/100)*1000+Math.floor(z/100);
      function add(p){
        const id=[Math.round(p.x),Math.round(p.z),tiles[p.t].deck].join();
        if(used.has(id)||!contains(tiles[p.t],p)||!walkable(p,p,r))return;
        used.add(id);
        const k=key(p.x,p.z);
        if(!bins.has(k))bins.set(k,[]);
        bins.get(k).push(points.length);points.push(p);
      }
      for(const p of pipeGap)add({...p});
      for(const p of corners(r))add(p);
      for(const t of tiles)if(!t.flat){
        if(t.room===50)for(let x=-310;x<=310;x+=50)for(let z=50;z<=370;z+=50)add({x,z,t:t.t});
        add({x:t.x,z:t.z,t:t.t});
        for(const e of t.edges)if(e.to==null){
          for(const x of [-14,14])for(const z of [-14,14]){
            const p={x:e.a.x+x,z:e.a.z+z};
            const near=tiles.find(q=>!q.flat&&Math.abs(q.y-t.y)<38&&Math.abs(q.x-p.x)<250&&Math.abs(q.z-p.z)<250&&contains(q,p));
            if(near)add({...p,t:near.t});
          }
        }
        for(const e of t.edges)if(e.to!=null){
          const mid=mix(e.a,e.b,.5);
          add({...mix(mid,t,.003),t:t.t});
        }
      }
      function nearby(p){
        const list=[],k=key(p.x,p.z);
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)
          for(const n of bins.get(k+i*1000+j)||[]){
            const q=points[n];
            if(p!==q&&dist(p,q)<=100&&Math.abs(tiles[p.t].y-tiles[q.t].y)<140&&walkable(p,q,r))list.push(n);
          }
        return list;
      }
      graph={points,links,nearby};
    }
    const {points,links,nearby}=graph,n=points.length,nodes=points.concat(a,b);
    const result=search(nodes,n,n+1,i=>{
      const adj=i===n?nearby(a):(links[i]??=nearby(nodes[i]));
      return dist(nodes[i],b)<110&&clear(nodes[i],b)?adj.concat(n+1):adj;
    });
    const out=[];
    for(let i=0;i<result.length-1;){
      let j=result.length-1;
      while(j>i+1&&!clear(nodes[result[i]],nodes[result[j]]))j--;
      out.push(nodes[result[j]]);i=j;
    }
    return out;
  }
  // Preserve the original floor route wherever it is clear. Around an object,
  // join visible corners of expanded footprints on the same walkable surface.
  function path(a,b,radius=npcRadius){
    if(radius>npcRadius)return bondPath(a,b,radius);
    if(obstruction(a,a,radius)||obstruction(b,b,radius))return [];
    const points=floorPath(a,b),out=[];
    for(let i=0;i<points.length;i++){
      let p=points[i];
      const hit=obstruction(a,p,radius);
      if(hit){
        while(i+1<points.length&&obstruction(p,p,radius))p=points[++i];
        const range=dist(a,p)+440;
        const nodes=[a,p,...corners(radius).filter(q=>dist(q,a)+dist(q,p)<range||dist(q,hit)<hit.extent+150)];
        const findBypass=()=>search(nodes,0,1,j=>{
          const links=[];
          for(let k=1;k<nodes.length;k++)if(j!==k&&walkable(nodes[j],nodes[k],radius))links.push(k);
          return links;
        });
        let bypass=findBypass();
        if(!bypass.length){
          for(const t of tiles)if(!t.flat&&dist(t,a)+dist(t,p)<range&&contains(t,t)&&!obstruction(t,t,radius))
            nodes.push({x:t.x,z:t.z,t:t.t});
          bypass=findBypass();
        }
        if(!bypass.length)return [];
        for(const k of bypass.slice(1,-1))out.push(nodes[k]);
      }
      out.push(p);a=p;
    }
    return out;
  }
  // Movement usually stays in the same tile or crosses one portal per update.
  function stepTile(a,p,b){
    if(contains(tiles[a.t],p))return a.t;
    for(const t of neighbors[a.t])if(contains(tiles[t],p))return t;
    if(contains(tiles[b.t],p))return b.t;
    for(const t of neighbors[a.t])for(const k of neighbors[t])if(contains(tiles[k],p))return k;
    return tiles.find(t=>Math.abs(t.y-tiles[a.t].y)<85&&contains(t,p))?.t??a.t;
  }
  const nodes=stage.paths.map((_,i)=>pads[169-i]), cache=new Map();
  const group=[],firstNode=new Map(),nearest=new Map();
  stage.groups.forEach((list,g)=>list.forEach(i=>group[i]=g));
  nodes.forEach((p,i)=>{if(!firstNode.has(p.t))firstNode.set(p.t,i);});
  function waypoint(p){
    // stanFillSearch traverses raw links, including the vertical risers.
    if(!nearest.has(p.t)){
      const queue=new Set([p.t]);
      for(const t of queue){
        if(firstNode.has(t)){nearest.set(p.t,firstNode.get(t));break;}
        for(const v of tiles[t].v)if(v.link)queue.add(slots.get(v.link));
      }
    }
    let i=nearest.get(p.t);
    if(i==null)return;
    // chrlvStanPathRelated compares every neighbour with the original distance.
    const d=dist(nodes[i],p);
    for(const j of stage.paths[i])if(dist(nodes[j],p)<d)i=j;
    return i;
  }
  // padhalllv.c marks the route backwards, breaking ties by destination order.
  function bfs(from,to,links,allowed){
    const d=[];d[from]=0;
    const queue=new Set([from]);
    for(const i of queue){
      if(i===to)break;
      for(const j of links[i])if(d[j]==null&&allowed(j)){
        d[j]=d[i]+1;queue.add(j);
      }
    }
    if(d[to]==null)throw Error('Unreachable navigation node');
    const r=[to];
    while(to!==from){
      to=links[to].find(j=>d[j]===d[to]-1&&allowed(j));
      r.push(to);
    }
    return r.reverse();
  }
  function waypointRoute(first,last){
    const groups=bfs(group[first],group[last],stage.links,()=>true),route=[];
    for(const [i,g] of groups.entries()){
      const next=groups[i+1];
      const end=next==null?last:stage.groups[g].find(j=>stage.paths[j].some(k=>group[k]===next));
      route.push(...bfs(first,end,stage.paths,j=>group[j]===g));
      if(next!=null)first=stage.paths[end].find(j=>group[j]===next);
    }
    return route;
  }
  function npcPath(a,b){
    const first=waypoint(a),last=waypoint(b);
    if(first==null||last==null||first===last)return path(a,b);
    const key=first*108+last;
    if(!cache.has(key)){
      const r=waypointRoute(first,last);
      const legs=[];
      for(let j=1;j<r.length;j++){
        const segment=path(nodes[r[j-1]],nodes[r[j]]);
        if(!segment.length)return path(a,b);
        legs.push(...segment);
      }
      cache.set(key,legs);
    }
    const legs=cache.get(key);
    const result=legs.slice();
    if(!walkable(a,legs[0],npcRadius)){
      const start=path(a,nodes[first]);if(!start.length)return path(a,b);
      result.unshift(...start);
    }
    if(dist(nodes[last],b)>1e-6||nodes[last].t!==b.t){
      const finish=path(nodes[last],b);if(!finish.length)return path(a,b);
      result.push(...finish);
    }
    return result;
  }
  const exits=[143,145,147,148,168,169],escapePath=(a,id)=>npcPath(a,pads[id]);
  return {walls,scale,npcRadius,pipeCentre:pipeGap[1],tiles,pads,doors,objects,obstruction,walkable,exits,dist,mix,contains,trace,crosses,path,escapePath,stepTile,npcPath,waypointRoute};
})();
