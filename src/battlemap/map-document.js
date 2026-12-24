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
