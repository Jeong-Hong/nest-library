'use strict';

// Original local storage implementation. No Eagle database or application code is used.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { SearchIndex } = require('./search-index.cjs');

const APPLICATION = 'eagle-replica';
const VERSION = 1;
const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024;
const HISTORY_MAX_STEPS = 10;
const HISTORY_BYTE_LIMIT = 64 * 1024 * 1024;
const SORT_FIELDS = ['addedAt', 'modifiedAt', 'name', 'size', 'rating', 'manual'];
const DEFAULT_SETTINGS = { thumbnailSize: 180, theme: 'dark', layout: 'grid', inspectorVisible: true, sort: 'addedAt', order: 'desc', sortBy: 'addedAt', sortDirection: 'desc' };
const ITEM_FIELDS = new Set(['name', 'tags', 'folderIds', 'rating', 'notes', 'url']);
const MEDIA_FIELDS = new Set(['width', 'height', 'duration', 'colors', 'dominantColor', 'hasAlpha', 'frameCount', 'pageCount', 'previewStatus', 'analysisStatus', 'mediaError', 'exif', 'perceptualHash', 'imageInfo']);
const EXIF_KEYS = new Set(['Make', 'Model', 'LensModel', 'ISO', 'FNumber', 'ExposureTime', 'DateTimeOriginal', 'Orientation', 'ColorSpace']);
const TYPES = {
  png: ['image/png', 'image'], jpg: ['image/jpeg', 'image'], jpeg: ['image/jpeg', 'image'],
  gif: ['image/gif', 'image'], webp: ['image/webp', 'image'], avif: ['image/avif', 'image'],
  bmp: ['image/bmp', 'image'], tif: ['image/tiff', 'image'], tiff: ['image/tiff', 'image'],
  svg: ['image/svg+xml', 'image'], ico: ['image/x-icon', 'image'], heic: ['image/heic', 'image'],
  heif: ['image/heif','image'], psb: ['image/vnd.adobe.photoshop','design'],
  ...Object.fromEntries(require('./image-formats.cjs').RAW.map(ext=>[ext,['application/octet-stream','image']])),
  mp4: ['video/mp4', 'video'], webm: ['video/webm', 'video'], mov: ['video/quicktime', 'video'],
  avi: ['video/x-msvideo', 'video'], mkv: ['video/x-matroska', 'video'],
  mp3: ['audio/mpeg', 'audio'], wav: ['audio/wav', 'audio'], flac: ['audio/flac', 'audio'],
  ogg: ['audio/ogg', 'audio'], m4a: ['audio/mp4', 'audio'], aac: ['audio/aac', 'audio'],
  pdf: ['application/pdf', 'document'], txt: ['text/plain', 'document'],
  md: ['text/markdown', 'document'], json: ['application/json', 'document'],
  doc: ['application/msword', 'document'], docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'document'],
  psd: ['image/vnd.adobe.photoshop', 'design'], ai: ['application/postscript', 'design'],
  eps: ['application/postscript', 'design'], sketch: ['application/octet-stream', 'design'],
  fig: ['application/octet-stream', 'design'], blend: ['application/octet-stream', 'design'],
  obj: ['text/plain', 'model'], stl: ['model/stl', 'model'],
  glb: ['model/gltf-binary', 'model'], gltf: ['model/gltf+json', 'model'],
  ttf: ['font/ttf', 'font'], otf: ['font/otf', 'font'], woff: ['font/woff', 'font'], woff2: ['font/woff2', 'font'],
};
const FORBIDDEN_EXTENSIONS = new Set(['exe', 'dll', 'com', 'bat', 'cmd', 'ps1', 'msi', 'msp', 'scr', 'lnk', 'url', 'reg', 'vbs', 'vbe', 'js', 'jse', 'wsf', 'hta', 'jar', 'sh']);
const clone = value => JSON.parse(JSON.stringify(value));
const normalizedPath = value => path.resolve(value).replace(/\\/g, '/').replace(/\/$/, '').toLowerCase();
const manifestHash = value => crypto.createHash('sha256').update(value).digest('hex');

function searchTokens(value) {
  const source = text(value, 'Search', 1000, true).toLowerCase();
  return [...source.matchAll(/(-?)"([^"]+)"|(\S+)/g)].map(match => {
    const raw = match[3];
    return raw === undefined ? { exclude: match[1] === '-', term: match[2] } : { exclude: raw.startsWith('-') && raw.length > 1, term: raw.startsWith('-') && raw.length > 1 ? raw.slice(1) : raw };
  });
}

function assertSafePath(candidate) {
  if (typeof candidate !== 'string' || !candidate.trim() || candidate.includes('\0')) throw new Error('Invalid path.');
  const resolved = path.resolve(candidate);
  const parts = resolved.split(/[\\/]+/);
  if (parts.some(component => /\.library$/i.test(component))) throw new Error('Eagle .library paths are protected.');
  const windowsPath = resolved.replace(/\//g, '\\').replace(/^\\\\\?\\/, '');
  if (/(^|\\)program files(?: \(x86\))?\\eagle(?:\\|$)/i.test(windowsPath)) {
    throw new Error('The Eagle installation is protected.');
  }
  // Check each existing component, including every ancestor of a newly created root.
  const parsed = path.parse(resolved);
  let component = parsed.root;
  let lastExisting = parsed.root;
  for (const segment of resolved.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    component = path.join(component, segment);
    // One lstat checks both existence and dangling links, without a second
    // filesystem lookup for every existing ancestor.
    try { if (fs.lstatSync(component).isSymbolicLink()) throw new Error('Symbolic links and junctions are not allowed.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; continue; }
    lastExisting = component;
  }
  // Windows sandbox access may permit a full user path without allowing realpath
  // on broad ancestors (for example C:\\Users). lstat checks each ancestor;
  // resolving the deepest accessible component additionally catches redirection.
  const real = fs.realpathSync(lastExisting);
  if (normalizedPath(real) !== normalizedPath(lastExisting)) throw new Error('Redirected or reparse paths are not allowed.');
  return resolved;
}

// Call only for fixed direct children after the parent's ancestry was guarded.
// Keep checking each child for links/reparse redirection on every operation.
function fixedStorageEntry(candidate) {
  let stat;
  try { stat = fs.lstatSync(candidate); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  if (stat.isSymbolicLink()) throw new Error('Symbolic links and junctions are not allowed.');
  if (normalizedPath(fs.realpathSync(candidate)) !== normalizedPath(candidate)) throw new Error('Redirected or reparse paths are not allowed.');
  return stat;
}

function text(value, label, max, allowEmpty = false) {
  if (typeof value !== 'string') throw new Error(`${label} must be text.`);
  const result = value.trim();
  if ((!result && !allowEmpty) || result.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(result)) {
    throw new Error(`${label} is empty, too long, or contains control characters.`);
  }
  return result;
}

function tagList(value) {
  if (!Array.isArray(value) || value.length > 200) throw new Error('Tags must be an array of at most 200 names.');
  const seen = new Set();
  return value.map(tag => text(tag, 'Tag', 128)).filter(tag => {
    const key = tag.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function unionTags(...lists) {
  const result = [], seen = new Set();
  for (const list of lists) for (const tag of list) {
    const validated = text(tag, 'Tag', 128), key = validated.toLowerCase();
    if (!seen.has(key)) { seen.add(key); result.push(validated); }
  }
  return tagList(result);
}

function folderOrder(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > Number.MAX_SAFE_INTEGER) throw new Error('Folder order must be a finite nonnegative number.');
  return value;
}

function groupColor(value) {
  if (typeof value !== 'string' || (value !== '' && !/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value))) throw new Error('Tag group color must be empty or a hex color.');
  return value;
}

function numericValue(value, label, maximum = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > maximum) throw new Error(`${label} must be a finite nonnegative number.`);
  return value;
}

function normalizedColor(value) {
  if (typeof value !== 'string' || !/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value.trim())) throw new Error('Color must be #RGB or #RRGGBB.');
  let color = value.trim().toLowerCase();
  if (color.length === 4) color = `#${[...color.slice(1)].map(digit => digit + digit).join('')}`;
  return color;
}

function colorList(value) {
  if (!Array.isArray(value) || value.length > 32) throw new Error('Colors must be an array of at most 32 hex colors.');
  return [...new Set(value.map(normalizedColor))];
}

function normalizedDate(value) {
  const input = text(value, 'Date', 40);
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(input)) throw new Error('Date must be YYYY-MM-DD or an ISO timestamp with timezone.');
  const day = input.slice(0, 10), startOfDay = Date.parse(`${day}T00:00:00.000Z`);
  if (!Number.isFinite(startOfDay) || new Date(startOfDay).toISOString().slice(0, 10) !== day) throw new Error('Invalid calendar date.');
  const timestamp = Date.parse(input);
  if (!Number.isFinite(timestamp)) throw new Error('Invalid date timestamp.');
  return input.length === 10 ? { value: day, start: startOfDay, end: startOfDay + 86400000 - 1 } : { value: new Date(timestamp).toISOString(), start: timestamp, end: timestamp };
}

function idList(value) {
  if (!Array.isArray(value) || value.length > 200 || value.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(id))) throw new Error('Folder conditions must contain valid folder IDs.');
  return [...new Set(value)];
}

function matchesColor(item, target, tolerance) {
  const candidates = [...(item.colors || []), ...(item.dominantColor ? [item.dominantColor] : [])];
  const rgb = color => [1, 3, 5].map(offset => parseInt(color.slice(offset, offset + 2), 16));
  const expected = rgb(target);
  return candidates.some(color => rgb(color).reduce((sum, channel, index) => sum + (channel - expected[index]) ** 2, 0) <= tolerance ** 2);
}

function rating(value) {
  if (!Number.isInteger(value) || value < 0 || value > 5) throw new Error('Rating must be an integer from 0 to 5.');
  return value;
}

function sourceURL(value) {
  const result = text(value, 'URL', 8192, true);
  if (!result) return '';
  let parsed;
  try { parsed = new URL(result); } catch { throw new Error('URL must be a valid HTTP or HTTPS address.'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error('URL must be an HTTP or HTTPS address without credentials.');
  return result;
}

function hashFile(file) {
  const hash = crypto.createHash('sha256');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  const descriptor = fs.openSync(file, 'r');
  try {
    let read;
    while ((read = fs.readSync(descriptor, buffer, 0, buffer.length, null)) > 0) hash.update(buffer.subarray(0, read));
    return hash.digest('hex');
  } finally { fs.closeSync(descriptor); }
}

function imageDimensions(file, ext) {
  // Read a bounded header only; image decoding and thumbnails belong to the renderer pipeline.
  if (!['png', 'gif', 'jpg', 'jpeg', 'webp', 'bmp', 'svg'].includes(ext)) return {};
  const descriptor = fs.openSync(file, 'r');
  const header = Buffer.alloc(256 * 1024);
  let count;
  try { count = fs.readSync(descriptor, header, 0, header.length, 0); }
  finally { fs.closeSync(descriptor); }
  let width, height;
  if (ext === 'svg') {
    const svg = header.toString('utf8', 0, count).match(/<svg\b[^>]*>/i)?.[0];
    if (svg) {
      const numericAttribute = name => {
        const match = svg.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*["'](\\d+(?:\\.\\d+)?)["']`, 'i'));
        return match ? Number(match[1]) : undefined;
      };
      width = numericAttribute('width'); height = numericAttribute('height');
      const viewBoxMatch = svg.match(/(?:^|\s)viewBox\s*=\s*["']([^"']+)["']/i);
      const viewBox = viewBoxMatch?.[1].trim().split(/[\s,]+/);
      if (viewBox?.length === 4 && viewBox.every(value => /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(value))) {
        const [, , boxWidth, boxHeight] = viewBox.map(Number);
        if (Number.isFinite(boxWidth) && Number.isFinite(boxHeight) && boxWidth > 0 && boxHeight > 0) {
          if (width === undefined && height === undefined) { width = boxWidth; height = boxHeight; }
          else if (width === undefined) width = height * boxWidth / boxHeight;
          else if (height === undefined) height = width * boxHeight / boxWidth;
        }
      }
    }
  } else if (ext === 'png' && count >= 24 && header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    width = header.readUInt32BE(16); height = header.readUInt32BE(20);
  } else if (ext === 'gif' && count >= 10 && /^GIF8[79]a$/.test(header.toString('ascii', 0, 6))) {
    width = header.readUInt16LE(6); height = header.readUInt16LE(8);
  } else if (ext === 'bmp' && count >= 26 && header.toString('ascii', 0, 2) === 'BM') {
    width = Math.abs(header.readInt32LE(18)); height = Math.abs(header.readInt32LE(22));
  } else if (['jpg', 'jpeg'].includes(ext) && count >= 4 && header[0] === 255 && header[1] === 216) {
    let offset = 2;
    while (offset + 4 < count) {
      if (header[offset++] !== 255) break;
      while (header[offset] === 255 && offset < count) offset++;
      const marker = header[offset++];
      if (marker === 217 || marker === 218) break;
      if (marker === 1 || (marker >= 208 && marker <= 215)) continue;
      if (offset + 2 > count) break;
      const length = header.readUInt16BE(offset);
      if (length < 2 || offset + length > count) break;
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker) && length >= 7) {
        height = header.readUInt16BE(offset + 3); width = header.readUInt16BE(offset + 5); break;
      }
      offset += length;
    }
  } else if (ext === 'webp' && count >= 30 && header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP' && header.toString('ascii', 12, 16) === 'VP8X') {
    width = header.readUIntLE(24, 3) + 1; height = header.readUIntLE(27, 3) + 1;
  }
  return width > 0 && height > 0 && width <= 1000000 && height <= 1000000 ? { width, height } : {};
}

function normalizeRules(rules, depth = 0, budget = { count: 0 }) {
  if (++budget.count > 1000) throw new Error('Too many smart folder rule nodes.');
  if (depth > 10) throw new Error('Smart folder rules are too deeply nested.');
  if (Array.isArray(rules)) {
    if (rules.length > 100) throw new Error('Too many smart folder conditions.');
    return { all: rules.map(rule => normalizeRules(rule, depth + 1, budget)) };
  }
  if (!rules || typeof rules !== 'object') throw new Error('Smart folder rules must be an object.');
  if (Object.hasOwn(rules, 'match') || Object.hasOwn(rules, 'conditions')) {
    if (!['all', 'any'].includes(rules.match) || !Array.isArray(rules.conditions) || Object.keys(rules).some(key => !['match', 'conditions'].includes(key))) throw new Error('Invalid smart folder conditions.');
    return normalizeRules({ [rules.match]: rules.conditions }, depth, budget);
  }
  if (Object.hasOwn(rules, 'not')) {
    if (Object.keys(rules).length !== 1) throw new Error('NOT must contain exactly one rule.');
    return { not: normalizeRules(rules.not, depth + 1, budget) };
  }
  const group = Object.hasOwn(rules, 'all') ? 'all' : Object.hasOwn(rules, 'any') ? 'any' : null;
  if (group) {
    if (Object.keys(rules).length !== 1 || !Array.isArray(rules[group]) || rules[group].length > 100) throw new Error('Invalid smart folder rule group.');
    return { [group]: rules[group].map(rule => normalizeRules(rule, depth + 1, budget)) };
  }
  const { field, value } = rules;
  const op = rules.op === 'eq' && !['rating', 'size'].includes(field) ? 'equals' : rules.op;
  if (Object.keys(rules).some(key => !['field', 'op', 'value', 'recursive'].includes(key)) || (Object.hasOwn(rules, 'recursive') && (field !== 'folders' || typeof rules.recursive !== 'boolean'))) throw new Error('Unknown smart folder rule property.');
  const operations = {
    name: ['contains', 'equals', 'startsWith', 'endsWith', 'notContains'],
    tags: ['contains', 'equals', 'any', 'all', 'notContains'],
    ext: ['equals', 'in', 'notEquals'],
    kind: ['equals', 'contains', 'notEquals'],
    rating: ['eq', 'gte', 'lte', 'gt', 'lt', 'equals'],
    size: ['eq', 'gte', 'lte', 'gt', 'lt', 'equals'],
    width: ['equals', 'gte', 'lte', 'gt', 'lt'],
    height: ['equals', 'gte', 'lte', 'gt', 'lt'],
    aspect: ['equals', 'gte', 'lte', 'gt', 'lt'],
    duration: ['equals', 'gte', 'lte', 'gt', 'lt'],
    addedAt: ['equals', 'gte', 'lte', 'gt', 'lt'],
    modifiedAt: ['equals', 'gte', 'lte', 'gt', 'lt'],
    color: ['equals', 'near', 'notEquals'],
    folders: ['contains', 'notContains', 'any', 'all', 'equals'],
  };
  if (!Object.hasOwn(operations, field) || !operations[field].includes(op)) throw new Error('Unsupported smart folder field or operator.');
  let validated;
  if (['rating', 'size', 'width', 'height', 'aspect', 'duration'].includes(field)) {
    validated = numericValue(value, 'Numeric rule value');
    if (field === 'rating') rating(value);
  } else if (['addedAt', 'modifiedAt'].includes(field)) {
    validated = normalizedDate(value).value;
  } else if (field === 'color') {
    if (op === 'near' && value && typeof value === 'object' && !Array.isArray(value)) {
      if (Object.keys(value).some(key => !['color', 'tolerance'].includes(key))) throw new Error('Invalid near-color rule.');
      validated = { color: normalizedColor(value.color), tolerance: numericValue(value.tolerance ?? 64, 'Color tolerance', 442) };
    } else validated = normalizedColor(value);
  } else if (field === 'folders') {
    validated = ['any', 'all', 'equals'].includes(op) ? idList(value) : idList([value])[0];
  } else if (['any', 'all', 'in'].includes(op)) {
    validated = tagList(value);
  } else validated = text(value, 'Rule value', field === 'tags' ? 128 : 255);
  return { field, op, value: validated, ...(field === 'folders' ? { recursive: rules.recursive ?? true } : {}) };
}

function matchesRule(item, rule, context) {
  if (rule.all) return rule.all.every(child => matchesRule(item, child, context));
  if (rule.any) return rule.any.some(child => matchesRule(item, child, context));
  if (rule.not) return !matchesRule(item, rule.not, context);
  const { field, op } = rule;
  const value = typeof rule.value === 'string' && !['addedAt', 'modifiedAt', 'folders'].includes(field) ? rule.value.toLowerCase().replace(field === 'ext' ? /^\./ : /$^/, '') : rule.value;
  if (['rating', 'size', 'width', 'height', 'aspect', 'duration'].includes(field)) {
    const actual = field === 'aspect' ? (item.width > 0 && item.height > 0 ? item.width / item.height : undefined) : item[field];
    if (!Number.isFinite(actual)) return false;
    return { eq: actual === value, equals: actual === value, gte: actual >= value, lte: actual <= value, gt: actual > value, lt: actual < value }[op];
  }
  if (['addedAt', 'modifiedAt'].includes(field)) {
    const actual = Date.parse(item[field]), expected = normalizedDate(value);
    return { equals: actual >= expected.start && actual <= expected.end, gte: actual >= expected.start, lte: actual <= expected.end, gt: actual > expected.end, lt: actual < expected.start }[op];
  }
  if (field === 'color') {
    const expected = typeof value === 'object' ? value.color : value;
    const found = matchesColor(item, expected, op === 'near' ? (value.tolerance ?? 64) : 0);
    return op === 'notEquals' ? !found : found;
  }
  if (field === 'folders') {
    const found = id => context.folderContains(item, id, rule.recursive);
    if (op === 'any') return value.some(found);
    if (op === 'all') return value.every(found);
    if (op === 'equals') return value.length === item.folderIds.length && value.every(id => item.folderIds.includes(id));
    return op === 'notContains' ? !found(value) : found(value);
  }
  if (field === 'tags') {
    const actual = item.tags.map(tag => tag.toLowerCase());
    if (op === 'any') return value.some(tag => actual.includes(tag.toLowerCase()));
    if (op === 'all') return value.every(tag => actual.includes(tag.toLowerCase()));
    const found = actual.includes(value);
    return op === 'notContains' ? !found : found;
  }
  const actual = item[field].toLowerCase();
  if (op === 'in') return value.some(ext => actual === ext.toLowerCase().replace(/^\./, ''));
  return { equals: actual === value, notEquals: actual !== value, contains: actual.includes(value), notContains: !actual.includes(value), startsWith: actual.startsWith(value), endsWith: actual.endsWith(value) }[op];
}

function transformFieldRules(rule, field, transform) {
  if (rule.all) return { all: rule.all.map(child => transformFieldRules(child, field, transform)) };
  if (rule.any) return { any: rule.any.map(child => transformFieldRules(child, field, transform)) };
  if (rule.not) return { not: transformFieldRules(rule.not, field, transform) };
  if (rule.field !== field) return clone(rule);
  const array = Array.isArray(rule.value), updated = transform(array ? rule.value : [rule.value]);
  if (!array && !updated.length) return rule.op === 'notContains' ? { all: [] } : { any: [] };
  return { ...rule, value: array ? updated : updated[0] };
}

class Library {
  constructor(root, { deferred = false } = {}) {
    if (deferred) return;
    this._undo = []; this._redo = [];
    this.root = assertSafePath(root);
    if (!fs.existsSync(path.dirname(this.root)) || !fs.statSync(path.dirname(this.root)).isDirectory()) throw new Error('Create the library parent directory first.');
    this.manifest = path.join(this.root, 'library.json');
    this.files = path.join(this.root, 'files');
    const existed = fs.existsSync(this.root);
    if (!existed) fs.mkdirSync(this.root);
    if (!fs.statSync(this.root).isDirectory()) throw new Error('Library root must be a directory.');
    assertSafePath(this.manifest); assertSafePath(this.files);
    if (fs.existsSync(this.manifest)) {
      const serialized = fs.readFileSync(this.manifest, 'utf8');
      this.manifestSignature = manifestHash(serialized);
      this.state = JSON.parse(serialized);
      if (!fs.existsSync(this.files) || !fs.statSync(this.files).isDirectory()) throw new Error('Library files directory is missing.');
      this._assertWritable();
      this._validateState(this.state);
      this.state.revision ??= 0;
      this.state.folderItemOrders ??= {};
      this.state.tagGroups ??= [];
      this.state.folders.forEach((folder, index) => { folder.autoTags ??= []; folder.order ??= index; });
      this.state.smartFolders.forEach(folder => { folder.parentId ??= null; folder.rules = this._validatedSmartRules(folder.rules, this.state); });
      this.state.items.forEach(item => {
        Object.assign(item, this._validatedMediaMetadata(Object.fromEntries(Object.entries(item).filter(([key]) => MEDIA_FIELDS.has(key)))));
        item.annotations = this._validatedAnnotations(item.annotations ?? []);
      });
      const previous = this.state.settings;
      const sort = previous.sort ?? previous.sortBy ?? DEFAULT_SETTINGS.sort;
      const order = previous.order ?? previous.sortDirection ?? DEFAULT_SETTINGS.order;
      this.state.settings = { ...DEFAULT_SETTINGS, ...previous, sort, sortBy: sort, order, sortDirection: order };
    } else {
      if (fs.existsSync(this.files) && (!fs.statSync(this.files).isDirectory() || fs.readdirSync(this.files).length)) throw new Error('A non-empty folder without the app manifest cannot be adopted.');
      if (fs.readdirSync(this.root).some(name => name !== 'files')) throw new Error('A non-empty folder without the app manifest cannot be adopted.');
      if (!fs.existsSync(this.files)) fs.mkdirSync(this.files);
      this.state = { application: APPLICATION, version: VERSION, root: normalizedPath(this.root), libraryId: crypto.randomUUID(), revision: 0, items: [], folders: [], smartFolders: [], tagGroups: [], folderItemOrders: {}, settings: { ...DEFAULT_SETTINGS } };
      this._commit(this.state, { recordHistory: false });
    }
  }

  _draft() { return clone(this.state); }
  _knownHashes(next) { return new Map(next.items.map(item => [item.sha256, item.id])); }

  _assertWritable() {
    assertSafePath(this.root);
    const manifest = fixedStorageEntry(this.manifest), files = fixedStorageEntry(this.files);
    if (!fs.statSync(this.root).isDirectory() || !files?.isDirectory() || (manifest && !manifest.isFile())) throw new Error('Library storage directories have changed.');
  }

  _validateState(state, { checkOwnedPaths = true } = {}) {
    if (!state || state.application !== APPLICATION || state.version !== VERSION || state.root !== normalizedPath(this.root) || typeof state.libraryId !== 'string') throw new Error('Library manifest identity or version mismatch.');
    if (!Array.isArray(state.items) || !Array.isArray(state.folders) || !Array.isArray(state.smartFolders) || !state.settings || typeof state.settings !== 'object') throw new Error('Invalid library manifest.');
    require('./linked-paths.cjs').validateConnections(state);
    if (state.tagGroups !== undefined && !Array.isArray(state.tagGroups)) throw new Error('Invalid tag groups in manifest.');
    if (state.revision !== undefined && (!Number.isSafeInteger(state.revision) || state.revision < 0)) throw new Error('Invalid manifest revision.');
    const ids = new Set();
    for (const record of [...state.items, ...state.folders, ...state.smartFolders, ...(state.tagGroups || [])]) {
      if (typeof record.id !== 'string' || !/^[a-zA-Z0-9-]{1,80}$/.test(record.id) || ids.has(record.id)) throw new Error('Invalid or duplicate record ID in manifest.');
      ids.add(record.id); text(record.name, 'Name', 255);
    }
    for (const folder of state.folders) {
      this._validateParent(folder.id, folder.parentId, state);
      if (folder.autoTags !== undefined) tagList(folder.autoTags);
      if (folder.order !== undefined) folderOrder(folder.order);
    }
    for (const group of state.tagGroups || []) { tagList(group.tags); groupColor(group.color); }
    if (state.folderItemOrders !== undefined) {
      if (!state.folderItemOrders || typeof state.folderItemOrders !== 'object' || Array.isArray(state.folderItemOrders)) throw new Error('Invalid manual folder orders.');
      const itemIds = new Set(state.items.map(item => item.id));
      for (const [folderId, order] of Object.entries(state.folderItemOrders)) {
        this._folder(folderId, state);
        if (!Array.isArray(order) || order.length > 100000 || new Set(order).size !== order.length || order.some(id => !itemIds.has(id))) throw new Error('Manual order contains duplicate or unknown item IDs.');
      }
    }
    for (const folder of state.smartFolders) {
      this._validateSmartParent(folder.id, folder.parentId ?? null, state);
      this._validatedSmartRules(folder.rules, state);
    }
    for (const item of state.items) {
      if (!/^[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9]{1,16})?$/.test(item.fileName) || !/^[a-f0-9]{64}$/.test(item.sha256) || typeof item.ext !== 'string' || !Number.isSafeInteger(item.size) || item.size < 0) throw new Error('Invalid file record in manifest.');
      if (typeof item.mime !== 'string' || typeof item.kind !== 'string' || !Number.isFinite(Date.parse(item.addedAt)) || !Number.isFinite(Date.parse(item.modifiedAt))) throw new Error('Invalid item metadata in manifest.');
      this._validatedPatch({ name: item.name, tags: item.tags, folderIds: item.folderIds, rating: item.rating, notes: item.notes, url: item.url }, state);
      this._validatedMediaMetadata(Object.fromEntries(Object.entries(item).filter(([key]) => MEDIA_FIELDS.has(key))));
      this._validatedAnnotations(item.annotations ?? []);
      if (item.trashedAt !== null && !Number.isFinite(Date.parse(item.trashedAt))) throw new Error('Invalid trash timestamp.');
      // Filenames are flat and validated above; the owned directory's ancestry
      // is guarded once. Check individual entries without repeating every parent
      // filesystem lookup for each unchanged item.
      if (checkOwnedPaths && !item.source) {
        try { if (fs.lstatSync(path.join(this.files, item.fileName)).isSymbolicLink()) throw new Error('Symbolic links and junctions are not allowed.'); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
    }
  }

  _commit(next, { recordHistory = true, clearHistory = false } = {}) {
    this._assertWritable();
    next = { ...next, revision: (this.state?.revision ?? 0) + 1 };
    this._validateState(next, { checkOwnedPaths: false });
    // Prepare the entry before writing. Failed validation/replacement must leave
    // both the manifest and the undo/redo stacks exactly where they were.
    const history = recordHistory ? this._metadataHistoryEntry(this.state, next) : null;
    const serialized = `${JSON.stringify(next, null, 2)}\n`;
    const temporary = path.join(this.root, `.library-${crypto.randomUUID()}.tmp`);
    let descriptor;
    try {
      descriptor = fs.openSync(temporary, 'wx', 0o600);
      fs.writeFileSync(descriptor, serialized, 'utf8');
      fs.fsyncSync(descriptor); fs.closeSync(descriptor); descriptor = undefined;
      fs.renameSync(temporary, this.manifest);
      this.state = next;
      this.manifestSignature = manifestHash(serialized);
      this._searchIndex?.invalidate();
      if (clearHistory) { this._undo = []; this._redo = []; }
      else if (history) {
        this._redo = [];
        if (history.length > HISTORY_BYTE_LIMIT) this._undo = [];
        else {
          this._undo.push(history);
          while (this._undo.length > HISTORY_MAX_STEPS || this._undo.reduce((total, entry) => total + entry.length, 0) > HISTORY_BYTE_LIMIT) this._undo.shift();
        }
      }
    } finally {
      if (descriptor !== undefined) fs.closeSync(descriptor);
      if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
    }
  }

  _editableItem(item) {
    return { name: item.name, tags: item.tags, folderIds: item.folderIds, rating: item.rating, notes: item.notes, url: item.url, trashedAt: item.trashedAt, annotations: item.annotations ?? [] };
  }

  _metadataHistoryEntry(before, after) {
    const entry = { items: [] }, priorItems = new Map(before.items.map(item => [item.id, item]));
    for (const item of after.items) {
      const prior = priorItems.get(item.id);
      if (!prior) continue; // New records are introduced only by history-clearing imports.
      const previous = this._editableItem(prior), updated = this._editableItem(item);
      if (JSON.stringify(previous) !== JSON.stringify(updated)) entry.items.push({ id: item.id, before: previous, after: updated });
    }
    for (const key of ['folders', 'smartFolders', 'tagGroups', 'folderItemOrders']) {
      if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) entry[key] = { before: before[key], after: after[key] };
    }
    // Buffers give the history an actual UTF-8 byte budget rather than retaining
    // unbounded object graphs or entire asset/media/settings snapshots.
    return entry.items.length || Object.keys(entry).length > 1 ? Buffer.from(JSON.stringify(entry), 'utf8') : null;
  }

  getHistoryInfo() {
    return { canUndo: this._undo.length > 0, canRedo: this._redo.length > 0, undoCount: this._undo.length, redoCount: this._redo.length, maxSteps: HISTORY_MAX_STEPS, byteLimit: HISTORY_BYTE_LIMIT, bytes: [...this._undo, ...this._redo].reduce((total, entry) => total + entry.length, 0) };
  }

  clearMetadataHistory() { this._undo = []; this._redo = []; return this.getHistoryInfo(); }

  _applyMetadataHistory(direction) {
    this._assertWritable();
    const source = direction === 'before' ? this._undo : this._redo;
    const target = direction === 'before' ? this._redo : this._undo;
    if (!source.length) return { changed: false, history: this.getHistoryInfo() };
    const buffer = source[source.length - 1], entry = JSON.parse(buffer.toString('utf8'));
    const next = this._draft(entry.items.map(change => change.id)), now = new Date().toISOString();
    for (const key of ['folders', 'smartFolders', 'tagGroups', 'folderItemOrders']) if (entry[key]) next[key] = clone(entry[key][direction]);
    const items = new Map(next.items.map(item => [item.id, item]));
    for (const change of entry.items) {
      const item = items.get(change.id);
      if (!item) throw new Error('Metadata history refers to an unavailable item.');
      // Preserve the present file identity, added time, media metadata and app
      // settings. Undo only the editable fields captured by this entry.
      Object.assign(item, clone(change[direction]), { modifiedAt: now });
    }
    this._commit(next, { recordHistory: false });
    source.pop(); target.push(buffer);
    return { changed: true, history: this.getHistoryInfo() };
  }

  undoMetadata() { return this._applyMetadataHistory('before'); }
  redoMetadata() { return this._applyMetadataHistory('after'); }

  _folder(id, state = this.state) {
    const result = state.folders.find(folder => folder.id === id);
    if (!result) throw new Error(`Unknown folder ID: ${id}`);
    return result;
  }

  _validateParent(id, parentId, state = this.state) {
    if (parentId === null) return;
    if (typeof parentId !== 'string') throw new Error('Parent folder must be a folder ID or null.');
    const visited = new Set([id]);
    let current = this._folder(parentId, state);
    while (current) {
      if (visited.has(current.id)) throw new Error('Folder hierarchy cannot contain a cycle.');
      visited.add(current.id);
      current = current.parentId === null ? null : this._folder(current.parentId, state);
    }
  }

  _folderSubtree(id, state = this.state) {
    this._folder(id, state);
    const descendants = new Set([id]);
    let changed;
    do {
      changed = false;
      for (const folder of state.folders) if (descendants.has(folder.parentId) && !descendants.has(folder.id)) { descendants.add(folder.id); changed = true; }
    } while (changed);
    return descendants;
  }

  _folderAutoTags(ids, state = this.state) {
    const result = [];
    for (const id of ids) {
      const lineage = [];
      let folder = this._folder(id, state);
      while (folder) { lineage.unshift(folder); folder = folder.parentId === null ? null : this._folder(folder.parentId, state); }
      for (const ancestor of lineage) result.push(ancestor.autoTags || []);
    }
    return unionTags(...result);
  }

  _smartFolder(id, state = this.state) {
    const folder = state.smartFolders.find(candidate => candidate.id === id);
    if (!folder) throw new Error(`Unknown smart folder ID: ${id}`);
    return folder;
  }

  _validateSmartParent(id, parentId, state = this.state) {
    if (parentId === null) return;
    if (typeof parentId !== 'string') throw new Error('Smart folder parent must be a smart folder ID or null.');
    const visited = new Set([id]);
    let folder = this._smartFolder(parentId, state);
    while (folder) {
      if (visited.has(folder.id)) throw new Error('Smart folder hierarchy cannot contain a cycle.');
      visited.add(folder.id);
      folder = folder.parentId === undefined || folder.parentId === null ? null : this._smartFolder(folder.parentId, state);
    }
  }

  _validatedSmartRules(rules, state = this.state) {
    const normalized = normalizeRules(rules);
    const walk = rule => {
      if (rule.all || rule.any) (rule.all || rule.any).forEach(walk);
      else if (rule.not) walk(rule.not);
      else if (rule.field === 'folders') (Array.isArray(rule.value) ? rule.value : [rule.value]).forEach(id => this._folder(id, state));
    };
    walk(normalized); return normalized;
  }

  _ruleContext(state = this.state) {
    const cache = new Map();
    return { folderContains: (item, id, recursive = true) => {
      if (!recursive) return item.folderIds.includes(id);
      if (!cache.has(id)) cache.set(id, this._folderSubtree(id, state));
      return item.folderIds.some(folderId => cache.get(id).has(folderId));
    } };
  }

  _matchesSmart(item, id, context) {
    let folder = this._smartFolder(id);
    while (folder) {
      if (!matchesRule(item, folder.rules, context)) return false;
      folder = folder.parentId === null ? null : this._smartFolder(folder.parentId);
    }
    return true;
  }

  _validatedMediaMetadata(patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Media metadata must be an object.');
    const result = {};
    for (const [key, value] of Object.entries(patch)) {
      if (!MEDIA_FIELDS.has(key)) throw new Error(`Unsupported media metadata property: ${key}`);
      if (value === null) { result[key] = null; continue; }
      if (['width', 'height'].includes(key)) { result[key] = numericValue(value, key, 1000000); if (value === 0) throw new Error(`${key} must be positive.`); }
      else if (key === 'duration') result[key] = numericValue(value, key);
      else if (key === 'colors') result.colors = colorList(value);
      else if (key === 'dominantColor') result.dominantColor = normalizedColor(value);
      else if (key === 'hasAlpha') { if (typeof value !== 'boolean') throw new Error('hasAlpha must be boolean.'); result.hasAlpha = value; }
      else if (['frameCount', 'pageCount'].includes(key)) { result[key] = numericValue(value, key, 1000000); if (!Number.isInteger(value) || (key === 'pageCount' && value === 0)) throw new Error(`Invalid ${key}.`); }
      else if (key === 'previewStatus') { if (!['pending', 'ready', 'unsupported', 'error'].includes(value)) throw new Error('Invalid preview status.'); result.previewStatus = value; }
      else if (key === 'analysisStatus') { if (!['pending', 'ready', 'unsupported'].includes(value)) throw new Error('Invalid analysis status.'); result.analysisStatus = value; }
      else if (key === 'mediaError') result.mediaError = text(value, 'Media error', 2048, true);
      else if (key === 'perceptualHash') { if (typeof value !== 'string' || !/^[a-f0-9]{16}$/i.test(value)) throw new Error('Perceptual hash must be 16 hex digits.'); result.perceptualHash = value.toLowerCase(); }
      else if (key === 'imageInfo') {if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['decoder','depth','colorSpace','previewNote','format'].includes(k)))throw Error('Invalid image information');result.imageInfo={};for(const [k,v]of Object.entries(value)){if(k==='depth'){if(!Number.isInteger(v)||v<1||v>64)throw Error('Invalid image depth');result.imageInfo[k]=v;}else result.imageInfo[k]=text(v,'Image information',1000,true);}}
      else if (key === 'exif') {
        if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(name => !EXIF_KEYS.has(name))) throw new Error('EXIF contains unsupported fields.');
        result.exif = {};
        for (const [name, scalar] of Object.entries(value)) {
          if (typeof scalar === 'string') result.exif[name] = text(scalar, `EXIF ${name}`, 2048, true);
          else if (typeof scalar === 'number' && Number.isFinite(scalar) && Math.abs(scalar) <= Number.MAX_SAFE_INTEGER) result.exif[name] = scalar;
          else if (scalar === null || typeof scalar === 'boolean') result.exif[name] = scalar;
          else throw new Error(`EXIF ${name} must be a bounded scalar.`);
        }
      }
    }
    return result;
  }

  _validatedAnnotations(annotations) {
    if (!Array.isArray(annotations) || annotations.length > 200) throw new Error('Annotations must contain at most 200 entries.');
    const ids = new Set();
    return annotations.map(annotation => {
      if (!annotation || typeof annotation !== 'object' || Array.isArray(annotation) || Object.keys(annotation).some(key => !['id', 'type', 'x', 'y', 'width', 'height', 'text', 'color', 'time'].includes(key))) throw new Error('Invalid annotation fields.');
      if (typeof annotation.id !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(annotation.id)) throw new Error('Annotation ID must be a UUID.');
      const id = annotation.id.toLowerCase();
      if (ids.has(id)) throw new Error('Annotation IDs must be unique.');
      ids.add(id);
      if (!['note', 'rect'].includes(annotation.type)) throw new Error('Annotation type must be note or rect.');
      const result = { id, type: annotation.type };
      for (const key of ['x', 'y', 'width', 'height']) result[key] = numericValue(annotation[key], `Annotation ${key}`, 1);
      if (result.x + result.width > 1 + 1e-9 || result.y + result.height > 1 + 1e-9) throw new Error('Annotation bounding box must stay inside the image.');
      if (result.type === 'rect' && (!result.width || !result.height)) throw new Error('Rectangle annotations need positive width and height.');
      result.text = text(annotation.text ?? '', 'Annotation text', 2048, true);
      result.color = normalizedColor(annotation.color ?? '#ffd666');
      if (annotation.time !== undefined) result.time = numericValue(annotation.time, 'Annotation time', 31536000);
      return result;
    });
  }

  setAnnotations(id, annotations) {
    const next = this._draft([id]), item = this._items([id], next)[0];
    item.annotations = this._validatedAnnotations(annotations);
    item.modifiedAt = new Date().toISOString();
    this._commit(next); return clone(item);
  }

  _validatedPatch(patch, state = this.state) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Metadata patch must be an object.');
    const result = {};
    for (const [key, value] of Object.entries(patch)) {
      if (!ITEM_FIELDS.has(key)) throw new Error(`Unsupported metadata property: ${key}`);
      if (key === 'name') result.name = text(value, 'Name', 255);
      if (key === 'tags') result.tags = tagList(value);
      if (key === 'rating') result.rating = rating(value);
      if (key === 'notes') result.notes = text(value, 'Notes', 100000, true);
      if (key === 'url') result.url = sourceURL(value);
      if (key === 'folderIds') {
        if (!Array.isArray(value) || value.length > 200) throw new Error('Folders must be an array.');
        result.folderIds = [...new Set(value)];
        result.folderIds.forEach(id => this._folder(id, state));
      }
    }
    return result;
  }

  _items(ids, state = this.state) {
    if (!Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string')) throw new Error('Select at least one item ID.');
    const map = state === this.state ? this._itemMap() : new Map(state.items.map(item => [item.id, item]));
    return [...new Set(ids)].map(id => {
      const item = map.get(id);
      if (!item) throw new Error(`Unknown item ID: ${id}`);
      return item;
    });
  }

  _itemMap() {
    if (this._itemMapState !== this.state) { this._itemsById = new Map(this.state.items.map(item => [item.id, item])); this._itemMapState = this.state; }
    return this._itemsById;
  }

  getItem(id) { this._assertWritable(); return clone(this._items([id])[0]); }
  getSearchIndexInfo() { return this._searchIndex?.info() ?? { available: null, ready: false, error: null }; }
  close() { this._searchIndex?.invalidate(); this._searchIndex?.close(); }

  snapshot() { this._assertWritable(); return clone({ items: this.state.items, folders: this.state.folders, smartFolders: this.state.smartFolders, tagGroups: this.state.tagGroups, folderItemOrders: this.state.folderItemOrders, settings: this.state.settings }); }
  exportJSON() { return JSON.stringify(this.snapshot(), null, 2); }

  importFiles(paths, { folderId = null, tags = [], metadata = null } = {}) {
    this._assertWritable();
    if (!Array.isArray(paths) || paths.length > 5000) throw new Error('Import must contain at most 5000 file paths.');
    if (folderId !== null) this._folder(folderId);
    const validatedTags = unionTags(tagList(tags), folderId === null ? [] : this._folderAutoTags([folderId]));
    const initial = metadata ? this._validatedPatch({ name: metadata.name, notes: metadata.notes, url: metadata.url }) : {};
    const next = this._draft([]);
    const added = [], duplicates = [], skipped = [], created = [];
    const known = this._knownHashes(next);
    try {
      for (const source of paths) {
        let destination;
        try {
          const resolved = assertSafePath(source);
          if (normalizedPath(resolved) === normalizedPath(this.root) || normalizedPath(resolved).startsWith(`${normalizedPath(this.root)}/`)) throw new Error('Files already inside this app library cannot be imported.');
          const info = fs.lstatSync(resolved);
          if (!info.isFile()) throw new Error('Only regular files can be imported.');
          if (info.size > MAX_FILE_SIZE) throw new Error('The per-file import limit is 2 GiB.');
          const ext = path.extname(resolved).slice(1).toLowerCase();
          if (!/^[a-z0-9]{0,16}$/.test(ext) || FORBIDDEN_EXTENSIONS.has(ext)) throw new Error('Executable, script, and shortcut inputs are not supported.');
          const originalName = text(path.basename(resolved), 'Original name', 255);
          const name = text(path.basename(resolved, path.extname(resolved)), 'Name', 255);
          const id = crypto.randomUUID();
          const fileName = `${id}${ext ? `.${ext}` : ''}`;
          destination = path.join(this.files, fileName);
          assertSafePath(destination);
          // Hash the owned copy, so the manifest always describes the exact stored bytes.
          fs.copyFileSync(resolved, destination, fs.constants.COPYFILE_EXCL);
          created.push(destination);
          const copiedInfo = fs.statSync(destination);
          if (copiedInfo.size > MAX_FILE_SIZE) throw new Error('The per-file import limit is 2 GiB.');
          const sha256 = hashFile(destination);
          if (known.has(sha256)) {
            fs.unlinkSync(destination); created.splice(created.indexOf(destination), 1);
            duplicates.push({ path: source, existingId: known.get(sha256) }); continue;
          }
          const now = new Date().toISOString();
          const descriptor = fs.openSync(destination, 'r+');
          try { fs.fsyncSync(descriptor); } finally { fs.closeSync(descriptor); }
          const [mime, kind] = TYPES[ext] || ['application/octet-stream', 'other'];
          const item = { id, name, ext, size: copiedInfo.size, sha256, fileName, originalName, mime, kind, addedAt: now, modifiedAt: now, ...imageDimensions(destination, ext), tags: [...validatedTags], folderIds: folderId === null ? [] : [folderId], rating: 0, notes: '', url: '', trashedAt: null, annotations: [], ...initial };
          next.items.push(item); added.push(item); known.set(sha256, id);
        } catch (error) {
          if (destination && created.includes(destination)) {
            fs.unlinkSync(destination); created.splice(created.indexOf(destination), 1);
          }
          skipped.push({ path: typeof source === 'string' ? source : '', reason: error.message });
        }
      }
      if (added.length) this._commit(next, { recordHistory: false, clearHistory: true });
      return clone({ added, duplicates, skipped });
    } catch (error) {
      for (const owned of created) if (fs.existsSync(owned)) fs.unlinkSync(owned);
      throw error;
    }
  }

  createFolder({ name, parentId = null, autoTags = [], order }) {
    const next = this._draft([]);
    const insertionOrder = next.folders.filter(folder => folder.parentId === parentId).reduce((maximum, folder) => Math.max(maximum, folder.order), -1) + 1;
    const folder = { id: crypto.randomUUID(), name: text(name, 'Folder name', 255), parentId, autoTags: tagList(autoTags), order: folderOrder(order === undefined ? insertionOrder : order), createdAt: new Date().toISOString() };
    this._validateParent(folder.id, parentId, next);
    next.folders.push(folder); this._commit(next); return clone(folder);
  }

  updateFolder(id, patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(key => !['name', 'parentId', 'autoTags', 'order'].includes(key))) throw new Error('Invalid folder patch.');
    const next = this._draft(Object.hasOwn(patch, 'autoTags') ? undefined : []), folder = this._folder(id, next);
    if (Object.hasOwn(patch, 'name')) folder.name = text(patch.name, 'Folder name', 255);
    if (Object.hasOwn(patch, 'parentId')) { this._validateParent(id, patch.parentId, next); folder.parentId = patch.parentId; }
    if (Object.hasOwn(patch, 'autoTags')) folder.autoTags = tagList(patch.autoTags);
    if (Object.hasOwn(patch, 'order')) folder.order = folderOrder(patch.order);
    if (Object.hasOwn(patch, 'autoTags')) {
      const descendants = this._folderSubtree(id, next), now = new Date().toISOString();
      for (const item of next.items) {
        const memberships = item.folderIds.filter(folderId => descendants.has(folderId));
        if (!memberships.length) continue;
        const tags = unionTags(item.tags, this._folderAutoTags(memberships, next));
        if (JSON.stringify(tags) !== JSON.stringify(item.tags)) { item.tags = tags; item.modifiedAt = now; }
      }
    }
    this._commit(next); return clone(folder);
  }

  deleteFolder(id) {
    const next = this._draft(), deleted = this._folderSubtree(id, next), updatedItemIds = [], updatedSmartFolderIds = [];
    const now = new Date().toISOString();
    next.folders = next.folders.filter(folder => !deleted.has(folder.id));
    for (const folderId of deleted) delete next.folderItemOrders[folderId];
    for (const item of next.items) {
      const remaining = item.folderIds.filter(folderId => !deleted.has(folderId));
      if (remaining.length !== item.folderIds.length) { item.folderIds = remaining; item.modifiedAt = now; updatedItemIds.push(item.id); }
    }
    for (const smart of next.smartFolders) {
      const rules = transformFieldRules(smart.rules, 'folders', ids => ids.filter(folderId => !deleted.has(folderId)));
      if (JSON.stringify(rules) !== JSON.stringify(smart.rules)) { smart.rules = rules; smart.modifiedAt = now; updatedSmartFolderIds.push(smart.id); }
    }
    this._commit(next);
    return { deletedFolderIds: [...deleted], updatedItemIds, updatedSmartFolderIds };
  }

  _tagGroup(id, state = this.state) {
    const group = state.tagGroups.find(candidate => candidate.id === id);
    if (!group) throw new Error(`Unknown tag group ID: ${id}`);
    return group;
  }

  createTagGroup({ name, tags = [], color = '' }) {
    const now = new Date().toISOString();
    const group = { id: crypto.randomUUID(), name: text(name, 'Tag group name', 255), tags: tagList(tags), color: groupColor(color), createdAt: now, modifiedAt: now };
    const next = this._draft([]); next.tagGroups.push(group); this._commit(next); return clone(group);
  }

  updateTagGroup(id, patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(key => !['name', 'tags', 'color'].includes(key))) throw new Error('Invalid tag group patch.');
    const next = this._draft([]), group = this._tagGroup(id, next);
    if (Object.hasOwn(patch, 'name')) group.name = text(patch.name, 'Tag group name', 255);
    if (Object.hasOwn(patch, 'tags')) group.tags = tagList(patch.tags);
    if (Object.hasOwn(patch, 'color')) group.color = groupColor(patch.color);
    group.modifiedAt = new Date().toISOString();
    this._commit(next); return clone(group);
  }

  deleteTagGroup(id) {
    const next = this._draft([]); this._tagGroup(id, next);
    next.tagGroups = next.tagGroups.filter(group => group.id !== id);
    this._commit(next); return { deletedTagGroupId: id };
  }

  _transformTags(transform) {
    const next = this._draft(), now = new Date().toISOString();
    const changed = { updatedItemIds: [], updatedGroupIds: [], updatedFolderIds: [], updatedSmartFolderIds: [] };
    for (const [collection, field, resultKey] of [['items', 'tags', 'updatedItemIds'], ['tagGroups', 'tags', 'updatedGroupIds'], ['folders', 'autoTags', 'updatedFolderIds']]) {
      for (const record of next[collection]) {
        const updated = unionTags(transform(record[field]));
        if (JSON.stringify(updated) !== JSON.stringify(record[field])) {
          record[field] = updated; record.modifiedAt = now; changed[resultKey].push(record.id);
        }
      }
    }
    for (const smart of next.smartFolders) {
      const rules = transformFieldRules(smart.rules, 'tags', tags => unionTags(transform(tags)));
      if (JSON.stringify(rules) !== JSON.stringify(smart.rules)) { smart.rules = rules; smart.modifiedAt = now; changed.updatedSmartFolderIds.push(smart.id); }
    }
    if (Object.values(changed).some(ids => ids.length)) this._commit(next);
    return changed;
  }

  renameTag(oldName, newName) { return this.mergeTags([text(oldName, 'Old tag', 128)], newName); }

  mergeTags(sourceTags, targetTag) {
    const sources = tagList(sourceTags), target = text(targetTag, 'Target tag', 128);
    if (!sources.length) throw new Error('Select at least one source tag.');
    const keys = new Set([...sources, target].map(tag => tag.toLowerCase()));
    return this._transformTags(tags => tags.map(tag => keys.has(tag.toLowerCase()) ? target : tag));
  }

  removeTags(names) {
    const keys = new Set(tagList(names).map(tag => tag.toLowerCase()));
    if (!keys.size) throw new Error('Select at least one tag to remove.');
    return this._transformTags(tags => tags.filter(tag => !keys.has(tag.toLowerCase())));
  }

  createSmartFolder({ name, rules, parentId = null }) {
    const next = this._draft([]), id = crypto.randomUUID(), now = new Date().toISOString();
    this._validateSmartParent(id, parentId, next);
    const folder = { id, name: text(name, 'Smart folder name', 255), rules: this._validatedSmartRules(rules, next), parentId, createdAt: now, modifiedAt: now };
    next.smartFolders.push(folder); this._commit(next); return clone(folder);
  }

  updateSmartFolder(id, patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch) || Object.keys(patch).some(key => !['name', 'rules', 'parentId'].includes(key))) throw new Error('Invalid smart folder patch.');
    const next = this._draft([]), folder = this._smartFolder(id, next);
    if (Object.hasOwn(patch, 'name')) folder.name = text(patch.name, 'Smart folder name', 255);
    if (Object.hasOwn(patch, 'rules')) folder.rules = this._validatedSmartRules(patch.rules, next);
    if (Object.hasOwn(patch, 'parentId')) { this._validateSmartParent(id, patch.parentId, next); folder.parentId = patch.parentId; }
    folder.modifiedAt = new Date().toISOString(); this._commit(next); return clone(folder);
  }

  deleteSmartFolder(id) {
    const next = this._draft([]); this._smartFolder(id, next);
    const descendants = new Set([id]);
    let changed;
    do {
      changed = false;
      for (const folder of next.smartFolders) if (descendants.has(folder.parentId) && !descendants.has(folder.id)) { descendants.add(folder.id); changed = true; }
    } while (changed);
    next.smartFolders = next.smartFolders.filter(folder => !descendants.has(folder.id));
    this._commit(next); return { deletedSmartFolderIds: [...descendants] };
  }

  updateMediaMetadata(id, patch) {
    return this.updateMediaMetadataBatch([{ id, patch }])[0];
  }

  updateMediaMetadataBatch(entries) {
    if (!Array.isArray(entries) || entries.length > 1000 || entries.some(entry => !entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).some(key => !['id', 'patch'].includes(key)))) throw new Error('Media batch must contain at most 1000 {id, patch} entries.');
    if (!entries.length) return [];
    if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error('Media batch contains duplicate item IDs.');
    const next = this._draft(entries.map(entry => entry.id)), items = this._items(entries.map(entry => entry.id), next);
    const patches = entries.map(entry => this._validatedMediaMetadata(entry.patch));
    const now = new Date().toISOString();
    items.forEach((item, index) => {
      for (const [key, value] of Object.entries(patches[index])) { if (value === null) delete item[key]; else item[key] = value; }
      item.metadataUpdatedAt = now; item.modifiedAt = now;
    });
    this._commit(next, { recordHistory: false }); return clone(items);
  }

  setFolderItemOrder(folderId, ids) {
    const descendants = this._folderSubtree(folderId);
    if (!Array.isArray(ids) || ids.length > 100000 || new Set(ids).size !== ids.length) throw new Error('Manual order must contain unique item IDs.');
    const items = ids.length ? this._items(ids) : [];
    if (items.some(item => !item.folderIds.some(id => descendants.has(id)))) throw new Error('Manual order item is outside the selected folder.');
    const next = this._draft([]); next.folderItemOrders[folderId] = [...ids]; this._commit(next);
    return { folderId, itemIds: [...ids] };
  }

  updateItems(ids, patch) {
    const next = this._draft(ids), items = this._items(ids, next), validated = this._validatedPatch(patch, next);
    const now = new Date().toISOString();
    items.forEach(item => {
      const priorTags = [...item.tags];
      const addedFolders = validated.folderIds?.filter(id => !item.folderIds.includes(id)) || [];
      Object.assign(item, clone(validated), { modifiedAt: now });
      if (addedFolders.length) item.tags = unionTags(priorTags, item.tags, this._folderAutoTags(addedFolders, next));
    });
    this._commit(next); return clone(items);
  }

  trashItems(ids) { return this._setTrash(ids, true); }
  restoreItems(ids) { return this._setTrash(ids, false); }
  _setTrash(ids, trashed) {
    const next = this._draft(ids), items = this._items(ids, next), now = new Date().toISOString();
    items.forEach(item => { item.trashedAt = trashed ? (item.trashedAt || now) : null; item.modifiedAt = now; });
    this._commit(next); return clone(items);
  }

  updateSettings(patch) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new Error('Settings patch must be an object.');
    const next = this._draft([]);
    if (patch.sort !== undefined && patch.sortBy !== undefined && patch.sort !== patch.sortBy) throw new Error('Conflicting sort settings.');
    if (patch.order !== undefined && patch.sortDirection !== undefined && patch.order !== patch.sortDirection) throw new Error('Conflicting sort direction settings.');
    for (const [key, value] of Object.entries(patch)) {
      if (key === 'thumbnailSize' && Number.isInteger(value) && value >= 80 && value <= 400) next.settings[key] = value;
      else if (key === 'theme' && ['dark', 'light'].includes(value)) next.settings[key] = value;
      else if (key === 'layout' && ['grid', 'waterfall', 'list'].includes(value)) next.settings[key] = value;
      else if (key === 'inspectorVisible' && typeof value === 'boolean') next.settings[key] = value;
      else if (['sortBy', 'sort'].includes(key) && SORT_FIELDS.includes(value)) { next.settings.sortBy = value; next.settings.sort = value; }
      else if (['sortDirection', 'order'].includes(key) && ['asc', 'desc'].includes(value)) { next.settings.sortDirection = value; next.settings.order = value; }
      else throw new Error(`Invalid setting: ${key}`);
    }
    this._commit(next, { recordHistory: false }); return clone(next.settings);
  }
  setSettings(patch) { return this.updateSettings(patch); }

  query(filters = {}) { return clone(this._query(filters)); }

  queryPage(filters = {}, { offset = 0, limit = 200 } = {}) {
    if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error('Page offset must be nonnegative and limit must be 1 to 500.');
    const results = this._query(filters), nextOffset = offset + limit < results.length ? offset + limit : null;
    return { items: clone(results.slice(offset, offset + limit)), total: results.length, offset, limit, nextOffset, revision: this.state.revision };
  }

  _query(filters = {}) {
    if (!filters || typeof filters !== 'object' || Array.isArray(filters)) throw new Error('Filters must be an object.');
    this._assertWritable();
    const tokens = filters.search ? searchTokens(filters.search) : [];
    let candidates = this.state.items;
    if (tokens.some(token => !token.exclude && [...token.term].length >= 3)) {
      this._searchIndex ??= new SearchIndex(this.root, { assertSafePath });
      const candidateIds = this._searchIndex.candidates(this.state, this.manifestSignature, tokens);
      if (candidateIds !== null) candidates = [...candidateIds].map(id => this._itemMap().get(id)).filter(Boolean);
    }
    candidates = candidates.filter(item => filters.trash === 'all' || (filters.trash === true || filters.trash === 'only' ? item.trashedAt !== null : item.trashedAt === null));
    if (filters.search) {
      candidates = candidates.filter(item => {
        const fields = [item.name, ...item.tags, item.notes, item.url].map(value => value.toLowerCase());
        return tokens.every(token => token.exclude !== fields.some(value => value.includes(token.term)));
      });
    }
    if (filters.folderId) {
      const descendants = this._folderSubtree(filters.folderId);
      candidates = candidates.filter(item => item.folderIds.some(id => descendants.has(id)));
    }
    if (filters.tag) { const tag = text(filters.tag, 'Tag filter', 128).toLowerCase(); candidates = candidates.filter(item => item.tags.some(value => value.toLowerCase() === tag)); }
    if (filters.kind) candidates = candidates.filter(item => item.kind === filters.kind);
    if (filters.ext) candidates = candidates.filter(item => item.ext === String(filters.ext).toLowerCase().replace(/^\./, ''));
    const minimumRating = filters.minRating ?? filters.rating;
    if (minimumRating !== undefined && minimumRating !== null && minimumRating !== '') { rating(minimumRating); candidates = candidates.filter(item => item.rating >= minimumRating); }
    if (filters.unfiled) candidates = candidates.filter(item => !item.folderIds.length);
    if (filters.untagged) candidates = candidates.filter(item => !item.tags.length);
    for (const [after, before, field] of [['addedAfter', 'addedBefore', 'addedAt'], ['modifiedAfter', 'modifiedBefore', 'modifiedAt']]) {
      const minimum = filters[after] === undefined || filters[after] === '' ? null : normalizedDate(filters[after]).start;
      const maximum = filters[before] === undefined || filters[before] === '' ? null : normalizedDate(filters[before]).end;
      if (minimum !== null && maximum !== null && minimum > maximum) throw new Error('Date range minimum exceeds maximum.');
      if (minimum !== null || maximum !== null) candidates = candidates.filter(item => (minimum === null || Date.parse(item[field]) >= minimum) && (maximum === null || Date.parse(item[field]) <= maximum));
    }
    const ranges = [
      [filters.minSize, filters.maxSize, item => item.size],
      [filters.minWidth, filters.maxWidth, item => item.width],
      [filters.minHeight, filters.maxHeight, item => item.height],
      [filters.minAspect ?? filters.minRatio, filters.maxAspect ?? filters.maxRatio, item => item.width > 0 && item.height > 0 ? item.width / item.height : undefined],
      [filters.minDuration, filters.maxDuration, item => item.duration],
    ];
    for (const [lower, upper, getValue] of ranges) {
      const minimum = lower === undefined || lower === '' ? null : numericValue(lower, 'Range minimum');
      const maximum = upper === undefined || upper === '' ? null : numericValue(upper, 'Range maximum');
      if (minimum !== null && maximum !== null && minimum > maximum) throw new Error('Range minimum exceeds maximum.');
      if (minimum !== null || maximum !== null) candidates = candidates.filter(item => {
        const actual = getValue(item);
        return Number.isFinite(actual) && (minimum === null || actual >= minimum) && (maximum === null || actual <= maximum);
      });
    }
    const includeTags = tagList(filters.includeTags ?? []), excludeTags = tagList(filters.excludeTags ?? []);
    const includeFolders = idList(filters.includeFolders ?? []), excludeFolders = idList(filters.excludeFolders ?? []);
    const tagsMatch = filters.tagsMatch ?? 'all', foldersMatch = filters.foldersMatch ?? 'all';
    const excludeTagsMatch = filters.excludeTagsMatch ?? 'any', excludeFoldersMatch = filters.excludeFoldersMatch ?? 'any';
    if ([tagsMatch, foldersMatch, excludeTagsMatch, excludeFoldersMatch].some(mode => !['all', 'any'].includes(mode))) throw new Error('Include/exclude matching must be all or any.');
    if (filters.foldersRecursive !== undefined && typeof filters.foldersRecursive !== 'boolean') throw new Error('Folder recursion must be boolean.');
    [...includeFolders, ...excludeFolders].forEach(id => this._folder(id));
    const context = this._ruleContext();
    const groupMatches = (values, mode, matcher) => mode === 'all' ? values.every(matcher) : values.some(matcher);
    if (includeTags.length || excludeTags.length || includeFolders.length || excludeFolders.length) candidates = candidates.filter(item => {
      const hasTag = tag => item.tags.some(actual => actual.toLowerCase() === tag.toLowerCase());
      const hasFolder = id => context.folderContains(item, id, filters.foldersRecursive ?? true);
      return (!includeTags.length || groupMatches(includeTags, tagsMatch, hasTag)) && (!excludeTags.length || !groupMatches(excludeTags, excludeTagsMatch, hasTag)) && (!includeFolders.length || groupMatches(includeFolders, foldersMatch, hasFolder)) && (!excludeFolders.length || !groupMatches(excludeFolders, excludeFoldersMatch, hasFolder));
    });
    const tolerance = numericValue(filters.colorTolerance ?? 64, 'Color tolerance', 442);
    if (filters.color) { const color = normalizedColor(filters.color); candidates = candidates.filter(item => matchesColor(item, color, tolerance)); }
    if (filters.smartFolderId) {
      this._smartFolder(filters.smartFolderId);
      candidates = candidates.filter(item => this._matchesSmart(item, filters.smartFolderId, context));
    }
    const sort = filters.sortBy ?? filters.sort ?? this.state.settings.sortBy;
    const direction = filters.sortDirection ?? filters.order ?? this.state.settings.sortDirection;
    if (!SORT_FIELDS.includes(sort) || !['asc', 'desc'].includes(direction)) throw new Error('Invalid sort choice.');
    if (sort === 'manual') {
      const ordered = filters.folderId ? (this.state.folderItemOrders[filters.folderId] || []) : [];
      const ranks = new Map(ordered.map((id, index) => [id, index]));
      candidates.sort((a, b) => ((ranks.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (ranks.get(b.id) ?? Number.MAX_SAFE_INTEGER)) || b.addedAt.localeCompare(a.addedAt) || a.id.localeCompare(b.id));
    } else candidates.sort((a, b) => {
      const result = typeof a[sort] === 'number' ? a[sort] - b[sort] : a[sort].localeCompare(b[sort], undefined, { numeric: true, sensitivity: 'base' });
      return (direction === 'asc' ? result : -result) || a.id.localeCompare(b.id);
    });
    return candidates;
  }

  groupDuplicates() {
    const groups = new Map();
    for (const item of this.state.items) { const group = groups.get(item.sha256) || []; group.push(item); groups.set(item.sha256, group); }
    return clone([...groups.values()].filter(group => group.length > 1));
  }

  resolveItemFile(id) {
    this._assertWritable();
    const item = this._items([id])[0];
    if (item.source) return require('./linked-paths.cjs').resolveSource(this, item);
    const file = assertSafePath(path.join(this.files, item.fileName));
    if (!fs.statSync(file).isFile()) throw new Error('The stored file is missing or is not a regular file.');
    return file;
  }
}

module.exports = { Library, MAX_FILE_SIZE, assertSafePath, clone, normalizedPath, APPLICATION, VERSION, DEFAULT_SETTINGS, SORT_FIELDS, searchTokens, text, tagList, idList, numericValue, rating, normalizedDate, normalizedColor, matchesColor, TYPES, FORBIDDEN_EXTENSIONS, hashFile, imageDimensions };
