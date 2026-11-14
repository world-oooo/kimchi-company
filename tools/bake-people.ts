// Bakes where people live onto the map's pixels, for bake-regions to share each country's people out
// among its states and provinces:
//   tools/.cache/people.bin.gz   people per map pixel (Float32, MAP_W × MAP_H, gzip)
//
// Source: GHS-POP R2023A, the global population grid of the European Commission's Joint Research
// Centre (Global Human Settlement Layer), epoch 2025, 30 arc-seconds, WGS84. It spreads each country's
// census counts over the built-up areas seen from space. Citation, as the data package asks:
//   Schiavina, M., Freire, S., Carioli, A., MacManus, K. (2023): GHS-POP R2023A - GHS population grid
//   multitemporal (1975-2030). European Commission, Joint Research Centre (JRC).
//   doi:10.2905/2FF68A52-5B5B-4A22-8F40-C41DA8332CFE
// Terms (GHSL Data Package 2023): free of charge, © European Union 2023, reuse authorised provided the
// source is acknowledged. From the JRC's own server:
//   https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_POP_GLOBE_R2023A/GHS_POP_E2025_GLOBE_R2023A_4326_30ss/V1-0/GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.zip
// Unzip it (484 MB) and pass the .tif; once people.bin.gz is written the download can go:
//   npm run people -- tools/.cache/ghs-pop/x/GHS_POP_E2025_GLOBE_R2023A_4326_30ss_V1_0.tif
//
// The file is a BigTIFF of 64-bit floats in 256×256 LZW tiles, which libvips (and so sharp) will not
// open, so the few parts of TIFF it uses are read here directly.
import { closeSync, mkdirSync, openSync, readSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { latToY, lonToX, MAP_H as H, MAP_W as W } from '../src/data/projection';

const path = process.argv[2];
if (!path) throw new Error('usage: npm run people -- <GHS_POP_…_4326_30ss_V1_0.tif>');
const OUT = 'tools/.cache/people.bin.gz';

const fd = openSync(path, 'r');
const read = (pos: number, n: number) => {
  const b = Buffer.alloc(n);
  readSync(fd, b, 0, n, pos);
  return b;
};

// ---------------------------------------------------------------------------------------------
// The first image's tags
// ---------------------------------------------------------------------------------------------
const head = read(0, 16);
if (head.toString('latin1', 0, 2) !== 'II') throw new Error('expected a little-endian TIFF');
const big = head.readUInt16LE(2) === 43;
const ifd = big ? Number(head.readBigUInt64LE(8)) : head.readUInt32LE(4);
const count = big ? Number(read(ifd, 8).readBigUInt64LE(0)) : read(ifd, 2).readUInt16LE(0);
const size = big ? 20 : 12;
const entries = read(ifd + (big ? 8 : 2), count * size);
const BYTES = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4, 0, 0, 8, 8, 8];
const tags = new Map<number, number[]>();
for (let i = 0; i < count; i++) {
  const e = entries.subarray(i * size, i * size + size);
  const tag = e.readUInt16LE(0);
  const type = e.readUInt16LE(2);
  const n = big ? Number(e.readBigUInt64LE(4)) : e.readUInt32LE(4);
  const bytes = BYTES[type] * n;
  const inline = big ? 8 : 4;
  const data = bytes <= inline ? e.subarray(big ? 12 : 8) : read(big ? Number(e.readBigUInt64LE(12)) : e.readUInt32LE(8), bytes);
  const values: number[] = [];
  for (let j = 0; j < n && (type === 3 || type === 4 || type === 16 || type === 12); j++) {
    if (type === 3) values.push(data.readUInt16LE(j * 2));
    else if (type === 4) values.push(data.readUInt32LE(j * 4));
    else if (type === 16) values.push(Number(data.readBigUInt64LE(j * 8)));
    else values.push(data.readDoubleLE(j * 8));
  }
  tags.set(tag, values);
}
const tag = (t: number) => {
  const v = tags.get(t);
  if (!v) throw new Error(`TIFF tag ${t} missing`);
  return v;
};
const width = tag(256)[0];
const height = tag(257)[0];
if (tag(258)[0] !== 64 || tag(339)[0] !== 3) throw new Error('expected 64-bit floats');
if (tag(259)[0] !== 5) throw new Error('expected LZW');
if ((tags.get(317)?.[0] ?? 1) !== 1) throw new Error('expected no predictor');
if (tag(277)[0] !== 1) throw new Error('expected one band');
const tileW = tag(322)[0];
const tileH = tag(323)[0];
const offsets = tag(324);
const byteCounts = tag(325);
const [dLon, dLat] = tag(33550);
const [, , , lon0, lat0] = tag(33922);
const across = Math.ceil(width / tileW);
const down = Math.ceil(height / tileH);
if (offsets.length !== across * down) throw new Error(`${offsets.length} tiles, expected ${across * down}`);
console.log(`${width}×${height}, ${across}×${down} tiles of ${tileW}×${tileH}, from ${lon0.toFixed(3)}°, ${lat0.toFixed(3)}° in steps of ${(dLon * 3600).toFixed(2)}″`);

// ---------------------------------------------------------------------------------------------
// TIFF's LZW: codes of 9 to 12 bits, most significant bit first; 256 clears the table, 257 ends; the
// code width grows one code earlier than in GIF.
// ---------------------------------------------------------------------------------------------
const prefix = new Int32Array(4096);
const suffix = new Uint8Array(4096);
const firstOf = new Uint8Array(4096);
const lengthOf = new Int32Array(4096);
for (let i = 0; i < 256; i++) {
  prefix[i] = -1;
  suffix[i] = i;
  firstOf[i] = i;
  lengthOf[i] = 1;
}
function unLzw(src: Uint8Array, out: Uint8Array): number {
  let acc = 0;
  let bits = 0;
  let p = 0;
  let o = 0;
  let next = 258;
  let codeBits = 9;
  let prev = -1;
  for (;;) {
    while (bits < codeBits) {
      // Past the end (a tile without its end code) the stream reads as zeros, then stops.
      if (p >= src.length + 2) return o;
      acc = ((acc << 8) | (p < src.length ? src[p] : 0)) >>> 0;
      p++;
      bits += 8;
    }
    bits -= codeBits;
    const code = (acc >>> bits) & ((1 << codeBits) - 1);
    acc &= (1 << bits) - 1;
    if (code === 257) return o;
    if (code === 256) {
      next = 258;
      codeBits = 9;
      prev = -1;
      continue;
    }
    if (prev < 0) {
      if (o < out.length) out[o] = code;
      o++;
      prev = code;
      continue;
    }
    let len: number;
    if (code < next) {
      len = lengthOf[code];
      let c = code;
      for (let i = len - 1; i >= 0; i--) {
        if (o + i < out.length) out[o + i] = suffix[c];
        c = prefix[c];
      }
      if (next < 4096) {
        prefix[next] = prev;
        suffix[next] = firstOf[code];
        firstOf[next] = firstOf[prev];
        lengthOf[next] = lengthOf[prev] + 1;
      }
    } else {
      // The code being defined right now: the previous string plus its own first byte.
      len = lengthOf[prev] + 1;
      let c = prev;
      for (let i = len - 2; i >= 0; i--) {
        if (o + i < out.length) out[o + i] = suffix[c];
        c = prefix[c];
      }
      if (o + len - 1 < out.length) out[o + len - 1] = firstOf[prev];
      if (next < 4096) {
        prefix[next] = prev;
        suffix[next] = firstOf[prev];
        firstOf[next] = firstOf[prev];
        lengthOf[next] = len;
      }
    }
    o += len;
    if (next < 4096) next++;
    if (next + 1 >= 1 << codeBits && codeBits < 12) codeBits++;
    prev = code;
  }
}

// ---------------------------------------------------------------------------------------------
// Every grid cell's people into the map pixel under the cell's centre
// ---------------------------------------------------------------------------------------------
const mapX = new Int32Array(width);
for (let c = 0; c < width; c++) mapX[c] = ((Math.floor(lonToX(lon0 + (c + 0.5) * dLon)) % W) + W) % W;
const mapY = new Int32Array(height);
for (let r = 0; r < height; r++) {
  const y = Math.floor(latToY(lat0 - (r + 0.5) * dLat));
  mapY[r] = y >= 0 && y < H ? y : -1;
}

const people = new Float64Array(W * H);
const tileBytes = tileW * tileH * 8;
const raw = new Uint8Array(tileBytes);
const values = new Float64Array(raw.buffer);
let total = 0;
let lost = 0;
const started = Date.now();
for (let t = 0; t < offsets.length; t++) {
  if (!byteCounts[t]) continue;
  const got = unLzw(read(offsets[t], byteCounts[t]), raw);
  if (got < tileBytes) throw new Error(`tile ${t} unpacked to ${got} bytes, expected ${tileBytes}`);
  const row0 = Math.floor(t / across) * tileH;
  const col0 = (t % across) * tileW;
  for (let r = 0; r < tileH; r++) {
    const row = row0 + r;
    if (row >= height) break;
    const y = mapY[row];
    for (let c = 0; c < tileW; c++) {
      const col = col0 + c;
      if (col >= width) break;
      const v = values[r * tileW + c];
      if (!(v > 0)) continue;
      total += v;
      if (y < 0) lost += v;
      else people[y * W + mapX[col]] += v;
    }
  }
  if (t % 2000 === 1999) console.log(`  ${t + 1}/${offsets.length} tiles, ${((Date.now() - started) / 1000).toFixed(0)} s`);
}
closeSync(fd);
console.log(`${(total / 1e9).toFixed(3)} billion people, ${(lost / 1e6).toFixed(2)} million beyond the map's edges`);

mkdirSync('tools/.cache', { recursive: true });
writeFileSync(OUT, gzipSync(Buffer.from(Float32Array.from(people).buffer), { level: 9 }));
console.log(`wrote ${OUT}`);
