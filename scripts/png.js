// Minimal 8-bit, non-interlaced PNG codec plus premultiplied resize and outline tracing.
'use strict';
const zlib = require('zlib');

function decode(buf) {
  let o = 8, w, h, depth, type, lace; const idat = [];
  while (o < buf.length) {
    const n = buf.readUInt32BE(o), t = buf.toString('ascii', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; lace = d[12]; }
    if (t === 'IDAT') idat.push(d);
    o += 12 + n;
  }
  const ch = { 2: 3, 6: 4 }[type];
  if (!ch || depth !== 8 || lace) throw new Error(`unsupported PNG (type ${type}, depth ${depth})`);
  const raw = zlib.inflateSync(Buffer.concat(idat)), s = w * ch, px = Buffer.alloc(s * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (s + 1)];
    for (let x = 0; x < s; x++) {
      const a = x >= ch ? px[y * s + x - ch] : 0, b = y ? px[(y - 1) * s + x] : 0, c = y && x >= ch ? px[(y - 1) * s + x - ch] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[y * s + x] = (raw[y * (s + 1) + 1 + x] + p) & 255;
    }
  }
  return { w, h, ch, type, px };
}

const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4);
  return out;
}
function encodeRGBA(w, h, px) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function alphaBounds(img) {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.px[(y * img.w + x) * 4 + 3] > 20) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Area-average downscale in premultiplied space, so black transparent pixels cannot darken the edges.
function resizePremultiplied(img, box, width) {
  const height = Math.round(box.h * width / box.w), out = Buffer.alloc(width * height * 4);
  const sx = box.w / width, sy = box.h / height;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let v = Math.floor(y * sy); v < Math.max(Math.floor((y + 1) * sy), Math.floor(y * sy) + 1); v++)
      for (let u = Math.floor(x * sx); u < Math.max(Math.floor((x + 1) * sx), Math.floor(x * sx) + 1); u++) {
        const i = ((box.y + v) * img.w + box.x + u) * 4, al = img.px[i + 3];
        r += img.px[i] * al; g += img.px[i + 1] * al; b += img.px[i + 2] * al; a += al; n++;
      }
    const o = (y * width + x) * 4;
    if (a) { out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); }
    out[o + 3] = Math.round(a / n);
  }
  return { w: width, h: height, px: out };
}

// Walk the pixel-edge boundary of the alpha>=128 region and simplify it.
function outlines(img, box, tolerance) {
  const on = (x, y) => x >= 0 && y >= 0 && x < box.w && y < box.h && img.px[((box.y + y) * img.w + box.x + x) * 4 + 3] >= 128;
  const edges = new Map();
  const add = (x0, y0, x1, y1) => { const k = `${x0},${y0}`; (edges.get(k) || edges.set(k, []).get(k)).push([x1, y1]); };
  for (let y = 0; y < box.h; y++) for (let x = 0; x < box.w; x++) if (on(x, y)) {
    if (!on(x, y - 1)) add(x, y, x + 1, y);
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) add(x, y + 1, x, y);
  }
  const simplify = (pts) => {
    if (pts.length < 3) return pts;
    const [ax, ay] = pts[0], [bx, by] = pts[pts.length - 1], len = Math.hypot(bx - ax, by - ay) || 1;
    let worst = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((by - ay) * pts[i][0] - (bx - ax) * pts[i][1] + bx * ay - by * ax) / len;
      if (d > worst) { worst = d; at = i; }
    }
    return worst > tolerance ? simplify(pts.slice(0, at + 1)).slice(0, -1).concat(simplify(pts.slice(at))) : [pts[0], pts[pts.length - 1]];
  };
  const loops = [];
  while (edges.size) {
    const start = edges.keys().next().value;
    let key = start; const pts = [start.split(',').map(Number)];
    do {
      const list = edges.get(key); if (!list) break;
      const next = list.pop(); if (!list.length) edges.delete(key);
      pts.push(next); key = next.join(',');
    } while (key !== start);
    if (pts.length > 40) {
      const mid = Math.floor(pts.length / 2);
      loops.push(simplify(pts.slice(0, mid + 1)).slice(0, -1).concat(simplify(pts.slice(mid)).slice(0, -1)));
    }
  }
  return loops;
}

module.exports = { decode, encodeRGBA, alphaBounds, resizePremultiplied, outlines };
