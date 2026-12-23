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
    const angle = t.rotation * Math.PI / 180;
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
    const angle = -t.rotation * Math.PI / 180;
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
    return {q: rx, r: rz};
  }

  function hexCellAt(point, grid) {
    const size = positive(grid && grid.cellSize, 'grid.cellSize');
    const originX = finite(grid.originX || 0, 'grid.originX');
    const originY = finite(grid.originY || 0, 'grid.originY');
    const x = (finite(point && point.x, 'point.x') - originX) / size;
    const y = (finite(point && point.y, 'point.y') - originY) / size;
    const orientation = grid.orientation || 'pointy';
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

  return Object.freeze({
    mapToScreen,
    screenToMap,
    distanceBetween,
    squareCellAt,
    hexCellAt
  });
});
