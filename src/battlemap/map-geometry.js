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
