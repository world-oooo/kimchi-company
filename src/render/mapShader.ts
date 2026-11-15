// The whole world is one quad. The baked daylight Earth is the ground. Every state and province is one
// region on a baked id map, and a small per-region data texture says what share of its people buy our
// kimchi (red, deeper with regulars) and the competition's (teal): each region is filled with the two
// mixed in that ratio, more solidly the more of its people buy kimchi at all. Up close the four nearest
// map pixels are blended, so fills and the selected country's outline run smoothly instead of in steps.
export const MAP_VERTEX = /* glsl */ `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vUV = aUV;
}
`;

export const MAP_FRAGMENT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 vUV;
out vec4 finalColor;

uniform sampler2D uEarth;
uniform sampler2D uLines;      // r coast, g country borders, b where people live, a 1 - region borders
uniform sampler2D uIds;        // country id per pixel
uniform sampler2D uRegions;    // region id per pixel, low byte in r and high byte in g
uniform sampler2D uRegionData; // per region: our share, regulars' share, the rivals' share, a flash when first reached
uniform sampler2D uLensData;   // per country (by id): the lens value 0..1 in r, 1 in g where it is known

uniform float uTime;
uniform float uPixel;     // map pixels per screen pixel
uniform float uHover;
uniform float uSelected;
uniform float uHoverRegion;
uniform float uRegionLines;
uniform float uSmooth;    // 1 to blend neighbouring map pixels up close; 0 on a machine without a graphics card
uniform vec2 uMapSize;
uniform float uLens;      // 1 while a lens colours the countries in place of the customers
uniform vec3 uLensLow;
uniform vec3 uLensMid;
uniform vec3 uLensHigh;

const int REGION_ROW = 128;

float idAt(vec2 uv) {
  return floor(texture(uIds, uv).r * 255.0 + 0.5);
}

// A map pixel by its whole-number position, wrapping east-west and stopping at the poles.
ivec2 wrapped(ivec2 p) {
  ivec2 size = ivec2(uMapSize);
  int x = p.x < 0 ? p.x + size.x : (p.x >= size.x ? p.x - size.x : p.x);
  return ivec2(x, clamp(p.y, 0, size.y - 1));
}

// The bilinear blend of four neighbouring pixels' values (x, y: the upper pair; z, w: the lower).
float blend4(vec4 q, vec2 f) {
  return mix(mix(q.x, q.y, f.x), mix(q.z, q.w, f.x), f.y);
}

// About two screen pixels of line where a country's blended coverage crosses one half. The slope of the
// blend gives the distance to that contour, so the line follows coasts and borders smoothly.
float contourLine(vec4 q, vec2 f) {
  vec2 slope = vec2(mix(q.y - q.x, q.w - q.z, f.y), mix(q.z - q.x, q.w - q.y, f.x));
  float dist = abs(blend4(q, f) - 0.5) / max(length(slope) * uPixel, 1e-4);
  return 1.0 - smoothstep(0.6, 1.6, dist);
}

void main() {
  vec2 uv = vUV;
  vec3 color = texture(uEarth, uv).rgb;
  vec4 lineTex = texture(uLines, uv);
  vec3 lines = lineTex.rgb;
  float id = idAt(uv);
  float lum = dot(color, vec3(0.3, 0.55, 0.15));

  // Up close, the four map pixels around this point, blended by how near each is; further out, or
  // without a graphics card, only the pixel under it.
  bool near = uSmooth > 0.5 && uPixel < 1.5;
  vec2 st = uv * uMapSize - (near ? 0.5 : 0.0);
  ivec2 base = ivec2(floor(st));
  vec2 f = near ? st - floor(st) : vec2(0.0);
  int taps = near ? 4 : 1;

  vec4 sel = vec4(0.0);    // each pixel: is it the selected country
  vec4 hov = vec4(0.0);    // each pixel: is it the country under the pointer
  vec4 country = vec4(0.0);
  vec4 region = vec4(0.0);
  vec4 paint = vec4(0.0);  // the regions' fill colours times their strength, and the strength
  float coloured = 0.0;
  float fresh = 0.0;
  float hovered = 0.0;
  for (int i = 0; i < 4; i++) {
    if (i >= taps) break;
    ivec2 o = ivec2(i & 1, i >> 1);
    float w = mix(1.0 - f.x, f.x, float(o.x)) * mix(1.0 - f.y, f.y, float(o.y));
    ivec2 p = wrapped(base + o);
    vec4 corner = vec4(equal(ivec4(i), ivec4(0, 1, 2, 3)));
    float c = floor(texelFetch(uIds, p, 0).r * 255.0 + 0.5);
    if (uSelected > 0.5 && c == uSelected) sel += corner;
    if (uHover > 0.5 && c == uHover) hov += corner;

    vec2 t = texelFetch(uRegions, p, 0).rg;
    int rid = int(t.r * 255.0 + 0.5) + int(t.g * 255.0 + 0.5) * 256;
    country += corner * c;
    region += corner * float(rid);
    // A lens: each country filled from one number, low to high along three colours; grey where the
    // number is not known (no report yet, not a market of ours).
    if (uLens > 0.5) {
      if (c < 0.5) continue;
      vec4 ld = texelFetch(uLensData, ivec2(int(c), 0), 0);
      if (ld.g > 0.5) {
        float lv = clamp(ld.r, 0.0, 1.0);
        vec3 lensTone = lv < 0.5 ? mix(uLensLow, uLensMid, lv * 2.0) : mix(uLensMid, uLensHigh, lv * 2.0 - 1.0);
        paint += w * vec4(lensTone * 0.8, 0.8);
        coloured += w;
      } else {
        paint += w * vec4(vec3(0.5, 0.53, 0.56) * 0.3, 0.3);
        coloured += w * 0.6;
      }
      continue;
    }
    if (rid <= 0) continue;
    if (float(rid) == uHoverRegion) hovered += w;
    vec4 rd = texelFetch(uRegionData, ivec2(rid % REGION_ROW, rid / REGION_ROW), 0);
    float total = rd.r + rd.b;
    if (total <= 0.003) continue;
    // Our red, deepening toward gochujang where regulars are many, and the competition's teal, mixed
    // in proportion to who sells more here; solid where most people buy kimchi, a wash where few do.
    // An even split is purple, as on an election map: red and teal mixed straight would be mud.
    vec3 ourColor = mix(vec3(0.93, 0.15, 0.16), vec3(0.47, 0.03, 0.07), clamp(rd.g / max(rd.r, 0.0001), 0.0, 1.0) * 0.9);
    float lead = rd.r / total;
    vec3 even = vec3(0.56, 0.3, 0.74);
    vec3 tone = lead < 0.5 ? mix(vec3(0.12, 0.68, 0.76), even, lead * 2.0) : mix(even, ourColor, lead * 2.0 - 1.0);
    float strength = 0.24 + 0.6 * smoothstep(0.0, 0.5, total);
    paint += w * vec4(tone * strength, strength);
    coloured += w;
    fresh += w * rd.a;
  }

  color = mix(color, vec3(1.0), 0.07 * blend4(hov, f) + 0.13 * blend4(sel, f));
  // Under a fill the ground keeps its light and shade but loses most of its colour, so green forest
  // does not drown the competition's teal; and it always shows a little through the fill.
  color = mix(color, vec3(lum * 1.05), 0.7 * coloured);
  color = color * (1.0 - paint.a) + paint.rgb * (0.8 + lum * 0.45);
  // A region the kimchi has just reached flashes once.
  color = mix(color, vec3(1.0, 0.92, 0.86), fresh * 0.5 * (0.75 + 0.25 * sin(uTime * 9.0)));
  // State lines stand out where the map is coloured; elsewhere they are faint, and fade out when the
  // whole world is in view. Far out they come from the baked line map. Up close, where one map pixel
  // spans several screen pixels and that line would be a blurred band, the line is drawn crisp along
  // the edge of this point's own region, against neighbouring regions of the same country only (coasts
  // and country borders have lines of their own).
  float edge = 1.0 - lineTex.a;
  if (near) {
    vec4 nearest = vec4(equal(ivec4((f.x < 0.5 ? 0 : 1) + (f.y < 0.5 ? 0 : 2)), ivec4(0, 1, 2, 3)));
    float own = dot(region, nearest);
    vec4 same = max(vec4(equal(region, vec4(own))), vec4(notEqual(country, vec4(dot(country, nearest)))));
    edge = own > 0.5 && min(min(same.x, same.y), min(same.z, same.w)) < 0.5 ? contourLine(same, f) : 0.0;
  }
  float faint = 0.16 * uRegionLines * (1.0 - smoothstep(1.2, 3.2, uPixel));
  color = mix(color, mix(vec3(0.97, 0.93, 0.82), vec3(0.99, 0.96, 0.9), coloured), edge * mix(faint, 0.45, coloured));
  color = mix(color, vec3(1.0), 0.1 * hovered);

  // Dark coast, pale borders.
  color = mix(color, vec3(0.03, 0.09, 0.13), lines.r * 0.34);
  if (id > 0.5) color = mix(color, vec3(0.97, 0.93, 0.82), lines.g * 0.26);

  // Outline for the selected country and the one under the pointer.
  if (uSelected > 0.5 || uHover > 0.5) {
    float selLine = 0.0;
    float hovLine = 0.0;
    if (near) {
      selLine = contourLine(sel, f);
      hovLine = contourLine(hov, f);
    } else {
      // Further out, a ring found by comparing the ids about a screen pixel away.
      vec2 px = vec2(1.4 * max(uPixel, 0.7)) / uMapSize;
      float a = idAt(uv + vec2(px.x, 0.0));
      float b = idAt(uv - vec2(px.x, 0.0));
      float c = idAt(uv + vec2(0.0, px.y));
      float e = idAt(uv - vec2(0.0, px.y));
      if (a != id || b != id || c != id || e != id) {
        if (uSelected > 0.5 && (id == uSelected || a == uSelected || b == uSelected || c == uSelected || e == uSelected)) selLine = 1.0;
        else if (uHover > 0.5 && (id == uHover || a == uHover || b == uHover || c == uHover || e == uHover)) hovLine = 1.0;
      }
    }
    color = mix(color, vec3(1.0), max(selLine, hovLine * 0.75));
  }

  finalColor = vec4(color, 1.0);
}
`;
