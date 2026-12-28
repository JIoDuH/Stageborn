(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.stagebornBattlemapGeometry = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SQRT3 = Math.sqrt(3);

  function finite(value, name) {
    if (!Number.isFinite(value)) throw new TypeError(name + ' must be a finite number');
    return value;
  }

  function positive(value, name) {
    finite(value, name);
    if (value <= 0) throw new RangeError(name + ' must be greater than zero');
    return value;
  }

  function normalizeTransform(transform) {
    if (!transform || typeof transform !== 'object') throw new TypeError('transform is required');
    return {
      centerX: finite(transform.centerX, 'centerX'),
      centerY: finite(transform.centerY, 'centerY'),
      zoom: positive(transform.zoom, 'zoom'),
      rotation: finite(transform.rotation === undefined ? 0 : transform.rotation, 'rotation')
    };
  }

  function mapToScreen(point, transform, viewport) {
    const t = normalizeTransform(transform);
    const width = positive(viewport && viewport.width, 'viewport.width');
    const height = positive(viewport && viewport.height, 'viewport.height');
    const x = finite(point && point.x, 'point.x') - t.centerX;
    const y = finite(point && point.y, 'point.y') - t.centerY;
    const angle = (t.rotation % 360) * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      x: width / 2 + (x * cos - y * sin) * t.zoom,
      y: height / 2 + (x * sin + y * cos) * t.zoom
    };
  }

  function screenToMap(point, transform, viewport) {
    const t = normalizeTransform(transform);
    const width = positive(viewport && viewport.width, 'viewport.width');
    const height = positive(viewport && viewport.height, 'viewport.height');
    const x = (finite(point && point.x, 'point.x') - width / 2) / t.zoom;
    const y = (finite(point && point.y, 'point.y') - height / 2) / t.zoom;
    const angle = -(t.rotation % 360) * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      x: t.centerX + x * cos - y * sin,
      y: t.centerY + x * sin + y * cos
    };
  }

  function distanceBetween(a, b) {
    const dx = finite(b && b.x, 'b.x') - finite(a && a.x, 'a.x');
    const dy = finite(b && b.y, 'b.y') - finite(a && a.y, 'a.y');
    return Math.hypot(dx, dy);
  }

  function squareCellAt(point, grid) {
    const size = positive(grid && grid.cellSize, 'grid.cellSize');
    const originX = finite(grid.originX === undefined ? 0 : grid.originX, 'grid.originX');
    const originY = finite(grid.originY === undefined ? 0 : grid.originY, 'grid.originY');
    const x = finite(point && point.x, 'point.x');
    const y = finite(point && point.y, 'point.y');
    return {
      column: Math.floor((x - originX) / size),
      row: Math.floor((y - originY) / size)
    };
  }

  function roundAxial(q, r) {
    const x = q;
    const z = r;
    const y = -x - z;
    let rx = Math.round(x);
    let ry = Math.round(y);
    let rz = Math.round(z);
    const dx = Math.abs(rx - x);
    const dy = Math.abs(ry - y);
    const dz = Math.abs(rz - z);
    if (dx > dy && dx > dz) rx = -ry - rz;
    else if (dy > dz) ry = -rx - rz;
    else rz = -rx - ry;
    return {q: rx || 0, r: rz || 0};
  }

  function hexCellAt(point, grid) {
    const size = positive(grid && grid.cellSize, 'grid.cellSize');
    const originX = finite(grid.originX ?? 0, 'grid.originX');
    const originY = finite(grid.originY ?? 0, 'grid.originY');
    const x = (finite(point && point.x, 'point.x') - originX) / size;
    const y = (finite(point && point.y, 'point.y') - originY) / size;
    const orientation = grid.orientation ?? 'pointy';
    let q;
    let r;
    if (orientation === 'pointy') {
      q = (SQRT3 / 3 * x - y / 3);
      r = 2 / 3 * y;
    } else if (orientation === 'flat') {
      q = 2 / 3 * x;
      r = (-x / 3 + SQRT3 / 3 * y);
    } else {
      throw new RangeError('grid.orientation must be pointy or flat');
    }
    return roundAxial(q, r);
  }

  // Hex cellSize is the circumradius; square cellSize is the side length.
  function cellCenter(cell, grid) {
    const size = positive(grid.cellSize, 'grid.cellSize');
    const ox = finite(grid.originX ?? 0, 'grid.originX');
    const oy = finite(grid.originY ?? 0, 'grid.originY');
    if (grid.type === 'square') {
      return {x: ox + (finite(cell.column, 'column') + 0.5) * size,
        y: oy + (finite(cell.row, 'row') + 0.5) * size};
    }
    if (grid.type !== 'hex') throw new RangeError('unsupported grid type');
    const q = finite(cell.q, 'q'), r = finite(cell.r, 'r');
    const orientation = grid.orientation ?? 'pointy';
    if (orientation === 'pointy') return {x: ox + size * SQRT3 * (q + r / 2), y: oy + size * 1.5 * r};
    if (orientation === 'flat') return {x: ox + size * 1.5 * q, y: oy + size * SQRT3 * (r + q / 2)};
    throw new RangeError('grid.orientation must be pointy or flat');
  }

  function cellVertices(cell, grid) {
    const center = cellCenter(cell, grid);
    const size = grid.cellSize;
    if (grid.type === 'square') {
      const h = size / 2;
      return [[-h,-h],[h,-h],[h,h],[-h,h]].map(([x,y]) => ({x:center.x+x,y:center.y+y}));
    }
    const offset = (grid.orientation ?? 'pointy') === 'pointy' ? -30 : 0;
    return Array.from({length:6}, (_, i) => {
      const angle = (offset + i * 60) * Math.PI / 180;
      return {x:center.x + size*Math.cos(angle), y:center.y + size*Math.sin(angle)};
    });
  }

  function calibratedDistance(a, b, calibration) {
    const mapDistance = positive(calibration.mapDistance, 'mapDistance');
    const realDistance = positive(calibration.realDistance, 'realDistance');
    if (!['mm','cm','m','in','ft'].includes(calibration.unit)) throw new RangeError('invalid calibration unit');
    return {value: distanceBetween(a,b) / mapDistance * realDistance, unit:calibration.unit};
  }

  // Grid cell cost derives from existing fictional calibration; hex spacing is center-to-center.
  function gridMeasurement(a,b,grid,calibration,map){
    const mode=calibration.measurement||'auto';
    const free=()=>({a:{...a},b:{...b},...calibratedDistance(a,b,calibration)});
    if(!grid.visible||grid.type==='none'||mode==='free')return free();
    const locate=grid.type==='hex'?hexCellAt:squareCellAt;
    const first=locate(a,grid),last=locate(b,grid);
    const clamp=p=>map?{x:Math.max(0,Math.min(map.width,p.x)),y:Math.max(0,Math.min(map.height,p.y))}:p;
    let cells,spacing=grid.cellSize;
    if(grid.type==='hex'){
      const q=last.q-first.q,r=last.r-first.r;cells=Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r));spacing*=SQRT3;
    }else{
      const x=Math.abs(last.column-first.column),y=Math.abs(last.row-first.row),diagonal=Math.min(x,y),straight=Math.max(x,y)-diagonal;
      cells=mode==='orthogonal'?x+y:mode==='alternating'?straight+diagonal+Math.floor(diagonal/2):mode==='euclidean'?Math.hypot(x,y):Math.max(x,y);
    }
    return {a:clamp(cellCenter(first,grid)),b:clamp(cellCenter(last,grid)),cells,value:cells*spacing/calibration.mapDistance*calibration.realDistance,unit:calibration.unit};
  }

  // Physical output calibration is independent of fictional map distance.
  function physicalZoom(mapLength, targetMillimeters, cssPixelsPerMillimeter) {
    return positive(targetMillimeters,'targetMillimeters') *
      positive(cssPixelsPerMillimeter,'cssPixelsPerMillimeter') / positive(mapLength,'mapLength');
  }

  // Preserve the map point beneath a screen anchor during navigation.
  function anchoredView(view, viewport, anchor, zoom, rotation=view.rotation) {
    const before=screenToMap(anchor,view,viewport);
    const next={...view,zoom:positive(zoom,'zoom'),rotation:finite(rotation,'rotation')};
    const after=screenToMap(anchor,next,viewport);
    return {...next,centerX:next.centerX+before.x-after.x,centerY:next.centerY+before.y-after.y};
  }
  function panView(view, viewport, dx, dy) {
    const a=screenToMap({x:0,y:0},view,viewport);
    const b=screenToMap({x:finite(dx,'dx'),y:finite(dy,'dy')},view,viewport);
    return {...view,centerX:view.centerX+a.x-b.x,centerY:view.centerY+a.y-b.y};
  }
  function fitViewport(container,target){
    const scale=Math.min(positive(container.width,'width')/positive(target.width,'target.width'),positive(container.height,'height')/positive(target.height,'target.height'));
    const width=target.width*scale,height=target.height*scale;
    return {width,height,scale,x:(container.width-width)/2,y:(container.height-height)/2};
  }
  function viewportCorners(view,viewport){
    return [[0,0],[viewport.width,0],[viewport.width,viewport.height],[0,viewport.height]].map(([x,y])=>screenToMap({x,y},view,viewport));
  }
  function fitMapView(map,viewport,rotation=0){
    const angle=(finite(rotation,'rotation')%360)*Math.PI/180,w=positive(map.width,'map.width'),h=positive(map.height,'map.height');
    const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
    return {centerX:w/2,centerY:h/2,rotation,zoom:Math.min(positive(viewport.width,'width')/(w*c+h*s),positive(viewport.height,'height')/(w*s+h*c))};
  }
  return Object.freeze({
    viewportCorners,fitMapView,fitViewport,
    anchoredView,panView,
    cellCenter, cellVertices, calibratedDistance, gridMeasurement, physicalZoom,
    mapToScreen,
    screenToMap,
    distanceBetween,
    squareCellAt,
    hexCellAt
  });
});
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.stagebornBattlemapDocument = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const VERSION = 1;
  const MAX_MAP_DIMENSION = 100000;
  const MAX_LAYERS = 128;
  const MAX_FOG_REGIONS = 4096;
  const MAX_POLYGON_POINTS = 2048;
  const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

  function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
  }

  function inRange(value, min, max) {
    return isFiniteNumber(value) && value >= min && value <= max;
  }

  function validId(value) {
    return typeof value === 'string' && ID_PATTERN.test(value);
  }

  function validateMapDocument(doc) {
    const errors = [];
    if (!isObject(doc)) return {valid: false, errors: ['document must be an object']};
    if (doc.schemaVersion !== VERSION) errors.push('unsupported schemaVersion');
    if (!validId(doc.id)) errors.push('id is invalid');
    if (typeof doc.name !== 'string' || !doc.name.trim() || doc.name.length > 120) errors.push('name is invalid');
    if (!isObject(doc.map) ||
        !inRange(doc.map.width, 1, MAX_MAP_DIMENSION) ||
        !inRange(doc.map.height, 1, MAX_MAP_DIMENSION) ||
        (doc.map.assetId !== null && (typeof doc.map.assetId !== 'string' || !doc.map.assetId.trim() || doc.map.assetId.length > 256))) {
      errors.push('map dimensions or assetId are invalid');
    }
    if (!isObject(doc.view) ||
        !isFiniteNumber(doc.view.centerX) || !isFiniteNumber(doc.view.centerY) ||
        !inRange(doc.view.zoom, 0.01, 32) || !isFiniteNumber(doc.view.rotation)) {
      errors.push('view is invalid');
    }
    if (!isObject(doc.grid) ||
        !['none', 'square', 'hex'].includes(doc.grid.type) ||
        typeof doc.grid.visible !== 'boolean' ||
        !isFiniteNumber(doc.grid.originX) || !isFiniteNumber(doc.grid.originY) ||
        (doc.grid.type !== 'none' && !inRange(doc.grid.cellSize, 0.01, MAX_MAP_DIMENSION)) ||
        !inRange(doc.grid.opacity, 0, 1) ||
        typeof doc.grid.color !== 'string' || doc.grid.color.length > 32 ||
        (doc.grid.type === 'hex' && !['pointy', 'flat'].includes(doc.grid.orientation))) {
      errors.push('grid is invalid');
    }
    if (!Array.isArray(doc.layers) || doc.layers.length > MAX_LAYERS) {
      errors.push('layers are invalid');
    } else {
      const ids = new Set();
      for (const layer of doc.layers) {
        if (!isObject(layer) || !validId(layer.id) || ids.has(layer.id) ||
            typeof layer.name !== 'string' || !layer.name.trim() || layer.name.length > 120 ||
            typeof layer.visible !== 'boolean' || typeof layer.locked !== 'boolean' ||
            !inRange(layer.opacity, 0, 1) || !Number.isInteger(layer.order) ||
            (layer.bounds !== undefined && (!isObject(layer.bounds) || !inRange(layer.bounds.x,-MAX_MAP_DIMENSION,MAX_MAP_DIMENSION) || !inRange(layer.bounds.y,-MAX_MAP_DIMENSION,MAX_MAP_DIMENSION) || !inRange(layer.bounds.width,0.01,MAX_MAP_DIMENSION) || !inRange(layer.bounds.height,0.01,MAX_MAP_DIMENSION))) ||
            (layer.assetId !== null && (typeof layer.assetId !== 'string' || !layer.assetId.trim() || layer.assetId.length > 256))) {
          errors.push('layer entry is invalid');
          break;
        }
        ids.add(layer.id);
      }
    }
    if (!isObject(doc.fog) || typeof doc.fog.enabled !== 'boolean' ||
        !Array.isArray(doc.fog.regions) || doc.fog.regions.length > MAX_FOG_REGIONS) {
      errors.push('fog is invalid');
    } else {
      const regionIds = new Set();
      for (const region of doc.fog.regions) {
        if (!isObject(region) || !validId(region.id) || regionIds.has(region.id) || (region.operation !== undefined && !['reveal','hide'].includes(region.operation)) || !Array.isArray(region.points) ||
            region.points.length < 3 || region.points.length > MAX_POLYGON_POINTS ||
            region.points.some(point => !isObject(point) ||
              !isFiniteNumber(point.x) || !isFiniteNumber(point.y) ||
              Math.abs(point.x) > MAX_MAP_DIMENSION || Math.abs(point.y) > MAX_MAP_DIMENSION)) {
          errors.push('fog region is invalid');
          break;
        }
        regionIds.add(region.id);
      }
    }
    if (!isObject(doc.calibration) ||
        !inRange(doc.calibration.mapDistance, 0.000001, MAX_MAP_DIMENSION) ||
        !inRange(doc.calibration.realDistance, 0.000001, MAX_MAP_DIMENSION) ||
        !['mm', 'cm', 'm', 'in', 'ft'].includes(doc.calibration.unit) ||
        (doc.calibration.measurement !== undefined && !['auto','free','equal','alternating','orthogonal','euclidean'].includes(doc.calibration.measurement))) {
      errors.push('calibration is invalid');
    }
    return {valid: errors.length === 0, errors};
  }

  function createMapDocument(options) {
    const input = options || {};
    const doc = {
      schemaVersion: VERSION,
      id: input.id || 'map-1',
      name: input.name || 'New map',
      map: {
        width: input.width === undefined ? 1000 : input.width,
        height: input.height === undefined ? 1000 : input.height,
        assetId: input.assetId || null
      },
      view: {centerX: (input.width === undefined ? 1000 : input.width) / 2, centerY: (input.height === undefined ? 1000 : input.height) / 2, zoom: 1, rotation: 0},
      grid: {
        type: 'none', visible: false, originX: 0, originY: 0,
        cellSize: 100, orientation: 'pointy', color: '#ffffff', opacity: 0.35
      },
      layers: [],
      fog: {enabled: false, regions: []},
      calibration: {mapDistance: 100, realDistance: 5, unit: 'ft'}
    };
    const validation = validateMapDocument(doc);
    if (!validation.valid) throw new TypeError(validation.errors.join('; '));
    return doc;
  }

  function normalizeMapDocument(input) {
    if (!isObject(input)) throw new TypeError('document must be an object');
    const initial = validateMapDocument(input);
    if (!initial.valid) throw new TypeError(initial.errors.join('; '));
    const doc = JSON.parse(JSON.stringify(input));
    const validation = validateMapDocument(doc);
    if (!validation.valid) throw new TypeError(validation.errors.join('; '));
    doc.layers.sort((a, b) => a.order - b.order);
    return doc;
  }

  return Object.freeze({
    VERSION,
    createMapDocument,
    validateMapDocument,
    normalizeMapDocument
  });
});
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-document.js'));
  else root.stagebornBattlemapFog=factory(root.stagebornBattlemapDocument);
})(globalThis,function(model){
  'use strict';
  function edit(doc,operation,points,id){
    if(!['reveal','hide'].includes(operation))throw new RangeError('invalid fog operation');
    return model.normalizeMapDocument({...doc,fog:{enabled:true,regions:[...doc.fog.regions,{id,operation,points}]}});
  }
  function rectangle(a,b,map){
    if(!a||!b||![a.x,a.y,b.x,b.y].every(Number.isFinite))return [];
    const clamp=(v,max)=>Math.max(0,Math.min(max,v));
    const x1=clamp(Math.min(a.x,b.x),map.width),x2=clamp(Math.max(a.x,b.x),map.width);
    const y1=clamp(Math.min(a.y,b.y),map.height),y2=clamp(Math.max(a.y,b.y),map.height);
    if(![x1,x2,y1,y2].every(Number.isFinite)||x2<=x1||y2<=y1)return [];
    return [{x:x1,y:y1},{x:x2,y:y1},{x:x2,y:y2},{x:x1,y:y2}];
  }
  function sampleTrail(trail,point,start){
    const last=trail[trail.length-1]||start;
    if(!point||!last||![point.x,point.y,last.x,last.y].every(Number.isFinite)||Math.hypot(point.x-last.x,point.y-last.y)<2)return trail;
    if(trail.length>=2048)trail=trail.filter((_,i)=>i%2===0);
    trail.push(point);return trail;
  }
  function selection(shape,a,b,map,trail=[],square=false){
    if(!a||!b||!map||![a.x,a.y,b.x,b.y,map.width,map.height].every(Number.isFinite)||map.width<=0||map.height<=0)return [];
    if(square&&shape!=='lasso'){const size=Math.min(Math.abs(b.x-a.x),Math.abs(b.y-a.y));b={x:a.x+Math.sign(b.x-a.x)*size,y:a.y+Math.sign(b.y-a.y)*size};}
    if(shape==='rectangle')return rectangle(a,b,map);
    if(shape==='ellipse'){
      const rx=Math.abs(b.x-a.x)/2,ry=Math.abs(b.y-a.y)/2;if(!rx||!ry)return [];
      const cx=(a.x+b.x)/2,cy=(a.y+b.y)/2;
      trail=Array.from({length:96},(_,i)=>({x:cx+rx*Math.cos(i*Math.PI/48),y:cy+ry*Math.sin(i*Math.PI/48)}));
    }else if(shape==='lasso'){trail=[a,...trail,b];}else return [];
    if(trail.some(p=>!p||!Number.isFinite(p.x)||!Number.isFinite(p.y)))return [];
    const stride=Math.max(1,Math.ceil(trail.length/1024));
    const points=trail.filter((p,i)=>i%stride===0||i===trail.length-1).map(p=>({x:Math.max(0,Math.min(map.width,p.x)),y:Math.max(0,Math.min(map.height,p.y))})).filter((p,i,all)=>!i||p.x!==all[i-1].x||p.y!==all[i-1].y);
    if(points.length<3)return [];
    const first=points[0],second=points.find(p=>p.x!==first.x||p.y!==first.y);
    return second&&points.some(p=>Math.abs((second.x-first.x)*(p.y-first.y)-(second.y-first.y)*(p.x-first.x))>1e-8)?points:[];
  }
  function revealAll(doc,id){return edit(reset(doc),'reveal',rectangle({x:0,y:0},{x:doc.map.width,y:doc.map.height},doc.map),id);}
  function enable(doc,id){return doc.fog.enabled?doc:revealAll(doc,id);}
  function coverage(doc){
    const full=rectangle({x:0,y:0},{x:doc.map.width,y:doc.map.height},doc.map);let state='hidden';
    if(!doc.fog.enabled)return 'revealed';
    for(const region of doc.fog.regions){const whole=JSON.stringify(region.points)===JSON.stringify(full);if(whole)state=region.operation==='hide'?'hidden':'revealed';else if((state==='hidden'&&region.operation==='reveal')||(state==='revealed'&&region.operation==='hide'))state='partial';}
    return state;
  }
  function undo(doc){return model.normalizeMapDocument({...doc,fog:{...doc.fog,regions:doc.fog.regions.slice(0,-1)}});}
  function reset(doc){return model.normalizeMapDocument({...doc,fog:{enabled:true,regions:[]}});}
  // Ordered operations are composited only on a separate transparent mask.
  function transitionKind(before,after){
    if(JSON.stringify(before)===JSON.stringify(after))return 'unchanged';
    if(!before.enabled||!after.enabled)return 'replace';
    const a=before.regions,b=after.regions;
    if(b.length===a.length+1&&JSON.stringify(a)===JSON.stringify(b.slice(0,-1)))return 'append';
    if(b.length===0&&a.length>1)return 'reset';
    if(a.length===b.length+1&&JSON.stringify(b)===JSON.stringify(a.slice(0,-1)))return 'undo';
    return 'replace';
  }
  function blendStates(transition,target){
    if(!transition)return [{fog:target,weight:1}];
    const states=transition.from.map(s=>({fog:s.fog,weight:s.weight*(1-transition.progress)}));
    states.push({fog:target,weight:transition.progress});
    const merged=new Map();for(const s of states){const key=JSON.stringify(s.fog);const old=merged.get(key);if(old)old.weight+=s.weight;else merged.set(key,s);}
    const kept=[...merged.values()].filter(s=>s.weight>0).sort((a,b)=>b.weight-a.weight).slice(0,8);
    const sum=kept.reduce((a,s)=>a+s.weight,0);return kept.map(s=>({...s,weight:s.weight/sum}));
  }
  function transitionProgress(elapsed){return Math.max(0,Math.min(1,elapsed/350));}
  function paintMask(ctx,fog,map,progress=1,resetProgress=0){
    ctx.save();
    try{
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';
      ctx.fillRect(0,0,map.width,map.height);
      for(const [index,region] of fog.regions.entries()){
        ctx.globalAlpha=index===fog.regions.length-1?progress:1;
        ctx.globalCompositeOperation=region.operation==='hide'?'source-over':'destination-out';
        ctx.beginPath();ctx.moveTo(region.points[0].x,region.points[0].y);
        for(const point of region.points.slice(1))ctx.lineTo(point.x,point.y);
        ctx.closePath();ctx.fill();
      }
      if(resetProgress>0){ctx.globalAlpha=resetProgress;ctx.globalCompositeOperation='source-over';ctx.fillRect(0,0,map.width,map.height);}
    }finally{ctx.restore();}
  }
  return Object.freeze({edit,revealAll,enable,coverage,rectangle,selection,sampleTrail,undo,reset,paintMask,transitionKind,transitionProgress,blendStates});
});
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-document.js'));
  else root.stagebornBattlemapLayers=factory(root.stagebornBattlemapDocument);
})(globalThis,function(model){
  'use strict';
  const ordered=doc=>[...doc.layers].sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id,'en'));
  function replace(doc,layers){return model.normalizeMapDocument({...doc,layers:layers.map((layer,order)=>({...layer,order}))});}
  function add(doc,layer){return replace(doc,[...ordered(doc),{visible:true,locked:false,opacity:1,...layer}]);}
  function change(doc,id,patch){
    if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('invalid layer patch');
    const layer=doc.layers.find(l=>l.id===id);
    if(!layer)throw Error('unknown layer');
    const allowed=['name','visible','locked','opacity','bounds'];
    if(Object.keys(patch).some(k=>!allowed.includes(k)))throw Error('invalid layer property');
    if(layer.locked&&Object.keys(patch).some(k=>k!=='locked'))throw Error('layer locked');
    return replace(doc,ordered(doc).map(l=>l.id===id?{...l,...patch}:l));
  }
  function remove(doc,id){
    const l=doc.layers.find(l=>l.id===id);if(!l||l.locked)throw Error('unknown or locked layer');
    return replace(doc,ordered(doc).filter(l=>l.id!==id));
  }
  function move(doc,id,delta){
    if(delta!==1&&delta!==-1)throw Error('invalid direction');
    const layers=ordered(doc),i=layers.findIndex(l=>l.id===id),j=i+delta;
    if(i<0||layers[i].locked)throw Error('unknown or locked layer');
    if(j<0||j>=layers.length)return doc;
    if(layers[j].locked)throw Error('layer locked');
    [layers[i],layers[j]]=[layers[j],layers[i]];return replace(doc,layers);
  }
  function paint(ctx,doc,images){
    for(const layer of ordered(doc)){
      if(!layer.visible||layer.opacity===0)continue;
      const image=images?.get(layer.id);if(!image)throw Error('missing layer image');
      const b=layer.bounds||{x:0,y:0,width:doc.map.width,height:doc.map.height};
      ctx.save();try{ctx.globalAlpha=layer.opacity;ctx.drawImage(image,b.x,b.y,b.width,b.height);}finally{ctx.restore();}
    }
  }
  return Object.freeze({ordered,add,change,remove,move,paint});
});
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-geometry.js'));
  else root.stagebornBattlemapTools=factory(root.stagebornBattlemapGeometry);
})(globalThis,function(geometry){
  'use strict';
  function validPoint(p,map){return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.y>=0&&p.x<=map.width&&p.y<=map.height;}
  const POINTER_DURATION=5000,ECHO_DURATION=1350,FLASH_DURATION=ECHO_DURATION;
  function pointerAnimating(tool,time=Date.now()){return tool?.kind==='pointer'&&time-(tool.startedAt??time)<POINTER_DURATION;}
  function normalize(tool,doc){
    if(tool===null)return null;
    if(!tool||!validPoint(tool.a,doc.map))throw Error('invalid tool point');
    const a={x:tool.a.x,y:tool.a.y};
    if(tool.kind==='pointer')return {kind:'pointer',a,startedAt:Number.isFinite(tool.startedAt)?Math.min(Date.now(),tool.startedAt):Date.now()};
    if(tool.kind==='measure'&&validPoint(tool.b,doc.map))return {kind:'measure',a,b:{x:tool.b.x,y:tool.b.y}};
    throw Error('invalid tool');
  }
  function paint(ctx,tool,doc,viewport,language='en',time=Date.now()){
    if(!tool)return;
    const distance=tool.kind==='measure'?geometry.gridMeasurement(tool.a,tool.b,doc.grid,doc.calibration,doc.map):null;
    const a=geometry.mapToScreen(distance?.a||tool.a,doc.view,viewport);
    ctx.save();
    try{
      ctx.globalAlpha=1;ctx.strokeStyle='#ffda64';ctx.fillStyle='#ffda64';ctx.lineWidth=3;
      if(tool.kind==='pointer'){
        const elapsed=Math.max(0,time-(tool.startedAt??0));
        if(elapsed<FLASH_DURATION){
          const phase=Math.max(0,Math.min(1,elapsed/FLASH_DURATION)),radius=8+phase*36,intensity=Math.sin(Math.PI*phase);
          ctx.globalAlpha=.2+.72*intensity;ctx.beginPath();ctx.arc(a.x,a.y,radius,0,Math.PI*2);ctx.fill();
        }
        if(elapsed<POINTER_DURATION)for(let i=0;i<3;i++){const phase=((elapsed/ECHO_DURATION+i/3)%1+1)%1;ctx.globalAlpha=(1-phase)*.9;ctx.beginPath();ctx.arc(a.x,a.y,8+phase*36,0,Math.PI*2);ctx.stroke();}
        else{ctx.globalAlpha=1;ctx.beginPath();ctx.arc(a.x,a.y,9,0,Math.PI*2);ctx.stroke();}
        ctx.globalAlpha=1;ctx.fillStyle='#fff2b8';
        ctx.beginPath();ctx.arc(a.x,a.y,3,0,Math.PI*2);ctx.fill();return;
      }
      const b=geometry.mapToScreen(distance.b,doc.view,viewport);
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
      for(const p of [a,b]){ctx.beginPath();ctx.arc(p.x,p.y,4,0,Math.PI*2);ctx.fill();}
      const number=new Intl.NumberFormat(language,{maximumFractionDigits:2});
      const label=number.format(distance.value)+' '+distance.unit+(distance.cells===undefined?'':' · '+number.format(distance.cells)+(language==='ru'?' кл.':' cells'));
      ctx.font='bold 16px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      const mx=Math.min(40,viewport.width/2),my=Math.min(16,viewport.height/2);
      const x=Math.max(mx,Math.min(viewport.width-mx,(a.x+b.x)/2)),y=Math.max(my,Math.min(viewport.height-my,(a.y+b.y)/2-18));
      ctx.lineWidth=5;ctx.strokeStyle='#000';ctx.strokeText(label,x,y);ctx.fillText(label,x,y);
    }finally{ctx.restore();}
  }
  return Object.freeze({normalize,paint,pointerAnimating,POINTER_DURATION});
});
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.stagebornBattlemapAssets=api;
})(globalThis,function(){
  'use strict';
  function available(file){
    return !!file&&!file.missing&&(file instanceof Blob||(
      typeof file.url==='string'&&/^\/network\/local-media\?id=[A-Za-z0-9_-]+$/.test(file.url)));
  }
  function source(file,urls=URL){
    if(!available(file))throw Error('unavailable local media');
    const owned=file instanceof Blob,url=owned?urls.createObjectURL(file):file.url;
    let closed=false;
    return {url,close:()=>{if(closed)return;closed=true;if(owned)urls.revokeObjectURL(url);}};
  }
  const MAX_LAYER_PIXELS=64*1024*1024;
  function checkBudget(images,extra){
    let total=0;
    for(const image of [...images,extra].filter(Boolean)){
      if(!Number.isSafeInteger(image.width)||image.width<=0||!Number.isSafeInteger(image.height)||image.height<=0)throw Error('invalid image dimensions');
      const pixels=image.width*image.height;
      if(!Number.isSafeInteger(pixels)||pixels<=0)throw Error('invalid image dimensions');
      total+=pixels;if(total>MAX_LAYER_PIXELS)throw Error('layer pixel budget exceeded');
    }
    return total;
  }
  async function bitmap(file,decode=globalThis.createImageBitmap,fetcher=globalThis.fetch,signal){
    if(!available(file))throw Error('unavailable local media');
    signal?.throwIfAborted();
    let blob=file;
    if(!(file instanceof Blob)){
      const response=await fetcher(file.url,{credentials:'same-origin',redirect:'error',signal});
      if(!response.ok)throw Error('media unavailable');
      blob=await response.blob();
    }
    signal?.throwIfAborted();
    const image=await decode(blob);
    if(signal?.aborted){image.close();signal.throwIfAborted();}
    return image;
  }
  return Object.freeze({available,source,bitmap,checkBudget,MAX_LAYER_PIXELS});
});
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.stagebornBattlemapVideo=api;
})(globalThis,function(){
  'use strict';
  // At most one scheduled callback; stop is idempotent.
  function watch(video,draw,scheduler=globalThis){
    let active=true,handle=null,lastTime=-1;
    const native=typeof video.requestVideoFrameCallback==='function'&&typeof video.cancelVideoFrameCallback==='function';
    const schedule=()=>{if(active)handle=native?video.requestVideoFrameCallback(tick):scheduler.requestAnimationFrame(tick);};
    function tick(){
      handle=null;if(!active)return;
      try{if(video.readyState>=2&&(native||video.currentTime!==lastTime)){draw();lastTime=video.currentTime;}else if(video.readyState<2){lastTime=-1;}}
      catch{active=false;}
      finally{schedule();}
    }
    schedule();
    return ()=>{if(!active)return;active=false;if(handle!==null){if(native)video.cancelVideoFrameCallback(handle);else scheduler.cancelAnimationFrame(handle);}handle=null;};
  }
  async function preview(file,doc=globalThis.document,urls=globalThis.URL,timeoutMs=30000){
    const video=doc.createElement('video'),asset=globalThis.stagebornBattlemapAssets.source(file,urls),url=asset.url;
    let timer,closed=false,disposeListeners=()=>{};
    const close=()=>{if(closed)return;closed=true;disposeListeners();try{video.pause();}finally{try{video.removeAttribute('src');video.load();}finally{asset.close();}}};
    try{
      await new Promise((resolve,reject)=>{
        let settled=false;
        const done=error=>{if(settled)return;settled=true;disposeListeners();error?reject(error):resolve();};
        const loaded=()=>done(),failed=()=>done(Error('video decode failed'));
        disposeListeners=()=>{clearTimeout(timer);video.removeEventListener('loadeddata',loaded);video.removeEventListener('error',failed);};
        video.addEventListener('loadeddata',loaded);video.addEventListener('error',failed);
        timer=setTimeout(failed,timeoutMs);video.muted=true;video.loop=true;video.playsInline=true;video.preload='auto';video.src=url;video.load();
        if(video.readyState>=2)loaded();
      });
      return {image:video,width:video.videoWidth,height:video.videoHeight,close};
    }catch(error){try{close();}catch{/* Preserve the original decode error. */}throw error;}
  }
  return Object.freeze({watch,preview});
});
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-document.js'));
  else root.stagebornBattlemapPersistence=factory(root.stagebornBattlemapDocument);
})(globalThis,function(model){
  'use strict';
  const validKey=k=>typeof k==='string'&&k.length>0||Number.isSafeInteger(k)&&k>=0;
  function validate(saved){
    if(!saved||saved.version!==1||!validKey(saved.base)||!['image','video'].includes(saved.kind)||!Array.isArray(saved.layers))throw Error('invalid saved map');
    const doc=model.normalizeMapDocument(saved.doc);
    const ids=new Set(doc.layers.map(l=>l.id));
    if(saved.layers.length!==ids.size)throw Error('invalid saved layers');
    for(const item of saved.layers){
      if(!item||!validKey(item.key)||!ids.delete(item.id))throw Error('invalid saved layer');
    }
    return doc;
  }
  function serialize(assignment,key){
    const doc=model.normalizeMapDocument(assignment.doc);
    const base=assignment.file?key(assignment.file):undefined;
    if(!validKey(base)||assignment.file.missing)throw Error('missing base asset');
    const entries=assignment.layerFiles??[];
    if(!Array.isArray(entries)||entries.length!==doc.layers.length||new Set(entries.map(item=>item?.id)).size!==entries.length)throw Error('invalid saved layers');
    const layers=doc.layers.map(layer=>{
      const entry=entries.find(item=>item?.id===layer.id);
      const k=entry?.file?key(entry.file):undefined;
      if(!validKey(k)||entry.file.missing)throw Error('missing layer asset');
      return {id:layer.id,key:k};
    });
    if(!['image','video'].includes(assignment.kind))throw Error('invalid map kind');
    return {version:1,doc,base,kind:assignment.kind,layers};
  }
  function resolve(saved,lookup,kindOf){
    const doc=validate(saved),file=lookup.get(saved.base);
    if(!file||file.missing||kindOf(file)!==saved.kind)throw Error('missing base asset');
    const layerFiles=saved.layers.map(item=>{
      const file=lookup.get(item.key);
      if(!file||file.missing||kindOf(file)!=='image')throw Error('missing layer asset');
      return {id:item.id,file};
    });
    return {doc,file,kind:saved.kind,layerFiles};
  }
  return Object.freeze({serialize,resolve,validate});
});
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./map-persistence.js'));
  else root.stagebornBattlemapCatalog=factory(root.stagebornBattlemapPersistence);
})(globalThis,function(persistence){
  'use strict';
  const KEY='stageborn.battlemaps.v1';
  const copy=x=>JSON.parse(JSON.stringify(x));
  function valid(entry){
    if(!entry||typeof entry.id!=='string'||!entry.id.length||entry.id.length>64||typeof entry.name!=='string'||!entry.name.trim()||entry.name.length>120)return false;
    if(entry.converted!==undefined&&typeof entry.converted!=='boolean')return false;
    if(entry.favorite!==undefined&&typeof entry.favorite!=='boolean')return false;
    if(['tags','folders'].some(key=>entry[key]!==undefined&&(!Array.isArray(entry[key])||!entry[key].every(x=>typeof x==='string'))))return false;
    try{persistence.validate(entry.map);return true;}catch{return false;}
  }
  function decode(raw){
    const entries=JSON.parse(raw??'[]');
    if(!Array.isArray(entries)||!entries.every(valid)||new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('invalid map catalog');
    return entries;
  }
  function open(storage){
    let entries=[],error=null,raw=null;
    try{raw=storage.getItem(KEY);entries=decode(raw);}catch(e){error=e;}
    function commit(change){
      if(error)throw error;
      const current=storage.getItem(KEY);
      // Never overwrite a different snapshot without an explicit reopen.
      if(current!==raw)throw Error('map catalog changed; reopen before editing');
      const next=change(entries);
      const encoded=JSON.stringify(next),verified=decode(encoded);
      storage.setItem(KEY,encoded);raw=encoded;entries=verified;
    }
    return {list:()=>copy(entries),get:id=>copy(entries.find(e=>e.id===id)||null),get error(){return error;},
      save(entry){if(!valid(entry))throw Error('invalid catalog entry');commit(old=>[...old.filter(e=>e.id!==entry.id),copy(entry)]);},
      saveMany(batch){if(!Array.isArray(batch)||!batch.length||!batch.every(valid)||new Set(batch.map(e=>e.id)).size!==batch.length)throw Error('invalid map batch');const ids=new Set(batch.map(e=>e.id));commit(old=>[...old.filter(e=>!ids.has(e.id)),...copy(batch)]);},
      updateMap(id,name,map){const previous=entries.find(e=>e.id===id);const entry={...previous,id,name,map};if(!valid(entry))throw Error('invalid catalog entry');commit(old=>[...old.filter(e=>e.id!==id),copy(entry)]);},
      remove(id){commit(old=>old.filter(e=>e.id!==id));},
      removeMany(ids){if(!Array.isArray(ids)||!ids.every(id=>typeof id==='string'))throw Error('invalid map ids');const wanted=new Set(ids);commit(old=>old.filter(e=>!wanted.has(e.id)));}};
  }
  return Object.freeze({KEY,open});
});
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.stagebornBattlemapCommand=api;
})(globalThis,function(){
  'use strict';
  function canUpdate(old,next){
    return !!old&&old.file===next.file&&old.kind===next.kind&&old.doc.id===next.doc.id&&
      old.doc.map.width===next.doc.map.width&&old.doc.map.height===next.doc.map.height&&old.doc.map.assetId===next.doc.map.assetId&&
      old.layerFiles.length===next.layerFiles.length&&next.layerFiles.every(a=>old.layerFiles.some(b=>b.id===a.id&&b.file===a.file))&&
      old.doc.layers.length===next.doc.layers.length&&
      next.doc.layers.every(a=>old.doc.layers.some(b=>b.id===a.id&&b.assetId===a.assetId));
  }
  function liveAction(confirmed,next,{pending=false,freezePending=false,failed=false,thaw=false}={}){
    if(pending||freezePending||failed)return 'wait';
    if(!canUpdate(confirmed,next)||JSON.stringify(confirmed.doc)!==JSON.stringify(next.doc))return 'send';
    return thaw?'thaw':'idle';
  }
  function tracker({schedule=setTimeout,cancel=clearTimeout,timeout=45000}={}){
    const pending=new Map();
    function clear(id){
      const entry=pending.get(id);if(!entry)return;
      pending.delete(id);cancel(entry.timer);return entry;
    }
    function start(id,requestId,assignment,done){
      const old=clear(id);
      const entry={requestId,assignment,done,timer:null};
      pending.set(id,entry);
      entry.timer=schedule(()=>{if(pending.get(id)===entry){clear(id);done(false,'timeout');}},timeout);
      if(old)old.done(false,'superseded');
    }
    function accept(id,requestId,ok){
      const entry=pending.get(id);
      if(!entry||entry.requestId!==requestId||typeof ok!=='boolean')return false;
      clear(id);entry.done(ok,ok?'applied':'rejected',entry.assignment);return true;
    }
    function invalidate(id){const entry=clear(id);if(entry)entry.done(false,'superseded');}
    return {start,accept,invalidate,has:id=>pending.has(id)};
  }
  return Object.freeze({canUpdate,liveAction,tracker});
});
(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory(require('./map-geometry.js'),require('./map-fog.js'),require('./map-layers.js'),require('./map-tools.js'));
  else root.stagebornBattlemapPainter=factory(root.stagebornBattlemapGeometry,root.stagebornBattlemapFog,root.stagebornBattlemapLayers,root.stagebornBattlemapTools);
})(globalThis,function(geometry,fog,layers,tools){
  'use strict';
  const MAX_CELLS=20000;
  const maskCache=new WeakMap();
  const gridCache=new WeakMap();
  function gridVertices(ctx,doc,viewport){
    const g=doc.grid;
    const key=JSON.stringify([doc.map.width,doc.map.height,doc.view,g.type,g.visible,g.cellSize,g.originX,g.originY,g.orientation,viewport.width,viewport.height]);
    const cached=gridCache.get(ctx);
    if(cached?.key===key)return cached.vertices;
    const vertices=visibleCells(doc,viewport).map(cell=>geometry.cellVertices(cell,doc.grid));
    gridCache.set(ctx,{key,vertices});
    return vertices;
  }
  // Enumerate only visible cells, with a conservative margin for hex corners.
  function visibleCells(doc,viewport){
    const g=doc.grid;
    if(!g.visible || g.type==='none' || g.cellSize*doc.view.zoom<4)return [];
    const corners=[{x:0,y:0},{x:viewport.width,y:0},{x:0,y:viewport.height},{x:viewport.width,y:viewport.height}]
      .map(p=>geometry.screenToMap(p,doc.view,viewport));
    const left=Math.max(0,Math.min(...corners.map(p=>p.x)));
    const right=Math.min(doc.map.width,Math.max(...corners.map(p=>p.x)));
    const top=Math.max(0,Math.min(...corners.map(p=>p.y)));
    const bottom=Math.min(doc.map.height,Math.max(...corners.map(p=>p.y)));
    if(left>right||top>bottom)return [];
    const square=g.type==='square', keys=square?['column','row']:['q','r'];
    const locate=square?geometry.squareCellAt:geometry.hexCellAt;
    const cells=[{x:left,y:top},{x:right,y:top},{x:left,y:bottom},{x:right,y:bottom}].map(p=>locate(p,g));
    const ranges=keys.map(k=>[Math.min(...cells.map(c=>c[k]))-2,Math.max(...cells.map(c=>c[k]))+2]);
    if(ranges.some(r=>!r.every(Number.isSafeInteger)))return [];
    if((ranges[0][1]-ranges[0][0]+1)*(ranges[1][1]-ranges[1][0]+1)>MAX_CELLS)return [];
    const result=[];
    for(let a=ranges[0][0];a<=ranges[0][1];a++)for(let b=ranges[1][0];b<=ranges[1][1];b++)
      result.push({[keys[0]]:a,[keys[1]]:b});
    return result;
  }
  function paint(ctx,image,doc,viewport,options={}){
    const {width,height}=viewport;
    ctx.save();
    try{
      ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);
      const origin=geometry.mapToScreen({x:0,y:0},doc.view,viewport);
      const x=geometry.mapToScreen({x:1,y:0},doc.view,viewport);
      const y=geometry.mapToScreen({x:0,y:1},doc.view,viewport);
      ctx.transform(x.x-origin.x,x.y-origin.y,y.x-origin.x,y.y-origin.y,origin.x,origin.y);
      ctx.beginPath();ctx.rect(0,0,doc.map.width,doc.map.height);ctx.clip();
      ctx.drawImage(image,0,0,doc.map.width,doc.map.height);
      layers.paint(ctx,doc,options.layerImages);
      const cells=gridVertices(ctx,doc,viewport);
      if(cells.length){
        ctx.strokeStyle=doc.grid.color;
        ctx.globalAlpha=doc.grid.opacity;ctx.lineWidth=1/doc.view.zoom;
        ctx.beginPath();
        for(const vertices of cells){
          ctx.moveTo(vertices[0].x,vertices[0].y);
          for(let i=1;i<vertices.length;i++)ctx.lineTo(vertices[i].x,vertices[i].y);
          ctx.closePath();
        }
        ctx.stroke();
      }
    }catch(error){
      // Never leave an unmasked intermediate frame visible after a drawing error.
      ctx.restore();
      ctx.save();try{ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';ctx.fillRect(0,0,width,height);}finally{ctx.restore();}
      throw error;
    }
    ctx.restore();
    if(doc.fog.enabled||options.fogTransition)paintFog(ctx,doc,viewport,options);
    tools.paint(ctx,options.tool,doc,viewport,options.language);
  }
  // Both transition endpoints use identical clipping and camera transforms.
  function renderFogMask(canvas,doc,viewport,state,progress=1,reset=0){
    const ctx=canvas.getContext('2d');
    if(!ctx)throw Error('missing fog context');
    ctx.save();
    try{
      ctx.setTransform(1,0,0,1,0,0);
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
      ctx.clearRect(0,0,canvas.width,canvas.height);
      if(!state.enabled)return;
      const o=geometry.mapToScreen({x:0,y:0},doc.view,viewport);
      const x=geometry.mapToScreen({x:1,y:0},doc.view,viewport);
      const y=geometry.mapToScreen({x:0,y:1},doc.view,viewport);
      ctx.setTransform(canvas.width/viewport.width,0,0,canvas.height/viewport.height,0,0);
      ctx.transform(x.x-o.x,x.y-o.y,y.x-o.x,y.y-o.y,o.x,o.y);
      ctx.beginPath();ctx.rect(0,0,doc.map.width,doc.map.height);ctx.clip();
      fog.paintMask(ctx,state,doc.map,progress,reset);
    }finally{ctx.restore();}
  }
  function paintFog(ctx,doc,viewport,options){
    const target=ctx.canvas,mask=options.mask,transition=options.fogTransition;
    ctx.save();
    try{
      ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';
      if(!mask||!target)throw Error('missing fog surface');
      const key=JSON.stringify([target.width,target.height,viewport.width,viewport.height,doc.map.width,doc.map.height,doc.view,doc.fog,options.fogProgress??1,options.fogResetProgress??0]);
      if(transition||maskCache.get(mask)!==key||mask.width!==target.width||mask.height!==target.height){
        maskCache.delete(mask);
        if(mask.width!==target.width)mask.width=target.width;
        if(mask.height!==target.height)mask.height=target.height;
        renderFogMask(mask,doc,viewport,doc.fog,options.fogProgress??1,options.fogResetProgress??0);
        if(!transition)maskCache.set(mask,key);
      }
      if(transition){
        const from=options.transitionMask;
        if(!from||from===mask)throw Error('missing independent transition surface');
        if(from.width!==target.width)from.width=target.width;
        if(from.height!==target.height)from.height=target.height;
        const m=mask.getContext('2d');m.save();
        try{
          m.setTransform(1,0,0,1,0,0);
          m.globalCompositeOperation='destination-in';m.globalAlpha=transition.progress;
          m.fillStyle='#000';m.fillRect(0,0,mask.width,mask.height);
          m.globalCompositeOperation='lighter';
          for(const state of transition.from){
            renderFogMask(from,doc,viewport,state.fog);
            m.globalAlpha=(1-transition.progress)*state.weight;
            m.drawImage(from,0,0);
          }
        }finally{m.restore();}
      }
      ctx.globalAlpha=options.gmPreview?.35:1;
      ctx.drawImage(mask,0,0,viewport.width,viewport.height);
    }catch{if(mask)maskCache.delete(mask);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.fillStyle='#000';ctx.fillRect(0,0,viewport.width,viewport.height);}
    finally{ctx.restore();}
  }
  return Object.freeze({visibleCells,paint});
});
(() => {
  const versionLabel=document.querySelector('#buildVersion');
  if(versionLabel&&window.stagebornApp){
    window.stagebornApp.version().then(version=>{
      if(typeof version==='string'&&version.trim())versionLabel.textContent='Stageborn '+version;
    }).catch(()=>{});
  }
  const t=value=>window.stagebornUI.t(value);
  const stageDialog=document.querySelector('#stageDialog');
  let dialogQueue=Promise.resolve();
  function askDialog(message, initial=null, action='Подтвердить') {
    const task=()=>new Promise(resolve=>{
      const field=document.querySelector('#stageDialogInput');
      document.querySelector('#stageDialogText').textContent=t(message);
      document.querySelector('#stageDialogOK').textContent=t(action);
      field.hidden=initial===null;field.value=initial??'';
      stageDialog.returnValue='cancel';
      stageDialog.addEventListener('close',()=>resolve(stageDialog.returnValue==='ok'?(initial===null?true:field.value):null),{once:true});
      stageDialog.showModal();
      if(initial!==null){field.focus();field.select();}else stageDialog.querySelector('[value=cancel]').focus();
    });
    const result=dialogQueue.then(task);dialogQueue=result.catch(()=>{});return result;
  }
  if(window.stagebornWindow){
    document.querySelector('#nativeTitle').hidden=false;
    document.querySelector('#nativeMin').onclick=()=>window.stagebornWindow.action('minimize');
    document.querySelector('#nativeMax').onclick=()=>window.stagebornWindow.action('maximize');
    document.querySelector('#nativeClose').onclick=()=>requestSessionExit();

  }
  const channel = new BroadcastChannel('stageborn-v1');

  const input = document.querySelector('#fileInput');
  const audioList = document.querySelector('#filesAudio');
  const imageList = document.querySelector('#filesImages');
  const videoList = document.querySelector('#filesVideo');
  const status = document.querySelector('#status');
  const mediaPanel = document.querySelector('#mediaPanel');

  const playButton = document.querySelector('#play');
  const clearScreenButton = document.querySelector('#clearScreen');
  const screenSelector = document.querySelector('#screenSelector');

  const playlistElement = document.querySelector('#playlist');
  const playlistScreenName = document.querySelector('#playlistScreenName');
  const playlistState = document.querySelector('#playlistState');

  const addToPlaylistButton = document.querySelector('#addToPlaylist');
  const startPlaylistButton = document.querySelector('#startPlaylist');
  const pausePlaylistButton = document.querySelector('#pausePlaylist');
  const stopPlaylistButton = document.querySelector('#stopPlaylist');
  const shufflePlaylistButton = document.querySelector('#shufflePlaylist');
  const removeFromPlaylistButton = document.querySelector('#removeFromPlaylist');
  const clearPlaylistButton = document.querySelector('#clearPlaylist');

  let files = [];
  let selected = -1;
  const selection=new Set();let anchor=null;const effects=new Map();
  let selectedPlaylistIndex = -1;

  const screens = new Map();

  document.addEventListener('pointerdown',event=>{
    for(const menu of document.querySelectorAll('.sessionMenu[open]')){
      if(!menu.contains(event.target))menu.open=false;
    }
  },true);
  let nextScreenNumber = 1;
  let activeScreenId = 'controller'; let musicId='controller'; const musicSelections=new Map();
  let nextTrackId = 1;

  let thumbnailURLs = [];

  const say = s => status.textContent = window.stagebornUI.status(s);
  window.stagebornUI.onLanguageChange(()=>{status.textContent='';});

  function getScreenName(screenId) {
    if(screenId==='controller')return t('Пульт');
    const screen = screens.get(screenId)||(typeof groupFor==='function'?groupFor(screenId):null);
    if (screen && screen.name) return screen.name;
    return t(screen?.remote?'Сетевой экран ':'Экран ') + (screen?.displayNumber ?? screenId.replace('screen-', ''));
  }

  /* Типы файлов */

  const mediaKinds = new WeakMap();
  function mediaKind(f) {
    if (mediaKinds.has(f)) return mediaKinds.get(f);
    const name = f.name || '';
    const type = f.type || '';
    if (/\.(mp3|ogg|oga|wav|flac|m4a|aac|opus|weba|aiff?|wma|alac|mka)$/i.test(name) || type.startsWith('audio/')) return 'audio';
    if (/\.(png|jpe?g|webp)$/i.test(name) || /^image\/(png|jpeg|webp)$/.test(type)) return 'image';
    if (/\.(mp4|m4v|webm|mkv|avi|mov|ogv)$/i.test(name) || type.startsWith('video/')) return 'video';
    return 'unknown';
  }
  const isImage = f => mediaKind(f) === 'image';
  const isVideo = f => mediaKind(f) === 'video';
  const isAudio = f => mediaKind(f) === 'audio';

  function getActiveScreen() {
    return activeScreenId ? (typeof targetFor==='function'?targetFor(activeScreenId):screens.get(activeScreenId)) : null;
  }

  function getMusicScreen(){return typeof targetFor==='function'?targetFor(musicId):screens.get(musicId);}
  function getConnectedMusicScreen(){const screen=getMusicScreen();return screen&&(screen.ready||(typeof groupOfScreen==='function'&&groupOfScreen(musicId)))?screen:null;}
  function getActivePlaylist() {
    const screen = getMusicScreen();
    return screen ? screen.playlist : [];
  }

  function getActiveTrack() {
    const screen = getMusicScreen();
    if (!screen || !screen.currentTrackId) return null;
    return screen.playlist.find(track => track.id === screen.currentTrackId) || null;
  }

  /* Случайный порядок без повторов */

  function shuffleArray(array) {
    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
  }

  function makeShuffleBag(screen) {
    const ids = screen.playlist.filter(track=>!track.file?.missing).map(track => track.id);
    screen.shuffleBag = shuffleArray(ids);

    if (
      screen.shuffleBag.length > 1 &&
      screen.shuffleBag[0] === screen.currentTrackId
    ) {
      [screen.shuffleBag[0], screen.shuffleBag[1]] =
        [screen.shuffleBag[1], screen.shuffleBag[0]];
    }
  }

  function getNextTrack(screen) {
    if (!screen.playlist.length) return null;
    if (screen.playlistMode === 'sequence') {
      const i=screen.playlist.findIndex(t=>t.id===screen.currentTrackId);
      for(let offset=1;offset<=screen.playlist.length;offset++){
        const track=screen.playlist[(i+offset)%screen.playlist.length];
        if(!track.file?.missing)return track;
      }
      return null;
    }
    if (screen.playlistMode === 'single') return null;

    const takeQueuedTrack = () => {
      while (screen.shuffleBag.length) {
        const id = screen.shuffleBag.shift();
        const track = screen.playlist.find(item => item.id === id);
        if (track&&!track.file?.missing) return track;
      }
      return null;
    };

    const queued = takeQueuedTrack();
    if (queued) return queued;

    makeShuffleBag(screen);
    return takeQueuedTrack();
  }

  /* Отправка команды экрану */

  function sendRemoteCommand(remote, message) {
    if (remote.closed) return;
    const network = window.stagebornNetwork;
    const direct = !(message.file instanceof Blob) &&
      ['SET_VISUAL', 'SET_FRAME', 'SET_AUDIO_OUTPUT'].includes(message.type);

    if (direct) {
      network.request(network.endpoint('/network/send', remote.token), message)
        .catch(error => { if (!remote.closed) say(error.message); });
      return;
    }

    remote.queue = remote.queue.catch(() => {}).then(async () => {
      if (remote.closed) return;
      const encoded = await network.encode(message, remote.token);
      if (remote.closed) return;
      return network.request(network.endpoint('/network/send', remote.token), encoded);
    }).catch(error => { if (!remote.closed) say(error.message); });
  }

  function sendToScreen(screenId, message) {
    const group=typeof groupFor==='function'?groupFor(screenId):null;
    if(group){
      if(['STOP_AUDIO','PAUSE_AUDIO','RESUME_AUDIO','SEEK_AUDIO'].includes(message.type))return groupMusicCommand(group,message);
      if(message.type==='STOP_EFFECT'){const item=sharedPad(message.effectId);if(item)syncPlayer.stop(item.run);return;}
      if(message.type==='TEST_ATMOSPHERE')for(const id of groupTargetIds(group))sendToScreen(id,message);
      return;
    }
    const target=screens.get(screenId);
    if(target?.sceneMusic&&['STOP_AUDIO','PAUSE_AUDIO','RESUME_AUDIO','SEEK_AUDIO'].includes(message.type))return groupMusicCommand(target,message,screenId);
    if (['OPEN_BATTLEMAP','UPDATE_BATTLEMAP','BATTLEMAP_RULER','BATTLEMAP_TOOL','BATTLEMAP_FREEZE','BATTLEMAP_VIEWPORT_REQUEST'].includes(message.type)) {
      if(screenId==='controller'||!target?.ready||target.remote||target.window?.closed)return;
    } else if (target && ['OPEN_FILE','CLEAR_SCREEN'].includes(message.type)) {
      if(target.sceneVisualPending)target.sceneVisualPending=false;
      if(typeof battlemapCommands!=='undefined')battlemapCommands?.invalidate(screenId);
      if(typeof battlemapFreezeCommands!=='undefined')battlemapFreezeCommands?.invalidate(screenId);
      delete target.battlemapConfirmed;
      if(!target.battlemapWorld&&typeof battlemapEdit!=='undefined'&&battlemapEdit?.id===screenId){target.battlemapWorld=true;battlemapEdit.thawRequested=false;battlemapEdit.closeRequested=false;}
      if(!target.battlemapWorld)delete target.battlemap;
    }
    if (screenId === 'controller') {
      localAudio(message);
      return;
    }

    const remote = screens.get(screenId)?.remote;
    if (remote) {
      sendRemoteCommand(remote, message);
      return;
    }

    channel.postMessage({ ...message, screenId });
  }

  /* Освобождение состояния экрана принадлежит профильным модулям. */

  function releaseScreenState(screenId,retired=false) {
    if(typeof removeGroupMember==='function')removeGroupMember(screenId,retired);
    if(typeof releaseWebDock==='function')releaseWebDock(screenId);
    if(typeof discardBattlemapEditor==='function')discardBattlemapEditor(screenId);
    if(typeof battlemapCommands!=='undefined')battlemapCommands?.invalidate(screenId);
      if(typeof battlemapFreezeCommands!=='undefined')battlemapFreezeCommands?.invalidate(screenId);
    forgetScreenSelection(screenId);
    forgetScreenPlaylistState(screenId);
    forgetScreenEffects(screenId);
  }

  /* Нормализуем синхронное и асинхронное закрытие окна. */

  function closeScreenWindow(screen) {
    if (screen?.remote) screen.remote.closed = true;
    try {
      return Promise.resolve(screen?.window?.close?.());
    } catch (error) {
      return Promise.reject(error);
    }
  }

  /* Учёт закрытых окон экранов */

  function pruneClosedScreens() {
    let changed = false;

    for (const [screenId, screen] of screens) {
      if (screen.window && screen.window.closed) {
        releaseScreenState(screenId);
        screens.delete(screenId);
        changed = true;
      }
    }

    if (changed) {
      renderScreens();
      renderPlaylist();
      say(screens.size === 0 ? 'Все экраны закрыты.' : 'Список экранов обновлён.');
    }
  }

  /* Кнопки */

  function updateButtons() {
    const chosen=chosenFiles();const has = chosen.length>0;
    const selectedFile = selectedVisualFile();
    const visual=getActiveScreen(); const visualConnected=!!visual&&(visual.ready||(typeof groupOfScreen==='function'&&groupOfScreen(activeScreenId)))&&activeScreenId!=='controller';
    const screen = getMusicScreen();
    const connected = !!screen && (screen.ready||(typeof groupOfScreen==='function'&&!!groupOfScreen(musicId)));
    const playlist = screen ? screen.playlist : [];
    const hasPlaylist = playlist.length > 0;

    playButton.textContent=t(sendLabel());
    playButton.disabled =
      !(typeof assignableVisualTargets==='function'?assignableVisualTargets():readyVisualTargets()).length || !selectedFile || selectedFile.missing || isAudio(selectedFile);

    clearScreenButton.disabled = !visualConnected;

    document.querySelector('#remove').disabled = !has;
    document.querySelector('#clear').disabled = !files.length;

    addToPlaylistButton.disabled =
      !connected || !chosen.some(f=>isAudio(f)&&!f.missing);

    startPlaylistButton.disabled =
      !connected || !hasPlaylist || screen.playing;

    pausePlaylistButton.disabled =
      !connected || !screen || (!screen.playing && !screen.paused);
    pausePlaylistButton.textContent=screen?.paused ? t('▶ Продолжить') : t('Ⅱ Пауза');

    stopPlaylistButton.disabled =
      !connected || !screen || (!screen.playing && !screen.currentTrackId);

    shufflePlaylistButton.disabled = !connected || playlist.length < 2;
    document.querySelector('#playlistMode').disabled=!connected;
    document.querySelector('#playlistMode').value=screen?.playlistMode || 'shuffle';
    for(const id of ['prevTrack','nextTrack']) document.querySelector('#'+id).disabled=!connected||!hasPlaylist;
    document.querySelector('#moveTrackUp').disabled=!connected||selectedPlaylistIndex<=0;
    document.querySelector('#moveTrackDown').disabled=!connected||selectedPlaylistIndex<0||selectedPlaylistIndex>=playlist.length-1;

    removeFromPlaylistButton.disabled =
      !connected || selectedPlaylistIndex < 0 ||
      !playlist[selectedPlaylistIndex];

    clearPlaylistButton.disabled = !connected || !hasPlaylist;
    document.querySelector('#selectionCount').textContent=t('Выбрано: ')+ (chosen.length+(typeof selectedMapIds!=='undefined'?selectedMapIds.size:0));
    document.querySelector('#miniTrack').textContent=(screen?getScreenName(musicId)+' · ':'')+(getActiveTrack()?.name||t('Музыка не играет'));
    for(const [a,b] of [['miniPrev','prevTrack'],['miniNext','nextTrack'],['miniStop','stopPlaylist']])document.getElementById(a).disabled=document.getElementById(b).disabled;
    document.querySelector('#miniPlay').disabled=screen?.playing||screen?.paused?pausePlaylistButton.disabled:startPlaylistButton.disabled;
    const mp=document.querySelector('#miniPlay');mp.innerHTML=screen?.playing?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5l12 7-12 7z"/></svg>';mp.title=t(screen?.playing?'Пауза':screen?.paused?'Продолжить':'Воспроизведение');mp.setAttribute('aria-label',mp.title);for(const mode of ['sequence','shuffle','single']){const b=document.getElementById('mode'+mode[0].toUpperCase()+mode.slice(1));b.disabled=!connected;b.setAttribute('aria-pressed',String(screen?.playlistMode===mode));}syncMiniVolume();
    document.querySelector('#addEffect').disabled=!visual?.ready;document.querySelector('#quickAdd').disabled=addToPlaylistButton.disabled;document.querySelector('#playlistCount').textContent=playlist.length;updateMusicTime();
    document.querySelector('#stopEffects').disabled=!visual?.ready;
  }

  /* Список экранов */

  let audioDevices = [];
  let audioDeviceError = '';
  let audioPreferences = {};
  try { audioPreferences = JSON.parse(localStorage.getItem('stageborn.audio.v1') || '{}') || {}; } catch (_) {}
  function audioSettings(id, screen) {
    const settings=screen.audioSettings ||= {output:'default', volume:100, muted:false, ...audioPreferences[id]};
    settings.channels ||= {};
    for(const name of ['music','atmosphere','effects','video']) settings.channels[name] ||= {volume:100,muted:false};
    return settings;
  }
  function sendAudioSettings(id, screen) {
    const settings = audioSettings(id, screen);
    if(typeof groupFor==='function'&&groupFor(id))return updateGroupAudio(screen);
    audioPreferences[id] = {...settings};
    try { localStorage.setItem('stageborn.audio.v1', JSON.stringify(audioPreferences)); } catch (_) {}
    sendToScreen(id, {type:'SET_AUDIO_OUTPUT', settings:{...settings}});
  }
  let audioDeviceRefreshEpoch = 0;
  async function refreshAudioDevices() {
    const epoch = ++audioDeviceRefreshEpoch;
    let devices = [], error = '';

    try {
      if (!navigator.mediaDevices?.enumerateDevices) throw new Error('API аудиоустройств недоступен');
      devices = (await navigator.mediaDevices.enumerateDevices())
        .filter(device => device.kind === 'audiooutput' && device.deviceId && device.deviceId !== 'default');
    } catch (cause) {
      error = cause.message;
    }

    // A newer refresh owns the UI; stale results must not overwrite it.
    if (epoch !== audioDeviceRefreshEpoch) return;
    audioDevices = devices;
    audioDeviceError = error;
    renderScreens();
  }
  navigator.mediaDevices?.addEventListener('devicechange', refreshAudioDevices);
  function renderAudioPanel(id, screen) {
    const settings=audioSettings(id,screen), panel=document.createElement('div'); panel.className='audioPanel';panel.dataset.mixerTarget=id;
    const target=document.createElement('strong');target.className='mixerTarget';target.textContent=getScreenName(id);panel.append(target);
    const label=document.createElement('label'); label.textContent=t('Аудиовыход');
    const select=document.createElement('select'); select.setAttribute('aria-label',t('Аудиовыход ')+getScreenName(id));
    const options=[['default',t('По умолчанию')],...(id==='controller'?[]:[['cast',t('Web — звук вкладки')]]),...audioDevices.map((d,i)=>[d.deviceId,d.label||t('Аудиовыход ')+(i+1)])];
    if(!options.some(o=>o[0]===settings.output)) options.push([settings.output,t('Сохранённое устройство (недоступно)')]);
    for(const [value,text] of options) select.add(new Option(text,value));
    select.value=settings.output; select.onchange=()=>{settings.output=select.value;sendAudioSettings(id,screen);};
    const refresh=document.createElement('button'); refresh.type='button';refresh.textContent='↻';refresh.title=t('Обновить список аудиоустройств');refresh.setAttribute('aria-label',refresh.title);refresh.onclick=refreshAudioDevices;
    const permit=document.createElement('button');permit.type='button';permit.textContent=t('Разрешить аудиовыход');
    permit.hidden=typeof navigator.mediaDevices?.selectAudioOutput!=='function';
    permit.onclick=async()=>{
      try {
        const device = await navigator.mediaDevices.selectAudioOutput();
        if (screens.get(id) !== screen) return;
        audioSettings(id, screen).output = device.deviceId;
        sendAudioSettings(id, screen);
        await refreshAudioDevices();
      } catch (error) {
        if (screens.get(id) !== screen) return;
        status.textContent = error.message;
        status.hidden = false;
      }
    };
    const volume=document.createElement('label');volume.textContent=t('Общая громкость');
    const range=document.createElement('input');range.type='range';range.min=0;range.max=100;range.value=settings.volume;range.setAttribute('aria-label',t('Громкость ')+getScreenName(id));
    const value=document.createElement('span');value.textContent=range.value+'%';range.oninput=()=>{settings.volume=Number(range.value);value.textContent=range.value+'%';sendAudioSettings(id,screen);};volume.append(range,value);
    const mute=document.createElement('label'), check=document.createElement('input');check.type='checkbox';check.checked=settings.muted;check.onchange=()=>{settings.muted=check.checked;sendAudioSettings(id,screen);if(id===musicId)syncMiniVolume();};mute.append(check,t('Без звука'));
    const status=document.createElement('small');status.dataset.audioStatus=id;const raw=audioDeviceError||screen.audioStatus||'';status.textContent=window.stagebornUI.status(raw);status.hidden=!raw||raw==='Микшер активен';
    const tools=document.createElement("div");tools.className="audioTools";tools.append(permit);tools.hidden=permit.hidden;
    const outputRow=document.createElement('div');outputRow.className='audioOutputRow';outputRow.append(select,refresh);
    if(typeof groupFor==='function'&&groupFor(id))panel.append(volume,mute);else panel.append(label,outputRow,volume,mute,tools,status);
    for(const [key,name] of [['music','Музыка'],['atmosphere','Атмосфера'],['effects','Звуки'],['video','Видео']]){
      if((id==='controller'||(typeof groupFor==='function'&&groupFor(id)))&&(key==='video'||key==='atmosphere'))continue;const c=settings.channels[key], group=document.createElement('div');group.className='mixerChannel';
      const row=document.createElement('label'), title=document.createElement('strong');title.textContent=t(name);
      const mute=document.createElement('input');mute.type='checkbox';mute.checked=c.muted;mute.setAttribute('aria-label',t('Без звука: ')+t(name));mute.dataset.audioMute=key;mute.onchange=()=>{c.muted=mute.checked;sendAudioSettings(id,screen);if(key==='music'&&id===musicId)syncMiniVolume();};row.append(title,mute,t('Без звука'));
      const line=document.createElement('label'), slider=document.createElement('input'), value=document.createElement('span');slider.type='range';slider.min=0;slider.max=100;slider.step=5;slider.value=c.volume;slider.setAttribute('aria-label',t(name));slider.dataset.audioChannel=key;value.textContent=slider.value+'%';slider.oninput=()=>{c.volume=Number(slider.value);value.textContent=slider.value+'%';sendAudioSettings(id,screen);if(key==='music'&&id===musicId)syncMiniVolume();};line.append(slider,value);group.append(row,line);panel.append(group);
    }return panel;
  }
  const visualDefaults = {transition:'fade', duration:3, brightness:100, contrast:100, saturation:100, atmosphere:'none', atmosphereIntensity:50, atmosphereSpeed:100, atmosphereSound:false, atmosphereVolume:40};
  function visualSettings(id, screen) {
    screen.visualSettings ??= {...visualDefaults};
    if(id==='controller') {screen.visualSettings.atmosphere='none';screen.visualSettings.atmosphereSound=false;}
    if(typeof groupFor==='function'&&groupFor(id)){
      const keys=inspectorTab==='atmosphere'?Object.keys(visualDefaults).filter(k=>k.startsWith('atmosphere')):Object.keys(visualDefaults).filter(k=>!k.startsWith('atmosphere'));
      for(const member of groupTargetIds(screen)){
        const device=screens.get(member);if(!device)continue;device.visualSettings??={...visualDefaults};
        if(screen.kind==='scene'){
          const appearance=scenePresentation(screen),changed=device.frameId!==appearance.frameId;
          Object.assign(device,appearance);
          if(changed&&device.ready&&!device.sceneVisualPending)sendToScreen(member,{type:'SET_FRAME',frameId:device.frameId});
        }else{for(const k of keys)device.visualSettings[k]=screen.visualSettings[k];}
        if(inspectorTab==='atmosphere')device.sceneAtmospherePending=false;
        visualSettings(member,device);
      }
    }else if(!screen.sceneVisualPending)sendToScreen(id,{type:'SET_VISUAL',settings:screen.sceneAtmospherePending?{...screen.visualSettings,atmosphereSound:false}:screen.visualSettings});
  }
  function framePanel(id,screen){
    const select=document.createElement('select');
    select.setAttribute('aria-label',t('Рамка'));
    for(const [value,label] of [['original','Оригинальная'],['dwarven','Дварфийская'],['gothic','Готическая'],['amber','Янтарная'],['imperial','Имперская'],['none','Без рамки']])select.add(new Option(t(label),value));
    select.value=screen.frameId||'original';
    select.onchange=()=>{
      screen.frameId=select.value;
      if(typeof groupFor==='function'&&groupFor(id)){
        for(const member of groupTargetIds(screen)){
          const device=screens.get(member);if(!device)continue;device.frameId=screen.frameId;
          if(!device.sceneVisualPending)sendToScreen(member,{type:'SET_FRAME',frameId:device.frameId});
        }
      }else if(!screen.sceneVisualPending)sendToScreen(id,{type:'SET_FRAME',frameId:screen.frameId});
    };
    const row=document.createElement('label');row.className='frameField';row.append(t('Рамка'),select);return row;
  }
  function visualPanel(id,screen,editing=false) {
    const panel=document.createElement('details');
    const summary=document.createElement('summary'); summary.textContent=t('Изображение и переходы'); panel.append(summary);panel.open=!!screen.visualExpanded;panel.addEventListener('toggle',()=>{screen.visualExpanded=panel.open;});
    const settings=screen.visualSettings={...visualDefaults,...screen.visualSettings};
    for(const key of ['brightness','contrast','saturation']) settings[key]=Math.max(0,Math.min(150,Math.round((Number(settings[key])||0)/25)*25));
    const field=(label,key,control)=>{const row=document.createElement('label');row.className='frameField';row.append(typeof label==='string'?t(label):label,control);panel.append(row);control.value=settings[key];control.addEventListener('input',()=>{settings[key]=control.type==='range'?Number(control.value):control.value;if(!editing)visualSettings(id,screen);});};
    const select=document.createElement('select');
    for(const [value,label] of [['fade','Растворение'],['shadow','Тьма'],['radiance','Выцветание'],['mist','Завеса тумана'],['sunblind','Ослепление'],['none','Мгновенно']])select.add(new Option(t(label),value));
    field('Переход', 'transition',select);
    for(const [key,label,min,max,step] of [['duration','Длительность, сек.',0.5,8,0.5],['brightness','Яркость, %',0,150,25],['contrast','Контрастность, %',0,150,25],['saturation','Насыщенность, %',0,150,25]]){
      const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.step=step;
      const value=document.createElement('span');value.textContent=t(label)+' '+settings[key];field(value,key,input);input.addEventListener('input',()=>value.textContent=t(label)+' '+input.value);
    }
    return panel;
  }
  function atmospherePanel(id,screen,editing=false){
    const panel=document.createElement('details');
    const summary=document.createElement('summary');summary.textContent=id==='controller'?t('Звуковая атмосфера'):t('Живые обои');panel.append(summary);panel.open=screen.atmosphereExpanded===true;summary.addEventListener('click',event=>{event.preventDefault();screen.atmosphereExpanded=!panel.open;panel.open=screen.atmosphereExpanded;});panel.className='atmospherePanel';
    const settings=screen.visualSettings;
    const select=document.createElement('select');
    for(const [v,l] of [['none','Без эффекта'],['rain','Дождь'],['storm','Гроза'],['snow','Снег'],['fog','Стелющийся туман'],['fireflies','Светлячки'],['embers','Искры и угольки'],['leaves','Опадающие листья'],['magic','Магические частицы']])select.add(new Option(t(l),v));
    select.value=settings.atmosphere;const row=document.createElement('label');row.className='frameField';row.append(t('Атмосфера'),select);panel.append(row);
    select.onchange=()=>{settings.atmosphere=select.value;if(!editing){screen.sceneAtmospherePending=false;visualSettings(id,screen);}};
    for(const [key,label,min,max] of [['atmosphereIntensity','Интенсивность',0,100],['atmosphereSpeed','Скорость',25,200],['atmosphereVolume','Громкость атмосферы',0,100]]){
      if(id==='controller'&&key!=='atmosphereVolume')continue;const row=document.createElement('label');row.className='frameField';const text=document.createElement('span');const input=document.createElement('input');input.type='range';input.min=min;input.max=max;input.step=key==='atmosphereVolume'?5:25;input.value=settings[key];text.textContent=t(label)+' '+input.value+'%';row.append(text,input);panel.append(row);input.oninput=()=>{settings[key]=Number(input.value);text.textContent=t(label)+' '+input.value+'%';if(!editing)visualSettings(id,screen);};
    }
    const sound=document.createElement('input');sound.type='checkbox';sound.checked=settings.atmosphereSound===true;const soundLabel=document.createElement('label');soundLabel.className='atmosphereToggle';soundLabel.append(sound,t(' Звуки атмосферы'));panel.append(soundLabel);sound.onchange=()=>{settings.atmosphereSound=sound.checked;if(!editing){screen.sceneAtmospherePending=false;visualSettings(id,screen);}};
    const test=document.createElement('button');test.type='button';test.textContent=t('Проверить звук атмосферы');test.onclick=()=>{screen.sceneAtmospherePending=false;visualSettings(id,screen);sendToScreen(id,{type:'TEST_ATMOSPHERE'});};if(!editing)panel.append(test);
    if(!editing&&(screen.sceneAtmospherePending||(typeof groupFor==='function'&&groupFor(id)&&groupTargetIds(screen).some(member=>screens.get(member)?.sceneAtmospherePending)))){const start=document.createElement('button');start.type='button';start.textContent=t('Запустить звуки атмосферы');start.onclick=()=>{screen.sceneAtmospherePending=false;visualSettings(id,screen);renderScreens();};panel.append(start);}
    const status=document.createElement('small');status.dataset.atmosphereStatus=id;status.textContent=window.stagebornUI.status(screen.atmosphereStatus||'Выберите атмосферу');if(!editing)panel.append(status);
    return panel;
  }
  let webDock=null;
  function rectanglesOverlap(a,b){return a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;}
  function webDockBounds(node){
    const r=node.getBoundingClientRect();
    const playlist=document.querySelector('#inspectorPlaylist');
    const map=document.querySelector('#battlemapDialog');
    if(document.querySelector('dialog:modal')?.open||map?.open||(!playlist?.hidden&&playlist&&rectanglesOverlap(r,playlist.getBoundingClientRect())))return {x:0,y:0,width:0,height:0};
    return {x:r.left,y:r.top,width:r.width,height:r.height};
  }
  async function closeWebDock(){
    const dock=webDock;if(!dock)return;
    if(screens.has(dock.id)&&!screens.get(dock.id).window?.closed)await window.stagebornWebSource.command(dock.id,'control-close');
    dock.panel.classList.add('closing');
    await Promise.allSettled(dock.panel.getAnimations().map(animation=>animation.finished));
    if(webDock===dock){releaseWebDock(dock.id);renderScreens();}
  }
  function releaseWebDock(id){
    const dock=webDock;if(!dock||dock.id!==id)return;
    webDock=null;dock.observer.disconnect();dock.mutations.disconnect();window.removeEventListener('resize',dock.resize);dock.panel.remove();
  }
  async function toggleWebDock(id,screen){
    if(webDock){const same=webDock.id===id;await closeWebDock();if(same)return;}
    if(battlemapDialog.open)minimizeBattlemap();
    const panel=document.createElement('section');panel.id='webSourceWorkspace';panel.className='webSourceDock';
    const bar=document.createElement('div');bar.className='webDockBar';
    const title=document.createElement('h2');title.textContent='Web Source';
    const minimize=document.createElement('button'),expand=document.createElement('button'),close=document.createElement('button');
    for(const [button,label,symbol] of [[minimize,'Свернуть','−'],[expand,'Развернуть','□'],[close,'Закрыть','×']]){button.type='button';button.title=t(label);button.setAttribute('aria-label',t(label));button.textContent=symbol;}
    const host=document.createElement('div');host.className='webDockHost';bar.append(title,minimize,expand,close);panel.append(bar,host);document.querySelector('.dashboard').append(panel);
    let active=false;
    const resize=()=>{if(active&&webDock?.panel===panel)window.stagebornWebSource.command(id,'control-bounds',null,{bounds:webDockBounds(host)}).catch(console.warn);};
    const observer=new ResizeObserver(resize),mutations=new MutationObserver(resize);
    panel.addEventListener('transitionend',resize);
    webDock={id,panel,observer,mutations,resize};
    const dismiss=()=>closeWebDock().catch(error=>say('Web Source: '+error.message));
    minimize.onclick=close.onclick=dismiss;expand.onclick=()=>{toggleWorkspaceSize(panel,expand);resize();};
    try{
      await Promise.allSettled(panel.getAnimations().map(animation=>animation.finished));
      if(webDock?.panel!==panel||panel.classList.contains('closing'))return;
      await window.stagebornWebSource.command(id,'control',screen.webURL,{bounds:webDockBounds(host)});active=true;
      mutations.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
      observer.observe(host);observer.observe(panel);observer.observe(document.querySelector('.dashboard'));const playlist=document.querySelector('#inspectorPlaylist');if(playlist){mutations.observe(playlist,{attributes:true});observer.observe(playlist);}const map=document.querySelector('#battlemapDialog');if(map)mutations.observe(map,{attributes:true,attributeFilter:['open','class']});window.addEventListener('resize',resize);resize();requestAnimationFrame(()=>requestAnimationFrame(resize));}
    catch(error){observer.disconnect();mutations.disconnect();panel.remove();webDock=null;throw error;}
  }
  function webSourcePanel(id,screen){
    const panel=document.createElement('div');panel.className='webSourceToolbar';
    const iconButton=(label,paths,primary=false)=>{
      const button=document.createElement('button');
      button.type='button';button.className='webSourceIcon'+(primary?' primary webSourceSwitch':'');
      button.title=label;button.setAttribute('aria-label',label);
      button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
      return button;
    };
    if(window.stagebornWebSource&&!screen.webBusy&&screen.ready)window.stagebornWebSource.command(id,'status').then(result=>{
      if(screens.get(id)!==screen||screen.webBusy||!panel.isConnected)return;
      if((screen.webMode||'world')!==result.mode){screen.webMode=result.mode;renderScreens();}
    }).catch(()=>{});
    const config=iconButton(t('Источник боевой сцены'),'<path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/>');
    const localMap=!!screen.battlemap||battlemapEdit?.id===id;
    const battle=screen.webMode==='battle'||(localMap&&screen.battlemapWorld===false);
    const selectedSource=screen.battleSource||(localMap||!screen.webURL||!window.stagebornWebSource?'local':'web');

    const toggle=iconButton(battle?t('Бой → Мир'):t('Мир → Бой'),!battle?'<g transform="scale(.5)"><circle cx="24" cy="24" r="16" stroke-width="1.8"/><path d="M12 12 24 19 36 12 29 24 36 36 24 29 12 36 19 24Z" stroke-width="1.8"/><path d="M24 2 29 19 46 24 29 29 24 46 19 29 2 24 19 19Z" stroke-width="2.2"/><path d="M24 2 24 24 19 19ZM46 24 24 24 29 19ZM24 46 24 24 29 29ZM2 24 24 24 19 29Z" fill="currentColor" stroke="none"/></g>':'<g transform="scale(.5)" stroke-width="1.5" stroke-linecap="butt"><g transform="translate(24 24) rotate(-43)"><path d="M0 -18 L3.2 -11 L2.2 5 L-2.2 5 L-3.2 -11 Z" fill="var(--burgundy)"/><path d="M0 -13 V4" fill="none" stroke-width=".9"/><path d="M-6 5 Q0 7 6 5 L6 8 Q0 10 -6 8 Z" fill="currentColor"/><rect x="-1.6" y="9" width="3.2" height="7" rx="1" fill="var(--burgundy)"/><circle cx="0" cy="18" r="2.3" fill="currentColor"/></g><g transform="translate(24 24) rotate(43)"><path d="M0 -18 L3.2 -11 L2.2 5 L-2.2 5 L-3.2 -11 Z" fill="var(--burgundy)"/><path d="M0 -13 V4" fill="none" stroke-width=".9"/><path d="M-6 5 Q0 7 6 5 L6 8 Q0 10 -6 8 Z" fill="currentColor"/><rect x="-1.6" y="9" width="3.2" height="7" rx="1" fill="var(--burgundy)"/><circle cx="0" cy="18" r="2.3" fill="currentColor"/></g></g>',true);
    toggle.disabled=!screen.ready||!!screen.webBusy||!!battlemapCommands?.has(id)||(!battle&&selectedSource==='web'&&!screen.webURL);
    config.disabled=!!screen.webBusy;
    config.onclick=()=>{
      const source=document.createElement('fieldset');source.className='battleSourceChoices';source.setAttribute('aria-label',t('Источник боевой сцены'));
      const choices=[];
      for(const [value,label] of [['local',t('Локальная карта')],...(window.stagebornWebSource?[['web','Web Source']]:[])]){const option=document.createElement('label');const radio=document.createElement('input');radio.type='radio';radio.name='battleSource';radio.value=value;radio.checked=value===selectedSource;option.append(radio,document.createTextNode(label));source.append(option);choices.push(radio);}
      source.disabled=battle||!!screen.webBusy;
      const sourceValue=()=>choices.find(r=>r.checked)?.value||'local';
      const dialog=document.createElement('dialog');dialog.className='battleSourceDialog';
      const heading=document.createElement('h2');heading.textContent=t('Источник боевой сцены');
      const address=document.createElement('input');address.type='url';address.value=screen.webURL||'';address.placeholder='https://…';address.disabled=battle;
      const label=document.createElement('label');label.textContent=t('Адрес веб-клиента (HTTP/HTTPS):');label.append(address);
      const retry=iconButton(t('Переподключить Web Source'),'<g transform="scale(.5)" stroke-width="3"><path d="M37 16 A15 15 0 0 0 11 15 M37 7 V16 H28 M11 32 A15 15 0 0 0 37 33 M11 41 V32 H20"/></g>');
      const row=document.createElement('div');row.className='battleSourceAddress';row.append(label,retry);
      const status=document.createElement('p');status.setAttribute('role','status');
      const actions=document.createElement('div');actions.className='dialogActions';
      const save=document.createElement('button');save.textContent=t('Сохранить');
      const close=document.createElement('button');close.textContent=t('Закрыть');close.onclick=()=>dialog.close();
      function validate(){
        if(sourceValue()!=='web')return true;
        try{const u=new URL(address.value);if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port==='8765')throw Error();address.value=u.href;return true;}
        catch{status.textContent=t('Недопустимый адрес Web Source');return false;}
      }
      function sync(){const web=sourceValue()==='web';address.disabled=!web||!!screen.webBusy||battle;retry.disabled=!web||!!screen.webBusy||!screen.ready||!address.value.trim()||(battle&&screen.webMode!=='battle');}
      function apply(){if(screens.get(id)!==screen||!validate())return false;screen.battleSource=sourceValue();if(sourceValue()==='web')screen.webURL=address.value;return true;}
      source.onchange=sync;address.oninput=sync;
      save.onclick=async()=>{if(!validate())return;try{if(webDock?.id===id)await closeWebDock();if(!apply())return;dialog.close();renderScreens();}catch(e){status.textContent='Web Source: '+e.message;}};
      retry.onclick=async()=>{
        if(screen.webBusy||!apply())return;
        const mode=screen.webMode==='battle'?'battle':'prepare';screen.webBusy=true;source.disabled=true;address.disabled=true;save.disabled=true;close.disabled=true;sync();
        try{if(webDock?.id===id)await closeWebDock();await window.stagebornWebSource.command(id,'reset');await window.stagebornWebSource.command(id,mode,screen.webURL,{transition:screen.visualSettings?.transition,duration:screen.visualSettings?.duration});screen.webMode=mode==='battle'?'battle':'world';status.textContent=t('Web Source подключён');}
        catch(e){screen.webMode='world';status.textContent='Web Source: '+e.message;}
        finally{screen.webBusy=false;source.disabled=screen.webMode==='battle'||(localMap&&!screen.battlemapWorld);address.disabled=source.disabled;save.disabled=false;close.disabled=false;sync();renderScreens();}
      };
      dialog.addEventListener('cancel',e=>{if(screen.webBusy)e.preventDefault();});
      dialog.addEventListener('close',()=>dialog.remove(),{once:true});
      actions.append(close,save);dialog.append(heading,source,row,status,actions);document.body.append(dialog);sync();dialog.showModal();
    };
    toggle.onclick=async()=>{
      if(screen.webBusy||screens.get(id)!==screen)return;
      if(screen.webMode!=='battle'&&(battle||selectedSource==='local')){if(battle||battlemapEdit?.id===id)switchLocalBattlemapWorld(id,screen);else if(selectedMapId)launchPreparedBattlemap(id,screen,selectedMapId);else if(localMap)switchLocalBattlemapWorld(id,screen);else editBattlemap(null,null,null,id,true);return;}
      screen.webBusy=true;renderScreens();
      const mode=screen.webMode==='battle'?'world':'battle';
      try{if(webDock?.id===id)await closeWebDock();await window.stagebornWebSource.command(id,mode,screen.webURL,{transition:screen.visualSettings?.transition,duration:screen.visualSettings?.duration});screen.webMode=mode;say(getScreenName(id)+': '+(mode==='battle'?t('Бой'):t('Мир')));}
      catch(e){try{screen.webMode=(await window.stagebornWebSource.command(id,'status')).mode;}catch{screen.webMode='world';}say('Web Source: '+e.message);}
      finally{screen.webBusy=false;renderScreens();}
    };
    const control=iconButton(t(selectedSource==='local'?'Карта боя':'Управление Web Source'),'<rect x="3" y="3" width="18" height="13" rx="2"/><path d="M12 16v5M8 21h8"/>');
    if(selectedSource==='local'){control.dataset.battlemapControl=id;control.setAttribute('aria-controls','battlemapDialog');control.setAttribute('aria-expanded',String(battlemapDialog.open&&battlemapEdit?.id===id));}
    control.disabled=!screen.ready||!!screen.webBusy||(selectedSource==='web'&&!screen.webURL)||(selectedSource==='local'&&screen.webMode==='battle');
    control.onclick=async()=>{
      if(screen.webBusy||screens.get(id)!==screen)return;
      if(selectedSource==='local'){try{await closeWebDock();toggleLocalBattlemapEditor(id);}catch(e){say('Web Source: '+e.message);}return;}
      screen.webBusy=true;renderScreens();
      try{await toggleWebDock(id,screen);}
      catch(e){say('Web Source: '+e.message);}
      finally{screen.webBusy=false;renderScreens();}
    };
    panel.append(toggle,config,control);return panel;
  }
  let inspectorTab='visual';
  const inspectorCollapseKey='stageborn.inspector.collapsed.v1';
  let inspectorCollapsed=false;
  try{inspectorCollapsed=localStorage.getItem(inspectorCollapseKey)==='true';}catch(_){}
  function applyInspectorCollapse(){
    const controller=activeScreenId==='controller', available=!!getActiveScreen()&&!controller;
    const collapsed=available&&inspectorCollapsed;
    const button=document.querySelector('#toggleInspector');
    document.querySelector('#inspectorHeading').hidden=controller;
    button.hidden=!available;
    button.setAttribute('aria-expanded',String(!collapsed));
    button.title=button.getAttribute('aria-expanded')==='true'?t('Свернуть свойства экрана'):t('Развернуть свойства экрана');
    button.setAttribute('aria-label',button.title);
    document.querySelector('#currentMaterial').hidden=controller;
    document.querySelector('#inspectorTabs').hidden=!available||collapsed;
    document.querySelector('#inspectorSettings').hidden=controller||collapsed;
    document.querySelector('.inspector').classList.toggle('propertiesCollapsed',collapsed);
  }
  document.querySelector('#toggleInspector').addEventListener('click',()=>{
    inspectorCollapsed=!inspectorCollapsed;
    try{localStorage.setItem(inspectorCollapseKey,String(inspectorCollapsed));}catch(_){}
    applyInspectorCollapse();
  });
  const mixerCollapseKey='stageborn.mixer.collapsed.v1';
  let mixerCollapsed=true;
  try{mixerCollapsed=localStorage.getItem(mixerCollapseKey)!=='false';}catch(_){}
  function applyMixerCollapse(){
    const panel=document.querySelector('#mixerPanel'),button=document.querySelector('#toggleMixer');
    panel.classList.toggle('mixerCollapsed',mixerCollapsed);
    document.querySelector('#mixerDock').hidden=mixerCollapsed;
    button.setAttribute('aria-expanded',String(!mixerCollapsed));
    button.title=t(mixerCollapsed?'Развернуть микшер':'Свернуть микшер');
    button.setAttribute('aria-label',button.title);
  }
  document.querySelector('#toggleMixer').addEventListener('click',()=>{
    mixerCollapsed=!mixerCollapsed;
    try{localStorage.setItem(mixerCollapseKey,String(mixerCollapsed));}catch(_){}
    applyMixerCollapse();
  });
  applyMixerCollapse();
  function showInspectorTab(){
    document.querySelectorAll('#inspectorTabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===inspectorTab)));
    document.querySelectorAll('#inspectorSettings > [data-tab]').forEach(el=>el.hidden=el.dataset.tab!==inspectorTab);
    
  }
  document.querySelector('#inspectorTabs').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(b){inspectorTab=b.dataset.tab;showInspectorTab();}});
  function updateCurrentMaterial(){const screen=getActiveScreen();document.querySelector('#currentMaterial').textContent=screen?.battlemap?.doc.name||screen?.visualFile?.name||t('Нет визуального материала');}
  function renderScreens() {
    if(typeof syncGroupSelection==='function')syncGroupSelection();
    for(const id of selectedScreenIds)if(!screens.has(id)||screens.get(id).window?.closed)selectedScreenIds.delete(id);
    if(!(typeof groupFor==='function'&&groupFor(activeScreenId))&&!selectedScreenIds.has(activeScreenId)&&activeScreenId!=='controller')activeScreenId=selectedScreenIds.values().next().value||'controller';
    renderEffectsForScreen(activeScreenId);
    const inspector=document.querySelector('#inspectorSettings');inspector.replaceChildren();const webDock=document.querySelector('#webSourceDock');webDock.replaceChildren();webDock.hidden=true;document.querySelector("#mixerDock").replaceChildren();
    document.querySelector('#inspectorTitle').textContent=getActiveScreen()?getScreenName(activeScreenId):t('Настройки экрана');updateCurrentMaterial();
    const isController=activeScreenId==='controller';
    applyInspectorCollapse();applyMixerCollapse();
    document.querySelector('#soundboard').classList.toggle('controllerSounds',isController);
    showInspectorTab();
    if(!getActiveScreen())inspector.textContent=t('Выберите или добавьте экран.');
    screenSelector.replaceChildren();

    if (screens.size === 0) {
      const message = document.createElement('div');
      message.className = 'noScreens';
      message.textContent = t('Нет открытых экранов');
      screenSelector.append(message);
      updateButtons();
      return;
    }

    for (const [screenId, screen] of screens) {
      if(screenId==='controller'){
        const card=document.createElement('div');card.className='screenCard controllerCard connected';card.classList.toggle('active',activeScreenId===screenId);const b=document.createElement('button');b.type='button';b.className='screenSelect';b.setAttribute('aria-pressed',String(activeScreenId===screenId));b.title=t('Выбрать Пульт');const title=document.createElement('span');title.className='screenTitle';title.textContent=t('Пульт');const status=document.createElement('span');status.className='screenConnection';status.textContent=t('Локальный звук');b.append(title,status);b.onclick=()=>selectScreen(screenId);const heading=document.createElement('div');heading.className='screenHeading';heading.append(b);card.append(heading);screenSelector.prepend(card);
        if(activeScreenId===screenId){document.querySelector('#mixerDock').append(renderAudioPanel(screenId,screen));showInspectorTab();}continue;
      }
      const card = document.createElement('div');
      card.className = 'screenCard';
      card.dataset.dropScreen=screenId;

      const active = screenId === activeScreenId;
      card.classList.toggle('active', active);
      card.classList.toggle('multiSelected',selectedScreenIds.has(screenId)&&!active);
      card.classList.toggle('connected', screen.ready);

      const selectButton = document.createElement('button');
      selectButton.type = 'button';
      selectButton.className = 'screenSelect';
      selectButton.setAttribute('aria-pressed', String(selectedScreenIds.has(screenId)));
      
      selectButton.title=t('Выбрать экран');

      const title = document.createElement('span');
      title.className = 'screenTitle';
      title.textContent = getScreenName(screenId);

      const connection = document.createElement('span');
      connection.className = 'screenConnection';
      connection.textContent = screen.ready
        ? t('Подключён')
        : screen.everReady ? t('Соединение потеряно') : t('Ожидание подключения');
      if(screen.remote && screen.ready && screen.audioGate) connection.textContent += ' · '+t(screen.audioGate);

      const statusText = getScreenName(screenId)+ '\n' + connection.textContent;
      const dot = document.createElement('span');
      dot.className = 'screenStatusDot ' + (screen.ready ? 'online' : screen.everReady ? 'offline' : 'waiting');
      dot.setAttribute('aria-hidden','true');
      card.title = statusText;
      selectButton.title = statusText;
      selectButton.setAttribute('aria-label', statusText);
      attachScreenPreview(selectButton,screen);
      selectButton.append(dot, title);

      selectButton.addEventListener('click', event => {
        pruneClosedScreens();
        if (!screens.has(screenId)) return;

        selectScreen(screenId,event);
      });

      const actions = document.createElement('div');
      actions.className = 'screenActions';

      const renameButton = document.createElement('button');
      renameButton.type = 'button';
      renameButton.className = 'screenAction renameScreen';
      renameButton.textContent = '✎';
      renameButton.title = t('Переименовать экран');
      renameButton.setAttribute('aria-label', t('Переименовать экран'));
      renameButton.addEventListener('click', event => {
        event.stopPropagation();
        renameScreen(screenId);
      });

      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.className = 'screenAction closeScreen';
      closeButton.textContent = '×';
      closeButton.title = t('Закрыть экран');
      closeButton.setAttribute('aria-label', t('Закрыть экран'));
      closeButton.addEventListener('click', event => {
        event.stopPropagation();
        closeScreen(screenId);
      });

      actions.append(closeButton);
      if(screen.remote){const link=document.createElement('button');link.type='button';link.className='screenAction screenLink';link.title=t('Показать ссылки подключения');link.setAttribute('aria-label',link.title);link.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2"/></svg>';link.onclick=e=>{e.stopPropagation();showNetworkLinks(screenId).catch(e=>say(e.message));};actions.append(link);}
      actions.append(renameButton);
      const heading = document.createElement("div"); heading.className="screenHeading"; heading.append(selectButton, actions);
      const frameLabel=framePanel(screenId,screen);
      card.append(heading);
      if(active){
        const visual=visualPanel(screenId,screen), atmosphere=atmospherePanel(screenId,screen), audio=renderAudioPanel(screenId,screen);
        for(const [el,tab] of [[frameLabel,'visual'],[visual,'visual'],[atmosphere,'atmosphere'],[profileButtons(screenId,screen),'visual'],[profileButtons(screenId,screen),'atmosphere']]){el.dataset.tab=tab;inspector.append(el);}
        if(!screen.remote){webDock.append(webSourcePanel(screenId,screen));webDock.hidden=false;}
        document.querySelector("#mixerDock").append(audio);visual.open=true; atmosphere.open=true;
        showInspectorTab();
      }
      screenSelector.append(card);
    }

    if(typeof arrangeScreenGroups==='function'){
      arrangeScreenGroups();
      const group=groupFor(activeScreenId);
      if(group){
        const visual=visualPanel(group.id,group),atmosphere=atmospherePanel(group.id,group);
        const frame=framePanel(group.id,group);frame.dataset.tab='visual';inspector.append(frame);
        atmosphere.dataset.tab='atmosphere';atmosphere.open=true;inspector.append(atmosphere);
        visual.dataset.tab='visual';visual.open=true;inspector.append(visual);
        document.querySelector('#mixerDock').append(renderAudioPanel(group.id,group));showInspectorTab();
      }
    }
    updateButtons();
  }

  function selectScreen(screenId,event={}) {
    if(typeof groupFor==='function'&&groupFor(screenId))return selectGroup(groupFor(screenId));
    const screen = screens.get(screenId);
    if (!screen) return;

    const next=screenSelection((typeof orderedScreenIds==='function'?orderedScreenIds():[...screens.keys()]).filter(id=>id!=='controller'&&!screens.get(id)?.window?.closed),selectedScreenIds,screenAnchor,screenId,event);
    selectedScreenIds.clear();for(const id of next.ids)selectedScreenIds.add(id);
    screenAnchor=next.anchor;activeScreenId=next.active;
    selectMusicTarget(activeScreenId);
    if(screenId!=='controller')inspectorTab='visual';

    renderScreens();
    renderPlaylist();

    if(selectedScreenIds.size>1){say(t('Выбрано экранов: ')+selectedScreenIds.size);return;}
    if(!selectedScreenIds.size&&screenId!=='controller'){say('Экраны не выбраны.');return;}
    if (screen.ready) {
      say(getScreenName(screenId) + t(' выбран для отправки.'));
    } else {
      say(getScreenName(screenId) + t(' выбран. Ожидаем подключения.'));
    }
  }

  async function renameScreen(screenId) {
    if(typeof groupFor==='function'&&groupFor(screenId))return selectGroup(groupFor(screenId));
    const screen = screens.get(screenId);
    if (!screen) return;

    const oldName = getScreenName(screenId);
    const newName = await askDialog('Новое название экрана:', oldName,'Сохранить');

    if (newName === null) return;

    const trimmedName = newName.trim();

    if (!trimmedName) {
      say('Название экрана не может быть пустым.');
      return;
    }

    screen.name = trimmedName;

    sendToScreen(screenId, {
      type: 'RENAME_SCREEN',
      name: trimmedName
    });

    renderScreens();
    renderPlaylist();
    say(t('Экран переименован: ') + trimmedName);
  }

  async function closeScreen(screenId) {
    if(typeof groupFor==='function'&&groupFor(screenId))return selectGroup(groupFor(screenId));
    const screen = screens.get(screenId);
    if (!screen) return;

    const name = getScreenName(screenId);
    if (!await askDialog(t('Закрыть «') + name + t('»?'),null,'Закрыть')) return;

    const closing = screen.window && !screen.window.closed
      ? closeScreenWindow(screen)
      : Promise.resolve();

    releaseScreenState(screenId);
    screens.delete(screenId);
    renderScreens();
    renderPlaylist();
    say(name + t(' закрыт.'));

    // Network screens close asynchronously; do not leak rejected close requests.
    closing.catch(error => say(t('Экран удалён из списка, но отключение не подтверждено: ') + error.message));
  }

  /* Состояние выбора принадлежит музыкальному экрану. */

  const trackSelections = new WeakMap();
  function playlistSelection(screen) {
    if (!trackSelections.has(screen)) trackSelections.set(screen, { ids: new Set(), anchor: null });
    return trackSelections.get(screen);
  }

  function forgetScreenPlaylistState(screenId) {
    musicSelections.delete(screenId);
    if (musicId === screenId) {
      musicId = 'controller';
      selectedPlaylistIndex = -1;
    }
  }

  /* Отрисовка плейлиста */

  function selectMusicTarget(id){
    if(!(typeof targetFor==='function'?targetFor(id):screens.get(id)))return;
    musicSelections.set(musicId,selectedPlaylistIndex);musicId=id;selectedPlaylistIndex=musicSelections.get(id)??-1;
  }
  const musicTargetOrder={scenes:[],screens:[]};
  const musicTabDrag='application/x-stageborn-playlist-target';
  function orderedMusicTargets(kind,ids){
    const allowed=new Set(ids),seen=new Set();
    const order=[...musicTargetOrder[kind],...ids].filter(id=>allowed.has(id)&&!seen.has(id)&&seen.add(id));
    musicTargetOrder[kind]=order;return order;
  }
  function moveMusicTarget(kind,from,to,after=false){
    const ids=musicTargetOrder[kind];
    if(from===to||!ids.includes(from)||!ids.includes(to))return false;
    const next=ids.filter(id=>id!==from);next.splice(next.indexOf(to)+Number(after),0,from);
    musicTargetOrder[kind]=next;return true;
  }
  function captureMusicTargetOrder(){
    const screenIds=['controller',...[...screens.keys()].filter(id=>id!=='controller')],groupIds=[...screenGroups.keys()];
    return {screens:orderedMusicTargets('screens',screenIds).map(id=>screenIds.indexOf(id)),scenes:orderedMusicTargets('scenes',groupIds).map(id=>groupIds.indexOf(id))};
  }
  function restoreMusicTargetOrder(saved,opened,groups){
    for(const [kind,ids] of [['screens',['controller',...opened]],['scenes',groups.map(g=>g?.id)]]){
      const order=Array.isArray(saved?.[kind])?saved[kind].filter(Number.isInteger).map(i=>ids[i]).filter(Boolean):[];
      musicTargetOrder[kind]=order;orderedMusicTargets(kind,ids.filter(Boolean));
    }
  }
  function renderMusicTargetRow(root,kind,devices){
    const tabs=new Map(),ids=orderedMusicTargets(kind,[...devices.keys()]);
    for(const button of Array.from(root.children)){
      if(devices.has(button.musicTarget))tabs.set(button.musicTarget,button);else button.remove();
    }
    ids.forEach((id,index)=>{
      const device=devices.get(id),current=root.children[index];
      const b=tabs.get(id)||document.createElement('button');
      const title=getScreenName(id)+' ('+device.playlist.length+')'+(device.playing?' ♫':device.paused?' Ⅱ':'');
      b.musicTarget=id;b.draggable=true;b.type='button';
      const parent=typeof parentScene==='function'&&parentScene(device);b.title=parent?parent.name+' / '+title:title;
      if(b.textContent!==title)b.textContent=title;
      b.setAttribute('aria-pressed',String(id===musicId));b.onclick=()=>selectScreen(id);
      b.ondragstart=e=>{e.dataTransfer.setData(musicTabDrag,id);e.dataTransfer.effectAllowed='move';};
      b.ondragover=e=>{if(!e.dataTransfer.types.includes(musicTabDrag))return;e.preventDefault();e.dataTransfer.dropEffect='move';};
      b.ondrop=e=>{
        if(!e.dataTransfer.types.includes(musicTabDrag))return;
        e.preventDefault();e.stopPropagation();
        const bounds=b.getBoundingClientRect();
        if(moveMusicTarget(kind,e.dataTransfer.getData(musicTabDrag),id,e.clientX>bounds.left+bounds.width/2))renderMusicTargets();
      };
      if(b!==current)root.insertBefore(b,current||null);
    });
  }
  function renderMusicTargets(){
    renderMusicTargetRow(document.querySelector('#musicTargetsScenes'),'scenes',typeof screenGroups==='undefined'?new Map():screenGroups);
    renderMusicTargetRow(document.querySelector('#musicTargetsScreens'),'screens',screens);
    const autoplay=document.querySelector('#scenePlaylistAutoplay'),check=document.querySelector('#scenePlaylistAutoplayCheck');
    const group=typeof groupFor==='function'?groupFor(musicId):null;
    autoplay.hidden=!group||group.kind!=='scene'&&!(typeof parentScene==='function'&&parentScene(group));
    check.checked=group?.autoplay!==false;
    check.onchange=()=>{if(group)group.autoplay=check.checked;};
  }
  function renderPlaylist() {
    if(!getMusicScreen()){musicId='controller';selectedPlaylistIndex=-1;}renderMusicTargets();
    playlistElement.replaceChildren();

    const screen = getMusicScreen();
    const playlist = screen ? screen.playlist : [];

    playlistScreenName.textContent = screen
      ? getScreenName(musicId)
      : t('Экран не выбран');

    if (!screen) {
      const empty = document.createElement('div');
      empty.className = 'empty-playlist';
      empty.textContent = t('Сначала открой экран телевизора и выбери его.');
      playlistElement.append(empty);
      playlistState.textContent = t('Выберите экран, чтобы настроить его музыкальное сопровождение.');
      updateButtons();
      return;
    }

    if (!playlist.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-playlist';
      empty.textContent = t('Плейлист пуст. Выбери аудиофайл в медиатеке и добавь его сюда.');
      playlistElement.append(empty);
    }

    const selection = playlistSelection(screen);
    const ids = playlist.map(track => track.id);
    globalThis.stagebornMediaSelection.prune(selection.ids, ids);
    const refreshSelection = () => {
      for (const [i,row] of Array.from(playlistElement.children).entries()) {
        if (!playlist[i]) continue;
        const active = selection.ids.has(ids[i]);
        row.classList.toggle('selected', active);
        row.setAttribute('aria-pressed', String(active));
      }
    };
    playlist.forEach((track, index) => {
      const row = document.createElement('div');
      row.className = 'playlist-item';
      row.tabIndex = 0;
      row.setAttribute('role', 'button');


      const number = document.createElement('span');
      number.className = 'playlist-number';
      number.textContent = String(index + 1);

      const name = document.createElement('span');
      name.className = 'playlist-track-name';
      name.textContent = track.name;

      const state = document.createElement('span');
      state.className = 'playlist-track-state';

      if (screen.currentTrackId === track.id && screen.playing) {
        state.textContent = t('♫ играет');
      } else if (screen.currentTrackId === track.id && screen.paused) {
        state.textContent = t('Ⅱ пауза');
      }

      row.append(number, name, state);

      const choose = event => {
        selection.anchor = globalThis.stagebornMediaSelection.applyGesture(
          selection.ids, ids, track.id, event, selection.anchor
        ).anchor;
        selectedPlaylistIndex = selection.ids.has(track.id) ? index : ids.indexOf([...selection.ids].at(-1));
        refreshSelection();
        updateButtons();
      };

      row.addEventListener('click', choose);
      row.addEventListener('dblclick',()=>{if(screen.ready)playNextTrack(musicId,track);});
      row.draggable=true;row.ondragstart=e=>{e.dataTransfer.setData('application/x-stageborn-track',String(track.id));e.dataTransfer.effectAllowed='move';};row.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-stageborn-track')){e.preventDefault();e.dataTransfer.dropEffect='move';}};row.ondrop=e=>{if(!e.dataTransfer.types.includes('application/x-stageborn-track'))return;e.preventDefault();e.stopPropagation();const from=playlist.findIndex(t=>String(t.id)===e.dataTransfer.getData('application/x-stageborn-track'));if(from<0||from===index)return;playlist.splice(index,0,playlist.splice(from,1)[0]);selection.ids.clear();selection.ids.add(track.id);selection.anchor=track.id;selectedPlaylistIndex=index;renderPlaylist();};
      row.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          choose(event);
        }
      });

      playlistElement.append(row);
    });

    refreshSelection();
    if (screen.playing) {
      const current = getActiveTrack();
      playlistState.textContent = current
        ? t('♫ Сейчас играет: ') + current.name
        : t('♫ Музыка воспроизводится.');
    } else if (screen.paused) {
      const current = getActiveTrack();
      playlistState.textContent = current
        ? t('Пауза: ') + current.name
        : t('Воспроизведение приостановлено.');
    } else {
      playlistState.textContent = playlist.length
        ? t('Готов к воспроизведению.')
        : t('Плейлист пуст.');
    }

    updateButtons();
  }

  /* Добавить выбранную композицию */

  function addSelectedToPlaylist() { return addFilesToPlaylist(chosenFiles()); }

  function addFilesToPlaylist(filesToAdd) {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    const chosen=filesToAdd.filter(f=>isAudio(f)&&!f.missing);
    for(const file of chosen){const track={id:nextTrackId++,file,name:file.name};screen.playlist.push(track);if(screen.playing)screen.shuffleBag.splice(Math.floor(Math.random()*(screen.shuffleBag.length+1)),0,track.id);}
    if (!chosen.length) return;
    const last = screen.playlist.at(-1).id;
    trackSelections.set(screen, {ids:new Set([last]), anchor:last});
    selectedPlaylistIndex=screen.playlist.length-1;renderPlaylist();say(t('Добавлено: ')+chosen.length);
  }

  /* Старт / следующий трек */

  function resetPlaybackState(screen) {
    screen.playing = false;
    screen.paused = false;
    screen.currentTrackId = null;
  }

  function playNextTrack(screenId, chosen = null) {
    const group=typeof groupFor==='function'?groupFor(screenId):null;
    if(group)return playGroup(group,chosen||getNextTrack(group));
    const screen = screens.get(screenId);
    if (!screen || !screen.ready) return;

    const track = chosen || getNextTrack(screen);

    if (!track) {
      if(screen.playlistMode!=='single'&&screen.playlist.length&&screen.playlist.every(item=>item.file.missing)){
        sendToScreen(screenId,{type:'STOP_AUDIO'});
        say(t('Оригинальный файл недоступен: ')+screen.playlist[0].name);
      }
      else if(screen.playing&&!screen.playlist.length)sendToScreen(screenId,{type:'STOP_AUDIO'});
      resetPlaybackState(screen);
      renderPlaylist();
      return;
    }

    if (track.file.missing) {
      sendToScreen(screenId,{type:'STOP_AUDIO'});
      resetPlaybackState(screen);
      renderPlaylist(); say(t('Оригинальный файл недоступен: ')+track.name); return;
    }
    if(screen.sceneMusic)return playSceneTrack(screenId,screen,track);
    screen.shuffleBag = screen.shuffleBag.filter(id=>id!==track.id);
    screen.currentTrackId = track.id;
    screen.playing = true;
    screen.paused = false;

    sendToScreen(screenId, {
      type: 'PLAY_AUDIO',
      file: track.file,
      name: track.name,
      trackId: track.id
    });

    renderMusicTargets();
    if (screenId === musicId) {
      renderPlaylist();
    }
  }

  function startPlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    if (!screen.playlist.length) {
      say('Сначала добавь музыку в плейлист.');
      return;
    }

    playNextTrack(musicId, screen.playlistMode === 'shuffle' ? null : (screen.playlist[selectedPlaylistIndex] || screen.playlist[0]));
    if (screen.playing) say(t('Запущен плейлист: ') + getScreenName(musicId));
  }

  function pausePlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    if (!screen.playing) return;
    if(typeof groupFor==='function'&&(groupFor(musicId)||screen.sceneMusic)){groupMusicCommand(screen,{type:'PAUSE_AUDIO'},screen.sceneMusic?musicId:null);renderPlaylist();return;}

    sendToScreen(musicId, { type: 'PAUSE_AUDIO' });

    screen.playing = false;
    screen.paused = true;

    renderPlaylist();
    say('Музыка приостановлена.');
  }

  function resumePlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    if (!screen.paused || !screen.currentTrackId) return;
    if(typeof groupFor==='function'&&(groupFor(musicId)||screen.sceneMusic)){groupMusicCommand(screen,{type:'RESUME_AUDIO'},screen.sceneMusic?musicId:null);renderPlaylist();return;}
    const track=screen.playlist.find(item=>item.id===screen.currentTrackId);
    if(!track||track.file.missing){
      sendToScreen(musicId,{type:'STOP_AUDIO'});
      resetPlaybackState(screen);
      renderPlaylist();
      if(track)say(t('Оригинальный файл недоступен: ')+track.name);
      return;
    }

    sendToScreen(musicId, { type: 'RESUME_AUDIO' });

    screen.playing = true;
    screen.paused = false;

    renderPlaylist();
    say('Воспроизведение продолжено.');
  }

  function stopPlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    sendToScreen(musicId, { type: 'STOP_AUDIO' });

    resetPlaybackState(screen);
    screen.shuffleBag = [];

    renderPlaylist();
    say(t('Плейлист остановлен на ') + getScreenName(musicId) + '.');
  }

  function shufflePlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen || screen.playlist.length < 2) return;

    const before = screen.playlist;
    const selected = before[selectedPlaylistIndex];
    const shuffled = shuffleArray(before);
    if (shuffled.every((track,i) => track === before[i])) shuffled.push(shuffled.shift());
    screen.playlist = shuffled;
    selectedPlaylistIndex = shuffled.indexOf(selected);
    // Consume the visible order once, keeping the current track uninterrupted.
    screen.shuffleBag = shuffled
      .filter(track => !track.file.missing && track.id !== screen.currentTrackId)
      .map(track => track.id);

    renderPlaylist();
    say('Случайный порядок плейлиста обновлён.');
  }

  function removePlaylistTrack() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    const {ids} = playlistSelection(screen);
    const removed = screen.playlist.filter(track => ids.has(track.id));
    if (!removed.length) return;
    const wasCurrent = ids.has(screen.currentTrackId);
    screen.playlist = screen.playlist.filter(track => !ids.has(track.id));
    screen.shuffleBag = screen.shuffleBag.filter(id => !ids.has(id));
    trackSelections.delete(screen);
    selectedPlaylistIndex = -1;

    if (wasCurrent) {
      if (screen.playing && screen.playlist.length && screen.playlistMode !== 'single') {
        playNextTrack(musicId);
      } else {
        sendToScreen(musicId, { type: 'STOP_AUDIO' });
        resetPlaybackState(screen);
      }
    }

    renderPlaylist();
    say(t('Удалено из плейлиста: ') + (removed.length===1 ? removed[0].name : removed.length));
  }

  async function clearPlaylist() {
    const screen = getConnectedMusicScreen();
    if (!screen) return;

    const target = musicId;
    if (!await askDialog('Очистить музыкальный плейлист этого экрана?',null,'Очистить')) return;
    if (musicId !== target || (typeof targetFor==='function'?targetFor(target):screens.get(target)) !== screen) return;
    trackSelections.delete(screen);

    sendToScreen(musicId, { type: 'STOP_AUDIO' });

    screen.playlist = [];
    screen.shuffleBag = [];
    resetPlaybackState(screen);

    selectedPlaylistIndex = -1;

    renderPlaylist();
    say('Плейлист очищен.');
  }

  const selectedScreenIds=new Set();let screenAnchor=null;
  function forgetScreenSelection(screenId) {
    selectedScreenIds.delete(screenId);
    if (screenAnchor === screenId) screenAnchor = null;
    if (activeScreenId === screenId) activeScreenId = 'controller';
  }

  function screenSelection(order, current, anchor, id, event = {}) {
    const ids = new Set([...current].filter(value => order.includes(value)));
    if (id === 'controller') {
      return { ids: new Set(), anchor: null, active: 'controller' };
    }
    if (!order.includes(id)) {
      return { ids, anchor, active: [...ids].at(-1) || 'controller' };
    }

    if (event.shiftKey) {
      const first = order.indexOf(anchor);
      const last = order.indexOf(id);
      if (!event.ctrlKey) ids.clear();
      const range = first < 0
        ? [id]
        : order.slice(Math.min(first, last), Math.max(first, last) + 1);
      for (const value of range) ids.add(value);
      if (first < 0) anchor = id;
    } else if (event.ctrlKey) {
      if (ids.has(id)) ids.delete(id);
      else ids.add(id);
      anchor = id;
    } else {
      ids.clear();
      ids.add(id);
      anchor = id;
    }

    return { ids, anchor, active: ids.has(id) ? id : [...ids].at(-1) || 'controller' };
  }
  function visualTargets(){return [...selectedScreenIds].filter(id=>id!=='controller'&&screens.has(id)&&!screens.get(id).window?.closed);}
  function sendLabel(){return visualTargets().length>1?'Отправить на выбранные экраны':'Отправить на экран';}
  function readyVisualTargets(){return visualTargets().filter(id=>screens.get(id).ready);}
  function assignableVisualTargets(){return visualTargets().filter(id=>screens.get(id).ready||(typeof groupOfScreen==='function'&&groupOfScreen(id)));}
  /* Выбранный экран */

  function getConnectedActiveScreen() {
    pruneClosedScreens();

    const screen = getActiveScreen();

    if (!screen) {
      say('Сначала открой экран телевизора и выбери его.');
      updateButtons();
      return null;
    }

    if (!screen.ready && !(typeof groupOfScreen==='function'&&groupOfScreen(activeScreenId))) {
      say(getScreenName(activeScreenId) + t(' ещё не подключён.'));
      updateButtons();
      return null;
    }

    return screen;
  }

  /* Очистка визуального содержимого */

  function clearActiveScreen() {
    if(activeScreenId==='controller')return;
    const screen = getConnectedActiveScreen();
    if (!screen) return;

    const ids=typeof groupFor==='function'&&groupFor(activeScreenId)?visualTargets():[activeScreenId];
    for(const id of ids){const device=screens.get(id);if(!device)continue;device.visualFile=null;delete device.battlemap;if(device.ready)sendToScreen(id,{type:'CLEAR_SCREEN'});}
    renderScreens();

    say(getScreenName(activeScreenId) + t(' очищен. Музыка продолжает играть.'));
  }

(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.stagebornMediaSelection=factory();
})(globalThis,function(){
  'use strict';
  function applyGesture(selection,visibleKeys,key,event={},anchorKey=null){
    const visible=Array.isArray(visibleKeys)?visibleKeys:[],additive=!!(event.ctrlKey||event.metaKey);
    let nextAnchor=anchorKey;
    if(event.shiftKey&&anchorKey!==null){
      const from=visible.indexOf(anchorKey),to=visible.indexOf(key);
      if(from>=0&&to>=0){
        if(!additive)selection.clear();
        for(const item of visible.slice(Math.min(from,to),Math.max(from,to)+1))selection.add(item);
      }else{if(!additive)selection.clear();selection.add(key);nextAnchor=key;}
    }else if(additive){
      if(selection.has(key))selection.delete(key);else selection.add(key);
      nextAnchor=key;
    }else{selection.clear();selection.add(key);nextAnchor=key;}
    return {anchor:nextAnchor,active:key,selected:new Set(selection)};
  }
  function prune(selection,visibleKeys){const visible=new Set(visibleKeys);for(const key of selection)if(!visible.has(key))selection.delete(key);return selection;}
  return Object.freeze({applyGesture,prune});
});
  /* Медиатека */
  function chosenFiles(){return files.filter(f=>selection.has(f));}
  function selectedVisualFile(){
    const chosen=chosenFiles(),maps=typeof selectedMapIds==='undefined'?[]:[...selectedMapIds];
    if(chosen.length+maps.length!==1)return null;
    if(chosen.length)return chosen[0];
    const entry=mapCatalog.get(maps[0]);
    return entry?files.find(f=>fileKeys.get(f)===entry.map.base)||null:null;
  }
  function visibleIndices(){return [...document.querySelectorAll('.library-column:not([hidden]) .item[data-index]:not([hidden])')].map(e=>Number(e.dataset.index));}
  function visibleMapIds(){return [...document.querySelectorAll('#filesMaps .preparedMapItem')].map(e=>e.dataset.mapId);}
  function syncSelection(){
    for(const e of document.querySelectorAll('.library-column .item[data-index]')){
      const active=selection.has(files[Number(e.dataset.index)]);
      if(e.classList.contains('selected')!==active)e.classList.toggle('selected',active);
      const pressed=String(active);if(e.getAttribute('aria-pressed')!==pressed)e.setAttribute('aria-pressed',pressed);
    }
    if(typeof selectedMapIds!=='undefined')for(const e of document.querySelectorAll('#filesMaps .preparedMapItem')){
      const active=selectedMapIds.has(e.dataset.mapId);
      if(e.classList.contains('selected')!==active)e.classList.toggle('selected',active);
      const pressed=String(active);if(e.getAttribute('aria-pressed')!==pressed)e.setAttribute('aria-pressed',pressed);
    }
  }
  document.addEventListener('keydown',e=>{
    if(e.target.closest('input,textarea,select,[contenteditable]'))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'&&mediaPanel.contains(document.activeElement)){
      e.preventDefault();selection.clear();
      if(mediaCategory==='map'){
        selectedMapIds.clear();for(const id of visibleMapIds())selectedMapIds.add(id);
        mapAnchor=visibleMapIds()[0]??null;selectedMapId=visibleMapIds().at(-1)??null;
      }else{
        for(const i of visibleIndices())selection.add(files[i]);
        if(mediaCategory==='all'){selectedMapIds.clear();for(const id of visibleMapIds())selectedMapIds.add(id);mapAnchor=visibleMapIds()[0]??null;selectedMapId=visibleMapIds().at(-1)??null;}
        else{selectedMapIds.clear();mapAnchor=null;selectedMapId=null;}
      }
    }else if(e.key==='Escape'){
      selection.clear();anchor=null;
      if(typeof selectedMapIds!=='undefined')selectedMapIds.clear();
      if(typeof mapAnchor!=='undefined')mapAnchor=null;
      if(typeof selectedMapId!=='undefined')selectedMapId=null;
    }else return;
    selected=files.indexOf([...selection].at(-1));syncSelection();updateButtons();
  });
  // Original 32-unit engravings. The first field is the legacy session key, never displayed.
  const effectArt={
    "\u266b":{label:'Музыка',
      line:'M11 24V8L26 4V20M11 12L26 8M11 24a4 3 0 1 1-8 0a4 3 0 1 1 8 0M26 20a4 3 0 1 1-8 0a4 3 0 1 1 8 0',
      accent:'M4 13l2-4 2 4-2 4z'},
    "\u266c":{label:'Песня',
      line:'M16 28V6M8 5Q3 7 5 14Q6 20 16 28Q26 20 27 14Q29 7 24 5M6 12Q16 8 26 12M10 12V20M22 12V20',
      accent:'M16 2l3 4-3 3-3-3zM7 3l4 1-1 4-4-1zM25 3l-4 1 1 4 4-1z'},
    "\u2601":{label:'Облака',
      line:'M9 22H7a5 5 0 0 1 0-10Q8 4 15 5Q21 5 22 12Q29 10 29 17Q29 22 23 22H13M7 12Q11 11 12 15M14 18Q14 14 18 14',
      accent:'M7 26h12l-3 2zM21 25h5l-2 2z'},
    "\u2604":{label:'Метеор',
      line:'M3 18L17 4L14 12L29 3L20 18L28 15L14 29M16 22a7 7 0 1 1-14 0a7 7 0 1 1 14 0M5 22l3-4 4 2',
      accent:'M9 22l4 1-3 3zM20 4l4-2-3 5z'},
    "\u03df":{label:'Молния',
      line:'M17 3L6 18H14L11 29L26 12H18L23 3Z',
      accent:'M16 14l-5 2 6-8zM4 9l5 2-3 1zM22 23l6-3-2 4z'},
    "\u2726":{label:'Магия',
      line:'M16 2L20 12L30 16L20 20L16 30L12 20L2 16L12 12ZM6 11L6 6H11M21 6H26V11M26 21V26H21M11 26H6V21',
      accent:'M16 10l3 6-3 6-3-6z'},
    "\u265f":{label:'Персонаж',
      line:'M5 28L7 14Q8 5 16 3Q24 5 25 14L27 28L16 24ZM8 18Q16 3 24 18L16 24ZM4 28L8 22M28 28L24 22',
      accent:'M10 16l5 1-1 2zM22 16l-5 1 1 2z'},
    "\u2694":{label:'Бой',
      line:'M6 27L25 8L26 3L21 4L4 21M5 18L14 27M27 27L19 19M14 10L10 5L5 4L6 9L11 14M22 26L29 19',
      accent:'M3 26l3-3 3 3-3 3zM24 27l3-3 3 3-3 3zM16 2l2 4-2 2-2-2z'},
    "\ud83e\udea4":{label:'Ловушка',
      line:'M3 9L8 13L9 8L13 15L16 10L19 15L23 8L24 13L29 9Q27 24 16 24Q5 24 3 9ZM4 27H28M10 23L7 27M22 23L25 27',
      accent:'M10 18l6-2 6 2-6 3zM16 2l2 4-2 3-2-3z'},
    "\ud83d\udddd":{label:'Ключ',
      line:'M14 16a7 7 0 1 1 3 3L8 28H3V23ZM9 10L12 7L15 10L12 13Z',
      accent:'M20 15l9 9-2 3-3-3-2 2-3-3 2-2-4-4z'},
    "\ud83d\udd12":{label:'Замок',
      line:'M8 14V10a8 8 0 0 1 16 0V14M12 13V10a4 4 0 0 1 8 0V13M5 13H27V25L16 29L5 25Z',
      accent:'M16 16a3 3 0 0 0-1 6l-1 3h4l-1-3a3 3 0 0 0-1-6'},
    "\ud83d\udeaa":{label:'Дверь',
      line:'M4 28H28M6 28V12a10 10 0 0 1 20 0V28M10 28V13a6 6 0 0 1 12 0V28M11 15H15M11 24H15M16 7V3',
      accent:'M19 17l2 2-2 2-2-2z'},
    "\u26d3":{label:'Цепи',
      line:'M13 11L19 5Q24 0 28 5Q32 9 27 14L21 20M19 21L13 27Q8 32 4 27Q0 23 5 18L11 12M9 23L23 9M12 12L12 16M20 20V16',
      accent:'M3 4l7 3-3 2zM29 28l-7-3 3-2z'},
    "\u2699":{label:'Механизм',
      line:'M13 3H19L20 7L24 6L27 10L25 13L29 15V19L25 20L26 24L22 27L19 25L18 29H13L12 25L8 26L5 22L7 19L3 18V13L7 12L6 8L10 5L13 7ZM22 16a6 6 0 1 1-12 0a6 6 0 1 1 12 0',
      accent:'M16 12l4 4-4 4-4-4z'},
    "\ud83d\udd14":{label:'Колокол',
      line:'M5 24Q9 19 9 13a7 7 0 1 1 14 0Q23 19 27 24ZM9 20H23M13 25Q16 32 19 25M16 6V3M4 9L3 14M28 9L29 14',
      accent:'M16 10l2 4-2 3-2-3z'},
    "\ud83d\udcef":{label:'Рог',
      line:'M3 9Q9 22 21 13L25 5L30 8L26 15Q22 28 10 26Q3 24 3 9ZM19 15L25 19M14 17L17 25M22 10L27 13',
      accent:'M10 6l5 4-5-1zM17 3l1 6-3-4z'},
    "\ud83d\ude31":{label:'Крик',
      line:'M8 5Q16 1 24 5V16Q21 29 16 29Q11 29 8 16ZM3 8L5 12L2 16M29 8L27 12L30 16M13 23Q13 12 16 15Q19 12 19 23Q16 26 13 23Z',
      accent:'M10 8l5 3-3 2zM22 8l-5 3 3 2z'},
    "\ud83d\udcac":{label:'Разговор',
      line:'M3 6H23V18H12L6 23V18H3ZM27 11H29V24H26V29L20 24H14V21',
      accent:'M6 12l2-2 2 2-2 2zM11 12l2-2 2 2-2 2zM16 12l2-2 2 2-2 2z'},
    "\ud83d\ude02":{label:'Смех',
      line:'M4 4Q16 10 28 4L26 18Q24 25 16 29Q8 25 6 18ZM8 14Q11 9 14 13M18 13Q21 9 24 14',
      accent:'M9 16Q16 20 23 16Q16 31 9 16'},
    "\ud83d\udc63":{label:'Шаги',
      line:'M11 16Q2 16 3 9Q4 4 9 6Q13 8 11 16ZM20 22Q17 14 23 12Q30 11 29 17Q28 22 20 22Z',
      accent:'M6 19l6-1 1 5-5 1zM20 24l6 1-2 5-5-1zM18 3l2 4-2 3-2-3z'},
    "\ud83d\udc3a":{label:'Вой',
      line:'M3 28L11 20L7 18L11 14L16 6L19 13L28 9L29 13L23 20L28 19L21 24L21 29L16 25L13 29ZM5 11Q0 2 11 3Q5 5 8 11Z',
      accent:'M16 16l5-2-2 4z'},
    "\ud83d\udc09":{label:'Дракон',
      line:'M4 27L11 20L5 21L9 15L3 12L12 11L7 3L18 9L24 4L22 12L30 17L27 22L18 19L23 24L17 24L15 29L11 25ZM27 17H26',
      accent:'M14 12l6 2-3 3zM5 24l4-1-6 6z'},
    "\ud83d\udc7b":{label:'Призрак',
      line:'M5 28L6 13Q6 3 16 3Q26 3 26 13L28 27L22 24L19 29L14 24L9 28L8 24ZM14 21Q16 17 18 21',
      accent:'M9 11l5 2-2 4-3-2zM23 11l-5 2 2 4 3-2z'},
    "\ud83d\udc80":{label:'Смерть',
      line:'M9 23Q2 21 4 13Q4 3 16 3Q28 3 28 13Q30 21 23 23V28H9ZM14 24V28M18 24V28',
      accent:'M8 12l6 2-2 5-4-1zM24 12l-6 2 2 5 4-1zM16 17l2 5h-4z'},
    "\ud83e\ude84":{label:'Заклинание',
      line:'M4 26L17 13L20 16L7 29ZM13 17L16 20M23 2L25 7L30 9L25 11L23 16L21 11L16 9L21 7Z',
      accent:'M7 6l2 4-2 3-2-3zM25 20l2 4-2 4-2-4z'},
    "\ud83d\udd2e":{label:'Прорицание',
      line:'M26 13a10 10 0 1 1-20 0a10 10 0 1 1 20 0M10 22L6 28H26L22 22M9 13Q16 5 23 13Q16 21 9 13Z',
      accent:'M16 9l3 4-3 4-3-4z'},
    "\ud83c\udf00":{label:'Портал',
      line:'M16 2L24 7L28 16L24 25L16 30L8 25L4 16L8 7ZM16 7Q28 12 20 21Q13 28 10 18Q8 11 16 11Q21 12 18 17',
      accent:'M16 14l2 3-2 3-2-3z'},
    "\u2728":{label:'Исцеление',
      line:'M16 28L5 17Q0 9 7 6Q12 4 16 10Q20 4 25 6Q32 9 27 17ZM16 3V5',
      accent:'M14 11h4v4h4v3h-4v4h-4v-4h-4v-3h4z'},
    "\ud83d\udd25":{label:'Огонь',
      line:'M16 29Q1 27 6 12L10 18Q16 13 13 3Q24 9 21 17L26 12Q30 26 16 29Z',
      accent:'M16 27Q10 25 15 19L16 22L19 17Q24 25 16 27'},
    "\u2744":{label:'Лёд',
      line:'M16 2V30M4 9L28 23M4 23L28 9M12 5L16 9L20 5M12 27L16 23L20 27M5 14L10 13L9 7M23 25L22 19L27 18M5 18L10 19L9 25M23 7L22 13L27 14',
      accent:'M16 11l5 5-5 5-5-5z'},
    "\ud83d\udca5":{label:'Взрыв',
      line:'M3 17L10 13L5 4L15 10L22 2L21 12L30 10L24 18L29 25L19 23L15 30L12 22L3 26L8 19Z',
      accent:'M16 12l5 5-5 5-5-5z'},
    "\ud83d\udee1":{label:'Щит',
      line:'M16 3L28 8L25 21L16 29L7 21L4 8ZM16 7L23 10L21 19L16 24L11 19L9 10Z',
      accent:'M16 8l3 6-3 9-3-9z'},
    "\ud83c\udff9":{label:'Выстрел',
      line:'M5 5Q27 4 27 27L5 5ZM4 28L28 4M21 4H28V11M5 21V27H11',
      accent:'M18 6l9-3-3 9z'},
    "\ud83d\udde1":{label:'Удар',
      line:'M5 27L12 20M7 15L17 25M11 17L22 6L29 3L26 10L15 21ZM4 25L7 28L4 30L2 28Z',
      accent:'M15 18L25 7L18 17Z'},
    "\ud83c\udf0a":{label:'Волны',
      line:'M3 23Q8 17 13 22T23 22Q26 19 29 22M3 27Q8 22 13 27T23 27Q26 24 29 27M3 18Q10 17 13 10Q18 1 27 7Q16 7 22 17L27 16',
      accent:'M7 7l2 3-2 3-2-3zM25 10l2 3-2 2-2-2z'},
    "\ud83c\udf27":{label:'Дождь',
      line:'M7 17Q0 15 5 9Q7 7 10 9Q15 0 21 8Q30 7 28 14Q27 17 23 17ZM10 21L7 26M18 21L14 29M25 21L22 26',
      accent:'M15 8l2 3-2 3-2-3z'},
    "\ud83c\udf32":{label:'Лес',
      line:'M16 2L7 14H11L4 22H12V28H20V22H28L21 14H25ZM16 12V26M11 17L16 20L21 17',
      accent:'M16 6l2 3-2 3-2-3z'},
    "\ud83d\udca8":{label:'Ветер',
      line:'M3 12H16Q24 12 21 6Q18 1 14 7M5 16H25Q31 16 28 10M3 20H17Q25 20 21 26Q18 31 14 25',
      accent:'M4 7l4-2 3 2-3 2z'},
    "\ud83d\udc0e":{label:'Копыта',
      line:'M6 28Q2 21 4 12Q6 3 16 3Q26 3 28 12Q30 21 26 28L20 26Q27 9 16 9Q5 9 12 26ZM6 15H8M24 15H26M7 21H9M23 21H25',
      accent:'M16 13l3 5-3 5-3-5z'},
    "\ud83e\ude99":{label:'Монеты',
      line:'M3 16Q8 11 17 15V26Q10 30 3 26ZM3 17Q9 21 17 17M3 22Q9 26 17 22M11 11a9 9 0 1 1 10 11',
      accent:'M20 6l4 6-4 6-4-6z'},
    'axe':{label:'Топор',
      line:'M6 28L20 5M4 26L8 29M12 6Q18 10 25 5L29 17Q20 21 10 11Z',
      accent:'M24 7L28 16L24 16Z'},
    'hammer':{label:'Боевой молот',
      line:'M5 26L17 9L21 12L9 29ZM11 9L16 2L29 12L24 19Z',
      accent:'M19 7L23 10L21 14L17 11Z'},
    'spear':{label:'Копьё',
      line:'M4 28L21 11M15 9L29 3L23 17L18 14ZM11 17L15 21M8 20L12 24',
      accent:'M27 5L22 14L19 13Z'},
    'helmet':{label:'Шлем',
      line:'M5 24V13A11 11 0 0 1 27 13V24L20 29V18L25 14L16 16L7 14L12 18V29ZM16 16V26',
      accent:'M16 3L19 9L16 13L13 9Z'},
    'mail':{label:'Кольчуга',
      line:'M11 4Q16 12 21 4L29 9L26 15L23 14V28H9V14L6 15L3 9ZM10 16L13 19L16 16L19 19L22 16M10 22L13 25L16 22L19 25L22 22',
      accent:'M16 9L19 12L16 15L13 12Z'},
    'parry':{label:'Парирование',
      line:'M4 6L22 24M10 4L19 13M17 26L26 17M21 21L28 28M4 12L12 20M9 18L4 26L13 22',
      accent:'M23 2L24 8L30 9L24 11L22 16L21 10L16 7L22 7Z'},
    'crossbow':{label:'Арбалет',
      line:'M16 3V29M4 18Q2 2 16 9Q30 2 28 18L16 23L4 18M11 27H21',
      accent:'M16 2L21 7H11Z'},
    'flail':{label:'Кистень',
      line:'M5 28L10 7M3 26L9 28M10 7Q18 1 23 10M18 13L23 10L28 13V20L23 24L18 20ZM23 24V28M18 17H14M28 17H31',
      accent:'M23 13L26 17L23 21L20 17Z'},
    'cannon':{label:'Пушка',
      line:'M6 17L25 6L29 13L12 20M23 5L29 15M4 25L9 22M11 22a6 6 0 1 1 12 0a6 6 0 1 1-12 0M12 22H22M17 17V27',
      accent:'M4 4L6 8L10 9L6 10L4 14L3 10L1 8L4 7Z'},
    'flag':{label:'Боевой штандарт',
      line:'M7 4V29M4 29H10M8 6Q14 2 20 6L28 5L24 12L28 18Q20 21 15 17L7 19',
      accent:'M16 7L20 12L16 16L12 11Z'},
    'chest':{label:'Сундук',
      line:'M4 13Q4 6 10 6H22Q28 6 28 13V26H4ZM4 15H28M9 7V26M23 7V26',
      accent:'M13 13H19V19L16 21L13 19Z'},
    'lever':{label:'Рычаг',
      line:'M4 27V23H28V27ZM11 23A5 5 0 0 1 21 23M16 18L23 9M20 6a3 3 0 1 1 6 0a3 3 0 1 1-6 0',
      accent:'M4 8L11 5L10 10L14 15L7 12Z'},
    'spikes':{label:'Шипы',
      line:'M3 26H29V22H3ZM4 22L7 9L10 22M22 22L25 9L28 22M12 22L16 4L20 22',
      accent:'M16 5L19 21H16Z'},
    'pit':{label:'Провал',
      line:'M2 16H9L7 22L13 29M30 16H23L25 22L19 29M16 4V19M11 14L16 19L21 14',
      accent:'M4 6L9 8L7 12L3 10ZM24 8L29 5L28 10Z'},
    'boulder':{label:'Катящийся валун',
      line:'M12 7L22 5L29 12L27 21L21 26L12 24L8 16ZM12 7L18 15L28 13M18 15L13 24M2 9H6M2 16H5M3 23H7',
      accent:'M14 8L21 7L25 11L19 13Z'},
    'gate':{label:'Ворота',
      line:'M4 28V14A12 12 0 0 1 28 14V28M10 6V21M16 3V21M22 6V21M5 12H27M5 17H27',
      accent:'M7 20H13L10 26ZM13 20H19L16 26ZM19 20H25L22 26Z'},
    'stairs':{label:'Лестница',
      line:'M3 26H9V20H15V14H21V8H29V28H3ZM5 15L14 6',
      accent:'M8 4H16V12Z'},
    'bridge':{label:'Мост',
      line:'M2 12H30M3 7V22H8Q16 6 24 22H29V7M4 26Q9 23 15 26T28 26',
      accent:'M13 9H19L16 15Z'},
    'glass':{label:'Разбитое стекло',
      line:'M6 4H26L23 16L18 20H13L9 16ZM16 20V28M10 28H22M17 4L13 10L18 12L14 19',
      accent:'M24 20L30 17L29 24ZM3 17L7 21L3 24Z'},
    'bones':{label:'Кости',
      line:'M8 26Q2 29 4 23Q1 18 8 19L20 7Q20 1 25 4Q31 3 28 9Q30 14 24 12L12 24Q13 30 8 26Z',
      accent:'M5 4L12 7L8 11ZM21 24L28 21L27 28Z'},
    'potion':{label:'Зелье',
      line:'M12 4H20V7H12ZM14 7V13Q2 20 11 28H21Q30 20 18 13V7',
      accent:'M9 20Q14 17 22 20Q25 24 20 26H12Z'},
    'book':{label:'Гримуар',
      line:'M16 9Q10 5 3 6V24Q10 22 16 27Q22 22 29 24V6Q22 5 16 9V27M7 12L12 14M7 17L12 19',
      accent:'M23 10L26 15L23 20L20 15Z'},
    'portal':{label:'Переход между мирами',
      line:'M13 3Q1 16 13 29M19 3Q31 16 19 29M14 8Q7 16 14 24M18 8Q25 16 18 24',
      accent:'M16 10L19 16L16 22L13 16Z'},
    'curse':{label:'Проклятие',
      line:'M5 5Q16 17 27 5L23 18L16 28L9 18ZM9 18H23M16 10V28',
      accent:'M16 2L19 6L16 9L13 6Z'},
    'eye':{label:'Всевидящее око',
      line:'M2 16Q16 1 30 16Q16 31 2 16ZM16 3V6M16 26V29M5 6L8 9M24 23L27 26',
      accent:'M16 9Q26 16 16 23Q6 16 16 9Z'},
    'rune':{label:'Руна',
      line:'M16 2L7 10L25 22L16 30V2L25 10L7 22L16 30',
      accent:'M16 11L21 16L16 21L11 16Z'},
    'crystal':{label:'Кристалл',
      line:'M16 2L26 10L22 24L16 30L10 24L6 10ZM6 10L12 12L16 2L20 12L26 10M12 12L16 29L20 12Z',
      accent:'M8 12L11 14L14 25L11 22Z'},
    'teleport':{label:'Телепортация',
      line:'M4 23Q16 17 28 23Q16 30 4 23ZM9 17V8M23 17V8M16 22V5',
      accent:'M10 9L16 2L22 9L16 7Z'},
    'soul':{label:'Душа',
      line:'M3 17L9 22L13 21M3 17L6 26L14 29M29 17L23 22L19 21M29 17L26 26L18 29',
      accent:'M16 2Q28 17 16 19Q4 17 16 2Z'},
    'hourglass':{label:'Песочные часы',
      line:'M6 4H26M6 28H26M9 4Q8 13 16 16Q24 19 23 28M23 4Q24 13 16 16Q8 19 9 28',
      accent:'M11 9H21L16 14ZM11 26L16 21L21 26Z'},
    'paw':{label:'Зверь',
      line:'M6 20Q16 4 26 20Q30 30 20 26Q16 24 12 26Q2 30 6 20Z',
      accent:'M3 10a3 4 0 1 0 6 0a3 4 0 1 0-6 0M11 6a3 4 0 1 0 6 0a3 4 0 1 0-6 0M20 7a3 4 0 1 0 6 0a3 4 0 1 0-6 0M26 15a2 3 0 1 0 4 0a2 3 0 1 0-4 0'},
    'snake':{label:'Шипение',
      line:'M16 12Q27 10 26 19T10 28Q1 26 6 19Q10 15 17 20T25 24M7 9L3 8M4 6L7 9L4 12',
      accent:'M7 9L15 3L21 5L20 12L14 15Z'},
    'bat':{label:'Летучая мышь',
      line:'M14 13Q9 5 2 7L6 16Q10 14 12 21L16 27L20 21Q22 14 26 16L30 7Q23 5 18 13L19 7L16 10L13 7Z',
      accent:'M12 14L16 16L20 14L16 22Z'},
    'spider':{label:'Паук',
      line:'M12 12L6 9L8 3M11 16L4 14L2 9M11 19L4 21L3 27M12 22L9 25V30M20 12L26 9L24 3M21 16L28 14L30 9M21 19L28 21L29 27M20 22L23 25V30M16 10C7 10 10 26 16 27C22 26 25 10 16 10Z',
      accent:'M13 6L16 3L19 6L16 10ZM13 17L16 13L19 17L16 22Z'},
    'owl':{label:'Сова',
      line:'M5 4L16 9L27 4V18Q26 26 16 29Q6 26 5 18ZM6 12Q10 8 16 15Q22 8 26 12M13 20L16 24L19 20',
      accent:'M8 14H13V18H8ZM19 14H24V18H19Z'},
    'wing':{label:'Взмах крыльев',
      line:'M6 28Q1 12 12 9L29 3Q29 13 17 16L25 14Q24 20 14 22L20 21Q17 27 6 28Z',
      accent:'M6 24Q6 13 21 10Z'},
    'claw':{label:'Удар когтей',
      line:'M4 25Q5 12 16 3M11 28Q12 15 23 6M18 29Q19 19 29 10',
      accent:'M4 25L11 13L9 22ZM11 28L18 16L16 25ZM18 29L25 18L23 26Z'},
    'fangs':{label:'Укус',
      line:'M4 7Q16 2 28 7L25 14H7ZM6 24Q16 29 26 24L24 21H8Z',
      accent:'M7 11H13L10 22ZM19 11H25L22 22Z'},
    'insect':{label:'Жужжание',
      line:'M13 9Q16 5 19 9L21 19L16 28L11 19ZM13 10Q2 3 3 15Q4 22 12 16M19 10Q30 3 29 15Q28 22 20 16M14 8L11 3M18 8L21 3',
      accent:'M12 14H20V17H12ZM13 20H19L16 25Z'},
    'fish':{label:'Всплеск рыбы',
      line:'M4 16Q13 4 23 14L29 9V23L23 18Q13 28 4 16ZM12 11Q17 16 12 21M15 9L19 5L21 11',
      accent:'M7 16L10 13L12 16L10 19Z'},
    'river':{label:'Ручей',
      line:'M4 4Q26 5 12 13T14 29M13 3Q31 7 20 14T27 28M17 18Q12 22 20 26',
      accent:'M3 19L7 15L10 19L6 22ZM22 5L25 2L29 6Z'},
    'drop':{label:'Капли',
      line:'M16 3C12 11 8 13 10 18Q16 26 22 18C24 13 20 11 16 3ZM8 21Q-4 27 16 28Q36 27 24 21',
      accent:'M13 14Q11 18 17 19Z'},
    'volcano':{label:'Извержение',
      line:'M3 27L12 12H20L29 27ZM16 8V2M10 8L5 4M22 8L27 4',
      accent:'M12 13H20L23 20L18 17L16 24L14 17L9 21Z'},
    'quake':{label:'Землетрясение',
      line:'M2 13H9L5 20H13L8 29M30 13H23L26 19H21L24 27M13 3L10 9M21 3L23 9',
      accent:'M17 5L12 16H17L14 27L22 14H17Z'},
    'cave':{label:'Пещера',
      line:'M2 27L6 11L15 4L25 9L30 27H23Q21 13 16 14Q10 14 9 27ZM9 27H23',
      accent:'M8 10L12 8L10 18ZM18 7L23 10L21 16Z'},
    'leaves':{label:'Шелест листвы',
      line:'M5 28L22 10M9 24Q0 7 28 4Q27 29 9 24ZM14 19V12M14 19H21',
      accent:'M4 4L9 5L7 10Z'},
    'camp':{label:'Костёр',
      line:'M4 28L27 21M5 21L28 28M10 19Q4 14 13 8L14 13Q19 10 16 3Q28 13 22 19Z',
      accent:'M13 18L18 11L20 18Z'},
    'moon':{label:'Ночь',
      line:'M20 4A13 13 0 1 0 28 22A12 12 0 0 1 20 4Z',
      accent:'M24 6L26 11L31 12L26 14L24 19L22 14L17 12L22 11Z'},
    'sun':{label:'Рассвет',
      line:'M3 21H29M9 21A7 7 0 1 1 23 21M6 26H26M16 5V9M5 10L8 13M27 10L24 13M2 17H5M27 17H30',
      accent:'M11 20Q16 10 21 20Z'},
    'tornado':{label:'Смерч',
      line:'M4 6Q16 1 28 6Q16 12 4 6ZM6 11Q15 16 26 11M10 16Q17 20 23 16M13 21L20 20',
      accent:'M14 23L20 22L12 30Z'},
    'tavern':{label:'Таверна',
      line:'M5 11H22V27H5ZM22 13H28V21H22M6 11Q1 5 10 6Q14 0 18 6Q25 5 22 11M10 15V23M16 15V23',
      accent:'M8 8L12 6L18 8Z'},
    'smith':{label:'Кузница',
      line:'M2 11H29V16H22Q17 21 25 26H8Q16 21 11 17Q5 17 2 11ZM11 17H21',
      accent:'M13 3L16 6L21 3L18 9H14Z'},
    'cart':{label:'Повозка',
      line:'M3 8H23L20 19H7ZM21 16L30 12M7 24a3 3 0 1 0 6 0a3 3 0 1 0-6 0M16 24a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
      accent:'M7 11H19L18 15H9Z'},
    'ship':{label:'Корабль',
      line:'M3 21H29L23 27H9ZM15 3V21M12 6L5 17H12ZM18 5Q25 8 26 17H18Z',
      accent:'M15 2L23 4L15 6Z'},
    'anchor':{label:'Якорь',
      line:'M16 10V28M8 13H24M4 19Q5 26 16 28Q27 26 28 19M12 6a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
      accent:'M2 15L9 20L2 22ZM30 15L23 20L30 22Z'},
    'crowd':{label:'Толпа',
      line:'M10 27V23Q16 15 22 23V27M3 23V18Q6 14 11 17M29 23V18Q26 14 21 17M12 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
      accent:'M4 9L7 5L10 9L7 13ZM22 9L25 5L28 9L25 13Z'},
    'drum':{label:'Барабан',
      line:'M4 13Q16 9 28 13V25Q16 29 4 25ZM4 13Q16 18 28 13M5 15L11 26L16 16L22 26L27 15M6 3L18 12M26 3L14 12',
      accent:'M4 2H9V6H4ZM23 2H28V6H23Z'},
    'lute':{label:'Лютня',
      line:'M19 9L24 4L28 8L22 13Q22 25 10 28Q0 27 5 17Q9 10 19 9ZM11 21L25 7M8 20L12 24',
      accent:'M11 17L15 13L19 17L15 21Z'},
    'dice':{label:'Бросок костей',
      line:'M3 9L16 3L29 9V23L16 29L3 23ZM3 9L16 15L29 9M16 15V29',
      accent:'M13 9L16 7L19 9L16 11ZM7 15H10V18H7ZM10 20H13V23H10ZM21 17H25V21H21Z'},
    'heart':{label:'Сердцебиение',
      line:'M3 13C1 4 12 2 16 10C20 2 31 4 29 13M5 18L16 28L27 18',
      accent:'M2 15H11L14 9L18 20L20 15H30V17H22L18 24L14 14L12 17H2Z'},
  };
  const effectIcons=Object.keys(effectArt);
  function effectGlyph(key){
    const art=Object.hasOwn(effectArt,key)?effectArt[key]:effectArt[effectIcons[0]];
    const icon=document.createElement('span');
    icon.className='effectGlyph';
    // Only the two static path strings above enter SVG markup.
    icon.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">'+
      '<path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" d="'+art.line+'"/>'+
      '<path class="glyphAccent" d="'+art.accent+'"/></svg>';
    return icon;
  }
  let effectSerial=0;const effectPages=new Map(), activeEffects=new Map();
  let renderedEffectsScreen=null;
  function forgetScreenEffects(screenId) {
    effects.delete(screenId);
    activeEffects.delete(screenId);
    effectPages.delete(screenId);
    if (renderedEffectsScreen?.id === screenId) renderedEffectsScreen = null;
  }

  function renderEffectsForScreen(screenId){
    const screen=(typeof targetFor==='function'?targetFor(screenId):screens.get(screenId));
    const ready=!!screen?.ready;
    const closed=!!screen?.window?.closed;
    if(renderedEffectsScreen?.id===screenId&&renderedEffectsScreen.ready===ready&&renderedEffectsScreen.closed===closed)return false;
    renderEffects();
    renderedEffectsScreen={id:screenId,ready,closed};
    return true;
  }
  function renderEffects(){
    const list=document.querySelector('#effectList'), items=effects.get(activeScreenId)||[], running=activeEffects.get(activeScreenId)||new Set();
    const screen=typeof targetFor==='function'?targetFor(activeScreenId):screens.get(activeScreenId);
    const connected=!!screen?.ready&&!screen.window?.closed;
    const w=list.clientWidth||220,h=Math.max(180,Math.round(w*0.8));const maxCols=Math.max(1,Math.floor((w+4)/64)),maxRows=Math.max(1,Math.floor((h+4)/48)),cap=maxCols*maxRows;
    const pages=Math.max(1,Math.ceil(items.length/cap)),page=Math.max(0,Math.min(effectPages.get(activeScreenId)||0,pages-1));effectPages.set(activeScreenId,page);
    const shown=items.slice(page*cap,(page+1)*cap),count=shown.length;
    // Choose a sensible aspect ratio, never reserve more columns than visible pads.
    // Balance the row lengths, then use shared grid tracks so every row fills the width.
    const cols=Math.max(1,Math.min(maxCols,count,count<=3?count:Math.max(Math.ceil(Math.sqrt(count*w/h)),Math.ceil(count/maxRows))));
    const rows=Math.max(1,Math.ceil(count/cols)),base=Math.max(1,Math.floor(count/rows)),extra=count%rows;
    const tracks=extra?base*(base+1):base;
    list.style.gridTemplateColumns=`repeat(${tracks},minmax(0,1fr))`;
    list.style.gridTemplateRows=`repeat(${rows},${Math.max(48,Math.min(160,Math.floor((h-4*(rows-1))/rows)))}px)`;
    let row=0,used=0;
    list.replaceChildren();for(const item of shown){
      const rowLength=base+Number(row<extra);
      const b=document.createElement('button');b.style.gridColumn=`span ${tracks/rowLength}`;
      if(++used===rowLength){row++;used=0;}
      b.className='effectPad';b.dataset&&(b.dataset.effectId=item.id);b.draggable=connected;b.classList.toggle('effectActive',running.has(item.id)||(typeof sharedPad==='function'&&!!sharedPad(item.id)));b.title=item.name+t(' · ПКМ: настройки');b.disabled=!connected;const icon=effectGlyph(item.icon);const name=document.createElement('span');name.textContent=item.name;b.append(icon,name);b.onclick=()=>togglePad(item,running.has(item.id));b.oncontextmenu=e=>{e.preventDefault();editEffect(item);};b.onkeydown=e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10')){e.preventDefault();editEffect(item);}};list.append(b);}
    document.querySelector('#effectPage').textContent=`${page+1} / ${pages}`;document.querySelector('#effectPrev').disabled=page===0;document.querySelector('#effectNext').disabled=page===pages-1;
  }
  function editEffect(item){const id=activeScreenId;if(!getConnectedActiveScreen())return;const d=document.createElement('dialog');d.className='effectDialog';d.innerHTML=`<form method="dialog"><h2>${t('Настройка звука')}</h2><label>${t('Название')}<input name="name" required></label><label>${t('Аудиофайл')}<button type="button" class="pickEffectFile">${t(item?'Заменить файл':'Выбрать файл')}</button><input class="effectFileInput" tabindex="-1" name="file" type="file" accept="audio/*,.mp3,.ogg,.wav,.flac,.m4a,.opus"></label><small class="fileName"></small><fieldset><legend>${t('Пиктограмма')}</legend><input type="hidden" name="icon"><div class="effectIcons"></div></fieldset><label>${t('Громкость, %')}<input name="volume" type="number" min="0" max="100" required></label><label><input name="loop" type="checkbox"> ${t('Зацикливание')}</label><div class="effectTools"><button value="save">${t('Сохранить')}</button><button value="cancel" formnovalidate>${t('Отмена')}</button><button value="delete" formnovalidate>${t('Удалить')}</button></div></form>`;document.body.append(d);const f=d.querySelector('form'),fields=f.elements;fields.name.value=item?.name||'';fields.volume.value=item?.volume??80;fields.loop.checked=item?.loop||false;
    const grid=d.querySelector('.effectIcons');
    function chooseIcon(value){
      fields.icon.value=value;
      for(const b of grid.children)b.setAttribute('aria-pressed',String(b.dataset.icon===value));
    }
    for(const icon of effectIcons){
      const b=document.createElement('button');
      b.type='button';b.title=t(effectArt[icon].label);b.setAttribute('aria-label',b.title);
      b.dataset.icon=icon;b.append(effectGlyph(icon));b.onclick=()=>chooseIcon(icon);grid.append(b);
    }
    chooseIcon(item?.icon||effectIcons[0]);
    d.querySelector('.fileName').textContent=item?.file.name||t('Выберите отдельный звуковой файл');fields.file.required=!item;
    fields.file.addEventListener('invalid',event=>{event.preventDefault();d.querySelector('.pickEffectFile').focus();});
    d.querySelector('.pickEffectFile').onclick=()=>fields.file.click();
    fields.file.onchange=()=>{
      d.querySelector('.fileName').textContent=fields.file.files[0]?.name||item?.file.name||t('Выберите отдельный звуковой файл');
      if(!fields.name.value)fields.name.value=fields.file.files[0]?.name.replace(/\.[^.]+$/,'')||'';};f.querySelector('[value=delete]').hidden=!item;d.addEventListener('close',async()=>{
      if(d.returnValue==='save'&&(typeof targetFor==='function'?targetFor(id):screens.has(id))){
        let file=item?.file;
        if(fields.file.files[0]){
          try{file=await importSessionMedia(fields.file.files[0]);}
          catch(error){say(t('Не удалось добавить звук: ')+error.message);d.showModal();return;}
        }
        if(file&&(typeof targetFor==='function'?targetFor(id):screens.has(id))){const next={id:item?.id||'effect-'+(++effectSerial),name:fields.name.value.trim()||file.name,file,icon:fields.icon.value,volume:Number(fields.volume.value),loop:fields.loop.checked};if(item)sendToScreen(id,{type:'STOP_EFFECT',effectId:item.id});effects.set(id,item?(effects.get(id)||[]).map(x=>x===item?next:x):[...(effects.get(id)||[]),next]);}}else if(d.returnValue==='delete'&&item){sendToScreen(id,{type:'STOP_EFFECT',effectId:item.id});effects.set(id,(effects.get(id)||[]).filter(x=>x!==item));}d.remove();renderEffects();});d.showModal();
    grid.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  }
  document.querySelector('#addEffect').onclick=()=>editEffect(null);
  document.querySelector('#stopEffects').onclick=()=>stopSelectedEffects();
  for(const [id,delta] of [['effectPrev',-1],['effectNext',1]])document.getElementById(id).onclick=()=>{effectPages.set(activeScreenId,(effectPages.get(activeScreenId)||0)+delta);renderEffects();};
  const effectGrid=document.querySelector('#effectList');let effectGridWidth=effectGrid.clientWidth;
  new ResizeObserver(()=>{const width=effectGrid.clientWidth;if(width!==effectGridWidth){effectGridWidth=width;renderEffects();}}).observe(effectGrid);
  document.querySelector('.authorSupport > [aria-hidden]')?.replaceWith(effectGlyph('heart'));
  function syncMiniVolume(){
    const screen=getMusicScreen(),v=document.querySelector('#miniVolume'),mute=document.querySelector('#miniMute');
    v.disabled=mute.disabled=!screen?.ready;
    const settings=screen?audioSettings(musicId,screen):null,music=settings?.channels.music;
    if(music){v.value=music.volume;document.querySelector('#miniVolumeValue').textContent=v.value+'%';}
    mute.setAttribute('aria-pressed',String(!!music?.muted));
    const level=music?.volume??0;
    const waves=music?.muted||settings?.muted?'M16 9l6 6m0-6-6 6':
      !level?'':level<35?'M16 10q2 2 0 4':level<70?'M16 8a6 6 0 010 8':
      'M16 8a6 6 0 010 8M19 5a10 10 0 010 14';
    mute.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z'+waves+'"/></svg>';
    mute.title=t('Без звука: ')+t('Музыка')+' — '+getScreenName(musicId);
    mute.setAttribute('aria-label',mute.title);
  }
  document.querySelector('#miniMute').onclick=()=>{
    const screen=getConnectedMusicScreen();if(!screen)return;
    const music=audioSettings(musicId,screen).channels.music;music.muted=!music.muted;
    sendAudioSettings(musicId,screen);syncMiniVolume();
    const check=document.querySelector('#mixerDock input[data-audio-mute="music"]');
    if(check&&musicId===activeScreenId)check.checked=music.muted;
  };
  document.querySelector('#miniVolume').oninput=e=>{const screen=getConnectedMusicScreen();if(!screen)return;audioSettings(musicId,screen).channels.music.volume=Number(e.target.value);sendAudioSettings(musicId,screen);syncMiniVolume();const slider=document.querySelector('#mixerDock input[data-audio-channel="music"]');if(slider&&musicId===activeScreenId){slider.value=e.target.value;slider.nextElementSibling.textContent=e.target.value+'%';}};
  for(const mode of ['sequence','shuffle','single'])document.getElementById('mode'+mode[0].toUpperCase()+mode.slice(1)).onclick=()=>{const select=document.querySelector('#playlistMode');select.value=mode;select.dispatchEvent(new Event('change'));};
  document.querySelector('#quickAdd').onclick=()=>{addSelectedToPlaylist();showPlaylistDrawer();};
  function updateMusicTime(){const screen=getMusicScreen();if(typeof syncPlayer!=='undefined'&&screen?.run){const time=syncPlayer.position(screen.run);screen.musicTime=time?{...time,trackId:screen.currentTrackId}:null;}const t=screen?.musicTime,valid=t&&t.trackId===screen.currentTrackId&&Number.isFinite(t.duration)&&t.duration>0;const seek=document.querySelector('#musicSeek');seek.disabled=!valid;if(!seek.matches(':active'))seek.value=valid?Math.round(t.position/t.duration*1000):0;const fmt=n=>Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');document.querySelector('#musicTime').textContent=valid?fmt(t.position)+' / '+fmt(t.duration):'0:00 / 0:00';}
  document.querySelector('#musicSeek').onchange=e=>{const screen=getMusicScreen();if(screen?.musicTime)sendToScreen(musicId,{type:'SEEK_AUDIO',trackId:screen.currentTrackId,position:Number(e.target.value)/1000*screen.musicTime.duration});};
  for(const [a,b] of [['miniPrev','prevTrack'],['miniNext','nextTrack'],['miniStop','stopPlaylist']])document.getElementById(a).onclick=()=>document.getElementById(b).click();
  document.querySelector('#miniPlay').onclick=()=> (getMusicScreen()?.playing||getMusicScreen()?.paused?pausePlaylistButton:startPlaylistButton).click();
  document.querySelector('#playlistDrawerClose').onclick=()=>document.querySelector('#togglePlaylist').click();
  document.querySelector('#togglePlaylist').onclick=e=>{const panel=document.querySelector('#inspectorPlaylist');panel.hidden=!panel.hidden;e.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));updateButtons();};

  // Internal library drags carry stable media keys, not copies of the files.
  const libraryDragType='application/x-stageborn-items', mapDragType='application/x-stageborn-map-items';
  let libraryDrag=null;
  function beginLibraryDrag(kind,keys){libraryDrag={kind,keys:[...keys]};}
  function clearLibraryDrag(){libraryDrag=null;for(const target of document.querySelectorAll('.audioDropTarget'))target.classList.remove('audioDropTarget');}
  window.addEventListener('dragend',clearLibraryDrag);
  window.addEventListener('drop',()=>queueMicrotask(clearLibraryDrag),true);
  window.addEventListener('keydown',event=>{if(event.key==='Escape')clearLibraryDrag();});
  function draggedMedia(keys){return selectFilesByKeys(files,keys,keyFor).filter(file=>!file.missing);}
  function dragKeys(event,type){try{const keys=JSON.parse(event.dataTransfer.getData(type));return Array.isArray(keys)&&keys.every(key=>typeof key==='string')?keys:[];}catch{return [];}}
  function readyDropScreen(id){const screen=typeof targetFor==='function'?targetFor(id):screens.get(id);return screen&&(screen.ready||(typeof groupOfScreen==='function'&&groupOfScreen(id)))&&!screen.window?.closed?screen:null;}
  function screenDropKind(id,drag){const screen=readyDropScreen(id);if(!screen||!drag||drag.keys.length!==1)return null;
    if(drag.kind==='map')return screen.ready&&!screen.remote&&screen.webMode!=='battle'&&mapCatalog.get(drag.keys[0])?'map':null;
    const media=draggedMedia(drag.keys);return media.length===1&&(isImage(media[0])||isVideo(media[0]))?'media':null;
  }
  function bindLibraryAudioDrop(target,accept,apply,onHover){
    target.addEventListener('dragover',event=>{
      if(!event.dataTransfer.types.includes(libraryDragType)||!accept(event)||libraryDrag?.kind!=='media'||!draggedMedia(libraryDrag.keys).some(isAudio))return;
      event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='copy';target.classList.add('audioDropTarget');onHover?.(event);
    });
    target.addEventListener('dragleave',event=>{if(!target.contains(event.relatedTarget))target.classList.remove('audioDropTarget');});
    target.addEventListener('drop',event=>{
      target.classList.remove('audioDropTarget');
      if(!event.dataTransfer.types.includes(libraryDragType)||!accept(event))return;
      event.preventDefault();event.stopPropagation();
      const audio=draggedMedia(dragKeys(event,libraryDragType)).filter(isAudio);
      if(audio.length)apply(audio,event);
    });
    window.addEventListener('dragend',()=>target.classList.remove('audioDropTarget'));
  }
  function showPlaylistDrawer(){
    document.querySelector('#inspectorPlaylist').hidden=false;
    document.querySelector('#togglePlaylist').setAttribute('aria-expanded','true');
    updateButtons();
  }
  bindLibraryAudioDrop(document.querySelector('#miniPlayer'),()=>!!readyDropScreen(musicId),audio=>{addFilesToPlaylist(audio);showPlaylistDrawer();},()=>{if(document.querySelector('#inspectorPlaylist').hidden)showPlaylistDrawer();});
  const playlistDropId = event => event.target.closest('#musicTargets button')?.musicTarget ?? musicId;
  function followPlaylistTab(event) {
    const id = playlistDropId(event);
    if (id !== musicId) selectScreen(id);
  }
  bindLibraryAudioDrop(document.querySelector('#inspectorPlaylist'),
    event => !!readyDropScreen(playlistDropId(event)),
    (audio,event) => {
      const id = playlistDropId(event);
      followPlaylistTab(event);
      if (musicId === id) addFilesToPlaylist(audio);
    }, followPlaylistTab);
  bindLibraryAudioDrop(document.querySelector('#soundboard'),()=>!!readyDropScreen(activeScreenId),audio=>{
    const id=activeScreenId;
    const items=audio.map(file=>({id:'effect-'+(++effectSerial),name:file.name.replace(/\.[^.]+$/,''),file,icon:effectIcons[0],volume:80,loop:false}));
    effects.set(id,[...(effects.get(id)||[]),...items]);renderEffects();say(t('Добавлено: ')+items.length);
  });

  // Delegate to the screen list: cards are replaced by renderScreens().
  screenSelector.addEventListener('dragover',event=>{
    const card=event.target.closest('[data-drop-screen]');
    if(!card||!libraryDrag||!event.dataTransfer.types.includes(libraryDrag.kind==='map'?mapDragType:libraryDragType)||!screenDropKind(card.dataset.dropScreen,libraryDrag))return;
    event.preventDefault();event.dataTransfer.dropEffect='copy';card.classList.add('audioDropTarget');
  });
  screenSelector.addEventListener('dragleave',event=>{
    const card=event.target.closest('[data-drop-screen]');
    if(card&&!card.contains(event.relatedTarget))card.classList.remove('audioDropTarget');
  });
  screenSelector.addEventListener('drop',event=>{
    const card=event.target.closest('[data-drop-screen]');if(!card)return;
    card.classList.remove('audioDropTarget');
    const id=card.dataset.dropScreen,screen=readyDropScreen(id);
    if(!event.dataTransfer.types.includes(mapDragType)&&!event.dataTransfer.types.includes(libraryDragType))return;
    const kind=event.dataTransfer.types.includes(mapDragType)?'map':'media';
    const keys=dragKeys(event,kind==='map'?mapDragType:libraryDragType);
    if(!screenDropKind(id,{kind,keys}))return;
    event.preventDefault();event.stopPropagation();clearLibraryDrag();
    if(kind==='map')launchPreparedBattlemap(id,screen,keys[0]).catch(console.warn);
    else sendVisualFile(draggedMedia(keys)[0],[id]).catch(console.warn);
  });
  // Reordering is local to the soundboard and never starts or stops playback.
  function reorderEffects(items,fromId,toId){
    const from=items.findIndex(item=>item.id===fromId),to=items.findIndex(item=>item.id===toId);
    if(from<0||to<0||from===to)return false;
    items.splice(to,0,items.splice(from,1)[0]);return true;
  }
  const effectDragType='application/x-stageborn-effect';
  const effectListDrop=document.querySelector('#effectList');
  effectListDrop.addEventListener('dragstart',event=>{
    const pad=event.target.closest('[data-effect-id]');if(!pad||pad.disabled)return;
    event.dataTransfer.setData(effectDragType,JSON.stringify([activeScreenId,pad.dataset.effectId]));event.dataTransfer.effectAllowed='move';
  });
  effectListDrop.addEventListener('dragover',event=>{
    const pad=event.target.closest('[data-effect-id]');if(!pad||pad.disabled||!event.dataTransfer.types.includes(effectDragType))return;
    event.preventDefault();event.dataTransfer.dropEffect='move';pad.classList.add('audioDropTarget');
  });
  effectListDrop.addEventListener('dragleave',event=>{
    const pad=event.target.closest('[data-effect-id]');if(pad&&!pad.contains(event.relatedTarget))pad.classList.remove('audioDropTarget');
  });
  effectListDrop.addEventListener('drop',event=>{
    const pad=event.target.closest('[data-effect-id]');if(!pad||pad.disabled||!event.dataTransfer.types.includes(effectDragType))return;
    event.preventDefault();event.stopPropagation();pad.classList.remove('audioDropTarget');
    const [id,from]=dragKeys(event,effectDragType);if(id!==activeScreenId)return;
    const items=effects.get(id)||[];if(reorderEffects(items,from,pad.dataset.effectId))renderEffects();
  });

  setInterval(()=>{if(getMusicScreen()?.run)updateMusicTime();},500);
  let mediaCategory='all',selectedMapId=null;const selectedMapIds=new Set();let mapAnchor=null;
  const collectionStorage='stageborn-collections-v1';
  let catalog={folders:[],meta:{},collapsed:false};
  let catalogRevision=0;
  try{const saved=JSON.parse(localStorage.getItem(collectionStorage)||'null');if(saved&&Array.isArray(saved.folders)&&saved.meta)catalog=saved;}catch(e){console.warn(e);}
  let collectionId='all';
  const keyFor=f=>String(fileKeys.get(f));
  function metaFor(f){return catalog.meta[keyFor(f)]||{folders:[],tags:[],favorite:false};}
  function invalidateMediaCatalogIndex(){catalogRevision++;}
  function saveCatalog(){invalidateMediaCatalogIndex();try{localStorage.setItem(collectionStorage,JSON.stringify(catalog));return true;}catch(e){say('Не удалось сохранить коллекции: '+e.message);return false;}}
  function createFolderPathResolver(folders) {
    const byId = new Map(folders.map(folder => [folder.id, folder]));
    const cache = new Map();

    return function folderPath(id) {
      if (cache.has(id)) return cache.get(id);

      const names = [];
      const seen = new Set();
      let current = id;
      while (current && !seen.has(current)) {
        seen.add(current);
        const folder = byId.get(current);
        if (!folder) break;
        names.unshift(folder.name);
        current = folder.parent;
      }

      const result = names.join(' / ');
      cache.set(id, result);
      return result;
    };
  }

  function selectFilesByKeys(files, keys, keyFor) {
    const selectedKeys = new Set(keys);
    return files.filter(file => selectedKeys.has(keyFor(file)));
  }

  function ensureFolder(name,parent=null){let f=catalog.folders.find(x=>x.name===name&&x.parent===parent);if(!f){f={id:crypto.randomUUID(),name,parent};catalog.folders.push(f);}return f.id;}
  function switchCollection(id){collectionId=id;selection.clear();selectedMapIds.clear();selectedMapId=null;mapAnchor=null;selected=-1;anchor=null;renderTree();filterMedia();}
  function assignFiles(items,id){if(!catalog.folders.some(f=>f.id===id))return;for(const f of items){const m=metaFor(f);m.folders=[...new Set([...m.folders,id])];catalog.meta[keyFor(f)]=m;}saveCatalog();render();}
  function assignMaps(ids,id){if(!catalog.folders.some(f=>f.id===id))return;const wanted=new Set(ids),batch=mapCatalog.list().filter(item=>wanted.has(item.id)).map(item=>({...item,folders:[...new Set([...(item.folders||[]),id])]}));if(!batch.length)return;mapCatalog.saveMany(batch);render();}
  function createMediaCatalogIndex(files,isAudio,isImage,isVideo,metaFor,naturalOrder){
    const columns={audio:[],image:[],video:[]};
    for(let index=0;index<files.length;index++){
      const file=files[index];
      const meta=metaFor(file);
      const item={file,index,meta,name:meta.alias||file.name};
      if(isAudio(file))columns.audio.push(item);
      if(isImage(file))columns.image.push(item);
      if(isVideo(file))columns.video.push(item);
    }
    for(const items of Object.values(columns)){
      items.sort((a,b)=>naturalOrder.compare(a.name,b.name));
    }
    return columns;
  }

  function createMediaCatalogIndexCache(){
    let cachedFiles=null,cachedRevision=-1,cachedIndex=null;
    return function getIndex(files,revision,isAudio,isImage,isVideo,metaFor,naturalOrder){
      if(cachedFiles===files&&cachedRevision===revision)return cachedIndex;
      cachedIndex=createMediaCatalogIndex(files,isAudio,isImage,isVideo,metaFor,naturalOrder);
      cachedFiles=files;
      cachedRevision=revision;
      return cachedIndex;
    };
  }

  const mediaCatalogIndex=createMediaCatalogIndexCache();
  const naturalOrder=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'});
  function collectionDeletion(id, mode) {
    const ids = new Set([id]);
    if (mode !== 'single') {
      const children = new Map();
      for (const folder of catalog.folders) {
        if (!children.has(folder.parent)) children.set(folder.parent, []);
        children.get(folder.parent).push(folder.id);
      }
      const pending = [id];
      while (pending.length) {
        for (const child of children.get(pending.pop()) || []) {
          if (ids.has(child)) continue;
          ids.add(child);
          pending.push(child);
        }
      }
    }
    const removed = mode === 'all' ? files.filter(file => {
      const folders = metaFor(file).folders;
      return folders.some(id => ids.has(id)) && folders.every(id => ids.has(id));
    }) : [];
    return { ids, removed };
  }
  function deleteCollection(id){
    const folder=catalog.folders.find(f=>f.id===id);if(!folder)return;
    const branch=catalog.folders.some(f=>f.parent===id);
    const d=document.createElement('dialog');d.className='effectDialog';
    const form=document.createElement('form');form.method='dialog';
    const h=document.createElement('h2');h.textContent=t('Удаление: ')+folder.name;form.append(h);
    const note=document.createElement('p');note.textContent=t('Оригиналы на диске и материалы других коллекций сохраняются.');form.append(note);
    const options=branch?[['single','Только выбранную коллекцию (вложенные сохраняются)'],['tree','Всё дерево коллекций, без удаления материалов'],['all','Всё дерево вместе с содержимым']]:[['single','Только коллекцию'],['all','Коллекцию вместе с содержимым']];
    for(const [value,label] of options){const l=document.createElement('label'),r=document.createElement('input');r.type='radio';r.name='mode';r.value=value;r.checked=value==='single';l.append(r,document.createTextNode(t(label)));form.append(l);}
    for(const [value,label] of [['cancel','Отмена'],['delete','Удалить']]){const b=document.createElement('button');b.value=value;b.textContent=t(label);form.append(b);}
    d.append(form);document.body.append(d);d.returnValue='cancel';
    d.onclose=()=>{const mode=form.elements.mode.value;const confirmed=d.returnValue==='delete';d.remove();if(!confirmed||!catalog.folders.includes(folder))return;
      const {ids,removed}=collectionDeletion(id,mode);
      const apply=()=>{if(mode==='single')for(const f of catalog.folders)if(f.parent===id)f.parent=folder.parent;
        catalog.folders=catalog.folders.filter(f=>!ids.has(f.id));catalog.closed=(catalog.closed||[]).filter(x=>!ids.has(x));
        for(const m of Object.values(catalog.meta))m.folders=m.folders.filter(x=>!ids.has(x));
        const affected=mapCatalog.list().filter(item=>(item.folders||[]).some(x=>ids.has(x))).map(item=>({...item,folders:item.folders.filter(x=>!ids.has(x))}));if(affected.length)mapCatalog.saveMany(affected);
        for(const f of removed)delete catalog.meta[keyFor(f)];const removedSet=new Set(removed);files=files.filter(f=>!removedSet.has(f));
        if(ids.has(collectionId))collectionId='all';selection.clear();selected=-1;anchor=null;
        if(saveCatalog()&&typeof unlinkSceneCollections==='function')unlinkSceneCollections(ids);};
      if(removed.length)changeLibrary(store=>{for(const f of removed)if(fileKeys.has(f))store.delete(fileKeys.get(f));},apply,'Коллекция и материалы удалены из медиатеки.');else{apply();render();}
    };d.showModal();
  }
  function renderTree(){
    const root=document.querySelector('#collectionTree');root.hidden=catalog.collapsed;document.querySelector('#toggleCollections').textContent=t(catalog.collapsed?'Коллекции ▸':'Коллекции ▾');root.replaceChildren();
    const byId=new Map(),children=new Map(),closedIds=new Set(catalog.closed||[]);
    for(const folder of catalog.folders){byId.set(folder.id,folder);if(!children.has(folder.parent))children.set(folder.parent,[]);children.get(folder.parent).push(folder);}
    const add=(id,name,depth=0)=>{
      const folder=byId.get(id),branch=!!folder&&children.has(id),closed=closedIds.has(id);
      const row=document.createElement('div');row.className='collectionRow';row.style.marginLeft=depth*10+'px';row.dataset.selected=String(collectionId===id);
      if(folder){const toggle=document.createElement('button');toggle.className='collectionToggle';toggle.textContent=branch?(closed?'▸':'▾'):'•';toggle.disabled=!branch;toggle.title=t(closed?'Развернуть':'Свернуть');if(branch)toggle.setAttribute('aria-expanded',String(!closed));toggle.onclick=()=>{catalog.closed=closed?(catalog.closed||[]).filter(x=>x!==id):[...(catalog.closed||[]),id];saveCatalog();renderTree();};row.append(toggle);}
      const b=document.createElement('button');b.className='collectionName';b.textContent=name;b.title=name;b.setAttribute('aria-pressed',String(collectionId===id));b.onclick=()=>switchCollection(id);row.append(b);
      if(folder){const del=document.createElement('button');del.className='collectionDelete';del.title=t('Удалить коллекцию');del.setAttribute('aria-label',t('Удалить коллекцию ') + name);del.innerHTML='<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>';del.onclick=()=>deleteCollection(id);row.append(del);
        b.draggable=true;b.ondragstart=e=>{e.dataTransfer.setData('application/x-stageborn-folder',id);e.dataTransfer.effectAllowed='move';};
        row.ondragover=e=>{if(['Files','application/x-stageborn-items','application/x-stageborn-map-items','application/x-stageborn-scene-items','application/x-stageborn-folder'].some(t=>e.dataTransfer.types.includes(t))){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect=e.dataTransfer.types.includes('application/x-stageborn-folder')?'move':'copy';row.style.outline='2px solid var(--gold)';}};
        row.ondragleave=e=>{if(!row.contains(e.relatedTarget))row.style.outline='';};
        row.ondrop=e=>{e.preventDefault();e.stopPropagation();row.style.outline='';mediaPanel.classList.remove('drag-over');if(e.dataTransfer.types.includes('Files'))return importDrop(e,id);const moving=e.dataTransfer.getData('application/x-stageborn-folder');if(moving){const f=catalog.folders.find(x=>x.id===moving);if(!f||collectionDeletion(moving,'tree').ids.has(id))return say('Нельзя переместить коллекцию внутрь себя.');f.parent=id;saveCatalog();renderTree();return;}try{const sceneData=e.dataTransfer.getData('application/x-stageborn-scene-items');if(sceneData){assignScenes(JSON.parse(sceneData),id);return;}const mapData=e.dataTransfer.getData('application/x-stageborn-map-items');if(mapData){assignMaps(JSON.parse(mapData),id);return;}const keys=JSON.parse(e.dataTransfer.getData('application/x-stageborn-items'));assignFiles(selectFilesByKeys(files,keys,keyFor),id);}catch(err){console.warn(err);}};
        b.oncontextmenu=async e=>{e.preventDefault();const name=await askDialog('Переименовать коллекцию',folder.name,'Сохранить');if(name?.trim()){folder.name=name.trim();saveCatalog();renderTree();}};
      }root.append(row);
    };
    add('all',t('Все материалы'));add('favorite',t('★ Избранное'));add('recent',t('Недавние'));
    const walk=(parent,depth)=>{for(const f of (children.get(parent)||[]).sort((a,b)=>naturalOrder.compare(a.name,b.name))){add(f.id,f.name,depth);if(!closedIds.has(f.id))walk(f.id,depth+1);}};walk(null,0);
  }
  document.querySelector('#toggleCollections').onclick=()=>{catalog.collapsed=!catalog.collapsed;saveCatalog();renderTree();};
  document.querySelector('#newCollection').onclick=async()=>{const name=await askDialog('Название коллекции (внутри выбранной коллекции, если она выбрана)','', 'Создать');if(!name?.trim())return;const parent=catalog.folders.some(f=>f.id===collectionId)?collectionId:null;const id=ensureFolder(name.trim(),parent);saveCatalog();switchCollection(id);};
  function matchesMediaSearch(file, meta, terms) {
    if(!terms.length)return true;
    const name = file.name.toLocaleLowerCase();
    const alias = (meta.alias || file.name).toLocaleLowerCase();
    return terms.every(term => term.startsWith('#')
      ? meta.tags.some(tag => normalizeTag(tag).includes(normalizeTag(term)))
      : alias.includes(term) || name.includes(term));
  }

  let convertingMaps=false;
  async function convertMediaToMaps(items){
    if(convertingMaps||!libraryReady||pendingWrites||!items.length||!items.every(f=>files.includes(f)&&(isImage(f)||isVideo(f))&&!f.missing))return;
    convertingMaps=true;
    try{
      const batch=[],targets=visualTargets(),viewport=targets.length===1?battlemapLocalTarget(targets[0])?.battlemapViewport:undefined;
      for(const file of items){
        const bitmap=await openMapSource(file);
        try{const doc=defaultBattlemapDocument(file,bitmap.width,bitmap.height,viewport);
          batch.push({id:crypto.randomUUID(),name:(metaFor(file).alias||doc.name).slice(0,120),converted:true,favorite:!!metaFor(file).favorite,tags:[...metaFor(file).tags],folders:[...metaFor(file).folders],map:globalThis.stagebornBattlemapPersistence.serialize({file,doc,kind:mediaKind(file),layerFiles:[]},f=>files.includes(f)?fileKeys.get(f):null)});
        }finally{bitmap.close();}
      }
      if(items.some(f=>!files.includes(f)||f.missing)||pendingWrites)throw Error('library changed');
      mapCatalog.saveMany(batch);selection.clear();selected=-1;anchor=null;mediaCategory='map';selectedMapIds.clear();for(const entry of batch)selectedMapIds.add(entry.id);mapAnchor=batch[0].id;selectedMapId=batch[0].id;collectionId='all';
      document.querySelectorAll('#mediaTabs button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.category==='map')));render();say(t('Карты созданы: ')+batch.length);
    }catch(error){console.warn(error);say('Не удалось преобразовать файлы в карты.');}finally{convertingMaps=false;}
  }
  function mapMaterialMenu(item,event){
    if(!selectedMapIds.has(item.id)){
      selection.clear();selected=-1;anchor=null;selectedMapIds.clear();selectedMapIds.add(item.id);mapAnchor=item.id;selectedMapId=item.id;syncSelection();updateButtons();
    }
    const items=mapCatalog.list().filter(entry=>selectedMapIds.has(entry.id));
    if(!items.length)return;
    const single=items.length===1?items[0]:null,base=single?files.find(f=>fileKeys.get(f)===single.map.base):null;
    const refresh=()=>filterMedia();
    const updateMany=patch=>{try{mapCatalog.saveMany(items.map(entry=>({...entry,...patch(entry)})));refresh();}catch(error){console.warn(error);say('Не удалось сохранить каталог карт.');}};
    const targets=visualTargets(),id=targets.length===1?targets[0]:null,screen=id?battlemapLocalTarget(id):null;
    const primary=[];
    if(single){
      primary.push(['send','Запустить боевую карту',()=>launchPreparedBattlemap(id,screen,single.id),!screen||screen.webMode==='battle'||!!(battlemapEdit&&battlemapEdit.screen!==screen)]);
      primary.push(['edit','Редактировать карту',()=>loadPreparedBattlemap(single.id,id)]);
      primary.push(['preview','Предпросмотр',()=>previewMaterial(base),!base||base.missing]);
      if(base?.missing&&base.path)primary.unshift(['folder','Восстановить оригинал…',()=>chooseRecoveryFile(base)]);
      primary.push(['send',sendLabel(),sendSelected,playButton.disabled]);
      primary.push(['edit','Сохранить копию карты',()=>{try{mapCatalog.save({...single,id:crypto.randomUUID(),converted:false,name:(single.name+' — '+t('Копия')).slice(0,120)});refresh();}catch{say('Не удалось сохранить копию карты.');}}]);
      primary.push(['edit','Переименовать',async()=>{const name=await askDialog('Название',single.name,'Сохранить');if(name?.trim())updateMany(entry=>entry.id===single.id?{name:name.trim().slice(0,120)}:{});}]);
    }else{
      primary.push(['edit','Сохранить копии карт',()=>{try{mapCatalog.saveMany(items.map(entry=>({...entry,id:crypto.randomUUID(),converted:false,name:(entry.name+' — '+t('Копия')).slice(0,120)})));refresh();}catch{say('Не удалось сохранить копии карт.');}}]);
    }
    const allFavorite=items.every(entry=>entry.favorite);
    const tagsAction=async()=>{
      if(single){const value=await askDialog('Теги через запятую',(single.tags||[]).join(', '),'Сохранить');if(value!==null)updateMany(()=>({tags:[...new Set(value.split(',').map(normalizeTag).filter(Boolean))]}));}
      else{const value=await askDialog('Добавить теги через запятую','','Добавить');if(value!==null){const additions=value.split(',').map(normalizeTag).filter(Boolean);updateMany(entry=>({tags:[...new Set([...(entry.tags||[]),...additions])]}));}}
    };
    const foldersAction=()=>{
      const d=document.createElement('dialog');d.className='effectDialog';const form=document.createElement('form');form.method='dialog';
      const checks=[],path=createFolderPathResolver(catalog.folders);
      for(const folder of catalog.folders){const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=items.some(entry=>(entry.folders||[]).includes(folder.id));checks.push([input,folder.id]);label.append(input,document.createTextNode(path(folder.id)));form.append(label);}
      for(const [value,label] of [['save','Сохранить'],['cancel','Отмена']]){const button=document.createElement('button');button.value=value;button.textContent=t(label);form.append(button);}
      d.append(form);document.body.append(d);d.onclose=()=>{if(d.returnValue==='save')updateMany(()=>({folders:checks.filter(([input])=>input.checked).map(([,folderId])=>folderId)}));d.remove();};d.showModal();
    };
    const removeAction=async()=>{
      if(!await askDialog('Удалить подготовленные карты: '+items.length+'?',null,'Удалить'))return;
      try{mapCatalog.removeMany(items.map(entry=>entry.id));selectedMapIds.clear();selectedMapId=null;mapAnchor=null;refresh();say('Записи карт удалены. Оригиналы сохранены.');}
      catch{say('Не удалось удалить записи карт.');}
    };
    popupMenu(event,[primary,[['star',allFavorite?'Убрать из избранного':'Добавить в избранное',()=>updateMany(()=>({favorite:!allFavorite}))],['tag','Управление тегами',tagsAction],['folder','Добавить в коллекции',foldersAction]],[['trash','Удалить записи карт',removeAction]]]);
  }
  let missingOnly=false;
  function mapMissing(item){return !files.some(f=>fileKeys.get(f)===item.map.base&&!f.missing);}
  function markUnavailable(row,thumb){
    row.classList.add('missingMaterial');
    const wrapper=document.createElement('div');wrapper.className='missingThumb';
    thumb.replaceWith(wrapper);wrapper.append(thumb);
    const icon=document.createElement('span');icon.className='missingIcon';icon.textContent='⚠';icon.setAttribute('aria-hidden','true');wrapper.append(icon);
    const warning=document.createElement('strong');warning.className='missingWarning';warning.textContent=t('Файл недоступен');row.append(warning);
  }
  function mediaCaption(label,size){
    const kind=document.createElement('div');
    kind.className='kind';
    kind.textContent=t(label)+(Number.isFinite(size)?' · '+(size/1048576).toFixed(1)+t(' МБ'):'');
    return kind;
  }
  function preparedMapCard(item,observer){
      const row=document.createElement('div');row.tabIndex=0;row.setAttribute('role','button');row.className='item preparedMapItem';row.dataset.mapId=item.id;
      const base=files.find(f=>fileKeys.get(f)===item.map.base);
      const thumb=document.createElement(base&&(isImage(base)||isVideo(base))?'img':'div');thumb.className='thumb';
      if(base&&(isImage(base)||isVideo(base))){thumb.alt='';thumb.loading='lazy';thumb.decoding='async';thumbFiles.set(thumb,base);observer.observe(thumb);}
      else{thumb.textContent='▧';thumb.style.cssText='display:grid;place-items:center;font-size:32px;color:var(--gold-light)';}
      const name=document.createElement('div');name.textContent=item.name;
      const info=document.createElement('div');info.className='name';
      info.append(name,mediaCaption('Карта',base?.size));
      row.append(thumb,info);if(mapMissing(item))markUnavailable(row,thumb);
      if(item.favorite){const star=document.createElement('span');star.className='favoriteMark';star.textContent='★';star.title=t('Избранное');row.append(star);}
      return row;
  }
  function renderPreparedMaps(terms){
    const list=document.querySelector('#filesMaps');if(!list)return;
    list.parentElement.hidden=!['all','map'].includes(mediaCategory);list.replaceChildren();
    if(!['all','map'].includes(mediaCategory)){selectedMapIds.clear();selectedMapId=null;mapAnchor=null;return;}
    const all=mapCatalog.list(),recent=new Set(all.slice(-30).map(item=>item.id));
    const items=all.filter(item=>(!missingOnly||mapMissing(item))&&(collectionId==='all'||collectionId==='favorite'&&item.favorite||collectionId==='recent'&&recent.has(item.id)||(item.folders||[]).includes(collectionId))&&matchesMediaSearch({name:item.name},{alias:item.name,tags:item.tags||[]},terms)).sort((a,b)=>naturalOrder.compare(a.name,b.name));
    globalThis.stagebornMediaSelection.prune(selectedMapIds,items.map(item=>item.id));
    if(!selectedMapIds.size)mapAnchor=null;
    selectedMapId=[...selectedMapIds].at(-1)??null;
    for(const item of items){
      const row=preparedMapCard(item,thumbObserver);
      row.setAttribute('aria-pressed',String(selectedMapIds.has(item.id)));
      row.classList.toggle('selected',selectedMapIds.has(item.id));
      row.onclick=event=>{
        selection.clear();selected=-1;anchor=null;
        mapAnchor=globalThis.stagebornMediaSelection.applyGesture(selectedMapIds,items.map(entry=>entry.id),item.id,event,mapAnchor).anchor;
        selectedMapId=selectedMapIds.has(item.id)?item.id:[...selectedMapIds].at(-1)??null;
        syncSelection();updateButtons();renderScreens();
      };
      row.ondblclick=()=>{const targets=visualTargets(),id=targets.length===1?targets[0]:null,screen=id?battlemapLocalTarget(id):null;if(screen)launchPreparedBattlemap(id,screen,item.id);else loadPreparedBattlemap(item.id);};
      row.oncontextmenu=e=>{e.preventDefault();mapMaterialMenu(item,e);};
      row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.onclick(e);return;}if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){e.preventDefault();const r=row.getBoundingClientRect();mapMaterialMenu(item,{clientX:r.left,clientY:r.bottom});}};
      row.draggable=true;
      row.ondragstart=e=>{const ids=selectedMapIds.has(item.id)?[...selectedMapIds]:[item.id];beginLibraryDrag('map',ids);e.dataTransfer.setData('application/x-stageborn-map-items',JSON.stringify(ids));e.dataTransfer.effectAllowed='copy';};
      list.append(row);
    }
    if(!items.length){const empty=document.createElement('div');empty.className='library-empty';empty.textContent=t('Подготовленных карт пока нет.');list.append(empty);}
  }
  function filterMedia() {
    const query = document.querySelector('#mediaSearch').value.trim().toLocaleLowerCase();
    const terms = query.split(/\s+/).filter(Boolean);
    const recent = new Set(files.slice(-30));
    const converted=new Set(mapCatalog.list().filter(item=>item.converted).map(item=>item.map.base));
    for (const [id, category] of [['filesAudio','audio'], ['filesImages','image'], ['filesVideo','video']]) {
      const list = document.getElementById(id);
      list.parentElement.hidden = mediaCategory !== 'all' && mediaCategory !== category;
      for (const item of list.querySelectorAll('.item')) {
        const file = files[Number(item.dataset.index)];
        const meta = metaFor(file);
        const inCollection = collectionId === 'all' ||
          collectionId === 'favorite' && meta.favorite ||
          collectionId === 'recent' && recent.has(file) ||
          meta.folders.includes(collectionId);
        item.hidden = (missingOnly&&!file.missing) || converted.has(fileKeys.get(file)) || !inCollection || !matchesMediaSearch(file, meta, terms);
        if (item.hidden) selection.delete(file);
      }
    }
    const missingCount=files.filter(f=>f.missing&&!converted.has(fileKeys.get(f))).length+mapCatalog.list().filter(mapMissing).length;
    const missingFilter=document.querySelector('#missingMediaFilter');
    missingFilter.textContent=t('Файл недоступен')+': '+missingCount;
    missingFilter.setAttribute('aria-pressed',String(missingOnly));missingFilter.hidden=!missingCount&&!missingOnly;
    renderPreparedMaps(terms);
    if(typeof renderScenesCatalog==='function')renderScenesCatalog(terms);
    if(['map','group','scene'].includes(mediaCategory)){selection.clear();anchor=null;}
    selected = files.indexOf([...selection].at(-1));
    syncSelection();
    updateButtons();
  }
  const normalizeTag=t=>t.trim().replace(/^#+/,'').toLocaleLowerCase();
  const menuIcons={preview:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',send:'M3 3l18 9-18 9 4-9-4-9m4 9h14',star:'M12 2l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z',tag:'M3 3h8l10 10-8 8L3 11z M7 7h.01',folder:'M3 6h7l2 2h9v12H3z',edit:'M4 16L16 4l4 4L8 20H4z',trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',close:'M6 6l12 12M18 6L6 18'};
  function popupMenu(event,groups){document.querySelector('.materialPopup')?.remove();const d=document.createElement('div');d.className='materialPopup';d.setAttribute('role','menu');for(const group of groups){if(d.childElementCount)d.append(document.createElement('hr'));for(const [icon,label,fn,disabled] of group){const b=document.createElement('button');b.type='button';b.disabled=!!disabled;b.setAttribute('role','menuitem');b.innerHTML=`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${menuIcons[icon]}"/></svg>`;b.dataset.action=icon;const labelEl=document.createElement("span");labelEl.textContent=t(label);b.append(labelEl);b.onclick=()=>{dismiss();fn();};d.append(b);}}document.body.append(d);const rect=d.getBoundingClientRect();d.style.left=Math.max(4,Math.min(event.clientX,innerWidth-rect.width-4))+'px';d.style.top=Math.max(4,Math.min(event.clientY,innerHeight-rect.height-4))+'px';function dismiss(){d.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',escape,true);window.removeEventListener('blur',dismiss);}function outside(e){if(!d.contains(e.target))dismiss();}function escape(e){if(e.key==='Escape'){e.stopPropagation();dismiss();}}document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',escape,true);window.addEventListener('blur',dismiss);d.querySelector('button:not(:disabled)')?.focus();}
  function previewMaterial(file){
    if(file.missing){say(t('Оригинальный файл недоступен: ')+file.name);return;}
    document.querySelector('.mediaPreview')?.close();
    const d=document.createElement('dialog');d.className='mediaPreview effectDialog';
    const h=document.createElement('h2');h.textContent=metaFor(file).alias||file.name;
    const stage=document.createElement('div');stage.className='mediaPreviewStage';
    const info=document.createElement('div');info.className='mediaPreviewInfo';
    const base=[file.name,file.type||'Тип неизвестен',(file.size/1048576).toFixed(1)+' МБ'];
    const details=(...extra)=>{info.textContent=[...base,...extra].join(' · ');};details();
    const media=document.createElement(isImage(file)?'img':isAudio(file)?'audio':'video');
    const url=file.url||URL.createObjectURL(file);const owned=!file.url;
    const tools=document.createElement('div');tools.className='mediaPreviewTools';
    const close=document.createElement('button');close.textContent=t('Закрыть');close.onclick=()=>d.close();
    if(isImage(file)){media.alt=file.name;media.onload=()=>details(media.naturalWidth+' × '+media.naturalHeight);media.onclick=()=>media.classList.toggle('zoomed');}
    else{media.controls=true;media.preload='metadata';media.volume=0.5;media.onloadedmetadata=()=>{const t=Number.isFinite(media.duration)?Math.floor(media.duration):null;details(...(isVideo(file)?[media.videoWidth+' × '+media.videoHeight]:[]),...(t===null?[]:[Math.floor(t/60)+':'+String(t%60).padStart(2,'0')]));};}
    media.onerror=()=>{details('Не удалось открыть материал: формат или кодек не поддерживается, либо файл недоступен');};
    if(!isAudio(file)){const send=document.createElement('button');send.textContent=t(sendLabel());send.disabled=!readyVisualTargets().length;send.onclick=()=>{selectedMapIds.clear();selectedMapId=null;mapAnchor=null;selection.clear();selection.add(file);selected=files.indexOf(file);anchor=selected;syncSelection();updateButtons();d.close();sendSelected();};tools.append(send);}
    tools.append(close);stage.append(media);d.append(h,stage,info,tools);document.body.append(d);
    d.addEventListener('close',()=>{if(media instanceof HTMLMediaElement){media.pause();media.removeAttribute('src');media.load();}else media.removeAttribute('src');if(owned)URL.revokeObjectURL(url);d.remove();},{once:true});
    d.showModal();media.src=url;
  }
  function materialProfile(file){const p=metaFor(file).profile||{};return {frameId:p.frameId||'original',visualSettings:{...visualDefaults,...p.visualSettings}};}
  function applyProfile(screen,file){const p=materialProfile(file);screen.frameId=p.frameId;screen.visualSettings=p.visualSettings;}
  function storeProfile(file,screen){if(!files.includes(file))return false;const m=metaFor(file);m.profile={frameId:screen.frameId,visualSettings:{...screen.visualSettings}};catalog.meta[keyFor(file)]=m;return saveCatalog();}
  function editProfile(file){const draft=materialProfile(file);const d=document.createElement('dialog');d.className='effectDialog';const h=document.createElement('h2');h.textContent=t('Оформление: ')+file.name;const label=document.createElement('label');label.className='frameField';const select=document.createElement('select');for(const [v,labelText] of [['original','Оригинальная'],['dwarven','Дварфийская'],['gothic','Готическая'],['amber','Янтарная'],['imperial','Имперская'],['none','Без рамки']])select.add(new Option(t(labelText),v));select.value=draft.frameId;select.onchange=()=>draft.frameId=select.value;label.append(t('Рамка'),select);const visual=visualPanel('profile',draft,true),atmosphere=atmospherePanel('profile',draft,true);visual.open=true;atmosphere.open=true;const tools=document.createElement('div');tools.className='effectTools';for(const [labelText,save] of [['Сохранить',true],['Отмена',false]]){const b=document.createElement('button');b.textContent=t(labelText);b.onclick=()=>{if(save&&!storeProfile(file,draft))return;d.close();};tools.append(b);}d.append(h,label,visual,atmosphere,tools);document.body.append(d);d.onclose=()=>d.remove();d.showModal();}
  function profileButtons(id,screen){const box=document.createElement('div');box.className='effectTools';const file=screen.visualFile;for(const [labelText,fn] of [['Восстановить профиль',()=>{applyProfile(screen,file);visualSettings(id,screen);sendToScreen(id,{type:'SET_FRAME',frameId:screen.frameId});renderScreens();}],['Сохранить в профиль',async()=>{if(await askDialog('Сохранить текущее оформление в профиль материала?',null,'Сохранить')&&screen.visualFile===file)storeProfile(file,screen);}]]){const b=document.createElement('button');b.textContent=t(labelText);b.disabled=!file||!files.includes(file);b.onclick=fn;box.append(b);}return box;}
  function materialMenu(file,event){if(selectedMapIds.size){selectedMapIds.clear();selectedMapId=null;mapAnchor=null;syncSelection();}if(!selection.has(file)){selection.clear();selection.add(file);selected=files.indexOf(file);anchor=selected;syncSelection();updateButtons();}const items=chosenFiles();const update=fn=>{for(const f of items){const m=metaFor(f);fn(m);catalog.meta[keyFor(f)]=m;}saveCatalog();render();};const allFav=items.every(f=>metaFor(f).favorite);const groups=[[['preview','Предпросмотр',()=>previewMaterial(file),items.length!==1||file.missing],['send',sendLabel(),sendSelected,playButton.disabled],['edit','Настроить оформление',()=>editProfile(file),items.length!==1||isAudio(file)]],[['star',allFav?'Убрать из избранного':'Добавить в избранное',()=>update(m=>m.favorite=!allFav)],['tag','Управление тегами',async()=>{if(items.length===1)return editMaterial(file);const t=await askDialog('Добавить теги через запятую','','Добавить');if(t!==null)update(m=>m.tags=[...new Set([...m.tags,...t.split(',').map(normalizeTag).filter(Boolean)])]);}],['folder','Добавить в коллекции',()=>{if(items.length===1)return chooseCollections(file);const c=document.createElement('dialog');c.className='effectDialog';const getFolderPath=createFolderPathResolver(catalog.folders);for(const folder of catalog.folders){const b=document.createElement('button');b.textContent=getFolderPath(folder.id);b.onclick=()=>{assignFiles(items,folder.id);c.close();};c.append(b);}const b=document.createElement('button');b.textContent=t('Отмена');b.onclick=()=>c.close();c.append(b);c.onclose=()=>c.remove();document.body.append(c);c.showModal();}]]];if(items.length===1&&isAudio(file)&&!file.missing)groups.unshift([['send','Воспроизвести поверх фона',()=>playOverlay(visualTargets().length?visualTargets():[activeScreenId],file,'music'),!visualTargets().length],['send','Воспроизвести как звук',()=>playOverlay(visualTargets(),file,'effects'),!visualTargets().length]]);if(items.length===1&&file.missing&&file.path)groups.push([['folder','Восстановить оригинал…',()=>chooseRecoveryFile(file)]]);if(items.length===1)groups.push([['edit','Переименовать',async()=>{const n=await askDialog('Название',metaFor(file).alias||file.name,'Сохранить');if(n!==null)update(m=>m.alias=n.trim());}],['folder','Открыть расположение файла',()=>window.stagebornFiles.reveal(file.path),!file.path]]);if(items.length&&items.every(f=>(isImage(f)||isVideo(f))&&!f.missing))groups.splice(1,0,[['edit',items.length===1?'Сделать боевой картой':'Сделать боевыми картами',()=>convertMediaToMaps(items),convertingMaps]]);groups.push([['trash','Удалить из медиатеки',()=>document.querySelector('#remove').click()]]);popupMenu(event,groups);}
  async function editMaterial(f){const m=metaFor(f);const tags=await askDialog('Теги через запятую',m.tags.join(', '),'Сохранить');if(tags===null)return;m.tags=[...new Set(tags.split(',').map(x=>x.trim().replace(/^#+/,'')).filter(Boolean))];catalog.meta[keyFor(f)]=m;saveCatalog();render();}
  async function chooseCollections(f){const d=document.createElement('dialog');d.className='effectDialog';const form=document.createElement('form');form.method='dialog';const h=document.createElement('h2');h.textContent=t('Коллекции: ')+f.name;form.append(h);const m=metaFor(f);const checks=[];const getFolderPath=createFolderPathResolver(catalog.folders);for(const folder of catalog.folders){const label=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=m.folders.includes(folder.id);checks.push([c,folder.id]);label.append(c,document.createTextNode(getFolderPath(folder.id)));form.append(label);}for(const [v,labelText] of [['save','Сохранить'],['cancel','Отмена']]){const b=document.createElement('button');b.value=v;b.textContent=t(labelText);form.append(b);}d.append(form);document.body.append(d);d.onclose=()=>{if(d.returnValue==='save'){m.folders=checks.filter(([c])=>c.checked).map(([,id])=>id);catalog.meta[keyFor(f)]=m;saveCatalog();render();}d.remove();};d.showModal();}

  document.querySelector('#missingMediaFilter').addEventListener('click',()=>{missingOnly=!missingOnly;filterMedia();});
  document.querySelector('#mediaSearch').addEventListener('input',filterMedia);
  document.querySelector('#mediaTabs').addEventListener('click',e=>{const b=e.target.closest('button[data-category]');if(!b)return;mediaCategory=b.dataset.category;selectedMapId=null;selectedMapIds.clear();mapAnchor=null;selection.clear();selected=-1;anchor=null;document.querySelectorAll('#mediaTabs button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));filterMedia();});
  const thumbQueue=[];
  let thumbBusy=false;
  const thumbObserver=new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting){thumbObserver.unobserve(e.target);thumbQueue.push(e.target);}}runThumbQueue();},{root:document.querySelector('.library-columns'),rootMargin:'150px'});
  const thumbFiles=new WeakMap();
  // Screen cards are rebuilt by renderScreens, but their decoded previews
  // survive the rebuild. Canvas draws synchronously; no empty/broken <img>.
  const screenPreviewCache=new Map(),screenPreviewLast=new WeakMap();
  let screenPreviewTail=Promise.resolve();
  function screenPreviewFile(screen){return screen.battlemap&&!screen.battlemapWorld?screen.battlemap.file:screen.visualFile;}
  function paintScreenPreview(canvas,image){
    canvas.width=image.width;canvas.height=image.height;
    canvas.getContext('2d').drawImage(image,0,0);
  }
  function cachedScreenPreview(file){
    let entry=screenPreviewCache.get(file);
    if(entry){screenPreviewCache.delete(file);screenPreviewCache.set(file,entry);return entry;}
    entry={image:null,promise:null,settled:false};screenPreviewCache.set(file,entry);
    entry.promise=screenPreviewTail.then(async()=>{
      const blob=await thumbnailBlob(file,{isConnected:true});
      if(!blob)return null;
      const bitmap=await createImageBitmap(blob);
      try{
        const canvas=document.createElement('canvas');paintScreenPreview(canvas,bitmap);
        entry.image=canvas;return canvas;
      }finally{bitmap.close();}
    }).catch(error=>{console.warn('Screen preview:',error);return null;}).finally(()=>{
      entry.settled=true;
      for(const [key,value] of screenPreviewCache){if(screenPreviewCache.size<=96)break;if(value.settled)screenPreviewCache.delete(key);}
    });
    screenPreviewTail=entry.promise.then(()=>{});
    return entry;
  }
  function attachScreenPreview(button,screen){
    const web=screen.webMode==='battle',file=screenPreviewFile(screen);
    if(web||!file||file.missing){
      screenPreviewLast.delete(screen);
      const badge=document.createElement('span');badge.className='screenPreview';
      badge.textContent=web?'Web Source':file?'⚠':'—';button.append(badge);return;
    }
    const canvas=document.createElement('canvas');canvas.className='screenPreview';
    canvas.width=320;canvas.height=180;canvas.setAttribute('role','img');canvas.setAttribute('aria-label',file.name);canvas.draggable=false;
    const entry=cachedScreenPreview(file),previous=entry.image||screenPreviewLast.get(screen);
    if(previous)paintScreenPreview(canvas,previous);
    button.append(canvas);
    if(entry.image){screenPreviewLast.set(screen,entry.image);return;}
    entry.promise.then(image=>{
      if(!image||screenPreviewFile(screen)!==file||screen.webMode==='battle')return;
      screenPreviewLast.set(screen,image);if(canvas.isConnected)paintScreenPreview(canvas,image);
    });
  }
  async function runThumbQueue(){
    if(thumbBusy)return;
    thumbBusy=true;
    try{
      while(thumbQueue.length){
        const img=thumbQueue.shift(),file=thumbFiles.get(img);
        if(!img.isConnected||!file)continue;
        try{
          const blob=await thumbnailBlob(file,img);
          if(!blob||!img.isConnected)continue;
          const url=URL.createObjectURL(blob);
          if(img.className==='screenPreview'||img.closest?.('.mapPicker')){
            img.onload=img.onerror=()=>URL.revokeObjectURL(url);
          }else thumbnailURLs.push(url);
          img.src=url;
        }catch(error){
          img.alt=file.name;
          console.warn('Thumbnail:',error);
        }
        await new Promise(resolve=>setTimeout(resolve,0));
      }
    }finally{thumbBusy=false;}
  }
  async function thumbnailBlob(file,img){
    const cacheKey=new URL('/__stageborn_thumbnail_v1/'+encodeURIComponent(JSON.stringify(
      [keyFor(file),file.path||file.name,file.size,file.lastModified])),location.origin).href;
    let cache;
    try{
      cache=await caches.open('stageborn-thumbnails-v1');
      const hit=await cache.match(cacheKey);
      if(hit)return hit.blob();
    }catch{}
    if(!img.isConnected||file.missing)return null;
    let source,video,original;
    try{
      if(isVideo(file)){
        video=await globalThis.stagebornBattlemapVideo.preview(file,document,URL,4000);
        source=video.image;
      }else{
        original=file.url||URL.createObjectURL(file);
        source=new Image();
        source.src=original;
        await source.decode();
      }
      if(!img.isConnected)return null;
      const width=video?.width||source.naturalWidth,height=video?.height||source.naturalHeight;
      const scale=Math.min(1,320/Math.max(width,height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(width*scale));
      canvas.height=Math.max(1,Math.round(height*scale));
      canvas.getContext('2d').drawImage(source,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.8));
      if(blob&&cache&&img.isConnected)try{await cache.put(cacheKey,new Response(blob));}catch{}
      return blob;
    }finally{
      if(video)video.close();
      else if(source)source.src='';
      if(original&&!file.url)URL.revokeObjectURL(original);
    }
  }
  function render() {
    thumbObserver.disconnect();
    for(let i=thumbQueue.length-1;i>=0;i--){
      if(thumbQueue[i].className!=='screenPreview')thumbQueue.splice(i,1);
    }
    thumbnailURLs.forEach(url => URL.revokeObjectURL(url));
    thumbnailURLs = [];

    audioList.replaceChildren();
    imageList.replaceChildren();
    videoList.replaceChildren();

    const indexed=mediaCatalogIndex(files,catalogRevision,isAudio,isImage,isVideo,metaFor,naturalOrder);
    const columns = [
      {element:audioList,items:indexed.audio,kind:'audio',empty:'Музыки пока нет.'},
      {element:imageList,items:indexed.image,kind:'image',empty:'Изображений пока нет.'},
      {element:videoList,items:indexed.video,kind:'video',empty:'Видео пока нет.'}
    ];

    columns.forEach(column => {
      const columnFiles=column.items;

      if (!columnFiles.length) {
        const empty = document.createElement('div');
        empty.className = 'library-empty';
        empty.textContent = t(column.empty);
        column.element.append(empty);
        return;
      }

      columnFiles.forEach(({file,index,meta,name:displayName}) => {
        const row = document.createElement('div');

        row.dataset.index=index;row.className = 'item';
        row.tabIndex = 0;
        row.setAttribute('role', 'button');
        row.setAttribute('aria-pressed','false');

        const thumb = document.createElement(column.kind!=='audio' ? 'img' : 'div');
        thumb.className = 'thumb';

        if (column.kind!=='audio') {
          thumb.alt = '';thumb.loading="lazy";thumb.decoding="async";
          thumbFiles.set(thumb,file);thumbObserver.observe(thumb);
        } else {
          thumb.textContent = '♫';
          thumb.style.display = 'grid';
          thumb.style.placeItems = 'center';
          thumb.style.fontSize = '23px';
          thumb.style.color = 'var(--gold-light)';
        }

        const info = document.createElement('div');
        info.className = 'name';

        const name = document.createElement('div');
        name.textContent = displayName;

        const kind=mediaCaption(column.kind==='image'?'Изображение':column.kind==='audio'?'Музыка':'Видео',file.size);
        info.append(name, kind);
        row.append(thumb, info);if(file.missing)markUnavailable(row,thumb);
        const m=meta, tags=document.createElement('div');tags.className='collectionTags';tags.textContent=m.tags.map(t=>'#'+t.replace(/^#+/,'')).join(' ');info.append(tags);
        if(m.favorite){const star=document.createElement('span');star.className='favoriteMark';star.textContent='★';star.title=t('Избранное');row.append(star);}row.oncontextmenu=e=>{e.preventDefault();materialMenu(file,e);};row.draggable=true;row.ondragstart=e=>{const keys=(selection.has(file)?chosenFiles():[file]).map(keyFor);beginLibraryDrag('media',keys);e.dataTransfer.setData('application/x-stageborn-items',JSON.stringify(keys));e.dataTransfer.effectAllowed='copy';};

        const choose = (event={}) => {
          selectedMapIds.clear();selectedMapId=null;mapAnchor=null;
          anchor=globalThis.stagebornMediaSelection.applyGesture(selection,visibleIndices().map(i=>files[i]),file,event,anchor).anchor;
          selected=files.indexOf([...selection].at(-1));syncSelection();updateButtons();
        };
        row.addEventListener('click', choose);
        row.addEventListener('keydown', event => {
          if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();const r=row.getBoundingClientRect();materialMenu(file,{clientX:r.left,clientY:r.bottom});return;}
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            choose();
          }
        });

        column.element.append(row);
      });
    });

    renderTree();filterMedia();
  }

  // Постоянная медиатека: ссылки на оригиналы и устаревшие Blob-записи в IndexedDB.
  let libraryDB;
  let libraryReady = false;
  let pendingWrites = 0;
  const fileKeys = new WeakMap();
  function syncMediaWatch(){
    window.stagebornFiles?.watch?.([...new Set(files.map(file=>file.path).filter(Boolean))]).then(failed=>{for(const path of failed)reportMediaBatch('watch',path);}).catch(console.warn);
  }
  const mediaStateVersions=new WeakMap();
  async function applyMediaState(state,report=reportMediaState){
    if(state.watchUnavailable){if(files.some(file=>file.path===state.path))report('watch',state.path);return;}
    const file=files.find(file=>file.path===state.path);
    if(!file)return;
    const version=(mediaStateVersions.get(file)||0)+1;
    mediaStateVersions.set(file,version);
    if(state.missing){if(file.missing)return;file.missing=true;}
    else if(file.missing){
      try{
        const ref=await window.stagebornFiles.restore(state.path,file.type);
        if(!ref||!files.includes(file)||file.path!==state.path||mediaStateVersions.get(file)!==version)return;
        Object.assign(file,ref,{sourceId:ref.id,missing:false});
      }catch{return;}
    }else{file.size=state.size;file.lastModified=state.lastModified;return;}
    report(file.missing?'missing':'restored',file.name,file.path);
  }
  function reportMediaState(kind,name){
    if(kind!=='watch'){invalidateMediaCatalogIndex();render();renderScreens();renderPlaylist();}
    say(t(kind==='watch'?'Наблюдение за файлом недоступно: ':kind==='missing'?'Оригинальный файл недоступен: ':'Оригинальный файл восстановлен: ')+name);
  }
  function createMediaStateReporter({delay=150,schedule=setTimeout}={}){
    let timer=null;
    const pending=new Map();
    return (kind,name,identity=name)=>{
      if(!pending.has(kind))pending.set(kind,new Set());
      pending.get(kind).add(identity);
      if(timer!==null)return;
      timer=schedule(()=>{
        timer=null;
        const groups=[...pending];pending.clear();
        if(groups.some(([kind])=>kind!=='watch')){invalidateMediaCatalogIndex();render();renderScreens();renderPlaylist();}
        const labels={missing:'Недоступных оригиналов: ',restored:'Восстановлено оригиналов: ',watch:'Недоступно наблюдение за файлами: '};
        say(groups.map(([kind,names])=>t(labels[kind])+names.size).join(' · '));
      },delay);
    };
  }
  const reportMediaBatch=createMediaStateReporter();
  window.stagebornFiles?.onState?.(state=>{applyMediaState(state,reportMediaBatch).catch(console.error);});
  function mediaRecord(file) {
    if(file.path) return {name:file.name,mime:file.type,path:file.path,size:file.size,lastModified:file.lastModified,kind:mediaKind(file)};
    return { name: file.name, mime: file.type, lastModified: file.lastModified,
      kind: mediaKind(file), data: file.slice(0, file.size, file.type) };
  }
  async function restoreFile(record) {
    if(record.path){try{const ref=await window.stagebornFiles.restore(record.path,record.mime);return {...record,...ref,sourceId:ref.id};}catch(e){return {...record,type:record.mime,missing:true,url:"/network/local-media?id=missing"};}}
    if (record instanceof File) return record;
    if (!(record.data instanceof Blob)) throw new Error('Некорректная запись медиатеки');
    const file = new File([record.data], record.name, {type: record.mime || '', lastModified: record.lastModified});
    if (['audio','image','video'].includes(record.kind)) mediaKinds.set(file, record.kind);
    return file;
  }
  function openLibrary() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('stageborn-library', 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        const old = db.objectStoreNames.contains('library')
          ? req.transaction.objectStore('library') : db.createObjectStore('library');
        const store = db.createObjectStore('media', {autoIncrement: true});
        const read = old.get('files');
        read.onsuccess = () => {
          for (const file of Array.isArray(read.result) ? read.result : []) {
            store.add(file);
          }
          old.delete('files');
        };
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => say('Закрой другие вкладки пульта для обновления медиатеки.');
    });
  }
  function libraryTransaction(mode, action) {
    return new Promise((resolve, reject) => {
      const tx = libraryDB.transaction('media', mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error('Запись отменена'));
      try { result = action(tx.objectStore('media')); }
      catch (error) { tx.abort(); reject(error); }
    });
  }
  window.addEventListener('beforeunload', event => {
    if (pendingWrites) { event.preventDefault(); event.returnValue = ''; }
  });
  async function restoreFilesBounded(records, restore, concurrency=8) {
    const restored=new Array(records.length);
    let next=0;
    async function worker(){
      while(next<records.length){
        const index=next++;
        restored[index]=await restore(records[index]);
      }
    }
    await Promise.all(Array.from({length:Math.min(concurrency,records.length)},worker));
    return restored;
  }
  async function restoreLibrary() {
    try {
      libraryDB = await openLibrary();
      const result = await libraryTransaction('readonly', store => ({files: store.getAll(), keys: store.getAllKeys()}));
      files = await restoreFilesBounded(result.files.result, restoreFile);
      files.forEach((file, i) => fileKeys.set(file, result.keys.result[i]));
      selected = -1;
      libraryReady = true;
      syncMediaWatch();
      say(t('Восстановлено файлов: ') + files.length + t(' (изображения: ') + files.filter(isImage).length + t(', видео: ') + files.filter(isVideo).length + t(', музыка: ') + files.filter(isAudio).length + ')');
    } catch (error) {
      console.error(error);
      say(t('Не удалось открыть постоянную медиатеку: ') + error.message);
    }
    render();
  }
  async function changeLibrary(action, apply, message) {
    if (!libraryReady || pendingWrites) return say('Дождись завершения операции с медиатекой.');
    pendingWrites++;
    say('Сохранение медиатеки…');
    try {
      const result = await libraryTransaction('readwrite', action);
      apply(result);
      syncMediaWatch();
      render();
      say(message);
    } catch (error) {
      console.error(error);
      say(t('Не удалось сохранить медиатеку: ') + error.message);
    } finally { pendingWrites--; }
  }
  async function addFiles(added, folderImport=false, dropTarget=collectionId, scanned=null) {
    if (!added.length && !scanned?.folders.length) return say('Поддерживаемые файлы не выбраны.');
    if(!libraryReady || pendingWrites)return say('Дождись завершения операции с медиатекой.');
    const persistent=[];const importedFolders=new Map();let skipped=scanned?.skipped||0;const existingByPath = new Map();
    for (const file of files) {
      if (file.path && !existingByPath.has(file.path)) existingByPath.set(file.path, file);
    }
    const paths = new Set(existingByPath.keys());
    pendingWrites++;
    const base=catalog.folders.some(f=>f.id===dropTarget)?dropTarget:null;
    const makePath=parts=>parts.reduce((parent,part)=>ensureFolder(part,parent),base);
    for(const parts of scanned?.folders||[])makePath(parts);
    try {for(const file of added){try{const ref=scanned?await window.stagebornFiles.restore(file.path,''):await window.stagebornNetwork.register(file);if(!ref){skipped++;continue;}let target=scanned?makePath(file.parts):base;if(folderImport){target=null;for(const part of (file.webkitRelativePath||file.name).split('/').slice(0,-1))target=ensureFolder(part,target);}if(paths.has(ref.path)){const existing=existingByPath.get(ref.path);if(existing&&target){const m=metaFor(existing);m.folders=[...new Set([...m.folders,target])];catalog.meta[keyFor(existing)]=m;}if(!existing&&target){const prior=importedFolders.get(ref.path)||[];importedFolders.set(ref.path,[...new Set([...prior,target])]);}skipped++;continue;}importedFolders.set(ref.path,target?[target]:[]);paths.add(ref.path);persistent.push({...ref,sourceId:ref.id,name:file.name,type:ref.type});}catch(e){skipped++;console.warn(e);}}}finally{pendingWrites--;}
    if(!persistent.length){saveCatalog();render();return say(t('Импорт завершён. Новых файлов: 0 · Пропущено: ')+skipped);}
    return changeLibrary(store => persistent.map(file => store.add(mediaRecord(file))), requests => {
      persistent.forEach((file, i) => {fileKeys.set(file, requests[i].result);const target=importedFolders.get(file.path);catalog.meta[keyFor(file)]={folders:target||[],tags:[],favorite:false};});saveCatalog();
      files = files.concat(persistent);
      selected = files.length - 1;selection.clear();if(files[selected])selection.add(files[selected]);
    }, t('Добавлено файлов: ') + persistent.length + t(' · Пропущено: ')+skipped);
  }


  // Relink a missing disk reference without changing its persistent library key.
  async function recoverMaterial(file, replacement) {
    if (!libraryReady || pendingWrites || !files.includes(file) || !file.missing || !file.path) return false;
    if (!replacement || !['image','audio','video'].includes(mediaKind(file)) || mediaKind(replacement) !== mediaKind(file)) { say('Выбери файл того же типа.'); return false; }
    pendingWrites++;
    try {
      const ref = await window.stagebornFiles.register(replacement);
      if (!ref || !ref.path || files.some(f => f !== file && f.path === ref.path)) {
        say('Файл недоступен или уже есть в медиатеке.'); return false;
      }
      const key = fileKeys.get(file);
      if (key == null) throw new Error('Missing library key');
      const next = {...ref, name: replacement.name, sourceId: ref.id, missing: false};
      if (mediaKind(next) !== mediaKind(file)) { say('Тип оригинала не совпадает.'); return false; }
      await libraryTransaction('readwrite', store => store.put(mediaRecord(next), key));
      Object.assign(file, next);
      syncMediaWatch();
      invalidateMediaCatalogIndex();
      try {
        for (const screen of screens.values()) for (const track of screen.playlist || []) if (track.file === file) track.name = file.name;
        render(); renderScreens(); renderPlaylist();
      } catch (error) { console.error(error); say('Оригинал сохранён. Обнови интерфейс перезапуском приложения.'); return true; }
      say(t('Оригинал восстановлен: ') + file.name + t('. При необходимости отправь материал на экран повторно.'));
      return true;
    } catch (error) {
      say(t('Не удалось восстановить оригинал: ') + error.message);
      return false;
    } finally { pendingWrites--; }
  }
  function chooseRecoveryFile(file) {
    const picker = document.createElement('input');
    picker.type = 'file';
    picker.accept = mediaKind(file) + '/*';
    picker.addEventListener('change', () => {
      if (picker.files[0]) recoverMaterial(file, picker.files[0]);
    }, {once:true});
    picker.click();
  }

  // Reuse the library's normal import and disk registration for layer originals.
  async function importBattlemapLayer(file){return importSessionMedia(file);}
  async function importSessionMedia(file){
    if(!libraryReady||pendingWrites)throw Error('library busy');
    const ref=await window.stagebornNetwork.register(file);
    if(!ref?.path)throw Error('media unavailable');
    const existing=files.find(f=>f.path===ref.path&&!f.missing);
    if(existing)return existing;
    if(files.some(f=>f.path===ref.path))throw Error('recover original first');
    if(pendingWrites)throw Error('library busy');
    const material={...ref,sourceId:ref.id,name:file.name,type:ref.type};
    pendingWrites++;
    try{
      const req=await libraryTransaction('readwrite',store=>store.add(mediaRecord(material)));
      fileKeys.set(material,req.result);files=files.concat(material);
      syncMediaWatch();invalidateMediaCatalogIndex();render();
      return material;
    }finally{pendingWrites--;}
  }
  /* Отправка изображения или видео */

  async function sendSelected() {
    const group=typeof groupFor==='function'?groupFor(activeScreenId):null;
    return sendVisualFile(selectedVisualFile(),visualTargets(),group||null);
  }

  async function sendVisualFile(file,targets,scene=null) {
    pruneClosedScreens();
    const ready=targets.filter(id=>id!=='controller'&&(screens.get(id)?.ready||(typeof groupOfScreen==='function'&&groupOfScreen(id)))&&!screens.get(id).window?.closed);
    if(!ready.length)return say('Нет подключённых выбранных экранов.');

    if(!file)return;
    if(file.missing)return say(t('Оригинальный файл недоступен: ')+file.name);

    if (isAudio(file)) {
      say('Музыку нужно добавлять в плейлист выбранного экрана.');
      return;
    }

    if (!isImage(file) && !isVideo(file)) {
      say('Этот тип файла не поддерживается.');
      return;
    }

    let sent=0;
    for(const id of ready){const screen=screens.get(id);
    if(!screen||screen.window?.closed)continue;
    if(screen.webBusy)continue;
    if(screen.webMode==='battle'){
      screen.webBusy=true;
      try{
        if(typeof webDock!=='undefined'&&webDock?.id===id)await closeWebDock();
        await window.stagebornWebSource.command(id,'world',screen.webURL,{transition:'none',duration:0});
        screen.webMode='world';
      }catch(error){console.warn('Web Source:',error);continue;}
      finally{screen.webBusy=false;}
      if(screens.get(id)!==screen||screen.window?.closed||!screen.ready)continue;
    }
    screen.visualFile = file;
    if(scene)Object.assign(screen,scenePresentation(scene));
    else if(targets.length===1)applyProfile(screen,file);
    if(!screen.ready){delete screen.battlemap;delete screen.battlemapConfirmed;sent++;continue;}
    sendToScreen(id, {
      type: 'OPEN_FILE',
      file,
      kind: isImage(file) ? 'image' : 'video',
      name: file.name, profile:{frameId:screen.frameId,visualSettings:{...screen.visualSettings}}
    });
    sent++;
    }
    renderScreens();
    say(t('Отправлено на экраны: ')+sent+t(' из ')+targets.length+' · '+file.name);
  }

  function supportedMediaFiles(items) {
    return Array.from(items || []).filter(file => mediaKind(file) !== 'unknown');
  }

  /* Выбор файлов */

  input.addEventListener('change', () => {
    const added = supportedMediaFiles(input.files);

    addFiles(added);

    input.value = '';
  });

  document.querySelector('#folderImport').onchange=e=>{const added=supportedMediaFiles(e.target.files);addFiles(added,true);e.target.value='';};
  /* Импорт изображений, видео и аудио перетаскиванием */

  let scanningDrop=false;
  async function importDrop(event,target){
    const dropped=Array.from(event.dataTransfer.files||[]);
    if(!dropped.length||scanningDrop||pendingWrites)return;
    scanningDrop=true;say('Сканирование каталогов…');
    try{const scanned=await window.stagebornFiles.scan(dropped);const supported=supportedMediaFiles(scanned.entries);scanned.skipped+=scanned.entries.length-supported.length;await addFiles(supported,false,target,scanned);}catch(e){say(t('Ошибка импорта: ')+e.message);}finally{scanningDrop=false;}
  }
  mediaPanel.addEventListener('dragover',event=>{if(!event.dataTransfer.types.includes('Files'))return;event.preventDefault();event.dataTransfer.dropEffect='copy';mediaPanel.classList.add('drag-over');});
  mediaPanel.addEventListener('dragleave',event=>{if(!mediaPanel.contains(event.relatedTarget))mediaPanel.classList.remove('drag-over');});
  mediaPanel.addEventListener('drop',event=>{if(!event.dataTransfer.types.includes('Files'))return;event.preventDefault();mediaPanel.classList.remove('drag-over');importDrop(event,collectionId);});
  window.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});
  window.addEventListener('drop',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});

  /* Закрываем дочерние окна только после подтверждённого ухода с пульта. */
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    for (const screen of screens.values()) {
      if (!screen.window || screen.window.closed) continue;
      closeScreenWindow(screen).catch(error => {
        console.warn('Не удалось закрыть экран:', error);
      });
    }
  });

  /* Открытие нового экрана */

  // Routing IDs remain unique even while a removed window is shutting down.
  function freeDisplayNumber(){
    const used=new Set();
    for(const screen of screens.values()){
      used.add(screen.displayNumber);
      const match=/^(?:Экран|Сетевой экран|Screen|Network screen) (\d+)$/i.exec(screen.name);
      if(match)used.add(Number(match[1]));
    }
    let number=1;
    while(used.has(number))number++;
    return number;
  }

  function openScreen(saved = null) {
    const screenId = 'screen-' + nextScreenNumber++;
    const displayNumber=freeDisplayNumber();
    const url = new URL('/screen.html', location.origin);
    url.searchParams.set('number',displayNumber);
    url.searchParams.set('id', screenId);url.searchParams.set('v','stageborn-foundation-8');
    const win = window.open(url.toString(), 'stageborn-' + screenId, 'popup=yes,width=960,height=540,resizable=yes');
    if (!win) return null;
    const screen = {displayNumber,window:win, ready:false, name:saved?.name || null,
      frameId:saved?.frameId || 'original', playlist:[], shuffleBag:[], playlistMode:['shuffle','sequence','single'].includes(saved?.playlistMode)?saved.playlistMode:'shuffle',
      currentTrackId:null, playing:false, paused:false, settingsExpanded:false, atmosphereExpanded:false, visualExpanded:false, visualSettings:{...visualDefaults}};
    if (saved) {
      screen.audioSettings = {...saved.audio};
      screen.visualSettings = {...visualDefaults,...saved.visualSettings};
      screen.visualFile = saved.visual;
      if(saved.battlemap)screen.battlemap=saved.battlemap;
      screen.restoring = true;screen.sceneAtmospherePending=!!saved.sceneAtmospherePending;screen.sceneVisualPending=!!saved.sceneVisualPending;
      // Restore configuration, not a live external page. Explicitly select Battle.
      if(window.stagebornWebSource&&typeof saved.webSource?.url==='string'){
        try{const u=new URL(saved.webSource.url);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&u.port!=='8765')screen.webURL=u.href;}catch{}
      }
      screen.playlist = saved.tracks.map(file => ({id:nextTrackId++,file,name:file.name}));
    }
    screens.set(screenId,screen);
    selectScreen(screenId);
    return screenId;
  }
  async function showNetworkLinks(id){
    const screen=screens.get(id);if(!screen?.remote)return;
    const n=window.stagebornNetwork;
    const info=await n.request(n.endpoint('/network/addresses',screen.remote.token));
    if(screens.get(id)!==screen)return;
    if(document.querySelector('dialog.networkDialog[open]'))return;
      const dlg=document.createElement('dialog');dlg.className='networkDialog';
      const title=document.createElement('h2');title.textContent=t('Подключение: ')+getScreenName(id);
      const label=document.createElement('p');label.textContent=t('Выбери адрес интерфейса, доступного другому устройству. Не передавай ссылку посторонним.');
      const feedback=document.createElement('p');feedback.setAttribute('role','status');feedback.hidden=true;
      const fields=[],editButtons=[];
      let editing=false;
      const report=message=>{feedback.hidden=!message;feedback.textContent=message;};
      async function editAddress(){
        if(editing||screens.get(id)!==screen||screen.remote.closed)return;
        editing=true;editButtons.forEach(button=>button.disabled=true);report('');
        try{
          const entered=await askDialog('Адрес сетевого экрана (после /s/)',screen.remote.alias,'Сохранить');
          if(entered===null||screens.get(id)!==screen||screen.remote.closed)return;
          const alias=normalizeNetworkAlias(entered);
          if(!alias)return report(t('Адрес: 1–20 латинских букв, цифр или дефисов.'));
          if(alias===screen.remote.alias)return;
          if([...screens.values()].some(other=>other!==screen&&other.remote?.alias===alias&&!other.remote.closed))return report(t('Этот адрес сетевого экрана уже занят.'));
          const result=await n.request(n.endpoint('/network/alias',screen.remote.token),{alias});
          if(screens.get(id)!==screen||screen.remote.closed)return;
          screen.remote.alias=result.alias;
          for(const {field,copy} of fields){
            const url=new URL(field.value);url.pathname='/s/'+result.alias;field.value=url.href;copy.textContent=t('Копировать');
          }
          report(t('Адрес изменён. Открытые экраны продолжают работать. Для нового подключения используй новый адрес.'));
        }catch(error){report(t('Сетевой экран недоступен: ')+error.message);}
        finally{editing=false;editButtons.forEach(button=>button.disabled=false);}
      }
      dlg.append(title,label,feedback);
      for(const entry of info.addresses){
        const card=document.createElement('section');card.className='networkAddress';
        const heading=document.createElement('strong');heading.textContent=t(entry.label);
        const detail=document.createElement('small');detail.textContent=entry.name+' · '+entry.ip;
        const row=document.createElement('div');row.className='networkAddressRow';
        const field=document.createElement('input');field.type='text';field.readOnly=true;field.value=entry.url;field.setAttribute('aria-label',t('Ссылка: ')+entry.name);
        const inputWrap=document.createElement('div');inputWrap.className='networkAddressInput';
        const edit=document.createElement('button');edit.type='button';edit.className='networkAliasEdit';edit.title=t('Изменить адрес');edit.setAttribute('aria-label',edit.title);
        edit.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5 4 4M4 20l4-1 12-12-4-4L4 15z"/></svg>';
        edit.onclick=editAddress;editButtons.push(edit);inputWrap.append(field,edit);
        const copy=document.createElement('button');copy.textContent=t('Копировать');fields.push({field,copy});
        copy.onclick=async()=>{try{await navigator.clipboard.writeText(field.value);copy.textContent=t('Скопировано');}catch(e){field.select();try{copy.textContent=document.execCommand('copy')?t('Скопировано'):'Ctrl+C';}catch(_){copy.textContent='Ctrl+C';}}};
        const qr=document.createElement('button');qr.className='networkQrButton';qr.title=t('Показать QR-код');qr.setAttribute('aria-label',qr.title);qr.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15h3v3h3v3h-6zM12 3v6M3 12h6M12 12h9M12 15v6"/></svg>';qr.onclick=async()=>{try{const url=field.value;const result=await n.request('/network/qr',{url});if(field.value!==url||!dlg.open)return;const q=document.createElement('dialog');q.className='networkDialog qrDialog';const h=document.createElement('h2');h.textContent=getScreenName(id);const img=document.createElement('img');img.src=result.image;img.alt=t('QR-код подключения');const close=document.createElement('button');close.textContent=t('Закрыть');close.onclick=()=>q.close();q.append(h,img,close);document.body.append(q);q.onclose=()=>q.remove();q.onclick=e=>{if(e.target===q){const r=q.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)q.close();}};q.showModal();}catch(e){say('QR: '+e.message);}};row.append(inputWrap,copy,qr);card.append(heading,detail,row);dlg.append(card);
      }
      if(!info.addresses.length){const empty=document.createElement('p');empty.textContent=t('Нет доступных сетевых IPv4-адресов.');dlg.append(empty);}
      const close=document.createElement('button');close.textContent=t('Закрыть');close.onclick=()=>dlg.close();dlg.append(close);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove());dlg.showModal();
  }
  async function openNetwork(saved=null){
    const n=window.stagebornNetwork,id='screen-'+nextScreenNumber++;
    const info=await n.request('/network/create',{id,token:saved?.token,alias:saved?.alias});
    n.invalidate(info.token);
    const remote={token:info.token,alias:info.alias,queue:Promise.resolve(),closed:false};
    const win={closed:false,async close(){this.closed=true;remote.stop?.();n.invalidate(remote.token);await n.request(n.endpoint('/network/close',remote.token),{});}};
    screens.set(id,{displayNumber:freeDisplayNumber(),window:win,remote,ready:false,name:saved?.name||null,frameId:saved?.frameId||'original',playlist:(saved?.tracks||[]).map(file=>({id:nextTrackId++,file,name:file.name})),shuffleBag:[],playlistMode:saved?.playlistMode||'shuffle',currentTrackId:null,playing:false,paused:false,visualFile:saved?.visual||null,audioSettings:saved?.audio,sceneAtmospherePending:!!saved?.sceneAtmospherePending,sceneVisualPending:!!saved?.sceneVisualPending,visualSettings:{...visualDefaults,...saved?.visualSettings}});
    remote.stop=n.poll('/network/poll',remote.token,handleMessage,e=>say(e.message));selectScreen(id);return id;
  }
  function nextNetworkAlias(){
    const used=new Set([...screens.values()].map(screen=>screen.remote?.alias));
    let i=1;while(used.has('screen-'+i))i++;return 'screen-'+i;
  }
  function normalizeNetworkAlias(value){
    let alias=value.trim().toLowerCase();
    if(alias.startsWith('http://')){
      try{const u=new URL(alias);if(u.port!=='8766'||u.username||u.password||u.search||u.hash||!u.pathname.startsWith('/s/'))return null;alias=u.pathname.slice(3);}catch{return null;}
    }
    return /^[a-z0-9](?:[a-z0-9-]{0,18}[a-z0-9])?$/.test(alias)?alias:null;
  }
  async function createNamedNetworkScreen(){
    const initial=nextNetworkAlias();
    const entered=await askDialog('Адрес сетевого экрана (после /s/)',initial,'Создать');
    if(entered===null)return;
    const alias=normalizeNetworkAlias(entered);
    if(!alias)return say(t('Адрес: 1–20 латинских букв, цифр или дефисов.'));
    if([...screens.values()].some(s=>s.remote?.alias===alias&&!s.remote.closed))return say(t('Этот адрес сетевого экрана уже занят.'));
    try{await showNetworkLinks(await openNetwork({alias}));}catch(e){say(t('Сетевой экран недоступен: ')+e.message);}
  }
  async function approveNetworkConnection(id,screen,data){
    if(!screen.remote||!/^[-_A-Za-z0-9]{24}$/.test(data.requestId)||data.alias!==screen.remote.alias)return;
    const approved=!!await askDialog(t('Разрешить подключение к сетевому экрану?')+'\n'+getScreenName(id)+' · '+String(data.ip||'').slice(0,80),null,'Разрешить');
    if(screens.get(id)!==screen||screen.remote.closed||data.alias!==screen.remote.alias)return;
    const n=window.stagebornNetwork;
    try{await n.request(n.endpoint('/network/pair',screen.remote.token),{requestId:data.requestId,approved});}
    catch(error){say(t('Запрос подключения истёк или недоступен.')+' '+error.message);}
  }
  document.querySelector('#openNetwork').onclick=createNamedNetworkScreen;
  document.querySelector('#openScreen').onclick = () => {
    if (!openScreen()) say('Разреши всплывающие окна для Stageborn.');
  };

  const sessionSelect = document.querySelector('#sessionSelect');
  const sessionKey = 'stageborn.sessions.v1';
  let sessions = [],sessionReadError=null,sessionSnapshot=null;
  try {
    sessionSnapshot=localStorage.getItem(sessionKey);
    const parsed=JSON.parse(sessionSnapshot??'[]');
    if(!Array.isArray(parsed))throw Error('invalid session storage');
    const ids=new Set();
    sessions=parsed.filter(item=>{
      if(!item||typeof item.id!=='string'||typeof item.name!=='string'||!Array.isArray(item.screens)||!item.screens.every(screen=>screen&&Array.isArray(screen.tracks))||!(item.controller==null||(typeof item.controller==='object'&&Array.isArray(item.controller.tracks)))||ids.has(item.id))return false;
      ids.add(item.id);return true;
    });
    if(sessions.length!==parsed.length)sessionReadError=Error('invalid session entries; original storage preserved');
  }catch(error){sessionReadError=error;}
  function renderSessions(id = sessionSelect.value) {
    sessionSelect.replaceChildren(new Option(t('Выбери сессию'), ''));
    for (const item of sessions) sessionSelect.add(new Option(item.name,item.id));
    sessionSelect.value = sessions.some(x=>x.id===id) ? id : '';
  }
  function commitSessions(next,id) {
    try {
      if(sessionReadError)throw sessionReadError;
      if(localStorage.getItem(sessionKey)!==sessionSnapshot)throw Error('session storage changed; reopen before editing');
      const encoded=JSON.stringify(next);
      localStorage.setItem(sessionKey,encoded);sessionSnapshot=encoded;
    }
    catch(e) { say(t('Не удалось сохранить сессии: ')+e.message); return false; }
    sessions=next; renderSessions(id); return true;
  }
  async function saveSession(asNew) {
    if (!libraryReady || pendingWrites) return say(t('Дождись готовности медиатеки.'));
    pruneClosedScreens();

    const existing = !asNew && sessions.find(x=>x.id===sessionSelect.value);
    const name = existing ? existing.name : await askDialog(t('Название игровой сессии:'),sessionName(),'Сохранить');
    if (!name?.trim()) return;
    const id = existing ? existing.id : crypto.randomUUID();
    return storeSession(id,name);
  }
  function captureSession(onlyGroup=null){
    const libraryFiles=new Set(files);
    const key = file => libraryFiles.has(file) ? fileKeys.get(file) : null;
    let missing=0;
    const trackKeys=playlist=>playlist.map(t=>key(t.file)).filter(k=>{if(k==null)missing++;return k!=null;});
    const pads=id=>(effects.get(id)||[]).flatMap(pad=>{
      const file=key(pad.file);
      if(file==null){missing++;return [];}
      return [{file,name:pad.name,icon:pad.icon,volume:pad.volume,loop:pad.loop}];
    });
    const saveMap=screen=>{if(!screen.battlemap||screen.battlemapWorld)return undefined;try{return globalThis.stagebornBattlemapPersistence.serialize(screen.battlemap,key);}catch{missing++;return undefined;}};
    const scope=onlyGroup?[onlyGroup,...(onlyGroup.kind==='scene'?onlyGroup.children||[]:[])]:null;
    const scopedIds=scope?.flatMap(g=>g.ids);
    const saved = (onlyGroup?scopedIds.map(id=>[id,screens.get(id)]).filter(([,s])=>!!s):[...screens].filter(([id])=>id!=='controller')).map(([sid,screen])=>({name:getScreenName(sid),effects:pads(sid),type:screen.remote?'network':'window',token:screen.remote?.token,alias:screen.remote?.alias,frameId:screen.frameId||'original',audio:{...audioSettings(sid,screen)},
      visualSettings:{...visualDefaults,...screen.visualSettings},
      webSource:!screen.remote&&screen.webURL?{url:screen.webURL}:undefined,
      visual:screen.battlemap&&!screen.battlemapWorld?null:screen.visualFile ? key(screen.visualFile) : null,
      battlemap:!screen.remote?saveMap(screen):undefined,
      playlistMode:screen.playlistMode, tracks:trackKeys(screen.playlist)}));
    for (const screen of (onlyGroup?scopedIds.map(id=>screens.get(id)).filter(Boolean):screens.values())) if(screen.visualFile && key(screen.visualFile)==null) missing++;
    if(onlyGroup){
      const ids=scopedIds.filter(id=>screens.has(id));
      const groups=captureGroupRows(scope,ids,trackKeys,pads);
      return {missing,screens:saved.map(({token,alias,...row})=>row),groups,active:0};
    }
    const local=screens.get('controller');const controller={effects:pads('controller'),audio:audioSettings('controller',local),visualSettings:local.visualSettings,playlistMode:local.playlistMode,tracks:trackKeys(local.playlist)};
    const groups=typeof captureGroups==='function'?captureGroups(trackKeys,pads):[];
    return {missing,controller,screens:saved,groups,playlistOrder:typeof captureMusicTargetOrder==='function'?captureMusicTargetOrder():undefined,activeGroup:typeof screenGroups!=='undefined'?[...screenGroups.keys()].indexOf(activeScreenId):-1,active:[...screens.keys()].filter(id=>id!=='controller').indexOf(activeScreenId)};
  }
  async function storeSession(id,name){
    const {missing,...state}=captureSession();
    const baseline=JSON.stringify({missing,...state});
    const item=JSON.parse(JSON.stringify({id,name:name.trim(),...state}));
    if(missing && !await askDialog(t('Некоторые файлы удалены из медиатеки (')+missing+t('). Сохранить без них?'),null,'Сохранить')) return false;
    if(!commitSessions([...sessions.filter(x=>x.id!==id),item],id))return false;
    rememberSession(item,baseline);
    say(t('Сессия сохранена: ')+item.name);
    return true;
  }
  document.querySelector('#sessionSave').onclick=()=>saveSession(false);
  document.querySelector('#sessionNew').onclick=()=>saveSession(true);
  document.querySelector('#sessionDelete').onclick=async()=>{
    const item=sessions.find(x=>x.id===sessionSelect.value);
    if(item && await askDialog(t('Удалить сессию «')+item.name+t('»?'),null,'Удалить')) if(commitSessions(sessions.filter(x=>x!==item),'')){forgetSession(item.id);say(t('Сессия удалена. Медиатека сохранена.'));}
  };
  // Reuse only an unambiguous, live local screen with the same configured URL.
  function reusableWebScreen(old,saved,opened){
    if(saved.type!=='window'||typeof saved.webSource?.url!=='string')return null;
    let url;try{url=new URL(saved.webSource.url).href;}catch{return null;}
    const matches=old.filter(([id,screen])=>!opened.includes(id)&&!screen.remote&&screen.ready&&!screen.window?.closed&&!screen.webBusy&&screen.webURL===url&&getScreenName(id)===saved.name);
    return matches.length===1?matches[0]:null;
  }
  function validSceneAssignments(slots,assignments){
    if(!Array.isArray(assignments)||assignments.length!==slots.length)return false;
    const used=new Set();
    return assignments.every((id,i)=>{
      if(id===null)return true;
      const screen=screens.get(id);
      if(id==='controller'||!screen||screen.window?.closed||screen.remote?.closed||screen.webBusy||used.has(id)||
         (screen.remote?'network':'window')!==slots[i].type)return false;
      used.add(id);return true;
    });
  }
  // Resolve a scene against a physical device without changing its live state.
  function sceneScreenState(screen,config){
    const physicalOutput=screen.audioSettings?.output||'default';
    const state={frameId:config.frameId||'original',visualFile:config.visual,visualSettings:{...visualDefaults,...config.visualSettings},
      audioSettings:{volume:100,muted:false,...config.audio,output:physicalOutput,channels:JSON.parse(JSON.stringify(config.audio?.channels||{}))},
      playlist:config.tracks.map(file=>({id:nextTrackId++,file,name:file.name})),playlistMode:['shuffle','sequence','single'].includes(config.playlistMode)?config.playlistMode:'shuffle',
      playing:false,paused:false,currentTrackId:null,shuffleBag:[],sceneVisualPending:true,sceneAtmospherePending:!!config.sceneAtmospherePending,sceneMusic:false,
      battlemap:config.battlemap||undefined};
    if(!screen.remote){
      state.webMode='world';state.webURL=undefined;
      if(window.stagebornWebSource&&typeof config.webSource?.url==='string'){
        try{const u=new URL(config.webSource.url);if(['http:','https:'].includes(u.protocol)&&!u.username&&!u.password&&u.port!=='8765')state.webURL=u.href;}catch{}
      }
    }
    return state;
  }
  function installSceneScreen(id,screen,state,synchronized=false){
    releaseScreenState(id,synchronized);
    stopGroupMusic(screen);
    screen.sceneMusic=false;
    if(!synchronized&&screen.ready){sendToScreen(id,{type:'STOP_AUDIO'});sendToScreen(id,{type:'STOP_EFFECTS'});}
    delete screen.battlemap;delete screen.battlemapConfirmed;delete screen.battlemapWorld;
    delete screen.musicTime;delete screen.atmosphereStatus;
    Object.assign(screen,state);
    // Synchronized receivers apply these settings in their own cue at the deadline.
    if(!synchronized&&screen.ready){sendAudioSettings(id,screen);restoreScreenPresentation(id,screen);}
  }
  function applySceneToExistingScreen(id,screen,config){
    installSceneScreen(id,screen,sceneScreenState(screen,config));
  }
  // Local windows connect asynchronously; a new network screen must be paired
  // and its audio gate unlocked. Wait without interrupting the existing scene.
  async function waitForSceneScreens(members,signal){
    const deadline=performance.now()+120000;
    while(!signal?.aborted){
      if(members.some(({id,device})=>screens.get(id)!==device||device.window?.closed||device.remote?.closed))return false;
      const waiting=members.filter(({id})=>!syncAvailable(id));
      if(!waiting.length)return true;
      if(performance.now()>=deadline)return false;
      say(t('Ожидание экранов: ')+waiting.map(({id})=>getScreenName(id)).join(', '));
      await new Promise(resolve=>setTimeout(resolve,200));
    }
    return false;
  }
  function sceneContainerPads(row,resolveTracks,lookup,missing){
    const pads=resolveEffectPads(row.effects||[],lookup,missing);
    for(const file of resolveTracks(row.sounds||[]))pads.push({id:'effect-'+(++effectSerial),file,name:file.name,icon:effectIcons[0],volume:80,loop:false});
    return pads;
  }
  async function switchPreparedScene(item,opened,reused,resolveTracks,lookup,hasMissing,missing,signal){
    const byId=new Map(reused.map(entry=>[entry.id,entry]));
    const members=opened.map(id=>{
      const device=screens.get(id),entry=byId.get(id);
      return {id,device,screen:entry?{remote:device.remote,...sceneScreenState(device,entry.config)}:device};
    });
    const root={...item.groups[0],kind:'scene',sceneId:item.id};
    const group=makeGroup(root.name,root.members.map(i=>opened[i]),restoredGroupConfig(root,resolveTracks),false);
    const stages=[{target:group,pads:sceneContainerPads(root,resolveTracks,lookup,missing)}];
    for(const row of item.groups.slice(1)){
      const child=makeGroup(row.name,row.members.map(i=>opened[i]),restoredGroupConfig({...row,kind:'group'},resolveTracks),false);
      group.children.push(child);stages.push({target:child,pads:sceneContainerPads(row,resolveTracks,lookup,missing)});
    }
    // A group template retains a stable identity across scenes. Never repurpose a
    // group with unrelated displays; an unambiguous exact or empty match is safe.
    for(const stage of stages.slice(1)){
      const child=stage.target,available=[...screenGroups.values()].filter(g=>g.kind==='group'&&g.groupKey===child.groupKey&&g.ids.every(id=>opened.includes(id)));
      const exact=available.filter(g=>g.ids.length===child.ids.length&&g.ids.every(id=>child.ids.includes(id)));
      if(exact.length===1)stage.reuse=exact[0];
      else if(!exact.length&&available.length===1)stage.reuse=available[0];
    }
    const screenPads=item.screens.map(saved=>resolveEffectPads(saved.effects,lookup,missing));
    if(hasMissing()){say(t('Сцена не запущена: отсутствуют файлы.'));return false;}
    if(!await waitForSceneScreens(members,signal)){say(t('Запуск сцены отменён: экраны не готовы.'));return false;}
    return startScenePlayback(group,members,runs=>{
      // Do not retire an active instance until every new cue is armed.
      if(members.some(({id,device})=>screens.get(id)!==device||!syncAvailable(id)))throw Error('Назначенный экран больше недоступен.');
      const replaced=fullyReplacedScenes(opened);
      if(typeof retireScenePlayback==='function')retireScenePlayback(opened,runs);else syncPlayer.retire(opened,runs);
      for(const {id,device,screen} of members){
        if(byId.has(id)){
          // The external native webpage is not part of the staged visual cue.
          // Return it to World at the deadline; its authenticated page survives.
          if(!device.remote&&window.stagebornWebSource){
            if(typeof webDock!=='undefined'&&webDock?.id===id)window.stagebornWebSource.command(id,'control-close').catch(error=>say(error.message));
            if(device.webMode==='battle')window.stagebornWebSource.command(id,'world',device.webURL,{transition:'none',duration:0}).catch(error=>say(error.message));
          }
          const {remote,...state}=screen;
          installSceneScreen(id,device,state,true);
        }else{
          releaseScreenState(id,true);stopGroupMusic(device);device.sceneMusic=false;
        }
      }
      for(const old of replaced)if(!groupTargetIds(old).length)deleteGroup(old);
      const empty=[...screenGroups.values()].filter(g=>g.kind==='scene'&&g.sceneId===item.id&&!groupTargetIds(g).length);
      if(empty.length===1){group.id=empty[0].id;deleteGroup(empty[0]);}
      // Reuse the logical group ID (playlist target, tab order) but install the
      // staged snapshot only at the shared deadline. Old partially used groups
      // remain independent; their members are never overwritten.
      for(const stage of stages){
        const {target,pads,reuse}=stage;
        if(reuse&&screenGroups.get(reuse.id)===reuse&&!reuse.ids.length){
          const parent=parentScene(reuse);if(parent)parent.children=parent.children.filter(child=>child!==reuse);
          stopContainerPlayback(reuse);target.id=reuse.id;forgetScreenEffects(reuse.id);forgetScreenPlaylistState(reuse.id);
        }
        else if(target.kind==='group'&&[...screenGroups.values()].some(g=>g.groupKey===target.groupKey))target.groupKey=crypto.randomUUID();
        screenGroups.set(target.id,target);effects.set(target.id,pads);
      }
      opened.forEach((id,i)=>{effects.set(id,screenPads[i]);activeEffects.delete(id);effectPages.delete(id);});
      selectGroup(group);render();
    },signal);
  }
  let sessionRestoring=false;
  document.querySelector('#sessionLoad').onclick=()=>restoreSession();
  async function restoreSession(recovery=null,fromDraft=false,appendScene=false,sceneAssignments=null,signal=null){
    if(sessionRestoring)return;
    sessionRestoring=true;
    try{
    if(!libraryReady || pendingWrites) return say(t('Дождись готовности медиатеки.'));
    const item=recovery||sessions.find(x=>x.id===sessionSelect.value);
    if(!item) return say(t('Выбери сессию.'));
    if(sceneAssignments&&(!appendScene||!validSceneAssignments(item.screens,sceneAssignments)))return say(t('Назначенный экран больше недоступен.'));
    if(!recovery && screens.size && !await askDialog(t('Заменить текущие экраны сохранённой сессией?'),null,'Восстановить')) return;
    const lookup=new Map(files.map(f=>[fileKeys.get(f),f]));
    const old=appendScene?[]:[...screens].filter(([id])=>id!=='controller'); const opened=[], reusedWeb=[], reusedNetwork=[], reusedScene=[]; let missing=0;
    const previousActive=activeScreenId,previousSelected=[...selectedScreenIds],previousAnchor=screenAnchor,previousMusic=musicId;
    function discardOpened(){
      for(const sid of opened){
        if(old.some(([oid])=>oid===sid)||reusedScene.some(entry=>entry.id===sid))continue;
        const screen=screens.get(sid);if(!screen)continue;
        closeScreenWindow(screen).catch(error=>say(t('Не удалось закрыть временный экран: ')+error.message));
        releaseScreenState(sid);screens.delete(sid);
      }
      activeScreenId=(screens.has(previousActive)||(typeof groupFor==='function'&&groupFor(previousActive)))?previousActive:'controller';
      selectedScreenIds.clear();previousSelected.filter(id=>screens.has(id)).forEach(id=>selectedScreenIds.add(id));screenAnchor=previousAnchor;musicId=previousMusic;renderScreens();renderPlaylist();
    }
    const resolveTracks=keys=>keys.map(k=>lookup.get(k)).filter(f=>{if(!f||f.missing)missing++;return !!f;});
    for(const [index,saved] of item.screens.entries()) {
      // A saved battlemap must not fall back to an unmasked original.
      const visual=saved.battlemap?null:lookup.get(saved.visual)||null;
      if(!saved.battlemap&&saved.visual!=null && (!visual||visual.missing)) missing++;
      const tracks=resolveTracks(saved.tracks);
      let battlemap=null;
      if(saved.battlemap){if(saved.type==='window'){try{battlemap=globalThis.stagebornBattlemapPersistence.resolve(saved.battlemap,lookup,mediaKind);}catch{missing++;}}else missing++;}
      const config={...saved,visual,tracks,battlemap,visualSettings:saved.visualSettings,sceneAtmospherePending:appendScene&&!!saved.visualSettings?.atmosphereSound,sceneVisualPending:appendScene&&item.kind!=='group'};if(appendScene){delete config.token;delete config.alias;}
      if(saved.battlemap){delete config.webSource;}
      const assigned=sceneAssignments?.[index];
      if(assigned){
        const screen=screens.get(assigned);
        if(!screen){discardOpened();return say(t('Назначенный экран больше недоступен.'));}
        reusedScene.push({id:assigned,screen,config});opened.push(assigned);continue;
      }
      let id;try{const reusable=!saved.battlemap&&window.stagebornWebSource&&reusableWebScreen(old,saved,opened);if(reusable){id=reusable[0];reusedWeb.push({id,screen:reusable[1],saved,visual,tracks});}else{const existing=old.find(([sid,s])=>!opened.includes(sid)&&s.remote&&!s.window?.closed&&!s.remote.closed&&(saved.type==='network'||!saved.type)&&(saved.token?s.remote.token===saved.token:!saved.type&&getScreenName(sid)===saved.name));if(existing){const [sid,s]=existing;id=sid;reusedNetwork.push({id:sid,screen:s,saved,visual,tracks});}else if(saved.type==='network'||(!saved.type&&/^Сетевой экран /i.test(saved.name)))id=await openNetwork(config);else id=openScreen(config);}}catch(e){say(e.message);}
      if(!id) {
        discardOpened();
        return say(t('Восстановление отменено: разреши всплывающие окна и повтори.'));
      }
      opened.push(id);
    }
    if(sceneAssignments&&(!validSceneAssignments(item.screens,sceneAssignments)||reusedScene.some(({id,screen})=>screens.get(id)!==screen))){
      discardOpened();return say(t('Назначенный экран больше недоступен.'));
    }
    // Non-empty prepared scenes open AND launch as one operation. Ordinary
    // groups and empty editable templates retain their existing restore flow.
    if(appendScene&&item.kind!=='group'&&opened.length){
      try{
        const launched=await switchPreparedScene(item,opened,reusedScene,resolveTracks,lookup,()=>missing>0,()=>missing++,signal);
        if(!launched)discardOpened();
        return launched;
      }catch(error){discardOpened();say(t('Восстановление отменено: ')+error.message);return false;}
    }
    // Open additional windows first. Only then detach reused screens from their old scenes.
    for(const {id,screen} of reusedScene){
      if(!screen.remote&&window.stagebornWebSource){
        try{
          if(typeof webDock!=='undefined'&&webDock?.id===id)await closeWebDock();
          if(screen.webMode==='battle'){await window.stagebornWebSource.command(id,'world',screen.webURL,{transition:'none',duration:0});screen.webMode='world';}
        }catch(error){discardOpened();return say(t('Восстановление отменено: ')+error.message);}
      }
    }
    if(sceneAssignments&&(!validSceneAssignments(item.screens,sceneAssignments)||reusedScene.some(({id,screen})=>screens.get(id)!==screen))){
      discardOpened();return say(t('Назначенный экран больше недоступен.'));
    }
    // An explicit scene switch retires fully replaced live scenes, not saved
    // templates, ordinary groups, or partially occupied scenes.
    const replaced=typeof fullyReplacedScenes==='function'&&item.kind!=='group'?fullyReplacedScenes(reusedScene.map(entry=>entry.id)):[];
    for(const {id,screen,config} of reusedScene)applySceneToExistingScreen(id,screen,config);
    for(const group of replaced)if(!groupTargetIds(group).length)deleteGroup(group);
    // Switch reused views to World without destroying the authenticated page.
    for(const {id,screen,saved,visual,tracks} of reusedWeb){
      try{await window.stagebornWebSource.command(id,'world',screen.webURL,{transition:'none'});}
      catch(e){
        discardOpened();return say(t('Восстановление отменено: ')+e.message);
      }
      screen.webMode='world';
    }
    for(const {id,screen,saved,visual,tracks} of reusedNetwork){
      delete screen.battlemap;delete screen.battlemapConfirmed;Object.assign(screen,{name:saved.name,frameId:saved.frameId,visualFile:visual,visualSettings:{...visualDefaults,...saved.visualSettings},audioSettings:saved.audio,playlist:tracks.map(file=>({id:nextTrackId++,file,name:file.name})),playlistMode:saved.playlistMode,playing:false,paused:false,currentTrackId:null,shuffleBag:[]});sendToScreen(id,{type:'STOP_AUDIO'});handleMessage({type:'READY',screenId:id});
    }
    for(const {id,screen,saved,visual,tracks} of reusedWeb){
      delete screen.battlemap;delete screen.battlemapConfirmed;Object.assign(screen,{name:saved.name,frameId:saved.frameId||'original',visualFile:visual,visualSettings:{...visualDefaults,...saved.visualSettings},audioSettings:saved.audio,playlist:tracks.map(file=>({id:nextTrackId++,file,name:file.name})),playlistMode:saved.playlistMode,playing:false,paused:false,currentTrackId:null,shuffleBag:[]});
      sendToScreen(id,{type:'STOP_AUDIO'});sendToScreen(id,{type:'STOP_EFFECTS'});handleMessage({type:'READY',screenId:id});
    }
    for(const [id,screen] of old){
      if(opened.includes(id))continue;
      closeScreenWindow(screen).catch(error=>say(t('Не удалось завершить старый экран: ')+error.message));
      releaseScreenState(id);
      screens.delete(id);
    }
    if(appendScene){
      const groups=restoreGroups(item.groups.map((row,i)=>i===0?{...row,sceneId:item.id,kind:item.kind==='group'?'group':'scene'}:row),opened,resolveTracks,true,pads=>resolveEffectPads(pads,lookup,()=>missing++));
      restoreSessionEffects(item,opened,lookup,()=>missing++,true);
      if(groups.length){selectGroup(groups[0]);}
      render();renderScreens();renderPlaylist();say(t(item.kind==='group'?'Группа восстановлена: ':'Сцена восстановлена: ')+item.name+(missing?t(' — отсутствует файлов: ')+missing:''));return true;
    }
    const local=screens.get('controller');sendToScreen('controller',{type:'STOP_AUDIO'});sendToScreen('controller',{type:'STOP_EFFECTS'});local.playing=false;local.paused=false;local.currentTrackId=null;local.shuffleBag=[];local.playlist=resolveTracks(item.controller?.tracks||[]).map(file=>({id:nextTrackId++,file,name:file.name}));local.playlistMode=item.controller?.playlistMode||'shuffle';local.visualSettings={...visualDefaults,...item.controller?.visualSettings,atmosphereSound:false};if(item.controller?.audio)local.audioSettings=item.controller.audio;sendAudioSettings('controller',local);visualSettings('controller',local);musicId='controller';
    activeScreenId=opened[item.active]||'controller';selectedScreenIds.clear();screenAnchor=null;if(activeScreenId!=='controller'){selectedScreenIds.add(activeScreenId);screenAnchor=activeScreenId;} selected=-1;selectedPlaylistIndex=-1;
    const restoredGroups=typeof restoreGroups==='function'?restoreGroups(item.groups,opened,resolveTracks,false,pads=>resolveEffectPads(pads,lookup,()=>missing++)):[];
    if(typeof restoreSessionEffects==='function'){
      restoreSessionEffects(item,opened,lookup,()=>missing++);
      renderEffects();
    }
    if(typeof restoreMusicTargetOrder==='function')restoreMusicTargetOrder(item.playlistOrder,opened,restoredGroups||[]);
    if(restoredGroups?.[item.activeGroup])selectGroup(restoredGroups[item.activeGroup]);
    render();renderScreens();renderPlaylist();
    if(typeof rememberSession==='function'&&!fromDraft)rememberSession(item);

    say(t('Сессия восстановлена: ')+item.name+(missing?t(' — отсутствует файлов: ')+missing:''));
    return true;
    }finally{sessionRestoring=false;}
  };
  renderSessions();

  /* Кнопки управления */

  playButton.addEventListener('click', sendSelected);
  clearScreenButton.addEventListener('click', clearActiveScreen);

  addToPlaylistButton.addEventListener('click', addSelectedToPlaylist);
  startPlaylistButton.addEventListener('click', startPlaylist);
  pausePlaylistButton.addEventListener('click', () => getMusicScreen()?.paused ? resumePlaylist() : pausePlaylist());
  stopPlaylistButton.addEventListener('click', stopPlaylist);
  shufflePlaylistButton.addEventListener('click', shufflePlaylist);
  removeFromPlaylistButton.addEventListener('click', removePlaylistTrack);
  clearPlaylistButton.addEventListener('click', clearPlaylist);

  /* Пауза / продолжение */

  document.querySelector('#playlistMode').onchange=e=>{
    const screen=getConnectedMusicScreen(); if(!screen)return;
    screen.playlistMode=e.target.value; screen.shuffleBag=[]; renderPlaylist();
  };
  function skipTrack(delta){
    const screen=getConnectedMusicScreen(); if(!screen||!screen.playlist.length)return;
    const i=screen.playlist.findIndex(t=>t.id===screen.currentTrackId);
    if(delta===1 && screen.playlistMode==='shuffle') return playNextTrack(musicId);
    const n=screen.playlist.length;
    playNextTrack(musicId,screen.playlist[i<0?0:(i+delta+n)%n]);
  }
  function moveTrack(delta){
    const screen=getConnectedMusicScreen(); if(!screen)return;
    const i=selectedPlaylistIndex,j=i+delta;
    if(i<0||j<0||i>=screen.playlist.length||j>=screen.playlist.length)return;
    [screen.playlist[i],screen.playlist[j]]=[screen.playlist[j],screen.playlist[i]];
    selectedPlaylistIndex=j;renderPlaylist();
  }
  document.querySelector('#prevTrack').onclick=()=>skipTrack(-1);
  document.querySelector('#nextTrack').onclick=()=>skipTrack(1);
  document.querySelector('#moveTrackUp').onclick=()=>moveTrack(-1);
  document.querySelector('#moveTrackDown').onclick=()=>moveTrack(1);

  /* Удалить выбранный файл из медиатеки */

  document.querySelector('#remove').addEventListener('click', () => {
    const removed=chosenFiles();if(!removed.length)return;
    const removedSet=new Set(removed);
    changeLibrary(store=>{for(const file of removed)if(fileKeys.has(file))store.delete(fileKeys.get(file));},()=>{for(const f of removed)delete catalog.meta[keyFor(f)];saveCatalog();files=files.filter(f=>!removedSet.has(f));selection.clear();selected=-1;anchor=null;},t('Удалено: ')+removed.length);
  });

  /* Очистить медиатеку */

  document.querySelector('#clear').addEventListener('click', async () => {
    if(!await askDialog('Очистить медиатеку? Оригиналы останутся на диске.',null,'Очистить'))return;
    changeLibrary(store => store.clear(), () => {
      files = [];catalog.meta={};saveCatalog();
      selected = -1;selection.clear();anchor=null;
    }, 'Медиатека очищена. Уже добавленные в плейлисты треки сохраняются.');
  });

  // All runs in a launch prepare first, then share a clock-probed start deadline.
  // Once the launch is armed, each audio run retains its own playback lifecycle.
  function createSyncPlayer({send,now,uuid,setTimer,clearTimer,available}){
    const runs=new Map(),joins=new Map();
    const wire=(run,id,msg)=>send(id,{...msg,run:run.peers.get(id)?.wire||run.id});
    function removePeer(run,id){
      const peer=run.peers.get(id);if(!peer)return;
      clearTimer(peer.joinTimer);wire(run,id,{type:'SYNC_STOP'});
      if(peer.wire)joins.delete(peer.wire);
      run.peers.delete(id);
    }
    const positionAt=(run,at)=>run.offset+Math.max(0,(at-run.at)/1000);
    function checkDynamicEnd(run){
      clearTimer(run.emptyTimer);
      if(!runs.has(run.id)||run.batch.phase!=='playing'||run.loop||!run.duration)return;
      if(run.peers.size&&[...run.peers.values()].every(p=>p.ended))return finish(run,null);
      if(!run.peers.size)run.emptyTimer=setTimer(()=>finish(run,null),Math.max(0,run.at+(run.duration-run.offset)*1000-now()));
    }
    function joinFailed(run,id){removePeer(run,id);checkDynamicEnd(run);}
    function joinTimeout(run,id,ms){
      const p=run.peers.get(id);clearTimer(p.joinTimer);
      p.joinTimer=setTimer(()=>{if(run.peers.get(id)===p)joinFailed(run,id);},ms);
    }
    function joinPing(run,id,p){
      p.sent=now();wire(run,id,{type:'SYNC_PING',sample:p.count});
    }
    function receiveJoin(run,id,p,data){
      if(data.type==='SYNC_FAILED'||!available(id))return joinFailed(run,id);
      if(p.joinPhase==='prepare'&&data.type==='SYNC_READY'){
        if(!Number.isFinite(data.duration)||data.duration<=0)return joinFailed(run,id);
        p.duration=data.duration;p.joinPhase='clock';joinTimeout(run,id,10000);joinPing(run,id,p);
      }else if(p.joinPhase==='clock'&&data.type==='SYNC_PONG'&&data.sample===p.count){
        const rtt=now()-p.sent;if(!Number.isFinite(data.clock)||rtt<0)return joinFailed(run,id);
        if(rtt<p.rtt){p.rtt=rtt;p.offset=data.clock-p.sent-rtt/2;}
        if(++p.count<3)return joinPing(run,id,p);
        const at=Math.max(run.at,now()+Math.max(350,4*p.rtt+150)),position=positionAt(run,at);
        if(position>=Math.min(run.duration,p.duration)-.02)return joinFailed(run,id);
        p.joinPhase='armed';joinTimeout(run,id,Math.max(1,at-now()-60));
        wire(run,id,{type:'SYNC_START',at:at+p.offset,position});
      }else if(p.joinPhase==='armed'&&data.type==='SYNC_ARMED'){
        clearTimer(p.joinTimer);p.joinPhase=null;refreshClock(run);
      }
    }
    // A changed audience does not recreate the current audio source. New
    // receivers prepare under unique wire IDs, then join the original clock.
    function reconcile(run){
      if(!runs.has(run.id)||run.batch.phase!=='playing'||!run.wanted)return;
      for(const id of [...run.peers.keys()])if(!run.wanted.has(id))removePeer(run,id);
      for(const id of run.wanted){
        if(run.peers.has(id)||!available(id)||positionAt(run,now())>=run.duration-.35)continue;
        const p={wire:uuid(),joinPhase:'prepare',count:0,rtt:Infinity};
        run.peers.set(id,p);joins.set(p.wire,{run,id});joinTimeout(run,id,Math.min(60000,Math.max(1,(run.duration-positionAt(run,now()))*1000)));
        wire(run,id,{type:'SYNC_PREPARE',batch:run.batch.runs[0].id,file:run.file,bus:run.bus,loop:run.loop,volume:run.options.volume});
      }
      checkDynamicEnd(run);refreshClock(run);
    }
    function updateMembers(id,ids){
      const run=runs.get(id);if(!run||run.bus!=='music')return false;
      run.wanted=new Set(ids);reconcile(run);return true;
    }
    function drop(run,error){
      if(!runs.delete(run.id))return;
      clearTimer(run.timer);clearTimer(run.clockTimer);clearTimer(run.emptyTimer);
      for(const id of [...run.peers.keys()])removePeer(run,id);
      run.done(error);
    }
    function finish(run,error){
      if(!runs.has(run.id))return;
      const batch=run.batch;
      if(batch.phase!=='playing'){
        if(batch.phase==='closed')return;
        batch.phase='closed';clearTimer(batch.timer);
        for(const member of batch.runs)drop(member,error||'stop');
        batch.done(error||'stop');return;
      }
      drop(run,error);
    }
    function batchTimeout(batch,ms){
      clearTimer(batch.timer);
      batch.timer=setTimer(()=>finish(batch.runs[0],'Нет ответа от экрана'),ms);
    }
    function every(batch,predicate){return batch.runs.every(run=>[...run.peers.values()].every(predicate));}
    function nextClock(batch){
      for(const run of batch.runs)for(const [id,peer] of run.peers){
        if(peer.count<3){
          peer.sent=now();
          send(id,{type:'SYNC_PING',run:run.id,sample:peer.count});return true;
        }
      }
      return false;
    }
    // Recheck clock offsets during a shared playlist track; a receiver
    // adjusts playback rate gently rather than restarting the music.
    function refreshClock(run){
      if(!runs.has(run.id)||run.bus!=='music'||run.peers.size<2||run.clockTimer!=null)return;
      run.clockTimer=setTimer(()=>{
        run.clockTimer=null;
        if(!runs.has(run.id))return;
        run.clockSample=(run.clockSample||0)+1;
        for(const [id,peer] of run.peers)if(!peer.ended&&!peer.joinPhase){
          peer.probe={sample:'refresh-'+run.clockSample,sent:now()};
          wire(run,id,{type:'SYNC_PING',sample:peer.probe.sample});
        }
        refreshClock(run);
      },10000);
    }
    function startBatch(specs,done=()=>{},commit=null){
      if(!specs.length||!specs.every(s=>s.ids.length&&s.ids.every(available)&&(s.bus==='scene'||s.file&&!s.file.missing)))return null;
      const batch={runs:[],phase:'prepare',done,commit};
      for(const {ids,file,bus,done:complete=()=>{},options={}} of specs){
        const peers=new Map(ids.map(id=>[id,{count:0,rtt:Infinity}]));
        const run={id:uuid(),peers,done:complete,batch,file,bus,options,loop:!!options.loop,offset:Math.max(0,Number(options.offset)||0)};
        if(bus==='music'&&options.audience)run.wanted=new Set(options.audience);
        batch.runs.push(run);runs.set(run.id,run);
      }
      batchTimeout(batch,60000);
      for(const run of batch.runs)for(const id of run.peers.keys()){
        send(id,{type:'SYNC_PREPARE',run:run.id,batch:batch.runs[0].id,file:run.file,bus:run.bus,loop:run.loop,volume:run.options.volume,...(run.bus==='scene'?{scene:run.options.scene}: {})});
      }
      return batch.runs.map(run=>run.id);
    }
    function start(ids,file,bus,done,options={}){
      return startBatch([{ids,file,bus,done,options}])?.[0]||null;
    }
    function receive(data){
      const joined=joins.get(data.run),run=runs.get(data.run)||joined?.run,id=data.screenId,peer=run?.peers.get(id);
      if(!peer||joined&&joined.id!==id||peer.wire&&peer.wire!==data.run)return;
      if(peer.joinPhase)return receiveJoin(run,id,peer,data);
      const batch=run.batch;
      if(data.type==='SYNC_FAILED'||!available(id))return run.wanted&&batch.phase==='playing'?joinFailed(run,id):finish(run,'Не удалось синхронизировать звук');
      if(data.type==='SYNC_READY'&&batch.phase==='prepare'){
        if(!Number.isFinite(data.duration)||data.duration<=0)return finish(run,'Не удалось подготовить звук');
        peer.duration=data.duration;
        if(!every(batch,p=>p.duration))return;
        for(const member of batch.runs){
          member.duration=Math.min(...[...member.peers.values()].map(p=>p.duration));
          member.offset=Math.min(member.offset,Math.max(0,member.duration-0.02));
        }
        batch.phase='clock';
        batchTimeout(batch,Math.max(10000,batch.runs.reduce((sum,r)=>sum+r.peers.size,0)*1500));
        nextClock(batch);
      }else if(data.type==='SYNC_PONG'&&batch.phase==='clock'&&data.sample===peer.count&&peer.count<3&&peer.sent!==undefined){
        if(!Number.isFinite(data.clock))return;
        const rtt=now()-peer.sent;
        if(rtt<peer.rtt){peer.rtt=rtt;peer.offset=data.clock-peer.sent-rtt/2;}
        peer.count++;
        if(nextClock(batch))return;
        batch.phase='scheduled';
        const values=batch.runs.flatMap(r=>[...r.peers.values()]);
        const packets=Math.max(...[...new Set(batch.runs.flatMap(r=>[...r.peers.keys()]))].map(id=>batch.runs.filter(r=>r.peers.has(id)).length));
        const delay=Math.max(350,(4+2*(packets-1))*Math.max(...values.map(p=>p.rtt))+150);
        const at=now()+delay;
        batchTimeout(batch,delay-60);
        for(const member of batch.runs){
          member.at=at;
          for(const [target,p] of member.peers)send(target,{type:'SYNC_START',run:member.id,at:at+p.offset,position:member.offset});
        }
      }else if(data.type==='SYNC_ARMED'&&batch.phase==='scheduled'){
        peer.armed=true;
        if(!every(batch,p=>p.armed))return;
        clearTimer(batch.timer);
        const begin=()=>{
          if(batch.phase==='closed')return;
          if(!batch.runs.every(member=>[...member.peers.keys()].every(available)))return finish(run,'Экран отключён');
          try{batch.commit?.(batch.runs.map(member=>member.id));}
          catch(error){return finish(run,error.message||'stop');}
          batch.phase='playing';
          for(const member of batch.runs)if(!member.loop)member.timer=setTimer(()=>finish(member,'Нет ответа от экрана'),15000+1000*Math.max(...[...member.peers.values()].map(p=>p.duration-member.offset)));
          for(const member of batch.runs){reconcile(member);refreshClock(member);}
          batch.done(null);
          for(const member of batch.runs)if(member.peers.size&&[...member.peers.values()].every(p=>p.ended))finish(member,null);
        };
        // Keep the batch cancellable until the shared deadline, not just until ACKs.
        if(batch.commit){batch.phase='armed';batch.timer=setTimer(begin,Math.max(0,run.at-now()));}
        else begin();
      }else if(data.type==='SYNC_PONG'&&batch.phase==='playing'&&run.bus==='music'&&peer.probe?.sample===data.sample){
        const probe=peer.probe;peer.probe=null;
        const rtt=now()-probe.sent;
        if(!Number.isFinite(data.clock)||rtt<0||rtt>Math.max(80,peer.rtt+30))return;
        const offset=data.clock-probe.sent-rtt/2;
        wire(run,id,{type:'SYNC_ADJUST',at:run.at+offset,position:run.offset});
      }else if(data.type==='SYNC_ENDED'&&['armed','playing'].includes(batch.phase)){
        peer.ended=true;
        if(batch.phase==='playing'&&[...run.peers.values()].every(p=>p.ended))finish(run,null);
      }
    }
    return {start,startBatch,receive,updateMembers,position(id){const run=runs.get(id);if(!run?.duration||run.bus==='scene')return null;return {duration:run.duration,position:Math.min(run.duration,run.offset+Math.max(0,(now()-(run.at??now()))/1000))};},
      volume(id,volume){const run=runs.get(id);if(run){run.options.volume=volume;for(const target of run.peers.keys())wire(run,target,{type:'SYNC_VOLUME',volume});}},
      stop(id){const run=runs.get(id);if(run)finish(run,'stop');},
      retire(ids,keep=[]){
        const moved=new Set(ids),preserved=new Set(keep);
        for(const run of [...runs.values()]){
          if(preserved.has(run.id)||![...(run.wanted||run.peers.keys())].some(id=>moved.has(id)))continue;
          if(run.batch.phase==='playing'&&run.wanted){
            for(const id of moved)run.wanted.delete(id);
            if(run.wanted.size)reconcile(run);else finish(run,'stop');
          }else if(run.batch.phase==='playing'&&run.bus!=='scene'&&[...run.peers.keys()].some(id=>!moved.has(id))){
            for(const id of moved)removePeer(run,id);
            if([...run.peers.values()].every(p=>p.ended))finish(run,null);
          }else finish(run,'stop');
        }
      },
      rejoin(id){for(const run of runs.values())if(run.wanted?.has(id))reconcile(run);},
      lost(id){for(const run of [...runs.values()])if(run.peers.has(id)){if(run.wanted&&run.batch.phase==='playing')joinFailed(run,id);else finish(run,'Экран отключён');}}};
  }
  // Groups are playback targets, never synthetic screens or replacements for personal playlists.
  const screenGroups=new Map(), overlays=new Map();
  const groupFor=id=>screenGroups.get(id);
  const targetFor=id=>screens.get(id)||groupFor(id);
  const groupOfScreen=id=>[...screenGroups.values()].find(group=>group.ids.includes(id));
  const childGroups=group=>group?.kind==='scene'?group.children||[]:[];
  const groupTargetIds=group=>[...group.ids,...childGroups(group).flatMap(child=>child.ids)];
  const parentScene=group=>[...screenGroups.values()].find(scene=>childGroups(scene).includes(group));
  const ownerScene=group=>group?.kind==='scene'?group:parentScene(group);
  function makeGroup(name,ids,config={},register=true){
    const group={id:crypto.randomUUID(),name,kind:'group',autoplay:true,ids:[...ids],ready:true,playlist:[],shuffleBag:[],playlistMode:'sequence',
      playing:false,paused:false,currentTrackId:null,frameId:'original',visualSettings:{...visualDefaults},...config};
    if(group.kind==='scene')group.children=[];else if(!group.groupKey||register&&[...screenGroups.values()].some(g=>g.groupKey===group.groupKey))group.groupKey=crypto.randomUUID();
    if(register)screenGroups.set(group.id,group);return group;
  }
  // Scene appearance is independent of the material's saved profile and individual screen overrides.
  function scenePresentation(group){
    return {frameId:group.frameId||'original',visualSettings:{...visualDefaults,...group.visualSettings}};
  }
  function syncAvailable(id){
    const screen=screens.get(id);
    return !!screen?.ready&&!screen.window?.closed&&!screen.remote?.closed&&(!screen.remote||screen.audioGate==='Звук активен');
  }
  const syncPlayer=createSyncPlayer({
    send:sendToScreen,available:syncAvailable,uuid:()=>crypto.randomUUID(),now:()=>performance.now(),
    setTimer:setTimeout,clearTimer:clearTimeout
  });
  function startShared(ids,file,bus,done,options){
    const unavailable=ids.filter(id=>!syncAvailable(id));
    if(options?.allowPartial)ids=ids.filter(id=>syncAvailable(id));
    if(!ids.length){say(t('Сначала выберите экраны'));return null;}
    if(unavailable.length&&!options?.allowPartial){say(t('Экран или звук не готов')+' · '+unavailable.map(getScreenName).join(', '));return null;}
    if(!files.includes(file)||file.missing||!isAudio(file)){say(t('Выберите доступный аудиофайл'));return null;}
    return syncPlayer.start(ids,file,bus,error=>{
      if(error&&error!=='stop')say(t(error)+' · '+file.name);
      done(error);
    },options);
  }
  function playOverlay(ids,file,bus='effects',options={}){
    const item={ids:[...ids],file,bus,pad:options.id,owner:options.owner||activeScreenId,volume:options.volume??100};
    item.run=startShared(ids,file,bus,()=>{
      overlays.delete(item.run);
      if(item.pad)renderEffects();
      renderPlaylist();renderOverlayControls();
    },{...options,volume:item.volume*groupGain(groupFor(item.owner),bus)/100});
    if(item.run){
      overlays.set(item.run,item);
      if(item.pad)renderEffects();
    }
    renderPlaylist();renderOverlayControls();
  }
  function sharedPad(id){
    return [...overlays.values()].find(item=>item.pad===id);
  }
  function togglePad(item,running){
    const overlay=sharedPad(item.id);
    if(overlay)return syncPlayer.stop(overlay.run);
    if(running)return sendToScreen(activeScreenId,{type:'STOP_EFFECT',effectId:item.id});
    const ids=visualTargets();
    if(groupFor(activeScreenId)||ids.length>1)return playOverlay(ids,item.file,'effects',item);
    sendToScreen(activeScreenId,{type:'PLAY_EFFECT',effectId:item.id,file:item.file,volume:item.volume,loop:item.loop});
  }
  function stopSelectedEffects(){
    const ids=activeScreenId==='controller'?['controller']:visualTargets();
    for(const item of overlays.values()){
      if(item.bus==='effects'&&(groupFor(activeScreenId)?item.owner===activeScreenId:item.owner===activeScreenId||(!groupFor(item.owner)&&item.ids.every(id=>ids.includes(id)))))syncPlayer.stop(item.run);
    }
    if(!groupFor(activeScreenId))for(const id of ids)sendToScreen(id,{type:'STOP_EFFECTS'});
  }
  function groupGain(group,bus){
    if(!group)return 100;
    const a=audioSettings(group.id,group),c=a.channels[bus];
    return a.muted||c.muted?0:a.volume*c.volume/100;
  }
  function stopGroupMusic(group,reset=true){
    const run=group.run;group.run=null;
    if(run)syncPlayer.stop(run);
    group.playing=false;group.paused=false;
    if(reset){group.currentTrackId=null;group.musicTime=null;group.offset=0;}
  }
  function synchronizedTrackSpec(target,ids,track,offset=0,group=groupFor(target.id)===target){
    const spec={ids,file:track.file,bus:'music',options:{volume:group?groupGain(target,'music'):100,offset,...(group?{audience:ids}:{})},
      done:error=>{
        const live=spec.target;
        if(!spec.run||live?.run!==spec.run)return;
        live.run=null;live.playing=false;live.paused=false;
        if(!error){if(group)playGroup(live,getNextTrack(live),0,true);else playNextTrack(ids[0]);}
        else{live.currentTrackId=null;live.musicTime=null;renderPlaylist();}
      }};
    return spec;
  }
  function bindSynchronizedTrack(target,track,spec,run,offset=0){
    spec.target=target;spec.run=run;target.run=run;target.offset=offset;
    target.currentTrackId=run?track.id:null;target.playing=!!run;target.paused=false;
    target.shuffleBag=target.shuffleBag.filter(id=>id!==track.id);
  }
  function playSynchronizedTrack(target,ids,track,offset=0,allowPartial=false){
    stopGroupMusic(target);
    if(!track||!target.playlist.includes(track))return renderPlaylist();
    const spec=synchronizedTrackSpec(target,ids,track,offset);
    const run=startShared(ids,track.file,'music',spec.done,{...spec.options,allowPartial});
    bindSynchronizedTrack(target,track,spec,run,offset);
    renderPlaylist();
  }
  function playGroup(group,track,offset=0,allowPartial=false){return playSynchronizedTrack(group,groupTargetIds(group),track,offset,allowPartial);}
  function playSceneTrack(id,screen,track,offset=0){return playSynchronizedTrack(screen,[id],track,offset);}
  function groupMusicCommand(group,message,personalId=null){
    if(message.type==='STOP_AUDIO'){stopGroupMusic(group);return;}
    if(message.type==='PAUSE_AUDIO'){
      const time=syncPlayer.position(group.run);
      group.musicTime=time?{...time,trackId:group.currentTrackId}:null;
      group.offset=time?.position??group.offset??0;
      stopGroupMusic(group,false);group.paused=true;return;
    }
    const track=group.playlist.find(t=>t.id===group.currentTrackId);
    const play=(offset)=>personalId?playSceneTrack(personalId,group,track,offset):playGroup(group,track,offset);
    if(message.type==='RESUME_AUDIO')return play(group.offset||0);
    if(message.type==='SEEK_AUDIO'){
      if(group.paused){group.offset=message.position;if(group.musicTime)group.musicTime.position=message.position;return;}
      return play(message.position);
    }
  }
  function cancelSceneLaunch(group){
    const launch=group.launch;if(launch?.committed)return;group.launch=null;
    if(launch)for(const run of launch.runs||[])syncPlayer.stop(run);
    renderScreens();renderPlaylist();
  }
  // Both launching a live scene and opening a saved scene use one barrier.
  // The latter supplies detached configurations and installs them only at commit.
  function retireScenePlayback(ids,runs){
    syncPlayer.retire(ids,runs);
    const moved=new Set(ids);
    for(const item of overlays.values())item.ids=item.ids.filter(id=>!moved.has(id));
    renderOverlayControls();
  }
  function launchScene(group){
    if(group.kind!=='scene'||!screenGroups.has(group.id)||!groupTargetIds(group).length)return;
    if(group.launch)return cancelSceneLaunch(group);
    if(sessionRestoring)return;
    const ids=groupTargetIds(group);
    return startScenePlayback(group,ids.map(id=>({id,screen:screens.get(id)})),runs=>{
      retireScenePlayback(ids,runs);
      for(const target of [group,...childGroups(group)])stopGroupMusic(target);
      for(const id of ids){const screen=screens.get(id);stopGroupMusic(screen);screen.sceneMusic=false;}
    });
  }
  function startScenePlayback(group,members,commit,signal){
    if(signal?.aborted)return Promise.resolve(false);
    const unavailable=members.filter(({id})=>!syncAvailable(id));
    const reject=message=>{say(message);return Promise.resolve(false);};
    if(unavailable.length)return reject(t('Сцена не готова: ')+unavailable.map(({id})=>getScreenName(id)).join(', '));
    const appearance=scenePresentation(group);
    const specs=[],bindings=[],launch={runs:[],remaining:members.length,committed:false};
    for(const {id,screen} of members){
      const map=screen.battlemap&&!screen.battlemapWorld;
      const file=map?screen.battlemap.file:screen.visualFile;
      if(map&&(!file||screen.remote))return reject(t('Сцена не готова: ')+getScreenName(id));
      if(file?.missing||file&&!files.includes(file))return reject(t('Оригинальный файл недоступен: ')+file.name);
      const kind=map?'map':file?mediaKind(file):'clear';
      if(!['map','image','video','clear'].includes(kind))return reject(t('Сцена не готова: ')+getScreenName(id));
      specs.push({ids:[id],file,bus:'scene',options:{scene:{kind,replaceAudio:true,audio:{output:'default',...audioSettings(id,screen)},settings:{...appearance.visualSettings},frameId:appearance.frameId,...(map?{map:{document:screen.battlemap.doc,layerFiles:screen.battlemap.layerFiles||[],kind:screen.battlemap.kind||'image'}}:{})}},done:error=>{
        if(group.launch!==launch||!launch.committed)return;
        if(error){launch.failed=true;if(error!=='stop')say(t('Не удалось запустить сцену: ')+group.name);}
        const live=screens.get(id);if(live?.sceneCue===launch){
          delete live.sceneCue;
          live.sceneAtmospherePending=false;live.sceneVisualPending=false;if(map&&!error)live.battlemapConfirmed=true;
        }
        if(!--launch.remaining){group.launch=null;renderScreens();renderPlaylist();if(!launch.failed)say(t('Сцена запущена: ')+group.name);}
      }});
    }
    const containers=[group,...childGroups(group)];
    for(const [target,ids] of [...containers.map(g=>[g,groupTargetIds(g)]),...members.map(({id,screen})=>[screen,[id]])]){
      if(!ids.length||containers.includes(target)&&target.autoplay===false)continue;
      const track=target.playlistMode==='shuffle'?null:target.playlist.find(t=>!t.file.missing);
      const candidates=target.playlist.filter(t=>!t.file.missing&&files.includes(t.file)&&isAudio(t.file));
      if(target.playlist.length&&!candidates.length)return reject(t('Выберите доступный аудиофайл'));
      const chosen=candidates.includes(track)?track:target.playlistMode==='shuffle'?candidates[Math.floor(Math.random()*candidates.length)]:candidates[0];
      if(!chosen)continue;
      const spec=synchronizedTrackSpec(target,ids,chosen,0,containers.includes(target));
      const done=spec.done;spec.done=error=>{
        done(error);
        // Once committed, a playlist is an independent playback target. A
        // manual stop must not cancel other tracks or an ongoing transition.
        if(error&&error!=='stop'&&launch.committed)say(t(error)+' · '+chosen.file.name);
      };
      bindings.push({target,ids,chosen,spec,index:specs.length});specs.push(spec);
    }
    return new Promise(resolve=>{
      group.launch=launch;
      const abort=()=>cancelSceneLaunch(group);
      const settle=(error)=>{
        signal?.removeEventListener('abort',abort);
        if(error){if(group.launch===launch)group.launch=null;renderScreens();renderPlaylist();if(error!=='stop')say(t('Не удалось запустить сцену: ')+group.name);}
        resolve(!error);
      };
      const runs=syncPlayer.startBatch(specs,settle,runs=>{
        if(signal?.aborted||group.launch!==launch)throw Error('stop');
        commit(runs);
        for(const {id} of members){const live=screens.get(id);if(live)Object.assign(live,{sceneCue:launch,frameId:appearance.frameId,visualSettings:{...appearance.visualSettings}});}
        launch.committed=true;group.started=true;
        for(const {target,ids,chosen,spec,index} of bindings){
          const live=containers.includes(target)?target:screens.get(ids[0]);
          if(!containers.includes(target))live.sceneMusic=true;
          bindSynchronizedTrack(live,chosen,spec,runs[index]);
        }
        renderScreens();renderPlaylist();
      });
      if(!runs){settle('stop');return say(t('Сцена не готова: ')+group.name);}
      launch.runs=runs;
      signal?.addEventListener('abort',abort,{once:true});
      renderScreens();renderPlaylist();say(t('Подготовка сцены: ')+group.name);
    });
  }
  function updateGroupAudio(group){
    if(group.run)syncPlayer.volume(group.run,groupGain(group,'music'));
    for(const item of overlays.values())if(item.owner===group.id)syncPlayer.volume(item.run,item.volume*groupGain(group,item.bus)/100);
  }
  function fullyReplacedScenes(ids){
    const moved=new Set(ids);
    return [...screenGroups.values()].filter(g=>g.kind==='scene'&&groupTargetIds(g).length&&groupTargetIds(g).every(id=>moved.has(id)));
  }
  function removeGroupMember(id,retired=false){
    const group=groupOfScreen(id);
    if(group){
      const scene=ownerScene(group);
      group.ids=group.ids.filter(member=>member!==id);
      for(const container of new Set([group,scene].filter(Boolean))){
        if(!retired)updateContainerAudience(container);
        if(!groupTargetIds(container).length)stopGroupMusic(container);
      }
      syncGroupSelection();
    }
    if(!retired)syncPlayer.lost(id);
  }
  function releaseSceneVisual(id){
    const screen=screens.get(id);if(!screen?.sceneVisualPending)return;
    screen.sceneVisualPending=false;
    if(!screen.ready)return;
    visualSettings(id,screen);sendToScreen(id,{type:'SET_FRAME',frameId:screen.frameId||'original'});
    restoreScreenPresentation(id,screen);
  }
  function stopContainerPlayback(group){
    if(group.launch)cancelSceneLaunch(group);
    stopGroupMusic(group);
    for(const item of overlays.values())if(item.owner===group.id)syncPlayer.stop(item.run);
  }
  function updateContainerAudience(group){
    if(group.launch&&!group.launch.committed)cancelSceneLaunch(group);
    if(group.run)syncPlayer.updateMembers(group.run,groupTargetIds(group));
  }
  function moveGroupToScene(group,scene,target=null,after=false){
    if(group?.kind!=='group'||screenGroups.get(group.id)!==group||scene&&(scene.kind!=='scene'||screenGroups.get(scene.id)!==scene)||target===group)return false;
    const old=parentScene(group);
    if(old===scene){if(scene&&target)scene.children=insertScreen(scene.children,group,target,after);return true;}
    if(old){old.children=old.children.filter(child=>child!==group);updateContainerAudience(old);}
    if(scene){scene.children=insertScreen(scene.children,group,target,after);updateContainerAudience(scene);}
    else if(!old?.launch?.committed)for(const id of group.ids)releaseSceneVisual(id);
    syncGroupSelection();return true;
  }
  function deleteGroup(group){
    const committed=ownerScene(group)?.launch?.committed;
    if(group.kind==='group'&&parentScene(group))moveGroupToScene(group,null);
    if(group.launch)cancelSceneLaunch(group);
    if(!committed)for(const id of groupTargetIds(group))releaseSceneVisual(id);
    if(group.kind==='scene')group.children=[];
    stopGroupMusic(group);
    for(const item of overlays.values())if(item.owner===group.id)syncPlayer.stop(item.run);
    screenGroups.delete(group.id);
    forgetScreenEffects(group.id);forgetScreenPlaylistState(group.id);
    if(activeScreenId===group.id){activeScreenId=[...selectedScreenIds].find(id=>screens.has(id))||'controller';selectMusicTarget(activeScreenId);}
    syncGroupSelection();
  }
  function insertScreen(ids,id,target,after=false){
    const order=ids.filter(x=>x!==id),index=order.indexOf(target);
    order.splice(index<0?order.length:index+Number(after),0,id);return order;
  }
  function orderedScreenIds(){
    return [...[...screens.keys()].filter(id=>id!=='controller'&&!groupOfScreen(id)),...[...screenGroups.values()].filter(g=>!parentScene(g)).flatMap(groupTargetIds)];
  }
  function moveGroupMember(id,group,target=null,after=false){
    if(!screens.has(id)||id==='controller'||id===target||group&&screenGroups.get(group.id)!==group)return;
    const old=groupOfScreen(id);
    if(old===group&&group){group.ids=insertScreen(group.ids,id,target,after);syncGroupSelection();return;}
    if(!old&&!group&&!target)return;
    const oldScene=old&&ownerScene(old),newScene=group&&ownerScene(group);
    if(old&&old!==group&&!newScene&&!oldScene?.launch?.committed)releaseSceneVisual(id);
    if(old)old.ids=old.ids.filter(x=>x!==id);
    if(group)group.ids=insertScreen(group.ids,id,target,after);
    else{
      const ordered=insertScreen([...screens.keys()],id,target,after),entries=ordered.map(key=>[key,screens.get(key)]);
      screens.clear();for(const [key,screen] of entries)screens.set(key,screen);
    }
    for(const scene of new Set([oldScene,newScene].filter(Boolean)))if(scene.launch&&!scene.launch.committed)cancelSceneLaunch(scene);
    // Update each affected audience once, after the whole membership change.
    for(const container of new Set([old,group,...(oldScene!==newScene?[oldScene,newScene]:[])].filter(Boolean)))updateContainerAudience(container);
    syncGroupSelection();
  }
  function syncGroupSelection(){const group=groupFor(activeScreenId);if(group){selectedScreenIds.clear();for(const id of groupTargetIds(group))selectedScreenIds.add(id);}}
  function selectGroup(group){
    if(!group||!screenGroups.has(group.id))return;
    selectedScreenIds.clear();for(const id of groupTargetIds(group))selectedScreenIds.add(id);
    activeScreenId=group.id;screenAnchor=groupTargetIds(group)[0]||null;
    selectMusicTarget(group.id);inspectorTab='atmosphere';
    renderScreens();renderPlaylist();
  }
  // Creation never takes members away from another group or scene. Moving is explicit.
  function freeCreationTargets(ids=visualTargets()){
    return [...new Set(ids)].filter(id=>id!=='controller'&&screens.has(id)&&!screens.get(id).window?.closed&&!screens.get(id).remote?.closed&&!screens.get(id).webBusy&&!groupOfScreen(id));
  }
  async function createGroup(ids=visualTargets()){
    ids=freeCreationTargets(ids);
    const name=(await askDialog('Название группы','','Сохранить'))?.trim();
    if(!name)return;
    const group=makeGroup(name,[]);
    for(const id of freeCreationTargets(ids))moveGroupMember(id,group);
    selectGroup(group);
  }
  function captureGroupRows(groups,order,trackKeys,pads=()=>[]){
    return groups.map(g=>{
      const parent=groups.findIndex(scene=>childGroups(scene).includes(g));
      return {name:g.name,kind:g.kind,members:g.ids.map(id=>order.indexOf(id)),...(parent>=0?{parent,position:childGroups(groups[parent]).indexOf(g)}:{}),
        tracks:trackKeys(g.playlist),effects:pads(g.id),playlistMode:g.playlistMode,sceneId:g.sceneId,groupKey:g.groupKey,autoplay:g.autoplay!==false,
        audio:g.audioSettings,frameId:g.frameId,visualSettings:g.visualSettings,collapsed:!!g.collapsed};
    });
  }
  function captureGroups(trackKeys,pads=()=>[]){
    const order=[...screens.keys()].filter(id=>id!=='controller');
    return captureGroupRows([...screenGroups.values()],order,trackKeys,pads);
  }
  function restoredGroupConfig(row,resolveTracks){
    const kind=row.kind==='group'?'group':row.kind==='scene'||row.sceneId?'scene':'group';
    return {kind,sceneId:row.sceneId,groupKey:typeof row.groupKey==='string'&&row.groupKey?row.groupKey:undefined,collapsed:!!row.collapsed,autoplay:row.autoplay!==false,
      audioSettings:row.audio&&typeof row.audio==='object'&&!Array.isArray(row.audio)?JSON.parse(JSON.stringify(row.audio)):undefined,frameId:row.frameId||'original',visualSettings:{...visualDefaults,...row.visualSettings},
      playlistMode:['shuffle','sequence','single'].includes(row.playlistMode)?row.playlistMode:'sequence',
      playlist:resolveTracks(row.tracks).map(file=>({id:nextTrackId++,file,name:file.name}))};
  }
  function restoreGroups(saved,opened,resolveTracks,append=false,resolvePads=()=>[]){
    if(!append){
      for(const g of [...screenGroups.values()])deleteGroup(g);
      for(const id of [...overlays.keys()])syncPlayer.stop(id);
    }
    const rows=Array.isArray(saved)?saved:[],result=[];
    for(const row of rows){
      if(typeof row?.name!=='string'||!Array.isArray(row.members)||!Array.isArray(row.tracks)){result.push(null);continue;}
      const ids=[...new Set(row.members.filter(Number.isInteger).map(i=>opened[i]).filter(id=>id&&!groupOfScreen(id)))];
      if(!ids.length&&row.members.length){result.push(null);continue;}
      const config=restoredGroupConfig(row,resolveTracks),kind=config.kind;
      // Reopen the same saved template in its empty live container, never in an
      // unrelated container or a still-occupied instance of that template.
      const candidates=append?[...screenGroups.values()].filter(g=>g.kind===kind&&!groupTargetIds(g).length&&!parentScene(g)&&
        (kind==='group'&&row.groupKey?g.groupKey===row.groupKey:row.sceneId&&g.sceneId===row.sceneId)):[];
      const group=candidates.length===1?candidates[0]:makeGroup(row.name,ids,config);
      if(candidates.length===1){stopGroupMusic(group);if(kind==='scene')group.children=[];const key=group.groupKey;Object.assign(group,config,{name:row.name,ids:[...ids],shuffleBag:[]});if(kind==='group')group.groupKey=key||group.groupKey||crypto.randomUUID();}
      const pads=resolvePads(row.effects||[]);
      for(const file of resolveTracks(row.sounds||[]))pads.push({id:'effect-'+(++effectSerial),file,name:file.name,icon:effectIcons[0],volume:80,loop:false});
      effects.set(group.id,pads);result.push(group);
    }
    rows.map((row,i)=>({row,i})).sort((a,b)=>(a.row?.position??a.i)-(b.row?.position??b.i)).forEach(({row,i})=>{
      const child=result[i],parent=Number.isInteger(row?.parent)?result[row.parent]:null;
      if(child?.kind==='group'&&parent?.kind==='scene'&&!parentScene(child))parent.children.push(child);
    });
    return result;
  }
  const screenDragType='application/x-stageborn-screen',groupDragType='application/x-stageborn-group';
  const groupTools=(event,group)=>popupMenu(event,[
    [['edit','Переименовать',async()=>{const name=(await askDialog(group.kind==='scene'?'Название сцены':'Название группы',group.name,'Сохранить'))?.trim();if(name){group.name=name;renderScreens();renderPlaylist();}}],
     ['folder','Добавить выбранные экраны',()=>{for(const id of visualTargets())if(!groupTargetIds(group).includes(id))moveGroupMember(id,group);selectGroup(group);}],
     ['edit',group.kind==='scene'?'Сохранить сцену':'Сохранить группу',()=>saveScene(group,false)],
     ['edit',group.kind==='scene'?'Сохранить копию сцены':'Сохранить копию группы',()=>saveScene(group,true)]],
    ...(group.kind==='group'?[[...[...screenGroups.values()].filter(scene=>scene.kind==='scene'&&scene!==parentScene(group)).map(scene=>['folder',t('Добавить в сцену: ')+scene.name,()=>{moveGroupToScene(group,scene);renderScreens();renderPlaylist();}]),
      ['close','Исключить из сцены',()=>{moveGroupToScene(group,null);renderScreens();renderPlaylist();},!parentScene(group)]]]:[]),
    [['trash','Расформировать группу',()=>{deleteGroup(group);renderScreens();renderPlaylist();}]]
  ]);
  function acceptScreenDrop(node,group,target=null){
    const after=event=>{const r=node.getBoundingClientRect();return event.clientX>r.left+r.width/2;};
    const clear=()=>node.classList.remove('groupDrop','screenDropBefore','screenDropAfter');
    node.addEventListener('dragover',event=>{
      if(!event.dataTransfer.types.includes(screenDragType))return;
      event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='move';clear();
      node.classList.add(target?(after(event)?'screenDropAfter':'screenDropBefore'):'groupDrop');
    });
    node.addEventListener('dragleave',event=>{if(!node.contains(event.relatedTarget))clear();});
    node.addEventListener('drop',event=>{
      if(!event.dataTransfer.types.includes(screenDragType))return;
      event.preventDefault();event.stopPropagation();clear();
      moveGroupMember(event.dataTransfer.getData(screenDragType),group,target,target?after(event):false);renderScreens();renderPlaylist();
    });
  }
  function acceptGroupDrop(node,scene,target=null){
    node.addEventListener('dragover',event=>{
      if(!event.dataTransfer.types.includes(groupDragType))return;
      event.preventDefault();event.stopPropagation();event.dataTransfer.dropEffect='move';node.classList.add('groupDrop');
    });
    node.addEventListener('dragleave',event=>{if(!node.contains(event.relatedTarget))node.classList.remove('groupDrop');});
    node.addEventListener('drop',event=>{
      if(!event.dataTransfer.types.includes(groupDragType))return;
      event.preventDefault();event.stopPropagation();node.classList.remove('groupDrop');
      const r=node.getBoundingClientRect();
      if(moveGroupToScene(groupFor(event.dataTransfer.getData(groupDragType)),scene,target,event.clientY>r.top+r.height/2)){renderScreens();renderPlaylist();}
    });
  }
  function arrangeScreenGroups(){
    const cards=new Map([...screenSelector.querySelectorAll('[data-drop-screen]')].map(node=>[node.dataset.dropScreen,node]));
    const clearDrop=()=>{for(const node of screenSelector.querySelectorAll('.groupDrop,.screenDropBefore,.screenDropAfter'))node.classList.remove('groupDrop','screenDropBefore','screenDropAfter');};
    function sectionFor(group){
      const section=document.createElement('section');section.className='screenGroup';
      section.classList.toggle('activeGroup',activeScreenId===group.id);
      section.classList.toggle('nestedGroup',!!parentScene(group));
      const header=document.createElement('div');header.className='screenGroupHeader';
      const collapse=document.createElement('button');collapse.textContent=group.collapsed?'▸':'▾';collapse.setAttribute('aria-expanded',String(!group.collapsed));collapse.title=t('Свернуть или развернуть группу');
      collapse.onclick=()=>{group.collapsed=!group.collapsed;renderScreens();};
      const label=document.createElement('button');label.className='screenGroupName';label.textContent=(group.kind==='scene'?'▣ ':'▦ ')+group.name+' · '+groupTargetIds(group).length;label.title=t(group.kind==='scene'?'Сцена':'Группа');label.setAttribute('aria-pressed',String(activeScreenId===group.id));label.onclick=()=>selectGroup(group);
      if(group.kind==='group'){
        label.draggable=true;label.ondragstart=e=>{e.dataTransfer.setData(groupDragType,group.id);e.dataTransfer.effectAllowed='move';};label.ondragend=clearDrop;
        const parent=parentScene(group);if(parent)acceptGroupDrop(section,parent,group);
      }else acceptGroupDrop(section,group);
      const save=document.createElement('button');save.innerHTML='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 3h13l4 4v14H3V3zm3 0v7h10V3M7 21v-7h10v7"/></svg>';save.title=t(group.kind==='scene'?'Сохранить сцену':'Сохранить группу');save.setAttribute('aria-label',save.title);save.onclick=()=>saveScene(group,false);
      const menu=document.createElement('button');menu.textContent='⋯';menu.title=t('Управление группой');menu.onclick=()=>{const r=menu.getBoundingClientRect();groupTools({clientX:r.left,clientY:r.bottom},group);};
      header.append(collapse,label,save,menu);section.append(header);
      if(group.kind==='scene'){const launch=document.createElement('button');launch.type='button';launch.className='sceneLaunch';launch.textContent=t(group.launch?.committed?'Сцена запущена':group.launch?'Отменить запуск сцены':group.started?'Перезапустить сцену':'Запустить сцену').trim();launch.disabled=!!group.launch?.committed||!groupTargetIds(group).length;launch.onclick=()=>launchScene(group);section.append(launch);}
      const content=document.createElement('div');content.className='screenGroupMembers';content.hidden=!!group.collapsed;
      for(const id of group.ids){const card=cards.get(id);if(card)content.append(card);}
      for(const child of childGroups(group))content.append(sectionFor(child));
      if(!group.ids.length&&!childGroups(group).length){const empty=document.createElement('div');empty.className='emptyGroupDrop';empty.textContent=t(group.kind==='scene'?'Перетащите сюда экраны или группы':'Перетащите сюда экраны');content.append(empty);}
      section.append(content);acceptScreenDrop(section,group);return section;
    }
    for(const group of screenGroups.values())if(!parentScene(group))screenSelector.append(sectionFor(group));
    for(const [id,card] of cards){
      card.draggable=true;for(const img of card.querySelectorAll('img'))img.draggable=false;card.ondragend=clearDrop;card.ondragstart=e=>{e.dataTransfer.setData(screenDragType,id);e.dataTransfer.effectAllowed='move';};
      card.oncontextmenu=e=>{e.preventDefault();if(!selectedScreenIds.has(id))selectScreen(id);
        popupMenu(e,[[['folder','Создать группу',()=>createGroup()],...([...screenGroups.values()].filter(g=>g!==groupOfScreen(id)).map(g=>['folder',g.name,()=>{moveGroupMember(id,g);selectGroup(g);}]))],[['close','Исключить из группы',()=>{moveGroupMember(id,null);renderScreens();renderPlaylist();},!groupOfScreen(id)]]]);};
      acceptScreenDrop(card,groupOfScreen(id),id);
    }
    if(screenGroups.size){const free=document.createElement('div');free.className='ungroupDrop';free.textContent=t('Перетащите сюда экран или группу, чтобы исключить из контейнера');screenSelector.append(free);acceptScreenDrop(free,null);acceptGroupDrop(free,null);}
  }
  document.querySelector('#createGroup').onclick=()=>createGroup();
  document.querySelector('#createScene').onclick=()=>createScene();

  function renderOverlayControls(){
    const node=document.querySelector('#overlayControls');if(!node)return;
    node.replaceChildren();node.hidden=!overlays.size;
    for(const item of overlays.values()){
      const button=document.createElement('button');button.type='button';button.textContent='■ '+item.file.name+' · '+item.ids.map(getScreenName).join(', ');
      button.title=t('Остановить');button.onclick=()=>syncPlayer.stop(item.run);node.append(button);
    }
  }
  /* Сообщения от экранов */

  function sendScreenTheme(id){
    sendToScreen(id,{type:'SET_THEME',theme:window.stagebornUI.theme});
  }

  function sendScreenLanguage(id){
    if(id!=='controller')sendToScreen(id,{type:'SET_LANGUAGE',language:window.stagebornUI.language});
  }

  function restoreScreenPresentation(id,screen){
    // Restore only content explicitly assigned to this screen, never library selection.
    screen.restoring = false;
    const file = screen.visualFile;
    if(screen.sceneVisualPending)return file;
    if (screen.battlemap && !screen.battlemapWorld && !screen.remote) {
      screen.battlemapConfirmed=false;
      submitBattlemap(id,screen,{...screen.battlemap,layerFiles:screen.battlemap.layerFiles||[],kind:screen.battlemap.kind||'image'},ok=>{if(!ok)say('Экран не подтвердил карту. Повтори применение.');},true);
    } else if (file && !file.missing) {
      sendToScreen(id,{type:'OPEN_FILE',file,kind:mediaKind(file),name:file.name});
    } else {
      sendToScreen(id,{type:'CLEAR_SCREEN'});
      if (file?.missing) say(t('Оригинальный файл недоступен: ')+file.name);
    }
    return file;
  }

  function handleMessage(data) {

    if (!data || !data.type || !data.screenId) return;

    const screen = screens.get(data.screenId);
    if (!screen) return;

    if(data.type==='BATTLEMAP_VIEWPORT'){if(!screen.remote&&!screen.window?.closed&&Number.isFinite(data.width)&&Number.isFinite(data.height)&&data.width>0&&data.height>0&&data.width<=32768&&data.height<=32768){screen.battlemapViewport={width:data.width,height:data.height};if(typeof redrawBattlemapPreview==='function')redrawBattlemapPreview();}return;}
    if(data.type==='BATTLEMAP_FREEZE_ACK'){if(!screen.remote&&!screen.window?.closed&&typeof data.ok==='boolean'&&typeof data.frozen==='boolean'&&typeof battlemapFreezeCommands!=='undefined')battlemapFreezeCommands?.accept(data.screenId,data.requestId,data.ok);return;}
    if(data.type==='BATTLEMAP_ACK'){if(!screen.remote&&!screen.window?.closed&&typeof battlemapCommands!=='undefined')battlemapCommands?.accept(data.screenId,data.requestId,data.ok);return;}
    if(typeof data.type==='string'&&data.type.startsWith('SYNC_'))return syncPlayer.receive(data);
    if(typeof syncPlayer!=='undefined'&&(data.type==='READY'||(data.type==='NETWORK_PRESENCE'&&!data.online)||(data.type==='AUDIO_GATE'&&data.state!=='running')))syncPlayer.lost(data.screenId);
    if(data.type==='NETWORK_PAIR_REQUEST'){if(screen.remote)approveNetworkConnection(data.screenId,screen,data);return;}
    if(data.type==='NETWORK_PRESENCE'){if(!data.online){screen.ready=false;screen.audioGate='';renderScreens();renderPlaylist();}return;}
    if(data.type==='NETWORK_RESUMED'){if(screen.remote){if(!screen.everReady)return handleMessage({...data,type:'READY'});screen.ready=true;sendToScreen(data.screenId,{type:'AUDIO_GATE_QUERY'});renderScreens();renderPlaylist();}return;}
    if(data.type==='AUDIO_GATE'){screen.audioGate=data.state==='running'?'Звук активен':'Звук заблокирован';if(data.state==='running')syncPlayer.rejoin(data.screenId);renderScreens();return;}
    // The retired HTML audio player may report its STOP after a scene run is bound.
    if(screen.sceneMusic&&['MUSIC_TIME','AUDIO_ENDED','AUDIO_INTERRUPTED','AUDIO_BLOCKED','AUDIO_ERROR','AUDIO_PLAYING','AUDIO_PAUSED','AUDIO_STOPPED'].includes(data.type))return;
    if(data.type==='MUSIC_TIME'){screen.musicTime=data;if(data.screenId===musicId)updateMusicTime();return;}
    if(data.type==='EFFECT_STATUS'){let set=activeEffects.get(data.screenId);if(!set)activeEffects.set(data.screenId,set=new Set());if(data.playing)set.add(data.effectId);else set.delete(data.effectId);if(data.screenId===activeScreenId)renderEffects();return;}
    if(data.type==='ATMOSPHERE_STATUS'){screen.atmosphereStatus=data.text;for(const node of document.querySelectorAll('[data-atmosphere-status]'))if(node.dataset.atmosphereStatus===data.screenId)node.textContent=window.stagebornUI.status(data.text);return;}
    if (data.type === 'AUDIO_OUTPUT_STATUS') {
      screen.audioStatus=data.text;
      for(const node of document.querySelectorAll('[data-audio-status]')) if(node.dataset.audioStatus===data.screenId){const raw=audioDeviceError||data.text;node.textContent=window.stagebornUI.status(raw);node.hidden=!raw||raw==='Микшер активен';}
      return;
    }
    if (data.type === 'READY') {
      if(screen.remote)screen.audioGate='Звук заблокирован';
      if(!screen.remote&&screen.everReady){
        if(typeof battlemapFreezeCommands!=='undefined')battlemapFreezeCommands?.invalidate(data.screenId);
        if(typeof battlemapCommands!=='undefined')battlemapCommands?.invalidate(data.screenId);
        if(typeof battlemapEdit!=='undefined'&&battlemapEdit?.id===data.screenId){
          battlemapFreezeActive=false;battlemapEdit.thawRequested=false;battlemapEdit.closeRequested=false;battlemapEdit.liveFailed=false;
          freezeButton?.setAttribute('aria-pressed','false');
        }
      }
      screen.everReady=true;
      sendAudioSettings(data.screenId,screen);
      screen.ready = true;
      if(!screen.remote)syncPlayer.rejoin(data.screenId);
      sendScreenLanguage(data.screenId);
      sendScreenTheme(data.screenId);
      visualSettings(data.screenId,screen);
      if(!screen.sceneVisualPending)sendToScreen(data.screenId,{type:"SET_FRAME",frameId:screen.frameId || "original"});

      if (screen.name || screen.displayNumber) {
        sendToScreen(data.screenId, {
          type: 'RENAME_SCREEN',
          name: screen.name || getScreenName(data.screenId),
          defaultNumber: screen.name ? null : screen.displayNumber
        });
      }

      renderScreens();renderPlaylist();
      const file=restoreScreenPresentation(data.screenId,screen);
      if (data.screenId === activeScreenId && !file?.missing) {
        say(getScreenName(data.screenId) + t(' подключён.'));
      }

      return;
    }

    if (data.type === 'AUDIO_ENDED') {
      if (screen.playing && screen.currentTrackId === data.trackId) {
        playNextTrack(data.screenId);
      }
      return;
    }

    if (data.type === 'AUDIO_INTERRUPTED') {
      resetPlaybackState(screen);
      screen.shuffleBag = [];

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
        say('Музыка остановлена: на экран запущено видео.');
      }
      return;
    }

    if (data.type === 'AUDIO_BLOCKED') {
      screen.playing = false;
      screen.paused = true;

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
      }
      return;
    }

    if (data.type === 'AUDIO_ERROR') {
      screen.playing = false;
      screen.paused = false;

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
        say(window.stagebornUI.status(data.text || 'Ошибка воспроизведения музыки.'));
      }
      return;
    }

    if (data.type === 'AUDIO_PLAYING') {
      screen.playing = true;
      screen.paused = false;

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
      }
      return;
    }

    if (data.type === 'AUDIO_PAUSED') {
      screen.playing = false;
      screen.paused = true;

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
      }
      return;
    }

    if (data.type === 'AUDIO_STOPPED') {
      resetPlaybackState(screen);

      renderMusicTargets();
      if (data.screenId === musicId) {
        renderPlaylist();
      }
      return;
    }

    if (data.type === 'STATUS' && data.screenId === activeScreenId) {
      say(data.text);
    }
  }
  channel.addEventListener('message',event=>handleMessage(event.data));
  const localAudio=window.createLocalAudio(handleMessage);

  // Transient editor; existing session formats are unchanged.
  const battlemapCommands=globalThis.stagebornBattlemapCommand?.tracker();
  function submitBattlemap(id,screen,assignment,done,forceOpen=false){
    const api=globalThis.stagebornBattlemapCommand;
    if(!battlemapCommands||battlemapLocalTarget(id)!==screen)return false;
    const requestId=crypto.randomUUID();
    const update=!forceOpen&&!battlemapCommands.has(id)&&screen.battlemapConfirmed&&api.canUpdate(screen.battlemap,assignment);
    battlemapCommands.start(id,requestId,assignment,(ok,reason,value)=>{
      if(screens.get(id)!==screen)return;
      if(ok&&!screen.battlemapWorld){screen.battlemap=value;screen.battlemapConfirmed=true;renderScreens();
        if(battlemapEdit?.screen===screen&&battlemapEdit.doc.id===value.doc.id&&!battlemapFreezeActive&&battlemapTool)sendToScreen(id,battlemapToolMessage(value.doc.id));}
      else if(reason!=='superseded')screen.battlemapConfirmed=false;
      if(typeof refreshBattlemapEditor==='function')refreshBattlemapEditor();
      done?.(ok,reason);
    });
    sendToScreen(id,update?{type:'UPDATE_BATTLEMAP',requestId,document:assignment.doc}:{type:'OPEN_BATTLEMAP',requestId,document:assignment.doc,file:assignment.file,layerFiles:assignment.layerFiles,kind:assignment.kind});
    return true;
  }
  const battlemapDialog=document.querySelector('#battlemapDialog');
  // Animate actual bounds so the embedded native Web Source follows the host.
  function toggleWorkspaceSize(panel,button){
    const before=panel.getBoundingClientRect();
    panel.sizeAnimation?.cancel();
    const expanded=panel.classList.toggle('mapExpanded');
    button.setAttribute('aria-pressed',String(expanded));
    button.title=t(expanded?'Восстановить':'Развернуть');
    button.setAttribute('aria-label',button.title);
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const bounds=({left,top,width,height})=>({
      position:'fixed',inset:'auto',left:left+'px',top:top+'px',
      width:width+'px',height:height+'px',zIndex:1000,margin:'0px'
    });
    panel.sizeAnimation=panel.animate([bounds(before),bounds(panel.getBoundingClientRect())],
      {duration:220,easing:'ease-in-out'});
  }
  function showBattlemapEditor(){
    battlemapDialog.show();battlemapDialog.classList.remove('mapExpanded');
    const expand=document.querySelector('#mapExpand');
    expand.setAttribute('aria-pressed','false');
    expand.title=t('Развернуть');expand.setAttribute('aria-label',expand.title);
    syncBattlemapControlState();
    battlemapDialog.focus({preventScroll:true});
  }
  function syncBattlemapControlState(){
    for(const button of document.querySelectorAll('[data-battlemap-control]'))button.setAttribute('aria-expanded',String(battlemapDialog.open&&battlemapEdit?.id===button.dataset.battlemapControl));
  }
  function toggleLocalBattlemapEditor(id){
    if(battlemapDialog.open&&battlemapEdit?.id===id){minimizeBattlemap();return;}
    return editBattlemap(null,null,null,id);
  }
  battlemapDialog.addEventListener('close',()=>{
    syncBattlemapControlState();
    battlemapDialog.sizeAnimation?.cancel();
  });
  const battlemapForm=document.querySelector('#battlemapForm');
  let battlemapEdit=null,battlemapOpening=false;
  const battlemapPreview=document.querySelector('#battlemapPreview');
  const fogToggle=document.querySelector('#battlemapFogEnabled'),fogMode=document.querySelector('#battlemapFogMode');
  let fogPreviewMask=null,previewSurface=null;
  let battlemapTool=null,battlemapFreezeActive=false;
  const battlemapFreezeCommands=globalThis.stagebornBattlemapCommand?.tracker({timeout:15000});
  const freezeButton=document.querySelector('#battlemapFreeze');
  const pointerSoundStorageKey='stageborn.battlemap.pointerSound.v1';
  const pointerSoundNames=['ping','magic','chime'];
  function normalizePointerSoundSettings(value){return {enabled:value?.enabled===true,sound:pointerSoundNames.includes(value?.sound)?value.sound:'ping'};}
  function loadPointerSoundSettings(){try{return normalizePointerSoundSettings(JSON.parse(localStorage.getItem(pointerSoundStorageKey)||'null'));}catch{return normalizePointerSoundSettings(null);}}
  let pointerSoundSettings=loadPointerSoundSettings(),battlemapPointerSoundEventId=null;
  const pointerSoundEnabled=document.querySelector('#battlemapPointerSoundEnabled'),pointerSoundSelect=document.querySelector('#battlemapPointerSound');
  if(pointerSoundEnabled&&pointerSoundSelect){
    pointerSoundEnabled.checked=pointerSoundSettings.enabled;pointerSoundSelect.value=pointerSoundSettings.sound;
    const persistPointerSound=()=>{pointerSoundSettings=normalizePointerSoundSettings({enabled:pointerSoundEnabled.checked,sound:pointerSoundSelect.value});try{localStorage.setItem(pointerSoundStorageKey,JSON.stringify(pointerSoundSettings));}catch(error){console.warn('Pointer sound settings could not be saved',error);}};
    pointerSoundEnabled.addEventListener('change',persistPointerSound);pointerSoundSelect.addEventListener('change',persistPointerSound);
  }
  function battlemapToolMessage(mapId){return {type:'BATTLEMAP_TOOL',mapId,tool:battlemapTool,pointerSound:{...pointerSoundSettings},pointerSoundEventId:battlemapPointerSoundEventId};}
  function sendBattlemapTool(tool){
    if(!battlemapEdit)return;
    battlemapTool=globalThis.stagebornBattlemapTools.normalize(tool,battlemapEdit.doc);
    battlemapPointerSoundEventId=battlemapTool?.kind==='pointer'?(crypto.randomUUID?.()||String(Date.now())+'-'+Math.random()):null;
    const {id,screen,doc}=battlemapEdit;
    if((!battlemapFreezeActive||tool===null)&&!screen?.battlemapWorld&&screen?.battlemap?.doc.id===doc.id)sendToScreen(id,battlemapToolMessage(doc.id));
    paintBattlemapPreview();
  }
  function releaseBattlemapTools(){
    if(battlemapEdit?.screen){const {id,doc}=battlemapEdit;sendToScreen(id,{type:'BATTLEMAP_TOOL',mapId:doc.id,tool:null});battlemapFreezeCommands?.invalidate(id);sendToScreen(id,{type:'BATTLEMAP_FREEZE',show:false});}
    battlemapTool=null;battlemapFreezeActive=false;if(freezeButton){freezeButton.disabled=false;freezeButton.setAttribute('aria-pressed','false');}
  }
  if(freezeButton)freezeButton.onclick=()=>{
    if(!battlemapEdit?.screen||battlemapEdit.screen.battlemapWorld||!battlemapLocalTarget(battlemapEdit.id))return;
    const edit=battlemapEdit,id=edit.id;
    if(!battlemapFreezeCommands||battlemapFreezeCommands.has(id)||(!battlemapFreezeActive&&(battlemapCommands?.has(id)||!edit.screen.battlemapConfirmed)))return;
    hideBattlemapRuler();sendBattlemapTool(null);
    if(battlemapFreezeActive){edit.liveFailed=false;edit.thawRequested=true;freezeButton.disabled=true;flushBattlemapLive(edit);return;}
    sendBattlemapFreeze(edit,true);
  };
  function sendBattlemapFreeze(edit,show){
    const id=edit.id,requestId=crypto.randomUUID();
    edit.thawRequested=false;
    freezeButton.disabled=true;
    battlemapFreezeCommands.start(id,requestId,show,(ok,reason,value)=>{
      if(battlemapEdit!==edit||reason==='superseded')return;
      freezeButton.disabled=false;
      if(ok){battlemapFreezeActive=value;freezeButton.setAttribute('aria-pressed',String(value));if(value&&edit.closeRequested)edit.thawRequested=true;scheduleBattlemapLive();}
      else{edit.closeRequested=false;edit.thawRequested=false;battlemapError('Экран не подтвердил заморозку.');}
    });
    sendToScreen(id,{type:'BATTLEMAP_FREEZE',show,requestId});
  }
  const clearTool=document.querySelector('#battlemapClearTool');
  if(clearTool)clearTool.onclick=()=>sendBattlemapTool(null);
  let layerBitmaps=new Map(),layerFiles=new Map();
  function closeBattlemapResource(close){try{close?.();}catch(error){console.error('Battlemap editor cleanup failed',error);}}
  function releaseLayerBitmaps(){const images=layerBitmaps;layerBitmaps=new Map();layerFiles=new Map();for(const bitmap of images.values())closeBattlemapResource(()=>bitmap.close());}
  const layerList=document.querySelector('#battlemapLayers');
  function renderBattlemapLayers(){
    if(!layerList||!battlemapEdit)return;
    const expanded=new Set([...layerList.querySelectorAll('details[open]')].map(node=>node.dataset.layerId));
    layerList.replaceChildren();
    const api=globalThis.stagebornBattlemapLayers;
    for(const layer of api.ordered(battlemapEdit.doc)){
      const row=document.createElement('div');row.className='battlemapLayer';
      const name=document.createElement('span');name.textContent=layer.name;row.append(name);
      const edit=fn=>{try{battlemapEdit.doc=fn(readBattlemapFields(battlemapEdit.doc));battlemapEdit.liveFailed=false;renderBattlemapLayers();redrawBattlemapPreview();}catch{battlemapError('Недопустимые настройки карты.');}};
      const button=(label,fn,disabled=false)=>{const b=document.createElement('button');b.type='button';b.textContent=t(label);b.disabled=disabled;b.onclick=fn;row.append(b);};
      button(layer.visible?'Скрыть слой':'Показать слой',()=>edit(d=>api.change(d,layer.id,{visible:!layer.visible})),layer.locked);
      button(layer.locked?'Разблокировать слой':'Заблокировать слой',()=>edit(d=>api.change(d,layer.id,{locked:!layer.locked})));
      button('Выше',()=>edit(d=>api.move(d,layer.id,1)),layer.locked);
      button('Ниже',()=>edit(d=>api.move(d,layer.id,-1)),layer.locked);
      button('Удалить',()=>{if(layer.locked)return;edit(d=>api.remove(d,layer.id));if(!battlemapEdit.doc.layers.some(l=>l.id===layer.id)){const bitmap=layerBitmaps.get(layer.id);layerBitmaps.delete(layer.id);layerFiles.delete(layer.id);closeBattlemapResource(()=>bitmap?.close());}},layer.locked);
      const settings=document.createElement('details');settings.dataset.layerId=layer.id;settings.open=expanded.has(layer.id);
      const summary=document.createElement('summary');summary.textContent=t('Настройки слоя');settings.append(summary);row.append(settings);
      const labeled=(field,key)=>{const label=document.createElement('label');const caption=document.createElement('span');caption.textContent=t(key);label.append(caption,field);settings.append(label);};
      const opacity=document.createElement('input');opacity.type='number';opacity.min=0;opacity.max=100;opacity.step='any';opacity.value=layer.opacity*100;opacity.disabled=layer.locked;opacity.setAttribute('aria-label',t('Прозрачность слоя, %'));opacity.onchange=()=>edit(d=>api.change(d,layer.id,{opacity:opacity.valueAsNumber/100}));labeled(opacity,'Прозрачность слоя, %');
      for(const key of ['x','y','width','height']){const field=document.createElement('input');field.type='number';field.step='any';field.value=layer.bounds?.[key]??(key==='width'?battlemapEdit.doc.map.width:key==='height'?battlemapEdit.doc.map.height:0);field.disabled=layer.locked;field.setAttribute('aria-label',t({x:'Положение слоя X',y:'Положение слоя Y',width:'Ширина слоя',height:'Высота слоя'}[key]));field.onchange=()=>edit(d=>api.change(d,layer.id,{bounds:{...(layer.bounds||{x:0,y:0,width:d.map.width,height:d.map.height}),[key]:field.valueAsNumber}}));labeled(field,{x:'Положение слоя X',y:'Положение слоя Y',width:'Ширина слоя',height:'Высота слоя'}[key]);}
      layerList.append(row);
    }
  }
  const layerInput=document.querySelector('#battlemapLayerInput');
  if(layerInput)layerInput.onchange=async()=>{
    const file=layerInput.files[0],edit=battlemapEdit;layerInput.value='';if(!file||!edit||!/^image\/(png|jpeg|webp)$/.test(file.type))return;
    let bitmap;try{
      const persistent=await importBattlemapLayer(file);if(!persistent||battlemapEdit!==edit)return;
      bitmap=await globalThis.stagebornBattlemapAssets.bitmap(persistent);if(battlemapEdit!==edit)return;
      globalThis.stagebornBattlemapAssets.checkBudget(layerBitmaps.values(),bitmap);
      const id=crypto.randomUUID();edit.doc=globalThis.stagebornBattlemapLayers.add(readBattlemapFields(edit.doc),{id,assetId:id,name:(file.name||'Layer').slice(0,120),bounds:{x:0,y:0,width:bitmap.width,height:bitmap.height}});
      layerFiles.set(id,persistent);layerBitmaps.set(id,bitmap);bitmap=null;edit.liveFailed=false;renderBattlemapLayers();redrawBattlemapPreview();
    }catch{if(battlemapEdit===edit)battlemapError('Не удалось загрузить карту.');}finally{closeBattlemapResource(()=>bitmap?.close());}
  };
  if(layerList)window.stagebornUI.onLanguageChange(()=>renderBattlemapLayers());
  let battlemapBitmap=null,battlemapDrag=null,battlemapPreviewFrame=0,battlemapSourceClose=null,battlemapVideoStop=null;
  function releaseBattlemapSource(){const stop=battlemapVideoStop,close=battlemapSourceClose;battlemapVideoStop=null;battlemapSourceClose=null;battlemapBitmap=null;closeBattlemapResource(stop);closeBattlemapResource(close);}
  function previewViewport(){const width=battlemapPreview.clientWidth,height=battlemapPreview.clientHeight;return {width,height,x:0,y:0,scale:width&&height?1:0};}
  function previewScale(){return previewViewport().scale;}
  function previewPoint(x,y,v){const r=battlemapPreview.getBoundingClientRect();return {x:x-r.left-battlemapPreview.clientLeft-v.x,y:y-r.top-battlemapPreview.clientTop-v.y};}
  function previewView(doc){if(!battlemapEdit.gmView){const v=previewViewport();return battlemapEdit.gmView=globalThis.stagebornBattlemapGeometry.fitMapView(doc.map,v.width&&v.height?v:doc.map,0);}return {...battlemapEdit.gmView};}
  function setGmView(view){battlemapEdit.gmView={...view};paintBattlemapPreview();}
  function drawBattlemapMinimap(doc,v){
    const canvas=document.querySelector('#battlemapMinimap'),ctx=canvas?.getContext('2d');if(!ctx)return;
    const w=Math.max(1,Math.round(canvas.clientWidth)),h=Math.max(1,Math.round(canvas.clientHeight));if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
    const geo=globalThis.stagebornBattlemapGeometry,f=geo.fitViewport({width:canvas.width,height:canvas.height},doc.map);
    ctx.fillStyle='#17110d';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.save();try{ctx.translate(f.x,f.y);ctx.beginPath();ctx.rect(0,0,f.width,f.height);ctx.clip();ctx.drawImage(battlemapBitmap,0,0,f.width,f.height);
      ctx.beginPath();geo.viewportCorners(doc.view,battlemapEdit.screen?.battlemapViewport||doc.map).forEach((p,i)=>{const x=p.x*f.scale,y=p.y*f.scale;if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);});ctx.closePath();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
    }finally{ctx.restore();}
    document.querySelector('#mapZoomValue').textContent=Math.round(previewView(doc).zoom*100)+'%';
    document.querySelector('#mapGridShortcut')?.setAttribute('aria-pressed',String(doc.grid.visible&&doc.grid.type!=='none'));
  }
  let liveTimer=null;
  function scheduleBattlemapLive(){
    const edit=battlemapEdit;
    if(!edit?.screen||edit.screen.battlemapWorld||liveTimer!==null||edit.liveFailed||battlemapLocalTarget(edit.id)!==edit.screen)return;
    liveTimer=setTimeout(()=>{liveTimer=null;if(battlemapEdit===edit)flushBattlemapLive(edit);},50);
  }
  function flushBattlemapLive(edit){
    if(battlemapEdit!==edit||edit.screen?.battlemapWorld||battlemapLocalTarget(edit.id)!==edit.screen||battlemapCommands.has(edit.id)||battlemapFreezeCommands.has(edit.id)||edit.liveFailed)return;
    try{
      const doc=readBattlemapFields(edit.doc),assets=doc.layers.map(l=>({id:l.id,file:layerFiles.get(l.id)}));
      if(assets.some(a=>!globalThis.stagebornBattlemapAssets.available(a.file)))throw Error('missing layer');
      const assignment={file:edit.file,doc,layerFiles:assets,kind:edit.kind},api=globalThis.stagebornBattlemapCommand;
      const action=api.liveAction(edit.screen.battlemapConfirmed?edit.screen.battlemap:null,assignment,{thaw:edit.thawRequested});
      if(action==='thaw'){sendBattlemapFreeze(edit,false);return;}
      if(action!=='send'){if(edit.closeRequested){if(battlemapFreezeActive)sendBattlemapFreeze(edit,false);else battlemapDialog.close();}return;}
      battlemapError('Ожидание подтверждения экрана…');
      submitBattlemap(edit.id,edit.screen,assignment,(ok,reason)=>{
        if(battlemapEdit!==edit||reason==='superseded')return;
        edit.liveFailed=!ok;
        if(ok)edit.screen.battlemapCatalogId=edit.catalogId;
        if(!ok){edit.thawRequested=false;edit.closeRequested=false;refreshBattlemapEditor();}
        battlemapError(ok?'Карта подтверждена экраном.':'Экран не подтвердил карту. Повтори синхронизацию.');
        if(ok)scheduleBattlemapLive();
        else if(!edit.screen.battlemapConfirmed&&!edit.screen.battlemap){edit.screen.battlemapWorld=true;renderScreens();refreshBattlemapEditor();}
      });
    }catch{edit.liveFailed=true;edit.thawRequested=false;edit.closeRequested=false;if(!edit.screen.battlemapConfirmed&&!edit.screen.battlemap){edit.screen.battlemapWorld=true;renderScreens();}refreshBattlemapEditor();battlemapError('Недопустимые настройки карты.');}
  }
  function redrawBattlemapPreview(){
    scheduleBattlemapLive();
    paintBattlemapPreview();
    if(battlemapEdit){try{const state=globalThis.stagebornBattlemapFog.coverage(readBattlemapFields(battlemapEdit.doc));document.querySelector('#battlemapFogReset')?.setAttribute('aria-pressed',String(state==='hidden'));document.querySelector('#battlemapFogRevealAll')?.setAttribute('aria-pressed',String(state==='revealed'));}catch{}}
  }
  function paintBattlemapPreview(){
    if(!battlemapDialog.open||!battlemapPreview||!battlemapBitmap||!battlemapEdit||battlemapPreviewFrame)return;
    battlemapPreviewFrame=requestAnimationFrame(()=>{
      battlemapPreviewFrame=0;if(!battlemapDialog.open||!battlemapBitmap||!battlemapEdit)return;
      try{const doc=readBattlemapFields(battlemapEdit.doc),v=previewViewport();if(!v.width||!v.height)return;
        const d=Math.min(window.devicePixelRatio||1,2);const w=Math.round(battlemapPreview.clientWidth*d),h=Math.round(battlemapPreview.clientHeight*d);if(battlemapPreview.width!==w)battlemapPreview.width=w;if(battlemapPreview.height!==h)battlemapPreview.height=h;
        const ctx=battlemapPreview.getContext('2d');if(!ctx)return;ctx.setTransform(d,0,0,d,0,0);ctx.fillStyle='#302219';ctx.fillRect(0,0,battlemapPreview.clientWidth,battlemapPreview.clientHeight);ctx.strokeStyle='#806035';ctx.lineWidth=1;ctx.beginPath();for(let x=-battlemapPreview.clientHeight;x<battlemapPreview.clientWidth;x+=12){ctx.moveTo(x,0);ctx.lineTo(x+battlemapPreview.clientHeight,battlemapPreview.clientHeight);}ctx.stroke();ctx.save();ctx.translate(v.x,v.y);ctx.beginPath();ctx.rect(0,0,v.width,v.height);ctx.clip();
        if(!fogPreviewMask)fogPreviewMask=document.createElement('canvas');
        try{
          if(!previewSurface)previewSurface=document.createElement('canvas');
          const pw=Math.max(1,Math.round(v.width*d)),ph=Math.max(1,Math.round(v.height*d));
          if(previewSurface.width!==pw)previewSurface.width=pw;
          if(previewSurface.height!==ph)previewSurface.height=ph;
          const pc=previewSurface.getContext('2d');if(!pc)throw Error('preview canvas unavailable');
          pc.setTransform(pw/v.width,0,0,ph/v.height,0,0);
          globalThis.stagebornBattlemapPainter.paint(pc,battlemapBitmap,{...doc,view:previewView(doc)},v,{mask:fogPreviewMask,gmPreview:true,layerImages:layerBitmaps,tool:battlemapTool,language:window.stagebornUI.language});
          ctx.drawImage(previewSurface,0,0,v.width,v.height);
          const drag=battlemapDrag;if(drag&&['reveal','hide'].includes(drag.mode)){const geo=globalThis.stagebornBattlemapGeometry,view=previewView(doc),point=p=>geo.screenToMap(previewPoint(p.x,p.y,v),view,v);const points=globalThis.stagebornBattlemapFog.selection(drag.shape,point({x:drag.startX,y:drag.startY}),point(drag),doc.map,drag.trail.map(point),drag.square);if(points.length){ctx.beginPath();points.forEach((p,i)=>{const q=geo.mapToScreen(p,view,v);if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);});ctx.closePath();ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.setLineDash([5,3]);ctx.stroke();}}
        }finally{ctx.restore();}
        ctx.strokeStyle='#e0c17e';ctx.lineWidth=2;ctx.strokeRect(v.x+1,v.y+1,Math.max(0,v.width-2),Math.max(0,v.height-2));
        drawBattlemapMinimap(doc,v);
      }catch{}
      if(globalThis.stagebornBattlemapTools.pointerAnimating(battlemapTool))paintBattlemapPreview();
    });
  }
  function wheelPixels(event){return Math.max(-160,Math.min(160,event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?160:1)));}
  function wheelZoom(zoom,event){return Math.max(.01,Math.min(32,zoom*Math.exp(-wheelPixels(event)*.00085)));}
  function navigatePreview(event,mode){
    if(!battlemapEdit||!battlemapBitmap)return;
    try{const doc=readBattlemapFields(battlemapEdit.doc),v=previewViewport(),scale=previewScale();if(!scale)return;
      const geo=globalThis.stagebornBattlemapGeometry,view=previewView(doc),rect=battlemapPreview.getBoundingClientRect();
      let next;
      if(mode==='pan')next=geo.panView(view,v,event.dx,event.dy);
      else {const anchor=previewPoint(event.clientX,event.clientY,v);if(anchor.x<0||anchor.y<0||anchor.x>v.width||anchor.y>v.height)return;const zoom=mode==='zoom'?wheelZoom(view.zoom,event):view.zoom;
        // Anchor calculation uses preview-space scale, not the output zoom bounds.
        next=geo.anchoredView(view,v,anchor,zoom*scale,mode==='rotate'?((view.rotation+(event.deltaY>0?15:-15)+360)%360):view.rotation);}
      setGmView({...next,zoom:next.zoom/scale});
    }catch{}
  }
  if(battlemapPreview){
    document.querySelector('#mapSaveShortcut')?.addEventListener('click',()=>document.querySelector('#battlemapCatalogSave')?.click());
    const mini=document.querySelector('#battlemapMinimap');
    function changeCamera(action){
      if(!battlemapEdit)return;
      try{const doc=readBattlemapFields(battlemapEdit.doc),geo=globalThis.stagebornBattlemapGeometry,target=previewViewport(),current=previewView(doc);
        if(!target.width||!target.height)return;
        const view=action==='fit'?geo.fitMapView(doc.map,target,current.rotation):{...current,zoom:current.zoom*(action==='in'?1.2:1/1.2)};
        view.zoom=Math.max(.01,Math.min(32,view.zoom));setGmView(view);
      }catch{battlemapError('Недопустимые настройки карты.');}
    }
    for(const [id,action] of [['mapZoomIn','in'],['mapZoomOut','out'],['mapFit','fit']])document.querySelector('#'+id)?.addEventListener('click',()=>changeCamera(action));
    const miniWindow=document.querySelector('#battlemapMiniWindow'),miniDock=document.querySelector('#battlemapMiniDock'),miniToggle=document.querySelector('#battlemapMiniToggle'),miniHeader=miniWindow?.querySelector('span'),miniArea=miniDock?.parentElement;
    let miniDockSide='left',miniWindowDrag=null;
    function miniCollapseOffset(side,left,width,areaWidth,handleWidth){
      return side==='left'?handleWidth-width-left:areaWidth-handleWidth-left;
    }
    function syncMiniCollapseOffset(){
      if(!miniDock||!miniArea||!miniToggle)return;
      const left=parseFloat(miniDock.style.left)||0;
      const offset=miniCollapseOffset(miniDockSide,left,miniDock.offsetWidth,miniArea.clientWidth,miniToggle.offsetWidth);
      miniDock.style.setProperty('--mini-collapse-x',offset+'px');
    }
    function updateMiniDockSide(){
      if(!miniDock||!miniWindow||!miniArea)return;
      if(!miniDock.classList.contains('miniCollapsed')){
        const area=miniArea.getBoundingClientRect(),windowRect=miniWindow.getBoundingClientRect();
        miniDockSide=windowRect.left+windowRect.width/2<area.left+area.width/2?'left':'right';
      }
      miniDock.classList.toggle('miniDockLeft',miniDockSide==='left');miniDock.classList.toggle('miniDockRight',miniDockSide==='right');
      const closed=miniDock.classList.contains('miniCollapsed');
      miniToggle.textContent=closed?(miniDockSide==='left'?'›':'‹'):(miniDockSide==='left'?'‹':'›');
      miniToggle.setAttribute('aria-expanded',String(!closed));
      miniToggle.setAttribute('aria-label',closed?'Развернуть мини-карту':'Свернуть мини-карту');
      miniToggle.title=miniToggle.getAttribute('aria-label');syncMiniCollapseOffset();
    }
    function setMiniDockPosition(left,top){
      if(!miniDock||!miniWindow||!miniArea||miniDock.classList.contains('miniCollapsed'))return;
      const bounds=miniArea.getBoundingClientRect(),width=miniDock.offsetWidth,height=miniDock.offsetHeight;
      const maxLeft=Math.max(0,bounds.width-width),maxTop=Math.max(0,bounds.height-height);
      miniDock.style.left=Math.max(0,Math.min(maxLeft,left))+'px';miniDock.style.top=Math.max(0,Math.min(maxTop,top))+'px';
      miniDock.style.right='auto';miniDock.style.bottom='auto';updateMiniDockSide();
    }
    if(miniDock){miniDock.style.left='8px';miniDock.style.top='8px';}
    if(miniWindow)new ResizeObserver(()=>{setMiniDockPosition(parseFloat(miniDock.style.left)||0,parseFloat(miniDock.style.top)||0);paintBattlemapPreview();}).observe(miniWindow);
    if(miniArea)new ResizeObserver(()=>{setMiniDockPosition(parseFloat(miniDock.style.left)||0,parseFloat(miniDock.style.top)||0);syncMiniCollapseOffset();}).observe(miniArea);
    miniToggle?.addEventListener('click',()=>{
      const closed=miniDock.classList.contains('miniCollapsed');
      if(!closed)updateMiniDockSide();
      miniDock.classList.toggle('miniCollapsed',!closed);miniWindow.inert=!closed;if(closed)setMiniDockPosition(parseFloat(miniDock.style.left)||0,parseFloat(miniDock.style.top)||0);updateMiniDockSide();
    });
    miniHeader?.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.target.closest('button')||miniDock.classList.contains('miniCollapsed'))return;
      e.preventDefault();miniDock.setPointerCapture(e.pointerId);
      const dockRect=miniDock.getBoundingClientRect(),areaRect=miniArea.getBoundingClientRect();
      miniWindowDrag={id:e.pointerId,x:e.clientX,y:e.clientY,left:dockRect.left-areaRect.left,top:dockRect.top-areaRect.top};
      miniHeader.style.cursor='grabbing';
    });
    miniDock?.addEventListener('pointermove',e=>{
      if(miniWindowDrag?.id!==e.pointerId)return;
      setMiniDockPosition(miniWindowDrag.left+e.clientX-miniWindowDrag.x,miniWindowDrag.top+e.clientY-miniWindowDrag.y);
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])miniDock?.addEventListener(event,e=>{
      if(miniWindowDrag?.id!==e.pointerId)return;miniWindowDrag=null;miniHeader.style.cursor='grab';
    });
    updateMiniDockSide();
    function playerCamera(change){
      if(!battlemapEdit)return;
      try{const doc=readBattlemapFields(battlemapEdit.doc),geo=globalThis.stagebornBattlemapGeometry,target=battlemapEdit.screen?.battlemapViewport||doc.map;
        const view=change(doc,geo,target);view.zoom=Math.max(.01,Math.min(32,view.zoom));view.centerX=Math.max(-100000,Math.min(200000,view.centerX));view.centerY=Math.max(-100000,Math.min(200000,view.centerY));
        fillBattlemapFields({...doc,view});battlemapEdit.liveFailed=false;redrawBattlemapPreview();
      }catch(error){console.warn('Player camera:',error);battlemapError('Недопустимые настройки карты.');}
    }
    function playerAction(action){
      playerCamera((doc,geo,target)=>{const turn=action==='rotate-left'?-15:action==='rotate-right'||action==='rotate'?15:0;return action==='fit'?geo.fitMapView(doc.map,target,doc.view.rotation):turn?{...doc.view,rotation:(doc.view.rotation+turn+360)%360}:{...doc.view,zoom:doc.view.zoom*(action==='in'?1.15:1/1.15)};});
    }
    for(const button of miniWindow?.querySelectorAll('[data-player-camera]')||[])button.addEventListener('click',()=>playerAction(button.dataset.playerCamera));
    function miniPoint(e,doc,geo){
      const r=mini.getBoundingClientRect(),f=geo.fitViewport({width:mini.width,height:mini.height},doc.map);
      return {x:((e.clientX-r.left)*mini.width/r.width-f.x)/f.scale,y:((e.clientY-r.top)*mini.height/r.height-f.y)/f.scale};
    }
    let miniDrag=null;
    mini?.addEventListener('pointerdown',e=>{
      if(![0,1].includes(e.button)||!battlemapEdit||miniDrag)return;e.preventDefault();mini.focus();mini.setPointerCapture(e.pointerId);
      playerCamera((doc,geo,target)=>{const p=miniPoint(e,doc,geo);miniDrag={id:e.pointerId,p,view:{...doc.view}};return {...doc.view};});
    });
    mini?.addEventListener('pointermove',e=>{
      if(miniDrag?.id!==e.pointerId)return;
      playerCamera((doc,geo)=>{const p=miniPoint(e,doc,geo);return {...doc.view,centerX:miniDrag.view.centerX+p.x-miniDrag.p.x,centerY:miniDrag.view.centerY+p.y-miniDrag.p.y};});
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])mini?.addEventListener(type,e=>{if(miniDrag?.id===e.pointerId)miniDrag=null;});
    mini?.addEventListener('contextmenu',e=>{e.preventDefault();if(!miniDrag)return;const drag=miniDrag;miniDrag=null;if(mini.hasPointerCapture(drag.id))mini.releasePointerCapture(drag.id);playerCamera(()=>({...drag.view}));});
    mini?.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
    mini?.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();playerCamera(doc=>e.shiftKey?{...doc.view,rotation:(doc.view.rotation+(e.deltaY>0?15:345))%360}:{...doc.view,zoom:wheelZoom(doc.view.zoom,e)});},{passive:false});
    mini?.addEventListener('keydown',e=>{
      if(e.ctrlKey||e.altKey||e.metaKey)return;
      const key=e.key.toLowerCase(),delta={arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0],arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1]}[key],action={'+':'in','=':'in','-':'out',f:'fit',r:'rotate'}[key];
      if(!delta&&!action)return;e.preventDefault();e.stopPropagation();
      if(action){playerAction(action);return;}
      playerCamera((doc,geo,target)=>{const step=e.shiftKey?100:40;return geo.panView(doc.view,target,-delta[0]*step,-delta[1]*step);});
    });
    let fogShape='rectangle';
    function syncFogShapes(){const active=['hide','reveal'].includes(fogMode.value);for(const item of shapeButtons){item.disabled=!active;item.setAttribute('aria-pressed',String(active&&item.dataset.fogShape===fogShape));}}
    const shapeButtons=[...document.querySelectorAll('[data-fog-shape]')];
    for(const button of shapeButtons)button.addEventListener('click',()=>{fogShape=button.dataset.fogShape;syncFogShapes();});
    const editingTarget=e=>e.target?.closest?.('input,textarea,select,[contenteditable]');
    function cancelMapAction(){
      const drag=battlemapDrag;battlemapDrag=null;
      if(drag&&battlemapPreview.hasPointerCapture(drag.id))battlemapPreview.releasePointerCapture(drag.id);
      if(battlemapTool)sendBattlemapTool(null);
      paintBattlemapPreview();return !!drag;
    }
    battlemapDialog.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&(battlemapDrag||battlemapTool)){e.preventDefault();cancelMapAction();return;}
      if(e.key==='Escape'&&!editingTarget(e)){e.preventDefault();minimizeBattlemap();return;}
      if(editingTarget(e)||e.target===mini||e.altKey||e.metaKey)return;
      const key=e.key.toLowerCase();
      if(e.ctrlKey){if(key==='z'||key==='s'){e.preventDefault();document.querySelector(key==='z'?'#battlemapFogUndo':'#battlemapCatalogSave')?.click();}return;}
      const delta={arrowleft:[40,0],a:[40,0],arrowright:[-40,0],d:[-40,0],arrowup:[0,40],w:[0,40],arrowdown:[0,-40],s:[0,-40]}[key];
      if(delta){e.preventDefault();navigatePreview({dx:delta[0],dy:delta[1]},'pan');return;}
      const action={'+':'in','=':'in','-':'out',f:'fit'}[key];if(action){e.preventDefault();changeCamera(action);return;}
      if(/^[1-5]$/.test(key)){e.preventDefault();if(!e.repeat)toolButtons[Number(key)-1]?.click();}
    });
    battlemapPreview.addEventListener('contextmenu',e=>{e.preventDefault();cancelMapAction();});
    battlemapPreview.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
    function updateMeasure(drag,x,y){
      try{const doc=readBattlemapFields(battlemapEdit.doc),v=previewViewport(),view=previewView(doc),geo=globalThis.stagebornBattlemapGeometry;
        const point=(x,y)=>{const p=geo.screenToMap(previewPoint(x,y,v),view,v);return {x:Math.max(0,Math.min(doc.map.width,p.x)),y:Math.max(0,Math.min(doc.map.height,p.y))};};
        sendBattlemapTool({kind:'measure',a:point(drag.startX,drag.startY),b:point(x,y)});
      }catch{}
    }
    const toolButtons=[...document.querySelectorAll('[data-map-tool]')];
    for(const button of toolButtons)button.addEventListener('click',()=>{const mode=button.dataset.mapTool;fogMode.value=mode===fogMode.value&&['pointer','measure'].includes(mode)?'pan':mode;sendBattlemapTool(null);hideBattlemapRuler();for(const item of toolButtons)item.setAttribute('aria-pressed',String(item.dataset.mapTool===fogMode.value));syncFogShapes();});
    battlemapForm.addEventListener('stageborn-map-tools-reset',()=>{fogShape='rectangle';syncFogShapes();});
    syncFogShapes();
    document.querySelector('#mapUndoShortcut')?.addEventListener('click',()=>document.querySelector('#battlemapFogUndo')?.click());
    battlemapPreview.addEventListener('wheel',e=>{e.preventDefault();navigatePreview(e,e.shiftKey?'rotate':'zoom');},{passive:false});
    battlemapPreview.addEventListener('pointerdown',e=>{if(![0,1].includes(e.button)||!battlemapEdit||battlemapDrag)return;e.preventDefault();const v=previewViewport(),p=previewPoint(e.clientX,e.clientY,v);if(p.x<0||p.y<0||p.x>v.width||p.y>v.height)return;battlemapDrag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,shape:fogShape,trail:[],square:e.shiftKey,mode:e.button===1||e.ctrlKey?'pan':e.altKey?'pointer':fogMode?.value||'pan'};battlemapPreview.setPointerCapture(e.pointerId);if(battlemapDrag.mode==='measure')updateMeasure(battlemapDrag,e.clientX,e.clientY);});
    battlemapPreview.addEventListener('pointermove',e=>{if(battlemapDrag?.id!==e.pointerId)return;if(battlemapDrag.mode==='pan')navigatePreview({dx:e.clientX-battlemapDrag.x,dy:e.clientY-battlemapDrag.y},'pan');if(battlemapDrag.mode==='measure')updateMeasure(battlemapDrag,e.clientX,e.clientY);if(['reveal','hide'].includes(battlemapDrag.mode)){if(battlemapDrag.shape==='lasso')battlemapDrag.trail=globalThis.stagebornBattlemapFog.sampleTrail(battlemapDrag.trail,{x:e.clientX,y:e.clientY},{x:battlemapDrag.startX,y:battlemapDrag.startY});paintBattlemapPreview();}battlemapDrag.x=e.clientX;battlemapDrag.y=e.clientY;});
    battlemapPreview.addEventListener('pointerup',e=>{
      const drag=battlemapDrag;if(!drag||drag.id!==e.pointerId||drag.mode==='pan'||!battlemapEdit)return;
      try{const doc=readBattlemapFields(battlemapEdit.doc),v=previewViewport(),view=previewView(doc),rect=battlemapPreview.getBoundingClientRect(),geo=globalThis.stagebornBattlemapGeometry,fog=globalThis.stagebornBattlemapFog;
        const a=geo.screenToMap(previewPoint(drag.startX,drag.startY,v),view,v),b=geo.screenToMap(previewPoint(e.clientX,e.clientY,v),view,v);
        if(drag.mode==='pointer'||drag.mode==='measure'){
          const clamp=p=>({x:Math.max(0,Math.min(doc.map.width,p.x)),y:Math.max(0,Math.min(doc.map.height,p.y))});
          if(drag.mode==='measure')updateMeasure(drag,e.clientX,e.clientY);else sendBattlemapTool({kind:'pointer',a:clamp(b)});return;
        }
        const points=fog.selection(drag.shape,a,b,doc.map,drag.trail.map(p=>geo.screenToMap(previewPoint(p.x,p.y,v),view,v)),drag.square);if(!points.length)return;
        battlemapEdit.doc=fog.edit(doc,drag.mode,points,crypto.randomUUID());battlemapEdit.liveFailed=false;if(fogToggle)fogToggle.checked=true;redrawBattlemapPreview();
      }catch{battlemapError('Недопустимые настройки карты.');}
    });
    for(const event of ['pointerup','pointercancel','lostpointercapture'])battlemapPreview.addEventListener(event,e=>{if(battlemapDrag?.id!==e.pointerId)return;const drag=battlemapDrag;battlemapDrag=null;if(event!=='pointerup'&&drag.mode==='measure')sendBattlemapTool(null);paintBattlemapPreview();});
    new ResizeObserver(paintBattlemapPreview).observe(battlemapPreview);
    battlemapForm.addEventListener('input',()=>{if(battlemapEdit)battlemapEdit.liveFailed=false;redrawBattlemapPreview();});
  }
  const battlemapField=name=>battlemapForm.elements.namedItem(name);
  function battlemapLocalTarget(id){
    const screen=screens.get(id);
    return id!=='controller'&&screen?.ready&&!screen.remote&&!screen.window?.closed?screen:null;
  }
  function readBattlemapFields(doc){
    const n=name=>battlemapField(name).valueAsNumber;
    const grid=battlemapField('grid').value;
    const distance=battlemapField('gameMapDistance'),real=battlemapField('gameRealDistance'),unit=battlemapField('gameUnit');
    const calibration=distance&&real&&unit?{mapDistance:distance.valueAsNumber,realDistance:real.valueAsNumber,unit:unit.value}:doc.calibration;
    const measurement=battlemapField('gameMeasurement');if(measurement&&measurement.value!=='auto')calibration.measurement=measurement.value;else if(measurement)delete calibration.measurement;
    const next={...doc,calibration,fog:{...doc.fog,enabled:true},view:{centerX:n('centerX'),centerY:n('centerY'),zoom:n('zoom')/100,rotation:n('rotation')},
      grid:{...doc.grid,type:grid==='none'?'none':grid==='square'?'square':'hex',visible:grid!=='none',
        orientation:grid==='flat'?'flat':'pointy',cellSize:n('cellSize'),originX:n('originX'),originY:n('originY'),
        color:battlemapField('color').value,opacity:n('opacity')/100}};
    return globalThis.stagebornBattlemapDocument.normalizeMapDocument(next);
  }
  function fillBattlemapFields(doc){
    const values={grid:doc.grid.type==='hex'?doc.grid.orientation:doc.grid.type,cellSize:doc.grid.cellSize,
      originX:doc.grid.originX,originY:doc.grid.originY,color:doc.grid.color,opacity:doc.grid.opacity*100,
      zoom:doc.view.zoom*100,rotation:doc.view.rotation,centerX:doc.view.centerX,centerY:doc.view.centerY};
    if(battlemapField('gameMapDistance'))Object.assign(values,{gameMapDistance:doc.calibration.mapDistance,gameRealDistance:doc.calibration.realDistance,gameUnit:doc.calibration.unit});
    if(battlemapField('gameMeasurement'))values.gameMeasurement=doc.calibration.measurement||'auto';
    for(const [name,value] of Object.entries(values))battlemapField(name).value=value;
  }
  let battlemapStatus='';
  function battlemapError(message){battlemapStatus=message;document.querySelector('#battlemapError').textContent=t(message);}
  function refreshBattlemapEditor(){
    if(!battlemapEdit)return;
    const {id,screen,file}=battlemapEdit;
    document.querySelector('#battlemapTarget').textContent=(screen?getScreenName(id):t('Подготовка карты без экрана'))+' — '+file.name;
    const connected=!!screen&&battlemapLocalTarget(id)===screen;
    const apply=document.querySelector('#battlemapApply');if(apply){apply.disabled=!connected||screen.webMode==='battle'||battlemapCommands?.has(id)||battlemapFreezeCommands?.has(id);apply.textContent=t(screen?.battlemapWorld?'Запустить':'Повторить синхронизацию');}
    for(const key of ['#battlemapRuler']){const node=document.querySelector(key);if(node)node.disabled=!connected||!!screen?.battlemapWorld;}
    if(freezeButton)freezeButton.disabled=!!battlemapEdit.thawRequested||!!screen?.battlemapWorld||!connected||battlemapFreezeCommands?.has(id)||(!battlemapFreezeActive&&(battlemapCommands?.has(id)||!screen?.battlemapConfirmed));
    const status=document.querySelector('#battlemapConnection');
    if(status){status.textContent=t(connected?'Экран подключён':'Нет подключения к экрану');status.dataset.connected=String(connected);}
    battlemapError(battlemapStatus);
    redrawBattlemapPreview();
  }
  if(battlemapPreview)window.stagebornUI.onLanguageChange(()=>{refreshBattlemapEditor();renderBattlemapLayers();});
  function defaultBattlemapDocument(file,width,height,viewport){
    const doc=globalThis.stagebornBattlemapDocument.createMapDocument({id:crypto.randomUUID(),name:(file.name||'Map').slice(0,120),width,height});
    const view=globalThis.stagebornBattlemapGeometry.fitMapView(doc.map,viewport||doc.map,0);doc.view={...view,zoom:Math.max(.01,Math.min(32,view.zoom))};
    return globalThis.stagebornBattlemapFog.enable(doc,crypto.randomUUID());
  }
  async function openMapSource(file){
    if(isVideo(file))return globalThis.stagebornBattlemapVideo.preview(file);
    const image=await globalThis.stagebornBattlemapAssets.bitmap(file);
    return {image,width:image.width,height:image.height,close:()=>image.close()};
  }
  async function editBattlemap(event=null,prepared=null,catalogId=null,targetId=null,enterBattle=false){
    if(battlemapOpening||battlemapDialog.open)return;
    if(battlemapEdit){
      if(!prepared&&battlemapEdit.id===targetId){battlemapEdit.minimized=false;showBattlemapEditor();refreshBattlemapEditor();return;}
      say(t('Сначала заверши работу с текущим редактором карты.'));return;
    }
    const ids=targetId?[targetId]:visualTargets(),id=ids[0],screen=ids.length===1?battlemapLocalTarget(id):null;
    // Draft preparation does not require a player display.
    if(!prepared&&typeof selectedMapId!=='undefined'&&selectedMapId&&(!screen?.battlemap||screen.battlemapWorld||selectedMapId!==screen.battlemapCatalogId)){loadPreparedBattlemap(selectedMapId,targetId,enterBattle);return;}
    // Only a catalog selection or an existing map assignment can supply a base.
    const existing=prepared||screen?.battlemap;
    const file=existing?.file;
    if(!existing?.doc || !globalThis.stagebornBattlemapAssets.available(file) ||
       !(isImage(file)||isVideo(file)) || existing.kind!==mediaKind(file)){
      openBattlemapCatalog(targetId,enterBattle);
      return;
    }
    if(!prepared)catalogId=screen.battlemapCatalogId;
    let doc=existing.doc;
    battlemapOpening=true;
    const kind=existing.kind;
    let source;
    try{
      source=await openMapSource(file);
      doc=globalThis.stagebornBattlemapFog.enable(doc,crypto.randomUUID());
      if(screen&&battlemapLocalTarget(id)!==screen)return;
      releaseLayerBitmaps();
      if(existing?.file===file){for(const item of existing.layerFiles||[]){const bitmap=await globalThis.stagebornBattlemapAssets.bitmap(item.file);try{globalThis.stagebornBattlemapAssets.checkBudget(layerBitmaps.values(),bitmap);}catch(error){bitmap.close();throw error;}layerBitmaps.set(item.id,bitmap);layerFiles.set(item.id,item.file);}}
      if(screen&&battlemapLocalTarget(id)!==screen){releaseLayerBitmaps();return;}
      battlemapEdit={id:screen?id:null,screen,file,doc,kind,catalogId,gmView:null};if(screen){screen.battlemapWorld=!enterBattle&&(screen.battlemapWorld!==false||!screen.battlemapConfirmed);screen.battleSource='local';}
      if(screen)sendToScreen(id,{type:'BATTLEMAP_VIEWPORT_REQUEST'});
      battlemapBitmap=source.image;battlemapSourceClose=source.close;source=null;
      fillBattlemapFields(doc);if(fogToggle)fogToggle.checked=doc.fog.enabled;if(fogMode){fogMode.value='pan';battlemapForm.dispatchEvent(new Event('stageborn-map-tools-reset'));}for(const button of document.querySelectorAll('[data-map-tool]'))button.setAttribute('aria-pressed',String(button.dataset.mapTool==='pan'));battlemapField('pixelsPerMm').value='';if(battlemapField('measuredMm'))battlemapField('measuredMm').value='';
      refreshBattlemapEditor();
      if(catalogButton){document.querySelector('#battlemapCatalogName').value=mapCatalog.get(catalogId)?.name||doc.name;}
      battlemapEdit.savedSignature=catalogId?battlemapSignature(battlemapEdit):null;
      battlemapError('');showBattlemapEditor();renderBattlemapLayers();refreshBattlemapEditor();
      if(kind==='video'){battlemapVideoStop=globalThis.stagebornBattlemapVideo.watch(battlemapBitmap,paintBattlemapPreview);battlemapBitmap.play().catch(()=>{});}
    }catch{releaseLayerBitmaps();releaseBattlemapSource();battlemapEdit=null;say('Не удалось загрузить карту.');}
    finally{battlemapOpening=false;closeBattlemapResource(()=>source?.close());}
  }
  function openBattlemapCatalog(targetId,enterBattle=false){
    if(!mapCatalog)return;
    const items=mapCatalog.list();
    if(!items.length){
      say('В медиатеке выбери изображение или видео и нажми ПКМ → Сделать боевой картой.');
      return;
    }
    const dialog=document.createElement('dialog');
    dialog.className='mapPicker';
    dialog.setAttribute('aria-label',t('Подготовленные карты'));
    const panel=document.createElement('section');
    panel.className='panel';
    const column=document.createElement('div');
    column.className='library-column';
    const source=document.querySelector('#filesMaps');
    const heading=source.previousElementSibling.cloneNode(true);
    const list=document.createElement('div');
    list.className=source.className;
    column.append(heading,list);
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries)if(entry.isIntersecting){
        observer.unobserve(entry.target);
        thumbQueue.push(entry.target);
      }
      runThumbQueue();
    },{root:list,rootMargin:'100px'});
    dialog.addEventListener('close',()=>observer.disconnect(),{once:true});
    for(const item of items.sort((a,b)=>naturalOrder.compare(a.name,b.name))){
      const card=preparedMapCard(item,observer);
      if(mapMissing(item)){
        card.setAttribute('aria-disabled','true');
        card.tabIndex=-1;
      }else{
        card.onclick=()=>{dialog.close();loadPreparedBattlemap(item.id,targetId,enterBattle);};
        card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();card.click();}};
      }
      list.append(card);
    }
    const cancel=document.createElement('button');
    cancel.textContent=t('Закрыть');
    cancel.onclick=()=>dialog.close();
    panel.append(column,cancel);
    dialog.append(panel);
    document.body.append(dialog);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    dialog.showModal();
  }
  const catalogButton=document.querySelector('#battlemapCatalogLoad');
  const mapCatalog=catalogButton?globalThis.stagebornBattlemapCatalog.open(localStorage):null;
  async function launchPreparedBattlemap(id,screen,catalogId){
    if(battlemapLocalTarget(id)!==screen||screen.webMode==='battle'||battlemapCommands.has(id)||!libraryReady||pendingWrites)return false;
    try{
      const item=mapCatalog.get(catalogId);if(!item)throw Error('missing map');
      const assignment=globalThis.stagebornBattlemapPersistence.resolve(item.map,new Map(files.map(f=>[fileKeys.get(f),f])),mediaKind);
      assignment.doc=globalThis.stagebornBattlemapFog.enable(assignment.doc,crypto.randomUUID());
      if(battlemapEdit){if(battlemapEdit.screen!==screen)return false;if(!await requestBattlemapClose({preserveBattle:true}))return false;}
      if(battlemapLocalTarget(id)!==screen||battlemapCommands.has(id))return false;
      const previous={world:screen.battlemapWorld,source:screen.battleSource,map:screen.battlemap,confirmed:screen.battlemapConfirmed,catalogId:screen.battlemapCatalogId};
      const restore=()=>{screen.battlemapWorld=previous.world;screen.battleSource=previous.source;screen.battlemap=previous.map;screen.battlemapConfirmed=previous.confirmed;screen.battlemapCatalogId=previous.catalogId;};
      screen.battleSource='local';screen.battlemapWorld=false;
      const started=submitBattlemap(id,screen,assignment,(ok,reason)=>{if(ok)screen.battlemapCatalogId=catalogId;else if(reason!=='superseded'){restore();if(reason==='timeout')screen.battlemapConfirmed=false;say('Экран не подтвердил карту. Повтори синхронизацию.');}renderScreens();},true);
      if(!started)restore();
      renderScreens();return started;
    }catch{say('Не удалось восстановить карту: проверь оригиналы в медиатеке.');return false;}
  }
  function loadPreparedBattlemap(id,targetId,enterBattle=false){
    if(!libraryReady||pendingWrites)return say('Дождись готовности медиатеки.');
    const item=mapCatalog.get(id);if(!item)return;
    try{const lookup=new Map(files.map(f=>[fileKeys.get(f),f]));const prepared=globalThis.stagebornBattlemapPersistence.resolve(item.map,lookup,mediaKind);
      if(battlemapEdit){const edit=battlemapEdit,target=targetId??edit.id;requestBattlemapClose({preserveBattle:true}).then(ok=>{if(ok)setTimeout(()=>editBattlemap(null,prepared,item.id,target,enterBattle),0);});}
      else editBattlemap(null,prepared,item.id,targetId,enterBattle);
    }catch{say('Не удалось восстановить карту: проверь оригиналы в медиатеке.');}
  }
  if(catalogButton){
    catalogButton.onclick=()=>{if(battlemapEdit)openBattlemapCatalog(battlemapEdit.id);};
    document.querySelector('#battlemapCatalogSave').onclick=()=>{
      if(!battlemapEdit||!libraryReady||pendingWrites)return;
      try{
        const name=document.querySelector('#battlemapCatalogName').value.trim();
        if(!name||name.length>120)throw Error('invalid name');
        const edit=battlemapEdit,doc=readBattlemapFields(edit.doc);
        const assignment={file:edit.file,doc,kind:edit.kind,layerFiles:doc.layers.map(l=>({id:l.id,file:layerFiles.get(l.id)}))};
        const id=edit.catalogId||crypto.randomUUID();
        const map=globalThis.stagebornBattlemapPersistence.serialize(assignment,f=>files.includes(f)?fileKeys.get(f):null);
        mapCatalog.updateMap(id,name,map);edit.catalogId=id;edit.savedSignature=battlemapSignature(edit);filterMedia();battlemapError('Карта сохранена в каталоге.');
      }catch{battlemapError('Не удалось сохранить каталог карт.');}
    };
    document.querySelector('#battlemapCatalogCopy').onclick=()=>{if(battlemapEdit){const edit=battlemapEdit,previous=edit.catalogId;edit.catalogId=null;document.querySelector('#battlemapCatalogSave').click();if(!edit.catalogId)edit.catalogId=previous;}};
  }
  const fogUndo=document.querySelector('#battlemapFogUndo'),fogReset=document.querySelector('#battlemapFogReset');
  if(fogUndo)fogUndo.onclick=()=>{if(!battlemapEdit)return;try{battlemapEdit.doc=globalThis.stagebornBattlemapFog.undo(readBattlemapFields(battlemapEdit.doc));battlemapEdit.liveFailed=false;redrawBattlemapPreview();}catch{battlemapError('Недопустимые настройки карты.');}};
  if(fogReset)fogReset.onclick=()=>{if(!battlemapEdit)return;try{battlemapEdit.doc=globalThis.stagebornBattlemapFog.reset(readBattlemapFields(battlemapEdit.doc));battlemapEdit.liveFailed=false;if(fogToggle)fogToggle.checked=true;redrawBattlemapPreview();}catch{battlemapError('Недопустимые настройки карты.');}};
  const revealAll=document.querySelector('#battlemapFogRevealAll');
  if(revealAll)revealAll.onclick=()=>{if(!battlemapEdit)return;try{const doc=readBattlemapFields(battlemapEdit.doc),fog=globalThis.stagebornBattlemapFog;const points=fog.rectangle({x:0,y:0},{x:doc.map.width,y:doc.map.height},doc.map);battlemapEdit.doc=fog.edit(doc,'reveal',points,crypto.randomUUID());battlemapEdit.liveFailed=false;if(fogToggle)fogToggle.checked=true;redrawBattlemapPreview();}catch{battlemapError('Недопустимые настройки карты.');}};
  document.querySelector('#mapExpand')?.addEventListener('click',event=>{
    toggleWorkspaceSize(battlemapDialog,event.currentTarget);
    paintBattlemapPreview();
  });
  document.querySelector('#mapGridShortcut')?.addEventListener('click',()=>{
    if(!battlemapEdit)return;
    const grid=battlemapField('grid');
    if(grid.value==='none')grid.value=battlemapEdit.lastGridType||'square';
    else{battlemapEdit.lastGridType=grid.value;grid.value='none';}
    battlemapEdit.liveFailed=false;redrawBattlemapPreview();
  });
  
  let battlemapRulerVisible=false;
  const rulerButton=document.querySelector('#battlemapRuler');
  const measureButton=document.querySelector('#battlemapMeasure');
  function hideBattlemapRuler(){
    if(battlemapRulerVisible&&battlemapEdit)sendToScreen(battlemapEdit.id,{type:'BATTLEMAP_RULER',show:false});
    battlemapRulerVisible=false;rulerButton?.setAttribute('aria-pressed','false');
  }
  if(rulerButton)rulerButton.onclick=()=>{
    if(!battlemapEdit?.screen||battlemapEdit.screen.battlemapWorld||!battlemapLocalTarget(battlemapEdit.id)||battlemapFreezeActive)return;
    if(battlemapRulerVisible){hideBattlemapRuler();return;}
    sendToScreen(battlemapEdit.id,{type:'BATTLEMAP_RULER',show:true});
    battlemapRulerVisible=true;rulerButton.setAttribute('aria-pressed','true');
  };
  if(measureButton)measureButton.onclick=()=>{
    const mm=battlemapField('measuredMm').valueAsNumber;
    if(!Number.isFinite(mm)||mm<=0){battlemapError('Недопустимые настройки карты.');return;}
    battlemapField('pixelsPerMm').value=400/mm;hideBattlemapRuler();
    document.querySelector('#battlemapCalibrate').click();
  };
  function battlemapSignature(edit){
    const doc=readBattlemapFields(edit.doc);
    return JSON.stringify({doc,name:document.querySelector('#battlemapCatalogName').value.trim(),layers:doc.layers.map(l=>fileKeys.get(layerFiles.get(l.id))??null)});
  }
  function confirmBattlemapClose(edit){
    if(edit.savedSignature!==null){try{if(edit.savedSignature===battlemapSignature(edit))return Promise.resolve(true);}catch{}}
    return new Promise(resolve=>{
      const dialog=document.createElement('dialog');dialog.className='battleSourceDialog';
      const heading=document.createElement('h2');heading.textContent=t('Несохранённые изменения');
      const message=document.createElement('p');message.textContent=t('Сохранить изменения карты перед закрытием?');
      const actions=document.createElement('div');actions.className='dialogActions';
      for(const [label,value] of [['Отмена','cancel'],['Не сохранять','discard'],['Сохранить','save']]){
        const button=document.createElement('button');button.type='button';button.textContent=t(label);button.onclick=()=>dialog.close(value);actions.append(button);
      }
      dialog.append(heading,message,actions);document.body.append(dialog);
      dialog.addEventListener('close',()=>{const choice=dialog.returnValue;dialog.remove();
        if(choice==='save'){
          document.querySelector('#battlemapCatalogSave').click();
          try{resolve(edit.savedSignature!==null&&edit.savedSignature===battlemapSignature(edit));}catch{resolve(false);}
        }else resolve(choice==='discard');
      },{once:true});dialog.showModal();
    });
  }
  async function requestBattlemapClose(options={}){
    const preserveBattle=options.preserveBattle===true;
    const current=battlemapEdit;
    if(preserveBattle&&current?.screen&&(battlemapCommands.has(current.id)||battlemapFreezeCommands.has(current.id)||battlemapFreezeActive)){battlemapError('Сначала заверши синхронизацию карты и отключи заморозку.');return false;}
    if(current){if(current.confirmingClose)return false;current.confirmingClose=true;try{if(!await confirmBattlemapClose(current)||battlemapEdit!==current)return false;}catch{battlemapError('Недопустимые настройки карты.');return false;}finally{current.confirmingClose=false;}}

    const edit=battlemapEdit;
    if(preserveBattle&&edit?.screen){if(battlemapCommands.has(edit.id)||battlemapFreezeCommands.has(edit.id)||battlemapFreezeActive)return false;hideBattlemapRuler();releaseBattlemapTools();}
    if(!preserveBattle&&edit?.screen&&battlemapLocalTarget(edit.id)===edit.screen){
      if(!edit.screen.battlemapWorld)switchLocalBattlemapWorld(edit.id,edit.screen);
      delete edit.screen.battlemap;delete edit.screen.battlemapConfirmed;delete edit.screen.battlemapCatalogId;edit.screen.battlemapWorld=true;
    }
    if(edit)discardBattlemapEditor(edit.id);else battlemapDialog.close();
    renderScreens();return true;
  }
  function discardBattlemapEditor(id){
    if(battlemapEdit?.id!==id)return;
    if(liveTimer!==null){clearTimeout(liveTimer);liveTimer=null;}
    battlemapEdit=null;battlemapFreezeActive=false;battlemapTool=null;battlemapRulerVisible=false;battlemapDrag=null;
    releaseLayerBitmaps();releaseBattlemapSource();fogPreviewMask=null;previewSurface=null;
    if(battlemapPreviewFrame)cancelAnimationFrame(battlemapPreviewFrame);battlemapPreviewFrame=0;
    if(battlemapDialog.open)battlemapDialog.close();
  }
  function minimizeBattlemap(){
    if(!battlemapEdit||battlemapEdit.minimized)return;
    battlemapEdit.minimized=true;battlemapDrag=null;hideBattlemapRuler();if(battlemapTool)sendBattlemapTool(null);battlemapDialog.close();
  }
  function switchLocalBattlemapWorld(id,screen){
    if(battlemapLocalTarget(id)!==screen)return;
    if(screen.battlemapWorld){
      if(!screen.battlemap&&battlemapEdit?.id!==id)return;
      screen.battleSource='local';screen.battlemapWorld=false;
      if(battlemapEdit?.id===id){battlemapEdit.liveFailed=false;flushBattlemapLive(battlemapEdit);}
      else if(screen.battlemap)submitBattlemap(id,screen,screen.battlemap,()=>{},true);
      renderScreens();return;
    }
    screen.battlemapWorld=true;
    if(battlemapEdit?.id===id){battlemapEdit.liveFailed=false;battlemapEdit.thawRequested=false;battlemapEdit.closeRequested=false;hideBattlemapRuler();releaseBattlemapTools();}
    const assignment=screen.battlemap;
    const file=screen.visualFile;
    sendToScreen(id,file&&!file.missing?{type:'OPEN_FILE',file,kind:mediaKind(file),name:file.name}:{type:'CLEAR_SCREEN'});
    screen.battlemap=assignment;screen.battlemapConfirmed=false;renderScreens();
  }
  document.querySelector('#battlemapCancel').onclick=requestBattlemapClose;
  document.querySelector('#battlemapMinimize')?.addEventListener('click',minimizeBattlemap);
  battlemapDialog.addEventListener('cancel',event=>{event.preventDefault();minimizeBattlemap();});
  battlemapDialog.addEventListener('close',()=>{if(battlemapDialog.open||battlemapEdit?.minimized)return;if(liveTimer!==null){clearTimeout(liveTimer);liveTimer=null;}hideBattlemapRuler();releaseBattlemapTools();releaseLayerBitmaps();battlemapEdit=null;releaseBattlemapSource();fogPreviewMask=null;previewSurface=null;battlemapDrag=null;if(battlemapPreviewFrame)cancelAnimationFrame(battlemapPreviewFrame);battlemapPreviewFrame=0;});
  document.querySelector('#battlemapCalibrate').onclick=()=>{
    try{
      const grid=battlemapField('grid').value;
      if(grid==='none')throw Error('grid');
      const size=battlemapField('cellSize').valueAsNumber*(grid==='square'?1:Math.sqrt(3));
      const zoom=globalThis.stagebornBattlemapGeometry.physicalZoom(size,battlemapField('millimeters').valueAsNumber,battlemapField('pixelsPerMm').valueAsNumber);
      if(zoom<.01||zoom>32)throw Error('zoom');
      battlemapField('zoom').value=zoom*100;if(battlemapEdit)battlemapEdit.liveFailed=false;battlemapError('');redrawBattlemapPreview();
    }catch{battlemapError('Недопустимые настройки карты.');}
  };
  battlemapForm.addEventListener('submit',event=>{
    event.preventDefault();
    const edit=battlemapEdit;
    if(!edit?.screen||battlemapLocalTarget(edit.id)!==edit.screen||edit.screen.webMode==='battle'){battlemapError('Выбери один локальный подключённый экран.');return;}
    if(edit.screen.battlemapWorld){switchLocalBattlemapWorld(edit.id,edit.screen);refreshBattlemapEditor();return;}
    try{
      if(battlemapFreezeCommands?.has(edit.id)){battlemapError('Ожидание подтверждения экрана…');return;}
      if(battlemapCommands.has(edit.id))return;
      edit.liveFailed=false;
      hideBattlemapRuler();
      const doc=readBattlemapFields(edit.doc);
      sendBattlemapTool(null);redrawBattlemapPreview();
      const assets=doc.layers.map(l=>({id:l.id,file:layerFiles.get(l.id)}));
      if(assets.some(a=>!globalThis.stagebornBattlemapAssets.available(a.file)))throw Error('missing layer');
      const assignment={file:edit.file,doc,layerFiles:assets,kind:edit.kind};
      battlemapError('Ожидание подтверждения экрана…');
      submitBattlemap(edit.id,edit.screen,assignment,(ok,reason)=>{
        if(battlemapEdit!==edit||reason==='superseded')return;
        edit.liveFailed=!ok;
        if(ok){battlemapError('Карта подтверждена экраном.');scheduleBattlemapLive();}
        else{edit.closeRequested=false;edit.thawRequested=false;refreshBattlemapEditor();battlemapError('Экран не подтвердил карту. Повтори синхронизацию.');}
      });
    }catch{battlemapError('Недопустимые настройки карты.');}
  });
  // Only library keys go into snapshots. The recovery slot never replaces a named save.
  const recoveryKey='stageborn.recovery.v1';
  let sessionBaseline,loadedSessionId=null,exitPending=false,recoveryPending=false;
  function sessionName(date=new Date()){
    const two=n=>String(n).padStart(2,'0');
    return 'Сессия_'+date.getFullYear()+'-'+two(date.getMonth()+1)+'-'+two(date.getDate())+
      '_'+[date.getHours(),date.getMinutes(),date.getSeconds()].map(two).join('-');
  }
  function resolveEffectPads(saved,lookup,missing){
    const pads=[];
    for(const pad of Array.isArray(saved)?saved:[]){
      const file=lookup.get(pad?.file);
      if(!file||!isAudio(file)){missing();continue;}
      if(file.missing)missing();
      pads.push({file,id:'effect-'+(++effectSerial),name:String(pad.name||file.name),
        icon:effectIcons.includes(pad.icon)?pad.icon:effectIcons[0],loop:!!pad.loop,
        volume:Number.isFinite(pad.volume)?Math.max(0,Math.min(100,pad.volume)):80});
    }
    return pads;
  }
  function restoreSessionEffects(item,opened,lookup,missing,append=false){
    function restore(id,saved){
      effects.set(id,resolveEffectPads(saved?.effects,lookup,missing));
      activeEffects.delete(id);effectPages.delete(id);
    }
    if(!append)restore('controller',item.controller);
    opened.forEach((id,i)=>restore(id,item.screens[i]));
  }
  function rememberSession(item,baseline=JSON.stringify(captureSession())){
    loadedSessionId=item.id;
    sessionBaseline=baseline;
    renderSessions(item.id);
    try{localStorage.setItem(recoveryKey,JSON.stringify({id:item.id}));}
    catch{say(t('Не удалось сохранить резервную копию.'));}
  }
  function forgetSession(id){
    if(loadedSessionId!==id)return;
    loadedSessionId=null;sessionBaseline=null;
    const saved=readRecovery();
    if(saved?.id===id&&!saved.draft)localStorage.removeItem(recoveryKey);
  }
  function readRecovery(){
    try{
      const raw=localStorage.getItem(recoveryKey);
      if(!raw)return null;
      const record=JSON.parse(raw);
      if(!record||typeof record!=='object')throw Error();
      if(record.draft){
        const item=record.draft;
        if(typeof item.name!=='string'||!Array.isArray(item.controller?.tracks)||
          !Array.isArray(item.screens)||!item.screens.every(s=>Array.isArray(s?.tracks)))throw Error();
      }
      return record;
    }catch{say(t('Не удалось прочитать автосохранение.'));return null;}
  }
  function autosaveSession(){
    if(!libraryReady||pendingWrites||sessionRestoring||exitPending||recoveryPending)return;
    try{
      const state=captureSession();
      if(JSON.stringify(state)===sessionBaseline){
        const prior=readRecovery();
        if(prior?.draft&&prior.draft.owner===recoveryOwner)discardDraft();
        return;
      }
      if(state.missing)throw Error('missing media');
      const draft={...state,name:sessionName(),owner:recoveryOwner};
      localStorage.setItem(recoveryKey,JSON.stringify({id:loadedSessionId,draft}));
    }catch{say(t('Не удалось сохранить резервную копию.'));}
  }
  const recoveryOwner=crypto.randomUUID();
  function discardDraft(){
    if(loadedSessionId)localStorage.setItem(recoveryKey,JSON.stringify({id:loadedSessionId}));
    else localStorage.removeItem(recoveryKey);
  }
  async function offerSessionRecovery(){
    if(!libraryReady)return;
    const record=readRecovery();
    const item=record?.draft||sessions.find(s=>s.id===record?.id)||sessions.at(-1);
    if(!item||sessionRestoring||JSON.stringify(captureSession())!==sessionBaseline)return;
    recoveryPending=true;
    try{
      const label=(record?.draft?t('Автосохранение')+' · ':'')+item.name;
      if(!await askDialog(t('Восстановить сессию?')+'\n'+label,null,'Восстановить'))return;
      if(record?.draft){
        if(await restoreSession({...item,id:record.id},true)){
          loadedSessionId=record.id;
          renderSessions(loadedSessionId);
          sessionBaseline=null;return true;
        }
      }else return await restoreSession(item);
    }finally{recoveryPending=false;}
  }
  function exitChoice(){
    return new Promise(resolve=>{
      const d=document.createElement('dialog');
      d.className='sessionExit';
      d.innerHTML='<form method="dialog"><h2></h2><select></select><input maxlength="120" required><div class="dialogActions"><button value="cancel" formnovalidate></button><button value="discard" formnovalidate></button><button value="save" class="primary"></button></div></form>';
      const select=d.querySelector('select'),input=d.querySelector('input');
      d.querySelector('h2').textContent=t('Сохранить изменения сессии?');
      select.setAttribute('aria-label',t('Выбрать сессию'));
      input.setAttribute('aria-label',t('Имя сессии'));
      select.add(new Option(t('Новая сессия'),''));
      for(const item of sessions)select.add(new Option(item.name,item.id));
      if(loadedSessionId)select.value=loadedSessionId;
      input.value=sessionName();
      select.onchange=()=>{input.hidden=input.disabled=!!select.value;};
      select.onchange();
      for(const [value,label] of [['save','Сохранить'],['discard','Закрыть без сохранения'],['cancel','Отмена']]){
        d.querySelector('[value='+value+']').textContent=t(label);
      }
      d.onclose=()=>{
        const choice={action:d.returnValue,id:select.value,name:input.value.trim()};
        d.remove();resolve(choice);
      };
      document.body.append(d);d.showModal();
      if(!input.hidden)input.select();
      input.addEventListener('keydown',e=>{
        if(e.key==='Enter'){e.preventDefault();d.querySelector('[value=save]').click();}
      });
    });
  }
  async function requestSessionExit(){
    if(exitPending||sessionRestoring||recoveryPending)return;
    if(pendingWrites)return say(t('Дождись готовности медиатеки.'));
    exitPending=true;
    try{
      if(battlemapEdit&&!await confirmBattlemapClose(battlemapEdit))return;
      if(JSON.stringify(captureSession())!==sessionBaseline){
        const choice=await exitChoice();
        if(choice.action==='save'){
          if(!libraryReady||pendingWrites)return say(t('Дождись готовности медиатеки.'));
          const existing=sessions.find(item=>item.id===choice.id);
          if(existing&&!await askDialog(t('Перезаписать сессию?')+' '+existing.name,null,'Сохранить'))return;
          const name=existing?.name||choice.name;
          if(!name||!await storeSession(existing?.id||crypto.randomUUID(),name))return;
        }else if(choice.action==='discard'){
          const record=readRecovery();
          if(loadedSessionId||record?.draft?.owner===recoveryOwner||sessionBaseline===null)discardDraft();
        }
        else return;
      }else if(!await askDialog('Закрыть Stageborn и завершить трансляции?',null,'Закрыть'))return;
      if(!pendingWrites){
        if(readRecovery()?.draft?.owner===recoveryOwner)discardDraft();
        await window.stagebornWindow.action('close');
      }
    }catch(error){say(t('Не удалось сохранить сессии: ')+error.message);}
    finally{exitPending=false;}
  }
  function startSessionRecovery(){
    sessionBaseline=JSON.stringify(captureSession());
    for(const node of [status,document.querySelector('#currentMaterial')]){
      const update=()=>{node.title=node.textContent.trim();};
      new MutationObserver(update).observe(node,{childList:true,subtree:true,characterData:true});
      update();
    }
    window.stagebornWindow?.onClose?.(requestSessionExit);
    window.stagebornWindow?.action('guard-close');
    setInterval(autosaveSession,15*60*1000);
  }
  // Prepared scenes are templates. No live screen IDs or network credentials are persisted.
  const scenesKey='stageborn.scenes.v1',startupSceneKey='stageborn.scenes.startup.v1';
  let scenes=[],sceneSnapshot=null,sceneReadError=null,sceneBusy=false,sceneSwitch=null;
  const scenePlacements=new Map();
  const templateKind=item=>item.kind==='group'?'group':'scene';
  const preparedScenes=()=>scenes.filter(item=>templateKind(item)==='scene');
  const sceneFolders=item=>Array.isArray(item.folders)?item.folders:[];
  function sceneInCollection(item,id,recent){return id==='all'||id==='favorite'&&!!item.favorite||id==='recent'&&recent.has(item.id)||sceneFolders(item).includes(id);}
  function validScene(item){
    if(!item||item.kind!==undefined&&!['group','scene'].includes(item.kind)||typeof item.id!=='string'||typeof item.name!=='string'||
      !Array.isArray(item.screens)||item.screens.length>64||!item.screens.every(s=>s&&['window','network'].includes(s.type)&&Array.isArray(s.tracks))||
      !Array.isArray(item.groups)||!item.groups.length||item.groups.length>65)return false;
    const [root,...children]=item.groups,kind=templateKind(item);
    if(!root||root.parent!==undefined||root.kind!==undefined&&root.kind!==kind||kind==='group'&&children.length)return false;
    const keys=new Set(),seen=[];
    for(const [i,row] of item.groups.entries()){
      if(!row||!Array.isArray(row.tracks)||!Array.isArray(row.members)||row.members.length>item.screens.length||i>0&&(row.kind!=='group'||row.parent!==0||row.position!==undefined&&row.position!==i-1||typeof row.name!=='string'||typeof row.groupKey!=='string'||!row.groupKey||keys.has(row.groupKey)))return false;
      if(i>0)keys.add(row.groupKey);
      seen.push(...row.members);
    }
    // Slot ordering is root direct screens followed by child groups, exactly
    // once each; older flat templates meet the same rule.
    return seen.length===item.screens.length&&seen.every((n,i)=>n===i);
  }
  try{
    sceneSnapshot=localStorage.getItem(scenesKey);
    const entries=JSON.parse(sceneSnapshot??'[]');
    if(!Array.isArray(entries)||!entries.every(validScene)||new Set(entries.map(x=>x.id)).size!==entries.length)throw Error('invalid scene catalog');
    scenes=entries;
  }catch(error){sceneReadError=error;}
  function commitScenes(next){
    try{
      if(sceneReadError)throw sceneReadError;
      if(localStorage.getItem(scenesKey)!==sceneSnapshot)throw Error('scene storage changed; reopen before editing');
      if(!next.every(validScene))throw Error('invalid scene');
      const encoded=JSON.stringify(next);
      localStorage.setItem(scenesKey,encoded);sceneSnapshot=encoded;scenes=next;
      for(const id of scenePlacements.keys())if(!next.some(item=>item.id===id))scenePlacements.delete(id);
      renderScenesCatalog();return true;
    }catch(error){say(t('Не удалось сохранить шаблон: ')+error.message);return false;}
  }
  async function saveScene(group,copy){
    if(!libraryReady||pendingWrites||sessionRestoring)return say(t('Дождись готовности медиатеки.'));
    const live=()=>screenGroups.get(group.id)===group&&!sessionRestoring;
    if(!live())return;
    const kind=group.kind==='scene'?'scene':'group';
    const existing=!copy&&scenes.find(scene=>scene.id===group.sceneId&&templateKind(scene)===kind);
    if(existing?.screens.length&&!groupTargetIds(group).length&&!await askDialog(t('Сохранить пустой шаблон вместо ранее сохранённых экранов?'),null,'Сохранить'))return;
    const name=existing?group.name:(await askDialog(kind==='scene'?'Название сцены':'Название группы',group.name,'Сохранить'))?.trim();
    if(!name||!live())return;
    const placements=groupTargetIds(group);
    const {missing,...state}=captureSession(group);
    const item=JSON.parse(JSON.stringify({id:existing?.id||crypto.randomUUID(),name,kind,...state}));
    item.groups[0].name=name;item.groups[0].kind=kind;
    if(missing&&!await askDialog(t('Некоторые файлы удалены из медиатеки (')+missing+t('). Сохранить без них?'),null,'Сохранить'))return;
    if(!live())return;
    // Keep collection membership on overwrite, including changes made while the dialog was open.
    const previous=scenes.find(s=>s.id===group.sceneId&&templateKind(s)===kind);
    if(previous){item.folders=[...sceneFolders(previous)];item.favorite=!!previous.favorite;}
    if(commitScenes([...scenes.filter(s=>s.id!==item.id),item])){
      group.sceneId=item.id;group.name=name;if(kind==='scene')scenePlacements.set(item.id,placements);renderScreens();renderPlaylist();say(t(kind==='scene'?'Сцена сохранена: ':'Группа сохранена: ')+name);
    }
  }
  function sceneDialog(title,build){
    return new Promise(resolve=>{
      const d=document.createElement('dialog');d.className='effectDialog sceneDialog';
      const form=document.createElement('form');form.method='dialog';
      const heading=document.createElement('h2');heading.textContent=t(title);form.append(heading);
      const read=build(form);d.append(form);document.body.append(d);
      d.onclose=()=>{const result=read(d.returnValue);d.remove();resolve(result);};d.showModal();
    });
  }
  function sceneAction(form,value,label,primary=false){
    const b=document.createElement('button');b.value=value;b.textContent=t(label);if(primary)b.className='primary';else b.formNoValidate=true;form.append(b);return b;
  }
  function sceneScreenCandidates(){
    return [...screens].filter(([id,screen])=>id!=='controller'&&!screen.window?.closed&&!screen.remote?.closed&&!screen.webBusy)
      .map(([id,screen])=>({id,type:screen.remote?'network':'window',name:getScreenName(id),group:groupOfScreen(id)?.name,ready:screen.ready}));
  }
  // Match exact, unambiguous names before occupying any remaining compatible slot.
  function defaultSceneAssignments(slots,candidates,preferred=[]){
    const used=new Set(),ids=slots.map(()=>null);
    slots.forEach((slot,i)=>{
      const match=candidates.find(c=>c.id===preferred[i]&&c.type===slot.type&&!used.has(c.id));
      if(match){ids[i]=match.id;used.add(match.id);}
    });
    slots.forEach((slot,i)=>{
      if(ids[i])return;
      const matching=candidates.filter(c=>c.type===slot.type&&c.name===slot.name&&!used.has(c.id));
      if(matching.length===1){ids[i]=matching[0].id;used.add(ids[i]);}
    });
    slots.forEach((slot,i)=>{
      if(ids[i])return;
      const match=candidates.find(c=>c.type===slot.type&&!used.has(c.id));
      if(match){ids[i]=match.id;used.add(match.id);}
    });
    return ids;
  }
  function sceneDeviceLabel(candidate){
    return candidate.name+' · '+t(candidate.type==='network'?'Сетевой экран':'Локальный экран')+
      (candidate.group?' · '+candidate.group:'')+(candidate.ready?'':' · '+t('Ожидает подключения'));
  }
  function remainingNetworkSlots(){return Math.max(0,8-[...screens.values()].filter(s=>s.remote&&!s.window?.closed&&!s.remote.closed).length);}
  function preferredSceneSlots(item,candidates,remembered,groups){
    const preferred=item.screens.map((slot,i)=>candidates.some(c=>c.id===remembered?.[i]&&c.type===slot.type)?remembered[i]:null);
    const used=new Set(preferred.filter(Boolean));
    for(const row of item.groups.slice(1)){
      const matches=groups.filter(g=>g.kind==='group'&&g.groupKey===row.groupKey);
      if(matches.length!==1)continue;
      const available=candidates.filter(c=>matches[0].ids.includes(c.id)&&!used.has(c.id));
      for(const named of [true,false])for(const i of row.members){
        if(preferred[i])continue;
        const slot=item.screens[i],compatible=available.filter(c=>c.type===slot.type&&!used.has(c.id));
        const sameName=compatible.filter(c=>c.name===slot.name);
        const match=named?(sameName.length===1?sameName[0]:null):compatible[0];
        if(match){preferred[i]=match.id;used.add(match.id);}
      }
    }
    return preferred;
  }
  async function chooseSceneAssignments(item,candidates){
    const preferred=preferredSceneSlots(item,candidates,scenePlacements.get(item.id),[...screenGroups.values()]);
    const defaults=defaultSceneAssignments(item.screens,candidates,preferred);
    return sceneDialog(t('Назначение экранов')+' · '+item.name,form=>{
      const note=document.createElement('p');note.textContent=t('Новая сцена запустится автоматически после подготовки всех экранов. Прежняя сцена продолжает работать до общего момента переключения. Сохранённые шаблоны и подключения останутся.');form.append(note);
      const fields=item.screens.map((slot,i)=>{
        const label=document.createElement('label'),select=document.createElement('select');
        label.textContent=(i+1)+'. '+(slot.name||t('Экран'))+' · '+t(slot.type==='network'?'Сетевой экран':'Локальный экран');
        select.add(new Option(t('Создать новый экран'),''));
        for(const candidate of candidates.filter(c=>c.type===slot.type))select.add(new Option(sceneDeviceLabel(candidate),candidate.id));
        select.value=defaults[i]||'';label.append(select);form.append(label);return select;
      });
      const actions=document.createElement('div');actions.className='dialogActions';form.append(actions);
      sceneAction(actions,'cancel','Отмена');const confirm=sceneAction(actions,'open','Запустить сцену',true);
      const status=document.createElement('small');status.setAttribute('role','status');form.insertBefore(status,actions);
      function validate(){
        const values=fields.map(select=>select.value);
        const tooMany=item.screens.filter((slot,i)=>slot.type==='network'&&!values[i]).length>remainingNetworkSlots();
        confirm.disabled=tooMany||new Set(values.filter(Boolean)).size!==values.filter(Boolean).length;
        status.textContent=tooMany?t('Недостаточно свободных сетевых экранов'):'';
      }
      const previous=fields.map(select=>select.value);
      fields.forEach((select,i)=>select.onchange=()=>{
        // Selecting an already assigned compatible device swaps the two positions.
        const other=select.value&&fields.findIndex((field,j)=>j!==i&&field.value===select.value);
        if(other!==''&&other>=0)fields[other].value=previous[i];
        fields.forEach((field,j)=>previous[j]=field.value);validate();
      });validate();
      return value=>value==='open'&&!confirm.disabled?fields.map(select=>select.value||null):null;
    });
  }
  async function createScene(){
    if(sceneBusy||sessionRestoring)return;
    sceneBusy=true;
    const opened=[];
    try{
      const free=new Set(freeCreationTargets(sceneScreenCandidates().map(c=>c.id)));
      const candidates=sceneScreenCandidates().filter(c=>free.has(c.id));
      const config=await sceneDialog('Создание сцены',form=>{
        function field(label,type,value){
          const row=document.createElement('label'),input=document.createElement('input');
          row.textContent=t(label);input.type=type;input.value=value;input.required=true;
          if(type==='number'){input.min=0;input.max=label==='Новые сетевые экраны'?remainingNetworkSlots():32;input.step=1;}else input.maxLength=120;
          row.append(input);form.append(row);return input;
        }
        const name=field('Название сцены','text','');
        const checks=[];
        if(candidates.length){
          const heading=document.createElement('strong');heading.textContent=t('Использовать существующие экраны');form.append(heading);
          for(const candidate of candidates){
            const row=document.createElement('label'),input=document.createElement('input');row.className='inlineSetting';input.type='checkbox';
            input.checked=selectedScreenIds.has(candidate.id);checks.push([input,candidate.id]);
            row.append(input,document.createTextNode(sceneDeviceLabel(candidate)));form.append(row);
          }
        }
        const local=field('Новые локальные экраны','number',0),network=field('Новые сетевые экраны','number',0);
        function validate(){const total=Number(local.value)+Number(network.value)+checks.filter(([input])=>input.checked).length;local.setCustomValidity(total>64?t('Не более 64 экранов в сцене'):'');}
        local.oninput=network.oninput=validate;checks.forEach(([input])=>input.onchange=validate);validate();
        const actions=document.createElement('div');actions.className='dialogActions';form.append(actions);
        sceneAction(actions,'cancel','Отмена');sceneAction(actions,'create','Создать сцену',true);
        return value=>value==='create'?{name:name.value.trim(),local:Number(local.value),network:Number(network.value),existing:checks.filter(([input])=>input.checked).map(([,id])=>id)}:null;
      });
      if(!config?.name)return;
      if(config.network>remainingNetworkSlots())throw Error(t('Недостаточно свободных сетевых экранов'));
      for(let i=0;i<config.local;i++){const id=openScreen();if(!id)throw Error(t('Разреши всплывающие окна для Stageborn.'));opened.push(id);}
      for(let i=0;i<config.network;i++)opened.push(await openNetwork());
      if(freeCreationTargets(config.existing).length!==config.existing.length)throw Error(t('Назначенный экран больше недоступен.'));
      const group=makeGroup(config.name,[],{kind:'scene'});
      for(const id of [...config.existing,...opened])moveGroupMember(id,group);
      selectGroup(group);
      say(t('Сцена создана. Добавьте материалы и сохраните её.'));
    }catch(error){
      for(const id of opened){const screen=screens.get(id);if(screen){closeScreenWindow(screen).catch(console.warn);releaseScreenState(id);screens.delete(id);}}
      renderScreens();renderPlaylist();say(error.message);
    }finally{sceneBusy=false;}
  }
  async function loadScene(item,forceAssignment=false){
    if(sceneSwitch?.id===item.id){sceneSwitch.controller.abort();return;}
    if(sceneBusy||sessionRestoring||!validScene(item))return;
    sceneBusy=true;
    try{
      const candidates=sceneScreenCandidates();
      const remembered=scenePlacements.get(item.id);
      const validRemembered=Array.isArray(remembered)&&remembered.length===item.screens.length&&
        new Set(remembered).size===remembered.length&&remembered.every((id,i)=>candidates.some(c=>c.id===id&&c.type===item.screens[i].type));
      // Once assigned, Open prepares and launches in one action. The context menu always allows remapping.
      const assignments=templateKind(item)==='scene'&&item.screens.length&&(candidates.length||forceAssignment)?
        !forceAssignment&&validRemembered?[...remembered]:await chooseSceneAssignments(item,candidates):item.screens.map(()=>null);
      if(!assignments)return;
      if(item.screens.filter((s,i)=>s.type==='network'&&!assignments[i]).length>remainingNetworkSlots())return say(t('Недостаточно свободных сетевых экранов'));
      const controller=new AbortController();
      if(templateKind(item)==='scene'&&item.screens.length){
        sceneSwitch={id:item.id,controller};renderScenesCatalog();
      }
      const restored=await restoreSession(item,false,true,assignments,controller.signal);
      if(restored&&templateKind(item)==='scene'){
        const group=groupFor(activeScreenId);
        if(group?.sceneId===item.id)scenePlacements.set(item.id,groupTargetIds(group));
      }
      return restored;
    }finally{sceneBusy=false;if(sceneSwitch){sceneSwitch=null;renderScenesCatalog();}}
  }
  function updateSceneMetadata(id,patch){
    if(!scenes.some(item=>item.id===id))return false;
    return commitScenes(scenes.map(item=>item.id===id?{...item,...patch(item)}:item));
  }
  function assignScenes(ids,folderId){
    if(!catalog.folders.some(folder=>folder.id===folderId))return false;
    const wanted=new Set(ids);
    if(!scenes.some(item=>wanted.has(item.id)))return false;
    return commitScenes(scenes.map(item=>wanted.has(item.id)?{...item,folders:[...new Set([...sceneFolders(item),folderId])]}:item));
  }
  function unlinkSceneCollections(ids){
    if(!scenes.some(item=>sceneFolders(item).some(id=>ids.has(id))))return true;
    return commitScenes(scenes.map(item=>sceneFolders(item).some(id=>ids.has(id))?{...item,folders:sceneFolders(item).filter(id=>!ids.has(id))}:item));
  }
  async function chooseSceneCollections(item){
    const selected=await sceneDialog(t('Коллекции: ')+item.name,form=>{
      const checks=[],path=createFolderPathResolver(catalog.folders);
      if(!catalog.folders.length){const note=document.createElement('p');note.textContent=t('Сначала создайте коллекцию в медиатеке.');form.append(note);}
      for(const folder of catalog.folders){
        const label=document.createElement('label'),input=document.createElement('input');
        label.className='inlineSetting';input.type='checkbox';input.checked=sceneFolders(item).includes(folder.id);
        checks.push([input,folder.id]);label.append(input,document.createTextNode(path(folder.id)));form.append(label);
      }
      const actions=document.createElement('div');actions.className='dialogActions';form.append(actions);
      sceneAction(actions,'cancel','Отмена');sceneAction(actions,'save','Сохранить',true).disabled=!checks.length;
      return value=>value==='save'?checks.filter(([input])=>input.checked).map(([,id])=>id):null;
    });
    if(selected)updateSceneMetadata(item.id,()=>({folders:selected.filter(id=>catalog.folders.some(folder=>folder.id===id))}));
  }
  function scenePreviewData(item,lookup){
    const material=key=>{const file=lookup.get(key);return {file,name:file?.name||String(key),missing:!file||!!file.missing};};
    const tracks=keys=>(keys||[]).map(material);
    return {groupTracks:tracks(item.groups[0].tracks),groups:item.groups.slice(1).map(row=>({name:row.name,tracks:tracks(row.tracks),members:row.members})),screens:item.screens.map((screen,index)=>{
      const key=screen.battlemap?.base??screen.visual;
      return {name:screen.name,index,type:screen.type,visual:key==null?null:material(key),map:!!screen.battlemap,
        web:!!screen.webSource?.url,tracks:tracks(screen.tracks)};
    })};
  }
  function previewScene(item){
    document.querySelector('.scenePreviewDialog')?.close();
    const data=scenePreviewData(item,new Map(files.map(file=>[fileKeys.get(file),file])));
    const d=document.createElement('dialog');d.className='effectDialog scenePreviewDialog';
    const title=document.createElement('h2');title.textContent=t(templateKind(item)==='scene'?'Сцена':'Группа')+' · '+item.name;
    const content=document.createElement('div');content.className='scenePreviewContent';
    const playlist=(label,tracks)=>{
      const details=document.createElement('details');details.className='scenePlaylistPreview';
      const summary=document.createElement('summary');summary.textContent=t(label)+' · '+tracks.length;details.append(summary);
      if(tracks.length){const list=document.createElement('ol');for(const track of tracks){const li=document.createElement('li');li.textContent=track.missing?t('Файл недоступен')+' · '+track.name:track.name;li.classList.toggle('sceneMissing',track.missing);list.append(li);}details.append(list);}
      else{const empty=document.createElement('p');empty.textContent=t('Плейлист пуст.');details.append(empty);}
      return details;
    };
    content.append(playlist(templateKind(item)==='scene'?'Плейлист сцены':'Плейлист группы',data.groupTracks));
    function previewScreens(target,screens){
      const grid=document.createElement('div');grid.className='scenePreviewScreens';
      for(const screen of screens){
      const card=document.createElement('section');card.className='scenePreviewScreen';
      const name=document.createElement('h3');name.textContent=(screen.index+1)+'. '+(screen.name||t('Экран'));
      const type=document.createElement('small');type.textContent=t(screen.type==='network'?'Сетевой экран':'Локальный экран');
      card.append(name,type);
      const visual=document.createElement('div');visual.className='scenePreviewVisual';
      if(screen.visual?.file&&!screen.visual.missing)attachScreenPreview(visual,{visualFile:screen.visual.file});
      else{const blank=document.createElement('span');blank.textContent=screen.visual?.missing?'⚠':screen.web?'Web Source':'—';visual.append(blank);}
      const caption=document.createElement('small');caption.textContent=screen.visual?(screen.map?t('Боевая карта')+' · ':'')+screen.visual.name+(screen.visual.missing?' · '+t('Файл недоступен'):''):screen.web?'Web Source':t('Нет материала');
      if(screen.visual?.missing)caption.className='sceneMissing';
        card.append(visual,caption,playlist('Плейлист экрана',screen.tracks));grid.append(card);
      }
      target.append(grid);
    }
    const nested=new Set(data.groups.flatMap(group=>group.members));
    previewScreens(content,data.screens.filter(screen=>!nested.has(screen.index)));
    for(const group of data.groups){
      const section=document.createElement('section');section.className='scenePreviewGroup';
      const title=document.createElement('h3');title.textContent=t('Группа')+' · '+group.name;section.append(title,playlist('Плейлист группы',group.tracks));
      previewScreens(section,group.members.map(i=>data.screens[i]));content.append(section);
    }
    const actions=document.createElement('div');actions.className='dialogActions';
    const close=document.createElement('button');close.type='button';close.textContent=t('Закрыть');close.onclick=()=>d.close();actions.append(close);
    d.append(title,content,actions);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  }
  function renderScenesCatalog(terms=(document.querySelector('#mediaSearch').value||'').toLocaleLowerCase().split(/\s+/).filter(Boolean)){
    for(const kind of ['group','scene']){
      const list=document.querySelector(kind==='group'?'#filesGroups':'#filesScenes');
      const recent=new Set(scenes.slice(-30).map(item=>item.id));
      const entries=scenes.filter(item=>templateKind(item)===kind&&sceneInCollection(item,collectionId,recent)&&!missingOnly&&terms.every(term=>item.name.toLocaleLowerCase().includes(term)));
      list.parentElement.hidden=!['all',kind].includes(mediaCategory)||(mediaCategory==='all'&&!entries.length);list.replaceChildren();
      if(list.parentElement.hidden)continue;
      if(!entries.length&&mediaCategory===kind&&collectionId==='all'&&!terms.length&&!missingOnly){
        const b=document.createElement('button');b.textContent=t(kind==='group'?'Создать группу':'Создать сцену');b.onclick=()=>kind==='group'?createGroup():createScene();list.append(b);
      }
      for(const item of entries){
        const row=document.createElement('div');row.className='item sceneCard';
        const thumb=document.createElement('button');thumb.type='button';thumb.className='thumb';thumb.textContent=kind==='group'?'▦':'▣';thumb.title=t('Предпросмотр');thumb.setAttribute('aria-label',t('Предпросмотр')+' · '+item.name);thumb.onclick=()=>previewScene(item);
        const name=document.createElement('span');name.className='name';name.textContent=item.name;
        const info=document.createElement('small');info.textContent=t(kind==='group'?'Группа':'Сцена')+' · '+item.screens.length+' '+t('экр.');
        const open=document.createElement('button');open.type='button';open.textContent=t(sceneSwitch?.id===item.id?'Отменить запуск сцены':'Открыть');open.disabled=!!sceneSwitch&&sceneSwitch.id!==item.id;open.onclick=()=>loadScene(item);row.append(thumb,name,info,open);row.ondblclick=e=>{if(!e.target.closest('button'))loadScene(item);};
        row.draggable=true;row.ondragstart=e=>{e.dataTransfer.setData('application/x-stageborn-scene-items',JSON.stringify([item.id]));e.dataTransfer.effectAllowed='copy';};
        row.oncontextmenu=e=>{e.preventDefault();const actions=[
          ['preview','Предпросмотр',()=>previewScene(item)],
          ['folder',kind==='group'?'Открыть сохранённую группу':'Открыть подготовленную сцену',()=>loadScene(item)],
        ];if(kind==='scene')actions.push(['folder','Назначить экраны',()=>loadScene(item,true)]);const metadata=[['folder','Добавить в коллекции',()=>chooseSceneCollections(item)],['star',item.favorite?'Убрать из избранного':'Добавить в избранное',()=>updateSceneMetadata(item.id,s=>({favorite:!s.favorite}))]];
        const remove=[['trash',kind==='group'?'Удалить группу':'Удалить сцену',async()=>{if(await askDialog(t(kind==='group'?'Удалить группу?':'Удалить сцену?')+' '+item.name,null,'Удалить'))commitScenes(scenes.filter(s=>s.id!==item.id));}]];if(kind==='scene'&&item.kind===undefined)actions.push(['folder','Переместить в группы',async()=>{
          if(!await askDialog(t('Переместить в группы?')+' '+item.name,null,'Сохранить'))return;
          if(commitScenes(scenes.map(s=>s.id===item.id?{...s,kind:'group',groups:s.groups.map(g=>({...g,kind:'group'}))}:s))){
            for(const group of screenGroups.values())if(group.sceneId===item.id)group.kind='group';renderScreens();renderPlaylist();
          }
        }]);popupMenu(e,[actions,metadata,remove]);};
        list.append(row);
      }
    }
  }
  async function offerSceneStartup(){
    if(!libraryReady||sessionRestoring||screens.size>1)return;
    try{if(localStorage.getItem(startupSceneKey)==='off')return;}catch{}
    const result=await sceneDialog(preparedScenes().length?'Открыть подготовленную сцену или создать новую?':'Подготовленных сцен пока нет',form=>{
      if(preparedScenes().length)sceneAction(form,'open','Открыть подготовленную сцену',true);
      sceneAction(form,'create','Создать сцену',!preparedScenes().length);
      sceneAction(form,'free','Продолжить без сцены');
      const row=document.createElement('label'),check=document.createElement('input');check.type='checkbox';row.className='inlineSetting';row.append(check,t('Больше не показывать при запуске'));form.append(row);
      return value=>({value,skip:check.checked});
    });
    if(result.skip)try{localStorage.setItem(startupSceneKey,'off');}catch{}
    if(result.value==='create')return createScene();
    if(result.value==='open'){document.querySelector('#mediaTabs [data-category=scene]').click();}
  }
  document.querySelector('#sceneStartupSetting').onchange=e=>{
    try{localStorage.setItem(startupSceneKey,e.target.checked?'on':'off');}catch(error){say(error.message);}
  };
  try{document.querySelector('#sceneStartupSetting').checked=localStorage.getItem(startupSceneKey)!=='off';}catch{}
  /* Синхронизация списка после закрытия окон */

  window.addEventListener('focus', pruneClosedScreens);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) pruneClosedScreens();
  });

  /* Начальное состояние */
  screens.set('controller',{ready:true,name:'Пульт',playlist:[],shuffleBag:[],playlistMode:'shuffle',currentTrackId:null,playing:false,paused:false,visualSettings:{...visualDefaults}});
  sendAudioSettings('controller',screens.get('controller'));

  render();
  renderScreens();
  refreshAudioDevices();
  renderPlaylist();
  window.stagebornUI.onLanguageChange(()=>{for(const [id,screen] of screens)if(id!=='controller'&&screen.ready)sendScreenLanguage(id);
    render();renderSessions();renderScreens();renderPlaylist();renderEffects();});
  window.stagebornUI.onThemeChange(()=>{
    for(const [id,screen] of screens)if(id!=='controller'&&screen.ready)sendScreenTheme(id);
  });
  startSessionRecovery();
  restoreLibrary().then(async()=>{if(!await offerSessionRecovery())await offerSceneStartup();});

})();
