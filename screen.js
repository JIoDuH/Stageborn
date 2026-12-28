function mediaURL(file){return file instanceof Blob?URL.createObjectURL(file):new URL(file.url,location.origin).href;}
const channel = window.stagebornNetwork?.token ? window.stagebornNetwork.remote() : new BroadcastChannel('stageborn-v1');

const params = new URLSearchParams(window.location.search);
const screenId = params.get('id') || 'screen-1';

/* Резервная проверка: закрытие пульта завершает принадлежащий ему экран. */
const controllerWindow = window.opener;
if (controllerWindow) {
  const controllerWatch = setInterval(() => {
    if (controllerWindow.closed) {
      clearInterval(controllerWatch);
      window.close();
    }
  }, 1000);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) clearInterval(controllerWatch);
  });
}


if(params.has('lang'))window.stagebornUI.setLanguage(params.get('lang'));
let customScreenName=false;
let displayNumber=Number(params.get('number'))||screenId.replace('screen-', '');
let screenName = window.stagebornUI.t('Экран ') + displayNumber;
function setScreenLanguage(language){
  if(!['ru','en'].includes(language))return;
  window.stagebornUI.setLanguage(language);
  if(!customScreenName){screenName=window.stagebornUI.t('Экран ')+displayNumber;document.title='Stageborn — '+screenName;}
}

document.title = 'Stageborn — ' + screenName;

const stage = document.getElementById('stage');
const hint = document.getElementById('hint');


let currentURL = null;
let currentMedia = null;

/* Независимый аудиоплеер */

let currentAudio = null;
let currentAudioURL = null;
let currentAudioName = '';
let currentAudioTrackId = null;

/* Орнамент */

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
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.stagebornBattlemapPointerSound=factory();})(globalThis,function(){
'use strict';
const presets=Object.freeze({
 ping:Object.freeze({type:'sine',start:880,end:660,duration:.17,volume:.12,partials:[1]}),
 magic:Object.freeze({type:'sine',start:540,end:1080,duration:.32,volume:.09,partials:[1,2.01]}),
 chime:Object.freeze({type:'triangle',start:1320,end:990,duration:.24,volume:.085,partials:[1]})
});
function normalizeSettings(value){return {enabled:value?.enabled===true,sound:Object.prototype.hasOwnProperty.call(presets,value?.sound)?value.sound:'ping'};}
function play(context,destination,sound){
 const p=presets[sound];if(!context||!destination||!p)return false;const now=context.currentTime;
 for(const partial of p.partials){const oscillator=context.createOscillator(),gain=context.createGain();oscillator.type=p.type;oscillator.frequency.setValueAtTime(p.start*partial,now);oscillator.frequency.exponentialRampToValueAtTime(p.end*partial,now+p.duration);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(p.volume/p.partials.length,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+p.duration);oscillator.connect(gain);gain.connect(destination);oscillator.start(now);oscillator.stop(now+p.duration);}
 return true;
}
function createGate(playSound){let lastEventId=null;return function(settings,eventId){if(typeof eventId!=='string'||!eventId||eventId===lastEventId)return false;lastEventId=eventId;const s=normalizeSettings(settings);if(!s.enabled)return false;try{playSound(s.sound);return true;}catch{return false;}};}
return Object.freeze({presets,normalizeSettings,play,createGate});
});
// Local-only static and animated map presentation. Existing media and audio remain independent.
let battlemapPresentation=null;
let battlemapFrozen=false,battlemapFrozenFrame=null,battlemapThawAnimation=null;
function cancelBattlemapThaw(){
  const animation=battlemapThawAnimation;battlemapThawAnimation=null;
  animation?.cancel();
}
function thawBattlemap(animate=false){
  const frame=battlemapFrozenFrame;
  if(!frame)return true;
  if(!animate||typeof frame.animate!=='function'||!battlemapPresentation||visualSettings.transition==='none'){freezeBattlemap(false);return true;}
  cancelBattlemapThaw();
  const duration=Math.max(500,Math.min(8000,(Number(visualSettings.duration)||3)*1000));
  const animation=frame.animate([{opacity:1},{opacity:0}],{duration,easing:'ease-in-out',fill:'forwards'});
  battlemapThawAnimation=animation;
  return animation.finished.then(()=>{if(battlemapThawAnimation!==animation)return false;battlemapThawAnimation=null;freezeBattlemap(false);return true;},()=>false);
}
function freezeBattlemap(show){
  if(window.stagebornNetwork?.token)return;
  if(!show){cancelBattlemapThaw();battlemapFrozen=false;battlemapFrozenFrame?.remove();battlemapFrozenFrame=null;return true;}
  if(battlemapFrozen){cancelBattlemapThaw();return true;}
  if(!battlemapPresentation||pendingMedia)return false;
  const source=battlemapPresentation.canvas;
  if(!source.width||!source.height)return false;
  const frame=document.createElement('canvas');frame.width=source.width;frame.height=source.height;
  const ctx=frame.getContext('2d');if(!ctx)return false;
  try{ctx.drawImage(source,0,0);}catch{return false;}
  frame.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:9000;pointer-events:none';
  frame.style.filter=source.style.filter||'';
  stage.append(frame);battlemapFrozenFrame=frame;battlemapFrozen=true;return true;
}
function stopBattlemapToolAnimation(p){if(p.toolFrame!=null){cancelAnimationFrame(p.toolFrame);p.toolFrame=null;}}
function animateBattlemapTool(p){
  stopBattlemapToolAnimation(p);
  if(!globalThis.stagebornBattlemapTools.pointerAnimating(p.tool)||typeof requestAnimationFrame!=='function')return;
  const tick=()=>{p.toolFrame=null;if(battlemapPresentation!==p||p.tool?.kind!=='pointer')return;try{p.redraw();}catch{return;}if(globalThis.stagebornBattlemapTools.pointerAnimating(p.tool))p.toolFrame=requestAnimationFrame(tick);};
  p.toolFrame=requestAnimationFrame(tick);
}
let battlemapPendingPointerSound=null,battlemapAudioUnlockButton=null;
function requestBattlemapAudioUnlock(sound){
  battlemapPendingPointerSound=sound;
  if(battlemapAudioUnlockButton?.isConnected)return;
  const button=document.createElement('button');button.id='battlemapAudioUnlock';button.type='button';
  button.textContent=window.stagebornUI?.t?.('Включить звук указателя')||'Включить звук указателя';
  button.setAttribute('aria-label',button.textContent);
  button.addEventListener('click',async()=>{
    const m=ensureMixer();if(!routeEpoch)routeOutput();
    const resume=m.ctx.state==='running'?Promise.resolve():m.ctx.resume();
    try{await routing;await resume;}catch(error){console.warn('Battlemap audio unlock failed',error);}
    if(m.ctx.state!=='running')return;
    const pending=battlemapPendingPointerSound;battlemapPendingPointerSound=null;button.remove();battlemapAudioUnlockButton=null;
    if(pending)window.stagebornBattlemapPointerSound?.play(m.ctx,m.channels.effects,pending);
  });
  document.body.append(button);battlemapAudioUnlockButton=button;
}
function playBattlemapPointerSound(sound){
  try{
    const m=ensureMixer();if(!routeEpoch)routeOutput();
    const start=async()=>{
      try{
        if(m.ctx.state!=='running'){const resume=m.ctx.resume();await Promise.race([resume,new Promise(resolve=>setTimeout(resolve,180))]);}
        if(m.ctx.state!=='running'){requestBattlemapAudioUnlock(sound);return false;}
        return window.stagebornBattlemapPointerSound?.play(m.ctx,m.channels.effects,sound)===true;
      }catch(error){console.warn('Battlemap pointer sound unavailable',error);requestBattlemapAudioUnlock(sound);return false;}
    };
    routing.then(start,start);
  }catch(error){console.warn('Battlemap pointer sound unavailable',error);requestBattlemapAudioUnlock(sound);}
}
const battlemapPointerSoundGate=window.stagebornBattlemapPointerSound?.createGate(playBattlemapPointerSound);
function setBattlemapTool(id,tool){
  const p=battlemapPresentation;if(window.stagebornNetwork?.token||!p||pendingMedia||p.doc.id!==id)return;
  const previous=p.tool;
  try{p.tool=globalThis.stagebornBattlemapTools.normalize(tool,p.doc);p.redraw();animateBattlemapTool(p);}
  catch{p.tool=previous;try{p.redraw();}catch{}}
}
function cleanupBattlemap(...actions){
  for(const action of actions){try{action();}catch(error){console.error('Battlemap cleanup failed',error);}}
}
function releaseBattlemapLayers(images){
  for(const bitmap of images.values()){try{bitmap.close();}catch(error){console.error('Battlemap bitmap cleanup failed',error);}}
  images.clear();
}
function disposeBattlemap(){
  if(!battlemapPresentation)return;
  const p=battlemapPresentation;battlemapPresentation=null;
  cleanupBattlemap(()=>p.observer?.disconnect(),()=>{if(p.fogFrame!=null)cancelAnimationFrame(p.fogFrame);},()=>stopBattlemapToolAnimation(p),()=>p.stopVideo?.(),()=>releaseBattlemapLayers(p.layerImages));
}
function battlemapAllowed(doc){
  return !window.stagebornNetwork?.token &&
    globalThis.stagebornBattlemapDocument.validateMapDocument(doc).valid;
}
async function openBattlemap(file,doc,layerFiles=[],kind='image',sceneSignal=null){
  if(!globalThis.stagebornBattlemapAssets.available(file)||!battlemapAllowed(doc)||!['image','video'].includes(kind))return;
  const snapshot=globalThis.stagebornBattlemapDocument.normalizeMapDocument(doc);
  if(!Array.isArray(layerFiles)||layerFiles.length!==snapshot.layers.length)return;
  const assets=new Map();
  for(const item of layerFiles){if(!item||!globalThis.stagebornBattlemapAssets.available(item.file)||assets.has(item.id)||!snapshot.layers.some(l=>l.id===item.id))return;assets.set(item.id,item.file);}
  const layerImages=new Map();
  if(!sceneSignal)cancelTransition();
  const token=visualGeneration;
  const valid=()=>sceneSignal?!sceneSignal.aborted:token===visualGeneration;
  const pending=prepareMedia(file,kind,'',!!sceneSignal);
  const abort=new AbortController();
  pending.cancelAssets=()=>abort.abort();
  if(kind==='video')pending.el.muted=true;
  const abortPreparation=()=>{abort.abort();pending.abort?.();};
  if(sceneSignal)sceneSignal.addEventListener('abort',abortPreparation,{once:true});
  else pendingMedia=pending;
  const discard=()=>{releaseBattlemapLayers(layerImages);if(sceneSignal)disposeMedia(pending.el,pending.url);else if(valid())cancelTransition();};
  try{await pending.ready;
    for(const [id,blob] of assets){
      if(!valid())break;
      const bitmap=await globalThis.stagebornBattlemapAssets.bitmap(blob,undefined,undefined,abort.signal);
      if(!valid()){bitmap.close();break;}
      try{globalThis.stagebornBattlemapAssets.checkBudget(layerImages.values(),bitmap);}catch(error){bitmap.close();throw error;}
      layerImages.set(id,bitmap);
    }
  }catch{discard();return;}finally{sceneSignal?.removeEventListener('abort',abortPreparation);}
  if(!valid()){discard();return;}
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
  const ctx=canvas.getContext('2d');
  if(!ctx){discard();return;}
  const image=pending.el;
  const mask=document.createElement('canvas');
  const transitionMask=document.createElement('canvas');
  const presentation={doc:snapshot,observer:null,redraw:null,layerImages,canvas,tool:null};
  if(kind==='video')presentation.video=image;
  if(kind==='video')presentation.stopVideo=()=>cleanupBattlemap(()=>stopFrames?.(),()=>image.pause(),()=>image.removeAttribute('src'),()=>image.load());
  let stopFrames=null;
  presentation.redraw=()=>{
    const width=stage.clientWidth,height=stage.clientHeight;
    if(!width||!height)throw Error('display has no drawable area');
    const dpr=Math.min(window.devicePixelRatio||1,2,Math.sqrt(16777216/(width*height)));
    const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    globalThis.stagebornBattlemapPainter.paint(ctx,image,presentation.doc,{width,height},{mask,layerImages,tool:presentation.tool,fogTransition:presentation.fogTransition,transitionMask,language:window.stagebornUI?.language||'en'});
  };
  try{presentation.redraw();}catch{discard();return;}
  const commit=()=>{
  disposeBattlemap();
  pendingMedia=null;
  commitMedia({el:canvas,url:pending.url},'battlemap',snapshot.name);
  battlemapPresentation=presentation;
  let failed=false;
  const redrawSafely=()=>{
    if(battlemapPresentation!==presentation||!stage.clientWidth||!stage.clientHeight)return;
    try{presentation.redraw();failed=false;}
    catch(error){if(!failed){failed=true;console.error('Battlemap rendering failed',error);report('Ошибка отрисовки карты.');}}
  };
  presentation.observer=new ResizeObserver(redrawSafely);
  presentation.observer.observe(stage);
  if(kind==='video'){
    stopFrames=globalThis.stagebornBattlemapVideo.watch(image,redrawSafely);
    const play=image.play();
    if(sceneSignal)return play;
    play.catch(()=>{if(battlemapPresentation===presentation)report('Не удалось запустить видео');});
  }
  };
  if(sceneSignal)return {el:canvas,commit,dispose(){discard();canvas.remove();}};
  if(typeof animateVisual!=='function'||typeof visualSettings==='undefined'||visualSettings.transition==='none'||battlemapFrozen){commit();return true;}
  return new Promise(resolve=>{
    const cancel=pending.cancelAssets;
    pending.cancelAssets=()=>{cancel?.();releaseBattlemapLayers(layerImages);canvas.remove();resolve(false);};
    try{animateVisual(visualSettings.transition,token,canvas,()=>{commit();resolve(true);},'none',visualSettings.duration);}
    catch{cancelTransition();resolve(false);}
  });
}
function updateBattlemap(doc){
  const p=battlemapPresentation;
  if(!p||pendingMedia||!battlemapAllowed(doc)||doc.id!==p.doc.id||
    doc.map.assetId!==p.doc.map.assetId||doc.map.width!==p.doc.map.width||doc.map.height!==p.doc.map.height)return;
  if(doc.layers.length!==p.doc.layers.length||doc.layers.some(l=>!p.doc.layers.some(old=>old.id===l.id&&old.assetId===l.assetId)))return;
  const previous=p.doc,tool=p.tool;
  const previousTransition=p.fogTransition;
  p.doc=globalThis.stagebornBattlemapDocument.normalizeMapDocument(doc);
  // Tool coordinates belong to the map, not its camera or fog state.
  // Keep the current tool and animation when updating the same map.
  const fog=globalThis.stagebornBattlemapFog;
  const kind=fog?fog.transitionKind(previous.fog,p.doc.fog):'replace';
  try{
  if(kind!=='unchanged'){
    if(p.fogFrame!=null){cancelAnimationFrame(p.fogFrame);p.fogFrame=null;}
    p.fogTransition=null;
    if(fog&&typeof requestAnimationFrame==='function'){
      const start=performance.now();
      const from=fog.blendStates(previousTransition,previous.fog);
      p.fogTransition={from,progress:0};
      const tick=now=>{
        p.fogFrame=null;if(battlemapPresentation!==p)return;
        const progress=fog.transitionProgress(now-start);
        p.fogTransition=progress===1?null:{from,progress};
        try{p.redraw();}catch(error){p.fogTransition=null;try{p.redraw();}catch{}console.error('Fog transition failed',error);report('Ошибка отрисовки карты.');return;}
        if(progress<1)p.fogFrame=requestAnimationFrame(tick);
      };
      p.fogFrame=requestAnimationFrame(tick);
    }
  }
  p.redraw();return true;
  }catch{cleanupBattlemap(()=>{if(p.fogFrame!=null)cancelAnimationFrame(p.fogFrame);});p.fogFrame=null;p.fogTransition=null;p.doc=previous;p.tool=tool;try{p.redraw();animateBattlemapTool(p);}catch{}return false;}
}

let battlemapRuler=null;
function showBattlemapRuler(show){
  if(window.stagebornNetwork?.token||show&&battlemapFrozen)return;
  if(!show){battlemapRuler?.remove();battlemapRuler=null;return;}
  if(battlemapRuler)return;
  if(stage.clientWidth<420)return;
  const ruler=document.createElement('div');
  ruler.style.cssText='position:fixed;inset:0;z-index:10000;background:#000e;display:grid;place-content:center;justify-items:center;gap:24px;color:white;pointer-events:none;font:20px system-ui';
  const line=document.createElement('div');
  line.style.cssText='width:400px;height:24px;border:2px solid white;border-top:0;box-sizing:border-box;background:linear-gradient(white,white) center bottom/100% 2px no-repeat';
  const label=document.createElement('div');label.textContent='400 CSS px';
  ruler.append(line,label);document.body.append(ruler);battlemapRuler=ruler;
}
const ornament = `
<svg viewBox="0 0 100 100"
     xmlns="http://www.w3.org/2000/svg"
     aria-hidden="true">

  <g fill="none"
     stroke="currentColor"
     stroke-width="1.7"
     stroke-linecap="round"
     stroke-linejoin="round">

    <path d="M4 96 V43 C4 21 21 4 43 4 H96"/>
    <path d="M13 87 V47 C13 28 28 13 47 13 H87"/>

    <path d="
      M4 58
      C18 58 22 48 22 39
      C22 29 30 22 40 22
      C49 22 54 28 54 36
      C54 43 49 47 43 47
      C38 47 35 44 35 40
    "/>

    <path d="M15 72 C27 69 34 61 39 50"/>
    <path d="M23 61 C18 52 19 45 27 41 C32 48 30 55 23 61"/>
    <path d="M39 50 C30 46 28 39 34 32 C42 36 44 43 39 50"/>

    <path d="M50 34 L66 50 L50 66 L34 50 Z"/>
    <path d="M50 42 L58 50 L50 58 L42 50 Z"/>

    <path d="M50 4 V18 M4 50 H18"/>
    <path d="M43 4 C43 13 47 18 54 21"/>
    <path d="M4 43 C13 43 18 47 21 54"/>

  </g>

  <g fill="currentColor">
    <path d="M50 27 L53 31 L50 35 L47 31 Z"/>
    <path d="M27 50 L31 47 L35 50 L31 53 Z"/>
    <circle cx="13" cy="13" r="2"/>
    <circle cx="13" cy="87" r="1.5"/>
    <circle cx="87" cy="13" r="1.5"/>
  </g>
</svg>
`;

document.querySelectorAll('#hint .corner').forEach(corner => {
  corner.innerHTML = ornament;
});

const imageFrame = document.createElement('div');
imageFrame.className = 'image-frame';

imageFrame.innerHTML = `
  <span class="corner tl">${ornament}</span>
  <span class="corner tr">${ornament}</span>
  <span class="corner bl">${ornament}</span>
  <span class="corner br">${ornament}</span>
`;


const cv=document.createElement('canvas');
cv.className='artistic-frame';
cv.setAttribute('aria-hidden','true');
const ctx=cv.getContext('2d');
const artisticThemes={dwarven:0,gothic:1,amber:2,imperial:3};
const frameImages=new Map();const loadedFrames=new Map();
function preloadFrame(key=frameTheme){if(!Object.hasOwn(artisticThemes,key))return Promise.resolve();if(!frameImages.has(key)){const p=new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>{loadedFrames.set(key,i);resolve(i);};i.onerror=reject;i.src=`assets/frames/frame-${artisticThemes[key]}.png`;});frameImages.set(key,p);p.catch(()=>frameImages.delete(key));}return frameImages.get(key).catch(()=>{}); }
let frameTheme='original',img=null,seq=0;
function draw(){if(!img || cv.style.display==='none')return;paintFrame(cv,img);}
function paintFrame(cv,img){if(!stage.clientWidth||!stage.clientHeight)return;const ctx=cv.getContext('2d');let W=stage.clientWidth,H=stage.clientHeight,d=window.stagebornNetwork?.token?Math.min(devicePixelRatio||1,1.5):devicePixelRatio||1;cv.width=Math.round(W*d);cv.height=Math.round(H*d);W=cv.width;H=cv.height;let s=Math.min(W/1672,H/941),xs=[0,340,630,1042,1332,1672],ys=[0,220,330,611,721,941],X=[0,Math.round(340*s),Math.round((W-412*s)/2),Math.round((W+412*s)/2),W-Math.round(340*s),W],Y=[0,Math.round(220*s),Math.round((H-281*s)/2),Math.round((H+281*s)/2),H-Math.round(220*s),H];for(let r=0;r<5;r++)for(let c=0;c<5;c++)if(r===0||r===4||c===0||c===4)ctx.drawImage(img,xs[c],ys[r],xs[c+1]-xs[c],ys[r+1]-ys[r],X[c],Y[r],X[c+1]-X[c],Y[r+1]-Y[r]);}
function applyFrame(){
  const isVisual=currentMedia && ['IMG','VIDEO'].includes(currentMedia.tagName);
  imageFrame.style.display=isVisual && frameTheme==='original'?'block':'none';
  const id=++seq;
  cv.style.display='none'; img=null;
  if(!isVisual || !Object.hasOwn(artisticThemes,frameTheme)) return;
  const key=frameTheme;
  if(loadedFrames.has(key)){img=loadedFrames.get(key);cv.style.display='block';draw();return;}
  preloadFrame();
  let pending=frameImages.get(key);
  if(!pending){
    pending=new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=reject;i.src=`assets/frames/frame-${artisticThemes[key]}.png`;});
    frameImages.set(key,pending);
    pending.catch(()=>frameImages.delete(key));
  }
  pending.then(i=>{if(id!==seq || !currentMedia || !['IMG','VIDEO'].includes(currentMedia.tagName))return;img=i;cv.style.display='block';draw();}).catch(()=>{if(id===seq)report('Не удалось загрузить рамку');});
}
new ResizeObserver(draw).observe(stage);
window.addEventListener('resize',draw);

/* Служебные функции */

function report(text) {
  channel.postMessage({
    type: 'STATUS',
    screenId,
    text
  });
}

function reportAudio(type, extra = {}) {
  channel.postMessage({
    type,
    screenId,
    trackId: currentAudioTrackId,
    ...extra
  });
}

function revokeCurrentURL() {
  if (currentURL) {
    URL.revokeObjectURL(currentURL);
    currentURL = null;
  }
}

/* Остановка и освобождение аудио */

function stopAudio(sendStatus = true, notifyController = true) {
  const stoppedName = currentAudioName;
  const hadAudio = !!currentAudio;

  if (currentAudio) {
    currentAudio.pause();
    detachMedia(currentAudio);
    currentAudio.removeAttribute('src');
    currentAudio.load();
    currentAudio = null;
  }

  if (currentAudioURL) {
    URL.revokeObjectURL(currentAudioURL);
    currentAudioURL = null;
  }

  currentAudioName = '';
  currentAudioTrackId = null;

  if (notifyController) {
    channel.postMessage({
      type: 'AUDIO_STOPPED',
      screenId
    });
  }

  if (sendStatus && hadAudio) {
    report(stoppedName ? 'Музыка остановлена: ' + stoppedName : 'Музыка остановлена.');
  }
}

/* Воспроизведение композиции */

let outputSettings={output:'default',volume:100,muted:false,channels:{}};
const buses=['music','atmosphere','effects','video'];
let mixer=null, routing=Promise.resolve(), routeEpoch=0, routeOK=false;
const effectPlayers=new Set();
const nodes=new WeakMap(), videoMutes=new WeakSet();
const clampVolume=v=>Math.max(0,Math.min(100,Number.isFinite(Number(v))?Number(v):100))/100;
function outputStatus(text){channel.postMessage({type:'AUDIO_OUTPUT_STATUS',screenId,text});}
function smoothGain(node,value){node.gain.setTargetAtTime(value,mixer.ctx.currentTime,.015);}
function ensureMixer(){
 if(mixer)return mixer;
 const ctx=new AudioContext(), master=ctx.createGain(), channels={};
 master.gain.value=0;master.connect(ctx.destination);
 for(const name of buses){channels[name]=ctx.createGain();channels[name].connect(master);}
 mixer={ctx,master,channels};
 if(networkAudioGate)ctx.addEventListener('statechange',()=>{
   networkAudioGate.onContextStateChange();
 });
 ctx.addEventListener('statechange',()=>{if(ctx.state==='running')outputStatus(routeOK?'Микшер активен':'Ожидание аудиовыхода');});
 return mixer;
}
function refreshGains(){
 if(!mixer)return;
 for(const name of buses){const c=outputSettings.channels?.[name]||{};smoothGain(mixer.channels[name],c.muted?0:clampVolume(c.volume??100));}
 smoothGain(mixer.master,routeOK&&(!networkAudioGate||networkAudioGate.unlocked)&&!outputSettings.muted?clampVolume(outputSettings.volume):0);
}
function mediaGain(media){
 const node=nodes.get(media);if(!node)return;
 const weather=node.bus==='atmosphere'||media===thunderAudio;
 smoothGain(node.gain,(videoMutes.has(media)?0:1)*(ambientGains.get(media)??1)*(weather?clampVolume(visualSettings.atmosphereVolume):1)*(media.effectVolume??1));
}
function detachMedia(media){const n=nodes.get(media);if(n){n.source.disconnect();n.gain.disconnect();nodes.delete(media);}}
function routeMedia(media){
 if(!media||!['AUDIO','VIDEO'].includes(media.tagName))return Promise.resolve();
 try{
 const m=ensureMixer();
 if(!routeEpoch)routeOutput();
 if(!nodes.has(media)){
 const bus=media.tagName==='VIDEO'?'video':(media===thunderAudio||effectPlayers.has(media))?'effects':ambientDecks.includes(media)?'atmosphere':'music';
 const source=m.ctx.createMediaElementSource(media), gain=m.ctx.createGain();gain.gain.value=0;source.connect(gain);gain.connect(m.channels[bus]);nodes.set(media,{source,gain,bus});media.volume=1;media.muted=false;
 }
 mediaGain(media);refreshGains();
 if(m.ctx.state!=='running')m.ctx.resume().catch(()=>{});
 return routing;
 }catch(e){media.muted=true;outputStatus('Ошибка микшера: '+e.message);return Promise.resolve();}
}
function routeOutput(){
 const epoch=++routeEpoch;routeOK=false;
 try{ensureMixer();}catch(e){outputStatus('Web Audio недоступен: '+e.message);return;}
 mixer.master.gain.cancelScheduledValues(mixer.ctx.currentTime);mixer.master.gain.setValueAtTime(0,mixer.ctx.currentTime);
 routing=routing.catch(()=>{}).then(async()=>{
  if(epoch!==routeEpoch)return;
  const output=outputSettings.output,sink=output==='default'||output==='cast'?'':output;
  const canSelect=typeof mixer.ctx.setSinkId==='function';
  const activate=text=>{
   routeOK=true;refreshGains();
   if(mixer.ctx.state!=='running')mixer.ctx.resume().catch(()=>{});
   outputStatus(text);networkAudioGate?.publish();
  };
  try{
   if(canSelect){if(mixer.ctx.sinkId!==sink)await mixer.ctx.setSinkId(sink);}
   else if(sink)throw new Error('Web Audio не поддерживает выбор устройства в этом Chromium');
   if(epoch!==routeEpoch)return;
   activate(output==='cast'?'Web: звук вкладки':'Аудиовыход применён');
  }catch(error){
   if(epoch!==routeEpoch)return;
   if(!sink){outputStatus('Звук отключён: '+error.message);return;}
   try{
    if(canSelect&&mixer.ctx.sinkId!=='')await mixer.ctx.setSinkId('');
    if(epoch!==routeEpoch)return;
    activate('Выбранное устройство недоступно. Используется выход по умолчанию.');
   }catch(fallbackError){
    if(epoch===routeEpoch)outputStatus('Звук отключён: '+fallbackError.message);
   }
  }
 });
}
function updateAudioOutput(settings){
 if(!settings||typeof settings.output!=='string')return;
 const changed=!mixer||settings.output!==outputSettings.output;
 outputSettings={output:settings.output,volume:settings.volume??100,muted:!!settings.muted,channels:settings.channels||{}};
 if(changed)routeOutput();else refreshGains();
 [currentAudio,currentMedia,thunderAudio,...ambientDecks].forEach(routeMedia);
}
navigator.mediaDevices?.addEventListener('devicechange',routeOutput);
window.addEventListener('pointerdown',()=>{if(mixer?.ctx.state==='suspended')mixer.ctx.resume().catch(()=>{});});
function playAudio(file, name, trackId) {
  if (!file) return;

  stopAudio(false, false);

  currentAudioURL = mediaURL(file);
  currentAudioName = name || '';
  currentAudioTrackId = trackId ?? null;

  const audio = new Audio(currentAudioURL);
  currentAudio = audio;

  audio.loop = false;
  audio.preload = 'auto';
  const sendTime=()=>{if(currentAudio===audio)channel.postMessage({type:'MUSIC_TIME',screenId,trackId:currentAudioTrackId,position:audio.currentTime,duration:audio.duration});};
  for(const event of ['timeupdate','loadedmetadata','seeked'])audio.addEventListener(event,sendTime);

  audio.addEventListener('playing', () => {
    if (currentAudio !== audio) return;

    reportAudio('AUDIO_PLAYING');

    report(currentAudioName ? '♫ Музыка играет: ' + currentAudioName : '♫ Музыка играет.');
  });

  audio.addEventListener('pause', () => {
    if (currentAudio !== audio) return;
    if (audio.ended) return;

    reportAudio('AUDIO_PAUSED');
  });

  audio.addEventListener('ended', () => {
    if (currentAudio !== audio) return;

    const finishedTrackId = currentAudioTrackId;
    const finishedName = currentAudioName;

    stopAudio(false, false);

    channel.postMessage({
      type: 'AUDIO_ENDED',
      screenId,
      trackId: finishedTrackId
    });

    report(finishedName ? 'Композиция завершена: ' + finishedName : 'Композиция завершена.');
  });

  audio.addEventListener('error', () => {
    if (currentAudio !== audio) return;

    const failedName = currentAudioName;
    const failedTrackId = currentAudioTrackId;

    stopAudio(false, false);

    channel.postMessage({
      type: 'AUDIO_ERROR',
      screenId,
      trackId: failedTrackId,
      text: failedName ? 'Ошибка воспроизведения аудио: ' + failedName : 'Ошибка воспроизведения аудио.'
    });
  });

  routeMedia(audio).then(()=>{
    if(currentAudio!==audio)return;
    if(networkAudioGate&&!networkAudioGate.unlocked){audio.stagebornPending=true;return;}
    return audio.play();
  }).catch(error => {
    if (currentAudio !== audio) return;

    if(networkAudioGate&&error.name==='NotAllowedError'){
      audio.stagebornPending=true;
      if(networkAudioGate.unlocked)networkAudioGate.reset(true);
    }
    reportAudio('AUDIO_BLOCKED');

    report(
      'Браузер заблокировал запуск музыки. ' +
      'Разреши автовоспроизведение звука для Stageborn. ' +
      'После этого нажми «Старт» ещё раз.'
    );
  });
}

/* Пауза */

function pauseAudio() {
  if(currentAudio)currentAudio.stagebornPending=false;
  if (!currentAudio || currentAudio.paused) return;

  currentAudio.pause();
}

/* Продолжение */

function resumeAudio() {
  if (!currentAudio || !currentAudio.paused) return;

  if(networkAudioGate&&!networkAudioGate.unlocked){currentAudio.stagebornPending=true;return;}
  const audio=currentAudio;
  audio.play().catch(error => {
    if(audio!==currentAudio)return;
    if(networkAudioGate&&error.name==='NotAllowedError'){
      audio.stagebornPending=true;
      networkAudioGate.reset(true);
    }
    report(
      'Не удалось продолжить музыку. ' +
      'Проверь разрешение на воспроизведение звука.'
    );
  });
}

/* Очистка визуального содержимого */

function clearScreen(immediate=false) {
  if(!immediate){transitionPlaceholder();return;}
  freezeBattlemap(false);
  disposeBattlemap();
  stopAtmosphere();
  cancelTransition();
  if (currentMedia && currentMedia.tagName === 'VIDEO') {
    currentMedia.pause();
    detachMedia(currentMedia);
    currentMedia.removeAttribute('src');
    currentMedia.load();
  }

  revokeCurrentURL();

  currentMedia = null;
  ++seq; img=null; cv.style.display='none';
  
  imageFrame.style.display = 'none';

  initialVisual=false;hint.style.opacity='1';stage.replaceChildren(hint);

  report('Экран очищен. Музыка продолжает играть.');
}

/* Открытие изображения или видео */

/* Spatial index keeps wet-glass collision checks local instead of scanning every prior drop. */
function createDropCollisionGrid() {
  const cellSize = 16;
  const buckets = new Map();

  function cellKey(x, y) {
    return Math.floor(x / cellSize) + ',' + Math.floor(y / cellSize);
  }

  function clear() {
    for (const bucket of buckets.values()) bucket.length = 0;
  }

  function add(drop, index) {
    drop.collisionIndex = index;
    const key = cellKey(drop.x, drop.y);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = [];
      buckets.set(key, bucket);
    }
    bucket.push(drop);
  }

  function find(drop) {
    const cellX = Math.floor(drop.x / cellSize);
    const cellY = Math.floor(drop.y / cellSize);
    let match = null;
    let matchIndex = Infinity;

    for (let y = cellY - 1; y <= cellY + 1; y++) {
      for (let x = cellX - 1; x <= cellX + 1; x++) {
        const bucket = buckets.get(x + ',' + y);
        if (!bucket) continue;

        for (const candidate of bucket) {
          if (candidate.collisionIndex >= matchIndex) continue;
          const dx = candidate.x - drop.x;
          const dy = candidate.y - drop.y;
          const limit = (candidate.r + drop.r) * 0.75;
          if (dx * dx + dy * dy < limit * limit) {
            match = candidate;
            matchIndex = candidate.collisionIndex;
          }
        }
      }
    }
    return match;
  }

  return {clear, add, find};
}

let visualSettings={transition:'fade',duration:3,brightness:100,contrast:100,saturation:100,atmosphere:'none',atmosphereIntensity:50,atmosphereSpeed:100,atmosphereSound:false,atmosphereVolume:40};
let visualGeneration=0;
let transitionLayer=null;
let initialVisual=true;let fadeComposition=null;
let pendingMedia=null;
// Независимый атмосферный слой. Не перехватывает контекстное меню Chromecast.
let atmosphereCanvas=null, atmosphereRAF=0, atmosphereMode='none', particles=[], lastAtmosphere=0, stormNext=0, flash=0;
let thunderAudio=null, ambientAudio=null, thunderTimer=0;
function atmosphereStatus(text){channel.postMessage({type:'ATMOSPHERE_STATUS',screenId,text});}
let ambientDecks=[], ambientGains=new WeakMap(), ambientTick=0, ambientEpoch=0, ambientLast=-1, ambientFade=null, ambientBusy=false;
function gain(a,g){ambientGains.set(a,g);mediaGain(a);}
async function startAtmosphereAudio(audio){
 if(!audio||!visualSettings.atmosphereSound)return false;
 try{await routeMedia(audio);if(!visualSettings.atmosphereSound||(!ambientDecks.includes(audio)&&audio!==thunderAudio))return false;await audio.play();atmosphereStatus(audio.muted?'Атмосфера: звук отключён':'Атмосфера воспроизводится');return true;}
 catch(e){atmosphereStatus('Ошибка звука: '+e.message);return false;}
}
function prepareDeck(a){let k;do{k=Math.floor(Math.random()*3);}while(k===ambientLast);ambientLast=k;a.src=`assets/audio/${atmosphereMode}-${k}.ogg`;a.load();}
function stopAmbient(){ambientEpoch++;clearInterval(ambientTick);ambientTick=0;ambientFade=null;ambientBusy=false;for(const a of ambientDecks){a.pause();detachMedia(a);a.removeAttribute('src');a.load();}ambientDecks=[];ambientAudio=null;ambientLast=-1;}
function syncAmbient(){
 if(!visualSettings.atmosphereSound||atmosphereMode==='none'){stopAmbient();thunderAudio?.pause();clearTimeout(thunderTimer);atmosphereStatus('Звуки атмосферы отключены');return;}
 if(!ambientDecks.length){ambientDecks=[new Audio(),new Audio()];for(const a of ambientDecks){a.preload='auto';a.addEventListener('error',()=>{if(ambientDecks.includes(a))atmosphereStatus('Ошибка загрузки: '+a.src);});}ambientAudio=ambientDecks[0];gain(ambientAudio,1);gain(ambientDecks[1],0);prepareDeck(ambientAudio);prepareDeck(ambientDecks[1]);startAtmosphereAudio(ambientAudio);ambientTick=setInterval(tickAmbient,40);}
 else {ambientDecks.forEach(routeMedia);if(ambientAudio.paused&&!ambientBusy&&!ambientFade)startAtmosphereAudio(ambientAudio);}routeMedia(thunderAudio);
}
async function tickAmbient(){
 if(!ambientAudio||ambientBusy)return;
 if(ambientFade){const {from,to,start}=ambientFade;const f=Math.min(1,(performance.now()-start)/4000);gain(from,Math.cos(f*Math.PI/2));gain(to,Math.sin(f*Math.PI/2));if(f>=1){from.pause();gain(from,0);ambientAudio=to;ambientFade=null;prepareDeck(from);}return;}
 const from=ambientAudio;if(!Number.isFinite(from.duration)||from.duration-from.currentTime>4.3||from.paused&&!from.ended)return;
 const to=ambientDecks.find(a=>a!==from);const epoch=ambientEpoch;ambientBusy=true;gain(to,0);const ok=await startAtmosphereAudio(to);if(epoch!==ambientEpoch)return;ambientBusy=false;if(ok)ambientFade={from,to,start:performance.now()};
}
function playThunder(){if(!thunderAudio||atmosphereMode!=='storm'||!visualSettings.atmosphereSound)return;const audio=thunderAudio;audio.pause();audio.src=`assets/audio/thunder-${Math.floor(Math.random()*3)}.ogg`;startAtmosphereAudio(audio);}
window.addEventListener('pointerdown',()=>{if(ambientAudio?.paused&&visualSettings.atmosphereSound)startAtmosphereAudio(ambientAudio);});
let atmosphereWorker=null, atmosphereVisibility=null;
function stopAtmosphere(){
  if(atmosphereVisibility){document.removeEventListener('visibilitychange',atmosphereVisibility);atmosphereVisibility=null;}
  atmosphereWorker?.terminate();atmosphereWorker=null;clearTimeout(thunderTimer);stopAmbient();if(thunderAudio){thunderAudio.pause();detachMedia(thunderAudio);thunderAudio.removeAttribute('src');thunderAudio.load();thunderAudio=null;}cancelAnimationFrame(atmosphereRAF);atmosphereRAF=0;atmosphereCanvas?.remove();atmosphereCanvas=null;particles=[];atmosphereMode='none';}
function syncAtmosphere(){
  const mode=visualSettings.atmosphere;
  if(!currentMedia||currentMedia.tagName==='CANVAS'||!['rain','storm','snow','fog','fireflies','embers','leaves','magic'].includes(mode)||Number(visualSettings.atmosphereIntensity)<=0){stopAtmosphere();atmosphereStatus('Ожидание изображения или активной атмосферы');return;}
  if(atmosphereCanvas&&mode===atmosphereMode){syncAmbient();return;}
  stopAtmosphere();atmosphereMode=mode;
  if(mode==='storm'){thunderAudio=new Audio();thunderAudio.preload='auto';routeMedia(thunderAudio);ambientDecks.forEach(routeMedia);}
  syncAmbient();const c=document.createElement('canvas');atmosphereCanvas=c;const low=!!window.stagebornNetwork?.token&&new URLSearchParams(location.search).get('quality')!=='max';c.width=low?480:960;c.height=low?270:540;c.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:3;pointer-events:none';stage.append(c);
  const ctx=c.getContext('2d');const W=c.width,H=c.height;const remoteQuality=window.stagebornNetwork?.token? (new URLSearchParams(location.search).get("quality")||"auto"):"max";let quality=remoteQuality==="performance"?.4:remoteQuality==="auto"?.65:1;let fpsStart=performance.now(),frames=0;
  particles=Array.from({length:mode==='storm'?520:240},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random(),phase:Math.random()*Math.PI*2}));
  lastAtmosphere=0;stormNext=performance.now()+9000+Math.random()*11000;flash=0;
  let bolt=null;let thunderNext=performance.now()+25000+Math.random()*25000;
  // Rain depth and optical foreground water, independent of other effects.
  const wet=mode==='rain'||mode==='storm', storm=mode==='storm';
  const rand=(a,b)=>a+Math.random()*(b-a);
  const wrap=(x,n)=>((x%n)+n)%n;
  const rain=wet?Array.from({length:storm?700:340},(_,i)=>({x:rand(0,W),y:rand(0,H),z:i%3,r:Math.random(),phase:rand(0,6.28)})):[];
  const scene=document.createElement('canvas');scene.width=W;scene.height=H;
  const sc=scene.getContext('2d');
  let sceneMedia=null,sceneFilter='',lastSample=-Infinity,sceneReady=false;
  function sampleScene(t){
    const el=currentMedia;if(!el)return false;
    const f=el.style.filter||'none';
    if(el===sceneMedia&&f===sceneFilter&&(el.tagName==='IMG'||t-lastSample<.083))return sceneReady;
    const w=el.videoWidth||el.naturalWidth,h=el.videoHeight||el.naturalHeight;if(!w||!h)return false;
    try{sc.fillStyle='#000';sc.fillRect(0,0,W,H);const k=el.tagName==='IMG'?Math.max(W/w,H/h):Math.min(W/w,H/h);sc.filter=f;sc.drawImage(el,(W-w*k)/2,(H-h*k)/2,w*k,h*k);sc.filter='none';sceneMedia=el;sceneFilter=f;lastSample=t;sceneReady=true;return true;}catch{return false;}
  }
  function newDrop(initial=false){
    const r=storm?rand(.7,6.5):rand(1.1,5.2);return {x:rand(8,W-8),y:initial?rand(0,H):rand(-15,H*.65),r,phase:rand(0,6.28),v:0,wait:rand(.3,4),age:initial?2:0,trail:[],last:0,shape:rand(.8,1.2)};
  }
  const drops=wet?Array.from({length:storm?240:32},()=>newDrop(true)):[];
  const dropCollisionGrid=wet?createDropCollisionGrid():null;
  const RAIN_SPEED=[240,470,760];
  const RAIN_WIND=[.55,1,1.45];
  const RAIN_EXPOSURE=[.018,.027,.036];
  const RAIN_WIDTH=[.48,.85,1.65];
  const RAIN_OPACITY=[.13,.26,.22];
  function drawRain(dt,speed,intensity,t){
    const wind=(storm?145:65)+Math.sin(t*.38)*35+Math.sin(t*.91)*16;
    for(let i=0;i<Math.ceil(rain.length*intensity);i++){
      const p=rain[i],z=p.z,r=p.r;
      const vy=RAIN_SPEED[z]*(.65+r*.65)*(storm?1.22:1);
      const vx=-wind*RAIN_WIND[z]+Math.sin(t*1.2+p.phase)*18;
      p.x=wrap(p.x+vx*dt*speed,W);p.y=wrap(p.y+vy*dt*speed,H);
      const exposure=RAIN_EXPOSURE[z]*(.65+r*.7), dx=vx*exposure,dy=vy*exposure;
      ctx.lineWidth=RAIN_WIDTH[z]*(.65+r*.65);ctx.lineCap='round';
      ctx.strokeStyle=`rgba(205,222,238,${RAIN_OPACITY[z]*(.5+r*.8)})`;
      ctx.beginPath();for(const ox of [-W,0,W])for(const oy of [-H,0,H]){const x=p.x+ox,y=p.y+oy;if(x<-60||x>W+60||y<-90||y>H+90)continue;ctx.moveTo(x-dx,y-dy);ctx.lineTo(x,y);}ctx.stroke();
    }
  }
  function drawWetGlass(dt,speed,intensity,t){
    const n=Math.ceil(drops.length*intensity), optical=quality>=.55&&sampleScene(t), step=dt*speed;
    ctx.save();
    dropCollisionGrid.clear();
    for(let i=0;i<n;i++){
      let d=drops[i];d.age+=step;d.wait-=step;
      if(d.wait<=0){d.v=Math.min(110,d.v+step*(12+d.r*8));if(d.v>20&&Math.random()<step*.7){d.wait=rand(.3,2.4);}}
      else d.v*=Math.exp(-step*5);
      d.y+=d.v*step;d.x+=Math.sin(d.y*.07+d.phase)*d.v*step*.065;
      d.last+=step;if(d.last>.07&&d.v>3){d.trail.push({x:d.x,y:d.y,age:0});d.last=0;}
      const lifetime=storm?8:4;let kept=0;for(const q of d.trail){q.age+=step;if(q.age<lifetime)d.trail[kept++]=q;}d.trail.length=kept;if(kept>110)d.trail.splice(0,kept-110);
      if(d.y>H+12){
        d=newDrop();
        drops[i]=d;
        dropCollisionGrid.add(d,i);
        continue;
      }
      const collision=dropCollisionGrid.find(d);
      if(collision){
        collision.r=Math.min(storm?10:7,Math.hypot(collision.r,d.r));
        collision.v=Math.max(collision.v,d.v);
        d=newDrop();
        drops[i]=d;
        dropCollisionGrid.add(d,i);
        continue;
      }
      dropCollisionGrid.add(d,i);
      const r=d.r,x=d.x,y=d.y,stretch=1.05+Math.min(.9,d.v/100),ry=r*stretch;
      ctx.globalAlpha=Math.min(1,d.age)*(.7+.3*intensity);
      for(let j=1;j<d.trail.length;j++){const q=d.trail[j],prev=d.trail[j-1];ctx.strokeStyle=`rgba(210,230,245,${.16*Math.max(0,1-q.age/(storm?8:4))})`;ctx.lineWidth=r*.35;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(prev.x,prev.y);ctx.lineTo(q.x,q.y);ctx.stroke();}
      ctx.save();ctx.translate(x,y);ctx.scale(d.shape,1);
      ctx.beginPath();ctx.moveTo(0,-ry);ctx.bezierCurveTo(-r*.45,-ry,-r*1.15,-ry*.25,-r*.94,ry*.4);ctx.bezierCurveTo(-r*.7,ry*1.1,r*.8,ry*1.15,r,ry*.35);ctx.bezierCurveTo(r*1.1,-ry*.3,r*.35,-ry*.9,0,-ry);ctx.closePath();
      ctx.save();ctx.clip();
      if(optical){const sw=Math.min(W,r*5),sh=Math.min(H,ry*5),sx=Math.max(0,Math.min(W-sw,x-sw/2)),sy=Math.max(0,Math.min(H-sh,y-sh/2));ctx.save();ctx.scale(-1,-1);ctx.drawImage(scene,sx,sy,sw,sh,-r*1.2,-ry*1.2,r*2.4,ry*2.4);ctx.restore();}
      const g=ctx.createLinearGradient(-r,-ry,r,ry);g.addColorStop(0,'rgba(12,24,36,.48)');g.addColorStop(.4,'rgba(170,205,230,.04)');g.addColorStop(.75,'rgba(20,35,50,.12)');g.addColorStop(1,'rgba(245,252,255,.72)');ctx.fillStyle=g;ctx.fillRect(-r*1.3,-ry*1.3,r*2.6,ry*2.6);ctx.restore();
      ctx.strokeStyle='rgba(15,28,40,.32)';ctx.lineWidth=.55;ctx.stroke();ctx.strokeStyle='rgba(250,253,255,.76)';ctx.lineWidth=.65;ctx.beginPath();ctx.ellipse(-r*.15,ry*.18,r*.72,ry*.68,0,.2,1.65);ctx.stroke();ctx.restore();
    }ctx.restore();
  }
  // Seamless, advected fractal density field; three independent depth layers.
  const fogField=document.createElement('canvas');fogField.width=low?80:240;fogField.height=low?45:135;
  const fc=fogField.getContext('2d'), fw=fogField.width,fh=fogField.height;
  const fogImage=fc.createImageData(fw,fh);let fogTime=0,fogLast=-1;
  const grids=Array.from({length:3},()=>Array.from({length:4},()=>Float32Array.from({length:256},()=>Math.random())));
  function computeFog(data,fw,fh,grids,fogTime){
  function fogNoise(g,x,y){const ix=Math.floor(x),iy=Math.floor(y);let a=x-ix,b=y-iy;a=a*a*(3-2*a);b=b*b*(3-2*b);const x0=ix&15,x1=(ix+1)&15,y0=(iy&15)*16,y1=((iy+1)&15)*16;return (g[y0+x0]*(1-a)+g[y0+x1]*a)*(1-b)+(g[y1+x0]*(1-a)+g[y1+x1]*a)*b;}
      for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){
        const u=x/fw,v=y/fh;let opacity=0;
        for(let l=0;l<3;l++){
          const g=grids[l], t=fogTime, px=u*(4+l*1.5)-t*(.045+l*.025),py=v*(5+l*1.5)+Math.sin(t*.13+l)*.25;
          const warp=fogNoise(g[3],px*.8+t*.018,py*.8)*1.6;
          const f=.57*fogNoise(g[0],px+warp,py)+.29*fogNoise(g[1],px*2,py*2+warp)+.14*fogNoise(g[2],px*4,py*4);
          const height=Math.max(0,Math.min(1,(v-(.24+l*.13)+.12*Math.sin(u*8+t*.09+l))/.48));
          const a=Math.max(0,Math.min(.72,(f-.22)*1.45))*height*[.66,.72,.85][l];opacity=1-(1-opacity)*(1-a);
        }
        const i=(y*fw+x)*4;data[i]=205;data[i+1]=215;data[i+2]=224;data[i+3]=Math.round(255*opacity);
      }
}

  let fogWorker=null,fogBusy=false;
  if(mode==='fog'&&typeof Worker==='function'){
    let url;
    try{
      const workerSource='const computeFog=('+computeFog.toString()+');let fw,fh,grids;self.onmessage=({data:m})=>{if(m.type==="init"){({fw,fh,grids}=m);return;}const pixels=new Uint8ClampedArray(fw*fh*4);computeFog(pixels,fw,fh,grids,m.time);self.postMessage(pixels,[pixels.buffer]);};';
      url=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
      fogWorker=new Worker(url);
      atmosphereWorker=fogWorker;
      fogWorker.onmessage=({data})=>{fogBusy=false;if(atmosphereCanvas!==c)return;fogImage.data.set(data);fc.putImageData(fogImage,0,0);};
      fogWorker.onerror=()=>{fogWorker?.terminate();if(atmosphereWorker===fogWorker)atmosphereWorker=null;fogWorker=null;fogBusy=false;fogLast=-1;};
      fogWorker.postMessage({type:'init',fw,fh,grids});
    }catch(e){fogWorker?.terminate();fogWorker=null;console.warn('Fog worker unavailable',e);}
    finally{if(url)URL.revokeObjectURL(url);}
  }
  function drawFog(dt,speed,intensity){
    fogTime+=dt*speed;
    if(!fogBusy&&(fogTime-fogLast>=.065||fogLast<0)){
      fogLast=fogTime;
      if(fogWorker){fogBusy=true;try{fogWorker.postMessage({time:fogTime});}catch(e){fogWorker.terminate();if(atmosphereWorker===fogWorker)atmosphereWorker=null;fogWorker=null;fogBusy=false;}}
      if(!fogWorker){computeFog(fogImage.data,fw,fh,grids,fogTime);fc.putImageData(fogImage,0,0);}
    }
    ctx.save();ctx.globalAlpha=Math.min(1,intensity*1.5);ctx.imageSmoothingEnabled=true;ctx.drawImage(fogField,0,0,W,H);ctx.restore();
  }
  function draw(now){
    if(atmosphereCanvas!==c)return;
    if(remoteQuality!=="max"&&lastAtmosphere&&now-lastAtmosphere<28){atmosphereRAF=requestAnimationFrame(draw);return;}
    frames++;if(now-fpsStart>=2000){const fps=frames*1000/(now-fpsStart);window.stagebornEffectFPS=fps;if(remoteQuality==="auto")quality=Math.max(.25,Math.min(.8,quality+(fps<24?-.1:fps>29?.05:0)));frames=0;fpsStart=now;}
    const dt=lastAtmosphere?Math.min(.2,(now-lastAtmosphere)/1000):0;lastAtmosphere=now;
    const intensity=Math.max(0,Math.min(1,Number(visualSettings.atmosphereIntensity)/100))*quality;const speed=Math.max(.25,Math.min(2,Number(visualSettings.atmosphereSpeed)/100));
    ctx.clearRect(0,0,W,H);const t=now/1000;const n=Math.ceil((mode==='fog'?32:mode==='storm'?520:mode==='rain'?240:mode==='snow'?210:90)*intensity);
    if(wet)drawRain(dt,speed,intensity,t);
    if(mode==='fog')drawFog(dt,speed,intensity);
    for(let i=0;i<(wet||mode==='fog'?0:n);i++){
      const p=particles[i],r=p.r;let vx=0,vy=0;ctx.globalAlpha=1;
      if(mode==='snow'){
        const depth=i%3;const size=[.65,1.7,4.2][depth]*(.65+r*.7);vx=(8+Math.sin(t*(.5+depth*.3)+p.phase)*18)*(1+depth*.7);vy=[16,48,110][depth]*(.65+r*.8);ctx.fillStyle=`rgba(245,250,255,${[.32,.75,.6][depth]})`;if(depth===2){const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,size*2);g.addColorStop(0,'rgba(255,255,255,.75)');g.addColorStop(.45,'rgba(245,250,255,.4)');g.addColorStop(1,'rgba(245,250,255,0)');ctx.fillStyle=g;}ctx.beginPath();ctx.arc(p.x,p.y,size*(depth===2?2:1),0,Math.PI*2);ctx.fill();
       }else if(mode==='embers'){
        vx=Math.sin(t*2+p.phase)*85+Math.cos(p.phase)*65;vy=-160-r*360;
        const a=.35+.65*(.5+.5*Math.sin(t*(3+r*5)+p.phase));const len=8+r*23;const mag=Math.hypot(vx,vy);const dx=vx/mag*len,dy=vy/mag*len;
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(dy,dx));ctx.shadowColor='#ff7010';ctx.shadowBlur=low?0:5+r*5;
        const g=ctx.createLinearGradient(-len,0,2,0);g.addColorStop(0,'rgba(255,65,0,0)');g.addColorStop(.55,`rgba(255,105,15,${a})`);g.addColorStop(1,`rgba(255,248,180,${a})`);ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(-len,0);ctx.lineTo(-2,-(.6+r*1.4));ctx.lineTo(2,0);ctx.lineTo(-3,.6+r*1.4);ctx.closePath();ctx.fill();ctx.restore();
      }else if(mode==='leaves'){
        vx=25+Math.sin(t+p.phase)*40;vy=25+r*45;
        const flip=Math.cos(t*(1.5+r*2)+p.phase), length=3+r*5;
        ctx.save();ctx.translate(p.x,p.y);ctx.rotate(t*(.4+r)+p.phase);ctx.scale(1,Math.max(.06,Math.abs(flip)));
        ctx.fillStyle=(flip>0?['#c38b32','#a34b27','#d8b44e']:['#986126','#74351d','#a88b3c'])[i%3];ctx.globalAlpha=.75;
        ctx.beginPath();ctx.moveTo(-length,0);ctx.quadraticCurveTo(0,-length*.65,length,0);ctx.quadraticCurveTo(0,length*.65,-length,0);ctx.fill();ctx.strokeStyle='#795126';ctx.lineWidth=.5;ctx.beginPath();ctx.moveTo(-length,0);ctx.lineTo(length,0);ctx.stroke();ctx.restore();
      }else if(mode==='magic'){
        if(p.birth===undefined){p.birth=now-Math.random()*3000;p.life=1200+Math.random()*2800;}
        let age=(now-p.birth)*speed/p.life;
        if(age>=1){p.x=Math.random()*W;p.y=Math.random()*H;p.birth=now;p.life=1200+Math.random()*2800;age=0;}
        const envelope=Math.pow(Math.sin(Math.PI*Math.max(0,age)),2), a=envelope*(.65+.35*Math.sin(t*13+p.phase)**2), radius=5+r*12;
        const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);g.addColorStop(0,`rgba(255,255,255,${a})`);g.addColorStop(.13,`rgba(235,220,255,${a})`);g.addColorStop(.35,`rgba(170,110,255,${a*.55})`);g.addColorStop(1,'rgba(125,70,255,0)');ctx.fillStyle=g;ctx.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
        ctx.strokeStyle=`rgba(245,230,255,${a*.85})`;ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(p.x-radius*.55,p.y);ctx.lineTo(p.x+radius*.55,p.y);ctx.moveTo(p.x,p.y-radius*.85);ctx.lineTo(p.x,p.y+radius*.85);ctx.stroke();
      }else{
        vx=Math.sin(t*.8+p.phase)*20;vy=mode==='embers'?-25-r*50:Math.cos(t*.6+p.phase)*12;
        const a=.25+.65*(.5+.5*Math.sin(t*(1+r)+p.phase));const color=mode==='embers'?'255,132,40':mode==='magic'?'166,128,255':'225,255,130';const radius=3+r*8;const g=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,radius);g.addColorStop(0,`rgba(${color},${a})`);g.addColorStop(1,`rgba(${color},0)`);ctx.fillStyle=g;ctx.fillRect(p.x-radius,p.y-radius,radius*2,radius*2);
      }
      if(mode==='storm'){p.x=((p.x+vx*dt*speed)%W+W)%W;p.y=((p.y+vy*dt*speed)%H+H)%H;continue;}
      p.x=((p.x+vx*dt*speed+260)%(W+520)+(W+520))%(W+520)-260;p.y=((p.y+vy*dt*speed+30)%(H+60)+(H+60))%(H+60)-30;
    }
    if(wet&&!low)drawWetGlass(dt,speed,intensity,t);
    if(mode==='storm'){
      if(now>=stormNext){bolt={start:now,x:rand(0,W),y:rand(-H*.3,H*.35),power:rand(.45,.85),second:rand(100,220),third:Math.random()<.35?rand(300,420):9999};stormNext=now+9000+Math.random()*11000;if(now>=thunderNext){thunderTimer=setTimeout(playThunder,rand(700,2400));thunderNext=now+25000+Math.random()*25000;}}
      if(bolt){const age=now-bolt.start;const pulse=(offset,width)=>age>=offset?Math.exp(-(age-offset)/width):0;const strength=Math.min(1,pulse(0,48)+.65*pulse(bolt.second,85)+.4*pulse(bolt.third,65))*bolt.power*intensity; if(age>1000)bolt=null;else if(strength>.005){ctx.save();ctx.globalAlpha=strength;const g=ctx.createRadialGradient(bolt.x,bolt.y,0,bolt.x,bolt.y,W*.95);g.addColorStop(0,'rgba(250,252,255,.98)');g.addColorStop(.25,'rgba(200,220,255,.75)');g.addColorStop(.65,'rgba(130,160,210,.25)');g.addColorStop(1,'rgba(90,120,180,.03)');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);ctx.restore();}}

    }
    ctx.globalAlpha=1;
    if(!document.hidden)atmosphereRAF=requestAnimationFrame(draw);
  }
  atmosphereVisibility=()=>{
    if(atmosphereCanvas!==c)return;
    if(document.hidden){cancelAnimationFrame(atmosphereRAF);atmosphereRAF=0;return;}
    lastAtmosphere=0;
    if(!atmosphereRAF)atmosphereRAF=requestAnimationFrame(draw);
  };
  document.addEventListener('visibilitychange',atmosphereVisibility);
  if(!document.hidden)atmosphereRAF=requestAnimationFrame(draw);
}
function disposeMedia(el,url){
  if(el?.tagName==='VIDEO'){el.pause();detachMedia(el);el.removeAttribute('src');el.load();}
  el?.remove();if(url)URL.revokeObjectURL(url);
}
let cancelSceneTransition=null;
function cancelTransition(){
  const cancel=cancelSceneTransition;cancelSceneTransition=null;cancel?.();
  visualGeneration++;
  if(fadeComposition){if(hint.parentNode===fadeComposition)stage.insertBefore(hint,stage.firstChild);fadeComposition.remove();fadeComposition=null;}
  hint.style.opacity=initialVisual?'0':'1';hint.style.zIndex='';if(currentMedia&&hint.parentNode===stage)hint.remove();
  transitionLayer?.remove();transitionLayer=null;
  if(pendingMedia){const p=pendingMedia;pendingMedia=null;p.cancelAssets?.();p.abort?.();disposeMedia(p.el,p.url);}
}
function filterMedia(el){if(el)el.style.filter=`brightness(${visualSettings.brightness}%) contrast(${visualSettings.contrast}%) saturate(${visualSettings.saturation}%)`;}
function applyVisual(){filterMedia(currentMedia);filterMedia(pendingMedia?.el);}
function prepareMedia(file,kind,name,hold=false){
  const el=document.createElement(kind==='image'?'img':'video');
  const url=mediaURL(file);
  const p={el,url,abort:null};
  p.ready=new Promise((resolve,reject)=>{
    let timer;
    const done=(error)=>{clearTimeout(timer);el.removeEventListener('error',fail);el.removeEventListener('loadeddata',loaded);p.abort=null;error?reject(error):resolve();};
    const fail=()=>done(new Error('Не удалось загрузить медиафайл'+(el.error?' (код '+el.error.code+': '+el.error.message+')':'')));
    const loaded=()=>done();
    p.abort=()=>done(new Error('Отменено'));
    timer=setTimeout(fail,30000);
    el.addEventListener('error',fail,{once:true});
    if(kind==='video'){
      el.controls=false;el.disablePictureInPicture=true;el.disableRemotePlayback=true;el.addEventListener("contextmenu",e=>e.preventDefault());el.autoplay=false;el.playsInline=true;el.loop=true;el.preload='auto';if(window.stagebornNetwork?.token)el.muted=true;
      el.addEventListener('loadeddata',loaded,{once:true});el.src=url;el.load();if(window.stagebornNetwork?.token&&!hold)el.play().catch(()=>{});
      if(el.readyState>=2)loaded();
    }else{el.alt=name||'';el.src=url;el.decode().then(loaded,fail);}
  });
  return p;
}
function commitMedia(p,kind,name,strict=false){
  if(kind!=='battlemap')freezeBattlemap(false);
  disposeBattlemap();
  const old=currentMedia,oldURL=currentURL;
  initialVisual=false;currentMedia=p.el;currentURL=p.url;pendingMedia=null;
  p.el.style.opacity='';p.el.style.zIndex='';
  if(p.el.parentNode!==stage)stage.insertBefore(p.el,stage.firstChild);
  if(old)disposeMedia(old,oldURL);
  hint.remove();
  if(imageFrame.parentNode!==stage)stage.append(imageFrame);
  if(cv.parentNode!==stage)stage.append(cv);
  applyVisual();applyFrame();syncAtmosphere();
  if(kind==='video'){
    const el=p.el;
    el.addEventListener('error',()=>{if(currentMedia===el)report('Ошибка воспроизведения видео');});
    el.addEventListener('playing',()=>{if(currentMedia===el)report(name ? 'Воспроизведение: '+name : 'Воспроизводится видео.');});
    el.addEventListener('pause',()=>{if(currentMedia===el)report('Видео на паузе');});
    return routeMedia(el).then(()=>{if(currentMedia===el)return el.play();}).catch(error=>{if(strict)throw error;if(currentMedia!==el)return;el.muted=true;el.play().catch(()=>report('Нажмите на экран для запуска видео'));report('Видео: автоматический запуск со звуком заблокирован');});
  }else report(name ? 'Изображение открыто: '+name : 'Изображение открыто.');
}
async function transitionFile(file,kind,name,profile){
  if(!file||!['image','video'].includes(kind))return;
  cancelTransition();const token=visualGeneration;
  const nextSettings=profile?{...visualSettings,...profile.visualSettings}:visualSettings;const nextFrame=profile?.frameId||frameTheme;
  const mode=nextSettings.transition;
  const p=prepareMedia(file,kind,name);pendingMedia=p;
  try{await p.ready;}catch(e){if(token===visualGeneration){cancelTransition();report(e.message);}return;}
  if(token!==visualGeneration)return;
  p.el.style.filter=`brightness(${nextSettings.brightness}%) contrast(${nextSettings.contrast}%) saturate(${nextSettings.saturation}%)`;
  await preloadFrame(nextFrame);if(token!==visualGeneration)return;
  const commit=()=>{visualSettings=nextSettings;frameTheme=nextFrame;commitMedia(p,kind,name);};
  if(mode==='none'){commit();return;}
  animateVisual(mode,token,p.el,commit,nextFrame,nextSettings.duration);
}
function commitPlaceholder(){
  freezeBattlemap(false);disposeBattlemap();const old=currentMedia,oldURL=currentURL;stopAtmosphere();currentMedia=null;currentURL=null;if(old)disposeMedia(old,oldURL);++seq;img=null;cv.style.display='none';imageFrame.style.display='none';initialVisual=false;hint.style.opacity='1';hint.style.zIndex='';if(hint.parentNode!==stage)stage.insertBefore(hint,stage.firstChild);report('Экран очищен. Музыка продолжает играть.');
}
function transitionPlaceholder(){
  cancelTransition();const token=visualGeneration;const mode=visualSettings.transition;
  if(mode==='none'){clearScreen(true);return;}
  const commit=commitPlaceholder;
  if(!currentMedia&&!initialVisual){commit();return;}
  animateVisual(mode,token,hint,commit);
}
/* Mist is the only transition that needs animated cloud particles. */
function createTransitionClouds(mode, random = Math.random) {
  if (mode === 'shadow' || mode === 'radiance' || mode === 'sunblind') return [];
  return Array.from({length:32},()=>({
    x:random()*600-60,
    y:random()*350-40,
    r:65+random()*100,
    v:10+random()*40
  }));
}

function animateVisual(mode,token,incoming,commit,incomingFrame=frameTheme,seconds=visualSettings.duration,onComplete=()=>{}){
  const duration=Math.max(500,Number(seconds)*1000||3000);
  const start=performance.now();let swapped=false;
  const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x);};
  if(mode==='fade'){
    const group=document.createElement('div');group.className='fade-composition';fadeComposition=group;group.style.opacity='0';
    // Keep the old composition intact until the incoming one is fully visible.
    incoming.style.opacity='1';
    group.append(incoming);stage.append(group);
    if(incoming!==hint){
      if(incomingFrame==='original'){const f=imageFrame.cloneNode(true);f.style.display='block';group.append(f);}
      else if(loadedFrames.has(incomingFrame)){const f=document.createElement('canvas');f.className='artistic-frame';f.style.display='block';group.append(f);paintFrame(f,loadedFrames.get(incomingFrame));}
    }
    function fade(now){if(token!==visualGeneration)return;const t=Math.min(1,(now-start)/duration);group.style.opacity=String(smooth(t));if(t<1)requestAnimationFrame(fade);else{stage.insertBefore(incoming,stage.firstChild);commit();group.remove();fadeComposition=null;onComplete();}}
    requestAnimationFrame(fade);return;
  }
  const layer=document.createElement('canvas');transitionLayer=layer;
  layer.width=480;layer.height=270;layer.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:8;pointer-events:none';stage.append(layer);
  const ctx=layer.getContext('2d');
  if(!ctx){
    layer.remove();
    if(transitionLayer===layer)transitionLayer=null;
    commit();onComplete();
    return;
  }
  const clouds=createTransitionClouds(mode);
  function fill(color,alpha){ctx.globalAlpha=alpha;ctx.fillStyle=color;ctx.fillRect(0,0,480,270);ctx.globalAlpha=1;}
  const sunPeak=.5;
  function tick(now){
    if(token!==visualGeneration)return;
    const t=Math.min(1,(now-start)/duration);const a=smooth(t<.5?t*2:(1-t)*2);
    ctx.clearRect(0,0,480,270);
    if(mode==='sunblind'){
      // Свет входит чуть левее центра сверху, под углом вправо.
      const w=layer.width,h=layer.height,cx=w*.30,cy=-h*.06;
      const rising=t<sunPeak;
      const q=rising?Math.max(0,t/sunPeak):1;
      const recovery=rising?1:1-smooth((t-sunPeak)/(1-sunPeak));
      const spread=smooth(q);
      const radius=h*(.12+spread*2.3);
      const glow=ctx.createRadialGradient(cx,cy,0,cx,cy,radius);
      glow.addColorStop(0,'rgba(255,255,255,1)');
      glow.addColorStop(.22,'rgba(255,255,250,.98)');
      glow.addColorStop(.55,'rgba(255,249,228,.58)');
      glow.addColorStop(1,'rgba(255,249,228,0)');
      ctx.globalAlpha=recovery*Math.min(1,q*5);
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      // Мягкий расходящийся луч, без резких границ.
      ctx.save();ctx.translate(cx,cy);ctx.rotate(-32*Math.PI/180);ctx.scale(.19+spread*.40,2.65);
      const beam=ctx.createRadialGradient(0,0,0,0,0,h*(.22+spread));
      beam.addColorStop(0,'rgba(255,255,255,.95)');
      beam.addColorStop(.35,'rgba(255,252,238,.65)');
      beam.addColorStop(1,'rgba(255,252,238,0)');
      ctx.fillStyle=beam;ctx.fillRect(-w*2,-h,w*4,h*3);ctx.restore();
      ctx.globalAlpha=1;
      // Полная белая засветка достигается только на пике перехода.
      fill('#fff',rising?smooth((q-.35)/.65):recovery);
    }else if(mode==='shadow'||mode==='radiance')fill(mode==='shadow'?'#000':'#fff1cf',a);
    else{
      fill('#c4c7cd',a);
      for(const c of clouds){const x=((c.x+t*c.v+180)%780)-180;const g=ctx.createRadialGradient(x,c.y,0,x,c.y,c.r);g.addColorStop(0,`rgba(220,225,230,${a*.65})`);g.addColorStop(1,'rgba(220,225,230,0)');ctx.fillStyle=g;ctx.fillRect(x-c.r,c.y-c.r,c.r*2,c.r*2);}
    }
    const midpoint=.5;
    if(t>=midpoint&&!swapped){
      // Гарантируем непрозрачный кадр в момент смены даже при пропуске кадров.
      fill(mode==='shadow'?'#000':mode==='sunblind'?'#fff':mode==='radiance'?'#fff1cf':'#c4c7cd',1);
      swapped=true;commit();
    }
    if(t<1||!swapped)requestAnimationFrame(tick);else{layer.remove();if(transitionLayer===layer)transitionLayer=null;onComplete();}
  }
  requestAnimationFrame(tick);
}

/* Управление видео */



// Prepare independently of the live presentation. A scene starts its configured
// transition at the shared deadline, never while its assets are loading.
async function prepareSceneCue(data,signal){
  const scene=data.scene||{},kind=scene.kind;
  let pending=null,committed=false;
  const dispose=()=>{
    if(!pending||committed)return;
    const p=pending;pending=null;
    if(kind==='map')p.dispose();
    else{p.abort?.();disposeMedia(p.el,p.url);}
  };
  signal.addEventListener('abort',dispose,{once:true});
  try{
    if(kind==='map'){
      if(window.stagebornNetwork?.token||!scene.map)throw Error('invalid map cue');
      pending=await openBattlemap(data.file,scene.map.document,scene.map.layerFiles,scene.map.kind,signal);
      if(!pending)throw Error('map not ready');
    }else if(kind==='image'||kind==='video'){
      if(!data.file)throw Error('missing visual');
      pending=prepareMedia(data.file,kind,data.file.name,true);
      await pending.ready;
      if(signal.aborted)throw Error('cancelled');
      if(kind==='video'){await routeMedia(pending.el);if(!routeOK||mixer?.ctx.state!=='running')throw Error('audio not ready');}
    }else if(kind!=='clear')throw Error('invalid scene cue');
    const frame=scene.frameId||'original';
    await preloadFrame(frame);
    if(signal.aborted)throw Error('cancelled');
    return {dispose,commit(){
      if(signal.aborted)return Promise.reject(Error('cancelled'));
      cancelTransition();
      const token=visualGeneration,settings={...visualSettings,...scene.settings};
      const incoming=kind==='clear'?hint:pending.el;
      // A frozen map is still the old composition; place it beneath the
      // transition overlay rather than exposing the editor's live changes.
      if(battlemapFrozenFrame)battlemapFrozenFrame.style.zIndex='6';
      if(kind!=='clear')incoming.style.filter=`brightness(${settings.brightness}%) contrast(${settings.contrast}%) saturate(${settings.saturation}%)`;
      return new Promise((resolve,reject)=>{
        let playback;
        const cleanup=()=>{signal.removeEventListener('abort',abort);cancelSceneTransition=null;};
        const cancel=()=>{signal.removeEventListener('abort',abort);if(battlemapFrozenFrame)battlemapFrozenFrame.style.zIndex='9000';dispose();reject(Error('cancelled'));};
        const abort=()=>{if(token===visualGeneration)cancelTransition();};
        cancelSceneTransition=cancel;
        signal.addEventListener('abort',abort,{once:true});
        const swap=()=>{
          try{
            if(currentMedia!==incoming){freezeBattlemap(false);showBattlemapRuler(false);}
            visualSettings=settings;frameTheme=frame;
            committed=true;
            const result=kind==='clear'?commitPlaceholder():kind==='map'?pending.commit():commitMedia(pending,kind,data.file.name,true);
            playback=Promise.resolve(result).then(()=>null,error=>error);
          }catch(error){playback=Promise.resolve(error);}
        };
        const done=()=>{
          Promise.resolve(playback).then(error=>{
            if(token!==visualGeneration)return;
            cleanup();if(error)reject(error);else resolve();
          });
        };
        try{
          if(settings.transition==='none'||(kind==='clear'&&!currentMedia&&!initialVisual)){swap();done();}
          else animateVisual(settings.transition,token,incoming,swap,kind==='map'||kind==='clear'?'none':frame,settings.duration,done);
        }catch(error){cancelTransition();reject(error);}
      });
    }};
  }catch(error){dispose();throw error;}
}
function togglePlay() {
  if (!currentMedia || currentMedia.tagName !== 'VIDEO') return;

  if (currentMedia.paused) {
    currentMedia.play().catch(() => {
      report('Не удалось запустить видео');
    });
  } else {
    currentMedia.pause();
  }
}

function toggleMute() {
  if (!currentMedia || currentMedia.tagName !== 'VIDEO') return;

  if(videoMutes.has(currentMedia))videoMutes.delete(currentMedia);else videoMutes.add(currentMedia);
  mediaGain(currentMedia);

  report(
    videoMutes.has(currentMedia)
      ? 'Звук выключен'
      : 'Звук включён'
  );
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else {
    document.exitFullscreen().catch(() => {});
  }
}
// Web Audio and HTMLMediaElement playback can have different autoplay policies.
function createNetworkAudioGate(button){
  let unlocked=false, pending=false, generation=0, lastState,recoveryTimer;
  const message=button.querySelector('small');
  const initial='Без нажатия браузер может заблокировать звук.';
  function publish(force=false){
    const state=unlocked && routeOK && mixer?.ctx.state==='running'?'running':'blocked';
    if(force||state!==lastState){
      lastState=state;
      channel.postMessage({type:'AUDIO_GATE',screenId,state});
    }
  }
  function reset(failed=false){
    clearTimeout(recoveryTimer);recoveryTimer=undefined;
    generation++;
    unlocked=false;
    pending=false;
    button.hidden=false;
    button.disabled=false;
    message.textContent=window.stagebornUI.t(failed?'Браузер не разрешил звук. Нажмите, чтобы повторить.':initial);
    refreshGains();
    publish();
  }
  function onContextStateChange(){
    if(!unlocked){publish();return;}
    const ctx=mixer?.ctx;
    if(ctx?.state==='running'){clearTimeout(recoveryTimer);recoveryTimer=undefined;publish();return;}
    if(recoveryTimer!==undefined)return;
    // Interruptions (sleep, backgrounding, temporary device changes) do not
    // revoke the user's gesture. Only request another click if recovery fails.
    ctx?.resume().catch(()=>{});
    recoveryTimer=setTimeout(()=>{
      recoveryTimer=undefined;
      if(unlocked&&ctx?.state!=='running')reset(true);
    },2000);
  }
  button.hidden=false;
  button.onclick=async()=>{
    if(pending||unlocked)return;
    const attempt=++generation;
    pending=true;
    button.disabled=true;
    // 50 ms of silent PCM. Keep the element unmuted so autoplay checks apply.
    let timer,probe;
    try{
      probe=new Audio('data:audio/wav;base64,UklGRrQBAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YZABAACA'+'gICA'.repeat(133));
      const {ctx}=ensureMixer();
      if(!routeEpoch)routeOutput();
      // Both calls must start in the user's gesture, before the first await.
      const checks=[probe.play(),ctx.state==='running'?null:ctx.resume(),routing];
      await Promise.race([Promise.all(checks),new Promise((_,reject)=>{timer=setTimeout(reject,5000);})]);
      if(attempt!==generation)return;
      if(!routeOK||ctx.state!=='running')return reset(true);
      unlocked=true;
      pending=false;
      refreshGains();
      button.hidden=true;
      // Use the latest assignment, even if it changed while the probe was playing.
      const music=currentAudio;
      if(music?.stagebornPending){
        music.stagebornPending=false;
        music.play().catch(error=>{
          if(currentAudio===music&&error.name==='NotAllowedError'){
            music.stagebornPending=true;
            reset(true);
          }
        });
      }
      const video=currentMedia;
      if(video?.tagName==='VIDEO'&&video.muted){
        video.muted=false;
        video.play().catch(error=>{
          if(currentMedia===video&&error.name==='NotAllowedError'){
            video.muted=true;
            reset(true);
          }
        });
      }
      publish();
    }catch{
      if(attempt===generation)reset(true);
    }finally{
      clearTimeout(timer);
      probe?.pause();
    }
  };
  return {publish,reset,onContextStateChange,get unlocked(){return unlocked;}};
}
const networkAudioGate=window.stagebornNetwork?.token
  ?createNetworkAudioGate(document.getElementById('networkAudioGate')):null;
// One independent Web Audio source per group track or overlay, sharing the screen mixer.
function createSyncReceiver({mixerForPlayback,read,now,reply,prepareCue,replaceAudio=()=>{},setTimer=(fn,delay)=>setTimeout(fn,delay),clearTimer=id=>clearTimeout(id)}){
  const tracks=new Map();
  function stop(id){
    const track=tracks.get(id);
    if(!track)return;
    tracks.delete(id);
    track.abort.abort();
    if(track.timer!==undefined)clearTimer(track.timer);
    track.cue?.dispose();
    if(track.source){
      track.source.onended=null;
      if(track.started)track.source.stop();
      track.source.disconnect();
    }
    track.gain?.disconnect();
  }
  async function receive(data){
    const id=data.run;
    if(typeof id!=='string')return;
    if(data.type==='SYNC_STOP')return stop(id);
    let track=tracks.get(id);
    const respond=(type,extra)=>reply({type,run:id,...extra});
    try{
      if(data.type==='SYNC_PREPARE'){
        if(track)return;
        track={abort:new AbortController(),batch:data.batch||id,replace:!!data.scene?.replaceAudio};
        tracks.set(id,track);
        if(data.bus==='scene'){
          const cue=await prepareCue(data,track.abort.signal);
          if(tracks.get(id)!==track){cue.dispose();return;}
          track.cue=cue;track.settings=data.scene?.audio;respond('SYNC_READY',{duration:1});return;
        }
        const m=await mixerForPlayback();
        if(!m||!['effects','music'].includes(data.bus))throw Error();
        const bytes=await read(data.file,track.abort.signal);
        if(tracks.get(id)!==track)return;
        const buffer=await m.ctx.decodeAudioData(bytes);
        if(tracks.get(id)!==track)return;
        track.ctx=m.ctx;
        track.gain=m.ctx.createGain();
        track.gain.gain.value=Math.min(1,Math.max(0,(track.volume??data.volume??100)/100));
        track.gain.connect(m.channels[data.bus]);
        const source=track.source=m.ctx.createBufferSource();
        source.buffer=buffer;
        source.loop=!!data.loop;
        source.connect(track.gain);
        source.onended=()=>{if(tracks.get(id)===track){stop(id);respond('SYNC_ENDED');}};
        respond('SYNC_READY',{duration:buffer.duration});
      }else if(track&&data.type==='SYNC_VOLUME'){track.volume=data.volume;if(track.gain)track.gain.gain.value=Math.min(1,Math.max(0,data.volume/100));
      }else if((track?.source||track?.cue)&&data.type==='SYNC_PING'){
        respond('SYNC_PONG',{clock:now(),sample:data.sample});
      }else if(track?.cue&&data.type==='SYNC_START'&&!track.started){
        const delay=data.at-now();if(!Number.isFinite(delay)||delay<=0)throw Error();
        track.started=true;
        track.timer=setTimer(async()=>{
          if(tracks.get(id)!==track)return;
          try{
            if(track.replace){
              // This runs locally at the same deadline as the new scheduled audio.
              // Keep every source in the new batch, even on a multi-playlist screen.
              for(const [oldId,old] of tracks)if(old.batch!==track.batch)stop(oldId);
              replaceAudio(data,track.settings);
            }
            await track.cue.commit();if(tracks.get(id)===track){stop(id);respond('SYNC_ENDED');}}
          catch{if(tracks.get(id)===track){stop(id);respond('SYNC_FAILED');}}
        },delay);respond('SYNC_ARMED');
      }else if(track?.source&&track.started&&data.type==='SYNC_ADJUST'){
        const ctx=track.ctx,rate=track.source.playbackRate;
        if(!rate||ctx.state!=='running'||!Number.isFinite(data.at)||!Number.isFinite(data.position)||!Number.isFinite(track.clockAudioTime))return;
        const localNow=now(),stamp=ctx.getOutputTimestamp?.(),audioNow=ctx.currentTime;
        if(audioNow<track.clockAudioTime)return;
        const audible=stamp?.performanceTime>0&&stamp.contextTime>0?Math.min(audioNow,stamp.contextTime+(localNow-stamp.performanceTime)/1000):audioNow;
        // Rate correction expires in the audio clock even if the next network
        // sample is lost. Integrate the bounded 10-second correction interval.
        const positionAt=time=>{
          const elapsed=time-track.clockAudioTime;
          return track.clockPosition+elapsed+(track.clockRate-1)*Math.min(elapsed,10);
        };
        const actual=positionAt(audible);
        const expected=data.position+Math.max(0,(localNow-data.at)/1000);
        const error=expected-actual;
        // Correct position gradually. A short dead band avoids chasing jitter.
        const next=Math.abs(error)<.01?1:1+Math.max(-.01,Math.min(.01,error/10));
        track.clockPosition=positionAt(audioNow);
        track.clockAudioTime=audioNow;track.clockRate=next;
        if(typeof rate.setValueAtTime==='function'){
          rate.cancelScheduledValues?.(audioNow);
          rate.setValueAtTime(next,audioNow);rate.setValueAtTime(1,audioNow+10);
        }else rate.value=next;
      }else if(track?.source&&data.type==='SYNC_START'&&!track.started){
        const ctx=track.ctx;
        const delay=(data.at-now())/1000;
        if(!Number.isFinite(delay)||delay<=0||ctx.state!=='running')throw Error();
        // Account for device output latency where the browser provides a timestamp.
        const stamp=ctx.getOutputTimestamp?.();
        const when=stamp?.performanceTime>0&&stamp.contextTime>0
          ?stamp.contextTime+(data.at-stamp.performanceTime)/1000:ctx.currentTime+delay;
        if(when<=ctx.currentTime)throw Error();
        const offset=Math.max(0,Math.min(track.source.buffer.duration-0.001,Number(data.position)||0));
        track.source.start(when,offset);
        track.clockAudioTime=when;track.clockPosition=offset;track.clockRate=1;
        track.started=true;
        respond('SYNC_ARMED');
      }
    }catch{
      if(track&&tracks.get(id)===track){stop(id);respond('SYNC_FAILED');}
    }
  }
  return {receive,clear(){for(const id of tracks.keys())stop(id);}};
}
const syncReceiver=createSyncReceiver({
  async mixerForPlayback(){
    if(networkAudioGate&&!networkAudioGate.unlocked)return null;
    const m=ensureMixer();
    if(!routeEpoch)routeOutput();
    await routing;
    return routeOK&&m.ctx.state==='running'?m:null;
  },
  async read(file,signal){
    if(file instanceof Blob)return file.arrayBuffer();
    const url=new URL(file.url,location.origin);
    if(url.origin!==location.origin||!['/network/local-media','/remote/media'].includes(url.pathname))throw Error();
    const response=await fetch(url,{signal});
    if(!response.ok)throw Error();
    return response.arrayBuffer();
  },
  prepareCue:prepareSceneCue,
  replaceAudio(_data,settings){
    stopAudio(false,false);for(const a of [...effectPlayers])a.effectCleanup();
    if(settings)updateAudioOutput(window.stagebornNetwork?.token?{...settings,output:'default'}:settings);
  },
  now:()=>performance.now(),reply:message=>channel.postMessage({...message,screenId})
});
function ackBattlemap(data,ok){
  if(!window.stagebornNetwork?.token&&typeof data.requestId==='string')channel.postMessage({type:'BATTLEMAP_ACK',screenId,requestId:data.requestId,ok});
}

/* Сообщения от панели управления */

function unlockBattlemapAudio(){
 try{const m=ensureMixer();if(!routeEpoch)routeOutput();if(m.ctx.state!=='running')m.ctx.resume().catch(()=>{});}catch{}
}
document.addEventListener('pointerdown',unlockBattlemapAudio,{once:true});
document.addEventListener('keydown',unlockBattlemapAudio,{once:true});
channel.onmessage = event => {
  const data = event.data;

  if (!data || !data.type) return;
  if(data.type==='NETWORK_RECONNECTING'){syncReceiver.clear();return;}
  if(data.type==='DISCONNECTED'){syncReceiver.clear();freezeBattlemap(false);showBattlemapRuler(false);clearScreen(true);stopAudio(false,false);for(const a of [...effectPlayers])a.effectCleanup();hint.textContent=window.stagebornUI.t("Экран отключён. Ведущий завершил трансляцию. Ожидание восстановления соединения…");return;}
  if (data.screenId !== screenId) return;
  if(typeof data.type==='string'&&data.type.startsWith('SYNC_'))return syncReceiver.receive(data);
  // Battlemap commands are local-only, including transient tools and overlays.
  if(window.stagebornNetwork?.token&&['OPEN_BATTLEMAP','UPDATE_BATTLEMAP','BATTLEMAP_TOOL','BATTLEMAP_FREEZE','BATTLEMAP_RULER','BATTLEMAP_VIEWPORT_REQUEST'].includes(data.type))return;

  switch (data.type) {
    case 'AUDIO_GATE_QUERY': networkAudioGate?.publish(true);break;

    case 'BATTLEMAP_VIEWPORT_REQUEST':
      if(!window.stagebornNetwork?.token)channel.postMessage({type:'BATTLEMAP_VIEWPORT',screenId,width:stage.clientWidth,height:stage.clientHeight});
      break;
    case 'SET_THEME':
      window.stagebornUI.applyScreenTheme(data.theme);
      break;
    case 'SET_LANGUAGE':
      setScreenLanguage(data.language);
      break;

    case 'SET_AUDIO_OUTPUT':
      updateAudioOutput(window.stagebornNetwork?.token ? {...data.settings,output:'default'} : data.settings);
      Promise.resolve(routing).then(()=>networkAudioGate?.publish(true));
      break;

    case 'SET_FRAME':
      if (['original','dwarven','gothic','amber','imperial','none'].includes(data.frameId)) { frameTheme=data.frameId; applyFrame(); }
      break;

    case 'TEST_ATMOSPHERE':
      if(!visualSettings.atmosphereSound)atmosphereStatus('Включите звуки атмосферы');else if(!currentMedia)atmosphereStatus('Сначала выведите изображение или видео');else if(atmosphereMode==='none')atmosphereStatus('Выберите атмосферу и интенсивность выше нуля');else syncAmbient();break;
    case 'SET_VISUAL':
      visualSettings={...visualSettings,...data.settings}; applyVisual(); syncAtmosphere(); break;
    case 'BATTLEMAP_TOOL':
      battlemapPointerSoundGate?.(data.pointerSound,data.pointerSoundEventId);
      setBattlemapTool(data.mapId,data.tool);
      break;
    case 'BATTLEMAP_FREEZE':
      {const acknowledge=ok=>{if(typeof data.requestId==='string'&&!window.stagebornNetwork?.token)channel.postMessage({type:'BATTLEMAP_FREEZE_ACK',screenId,requestId:data.requestId,ok:ok===true,frozen:battlemapFrozen});};
      try{if(typeof data.show!=='boolean')acknowledge(false);else if(data.show)acknowledge(freezeBattlemap(true));else if(typeof data.requestId!=='string')freezeBattlemap(false);else Promise.resolve(thawBattlemap(true)).then(acknowledge,()=>acknowledge(false));}catch{acknowledge(false);}}
      break;
    case 'BATTLEMAP_RULER':
      showBattlemapRuler(data.show===true);
      break;
    case 'OPEN_BATTLEMAP':
      Promise.resolve().then(()=>openBattlemap(data.file,data.document,data.layerFiles,data.kind)).then(ok=>ackBattlemap(data,ok===true),()=>ackBattlemap(data,false));
      break;
    case 'UPDATE_BATTLEMAP':
      Promise.resolve().then(()=>updateBattlemap(data.document)).then(ok=>ackBattlemap(data,ok===true),()=>ackBattlemap(data,false));
      break;
    case 'OPEN_FILE':
      freezeBattlemap(false);
      showBattlemapRuler(false);
      transitionFile(data.file, data.kind, data.name,data.profile);
      break;

    case 'PLAY_EFFECT': {
      if([...effectPlayers].some(a=>a.effectId===data.effectId))break;
      const url=mediaURL(data.file),a=new Audio(url);a.effectId=data.effectId;a.effectVolume=clampVolume(data.volume);a.loop=!!data.loop;effectPlayers.add(a);
      const status=playing=>channel.postMessage({type:'EFFECT_STATUS',screenId,effectId:a.effectId,playing});
      const cleanup=()=>{if(!effectPlayers.delete(a))return;a.pause();detachMedia(a);a.removeAttribute('src');a.load();URL.revokeObjectURL(url);status(false);};a.effectCleanup=cleanup;a.addEventListener('ended',cleanup,{once:true});a.addEventListener('error',cleanup,{once:true});status(true);routeMedia(a).then(()=>{if(effectPlayers.has(a))a.play().catch(cleanup);});break;
    }
    case 'STOP_EFFECT': for(const a of [...effectPlayers])if(a.effectId===data.effectId)a.effectCleanup();break;
    case 'STOP_EFFECTS': for(const a of [...effectPlayers])a.effectCleanup();break;
    case 'SEEK_AUDIO': if(currentAudio&&currentAudioTrackId===data.trackId&&Number.isFinite(currentAudio.duration))currentAudio.currentTime=Math.max(0,Math.min(currentAudio.duration,Number(data.position)||0));break;
    case 'PLAY_AUDIO':
      playAudio(data.file, data.name, data.trackId);
      break;

    case 'PAUSE_AUDIO':
      pauseAudio();
      break;

    case 'RESUME_AUDIO':
      resumeAudio();
      break;

    case 'STOP_AUDIO':
      stopAudio(true);
      break;

    case 'CLEAR_SCREEN':
      freezeBattlemap(false);
      showBattlemapRuler(false);
      clearScreen();
      break;

    case 'RENAME_SCREEN':
      if (typeof data.name === 'string' && data.name.trim()) {
        customScreenName=!Number.isSafeInteger(data.defaultNumber);
        if(!customScreenName)displayNumber=data.defaultNumber;
        screenName = data.name.trim();
        document.title = 'Stageborn — ' + screenName;
      }
      break;

    case 'TOGGLE_PLAY':
      togglePlay();
      break;

    case 'TOGGLE_MUTE':
      toggleMute();
      break;

    case 'FULLSCREEN':
      toggleFullscreen();
      break;
  }
};

/* Горячие клавиши */

document.addEventListener('keydown', event => {
  if(networkAudioGate&&!networkAudioGate.unlocked)return;
  if (event.key.toLowerCase() === 'f') {
    toggleFullscreen();
  }

  if (event.key === 'Escape' && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }

  if (event.code === 'Space') event.preventDefault();
});

/* Освобождение медиаресурсов при закрытии окна экрана */

window.addEventListener('beforeunload', () => {
  syncReceiver.clear();
  freezeBattlemap(false);
  showBattlemapRuler(false);
  disposeBattlemap();
  stopAtmosphere();
  cancelTransition();
  stopAudio(false, false);

  if (currentMedia && currentMedia.tagName === 'VIDEO') {
    currentMedia.pause();
  }

  revokeCurrentURL();
});

/* Initialize local screen audio before the first playback command, without a click. */
if(!window.stagebornNetwork?.token)unlockBattlemapAudio();

/* Сообщаем панели о готовности */
setTimeout(()=>{if(initialVisual&&!pendingMedia&&visualGeneration===0)transitionPlaceholder();},2000);

if(window.stagebornNetwork?.token){const q=new URLSearchParams(location.search);if(q.get("debug")==="1"){const panel=document.createElement("pre");panel.style.cssText="position:fixed;top:8px;left:8px;z-index:9999;background:var(--leather);color:var(--gold-light);padding:8px;font:12px monospace;pointer-events:none";document.body.append(panel);setInterval(async()=>{const t=performance.now();try{await window.stagebornNetwork.request(window.stagebornNetwork.endpoint("/remote/ping",window.stagebornNetwork.token));panel.textContent=`HTTP RTT: ${Math.round(performance.now()-t)} ms\nEffect FPS: ${Math.round(window.stagebornEffectFPS||0)}\nQuality: ${q.get("quality")||"auto"}`;}catch{panel.textContent="Disconnected";}},2000);}}
if(!window.stagebornNetwork?.token){channel.postMessage({type:'READY',screenId});if(typeof ResizeObserver==='function'&&typeof stage!=='undefined'){new ResizeObserver(()=>channel.postMessage({type:'BATTLEMAP_VIEWPORT',screenId,width:stage.clientWidth,height:stage.clientHeight})).observe(stage);}}
