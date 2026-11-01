// The whole world is one quad. The baked daylight Earth is the ground, and a small per-country data
// texture decides how far customers (red), regulars (deep red) and the rival (teal) have spread across each country.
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
precision highp sampler2D;
in vec2 vUV;
out vec4 finalColor;

uniform sampler2D uEarth;
uniform sampler2D uLines;
uniform sampler2D uIds;
uniform sampler2D uData;

uniform float uTime;
uniform float uPixel;     // map pixels per screen pixel
uniform float uHover;
uniform float uSelected;
uniform vec2 uMapSize;

const float DOT = 9.0;    // map pixels per customer dot

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

vec2 hash2(vec2 p) {
  return vec2(hash(p), hash(p + 17.31));
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

float idAt(vec2 uv) {
  return floor(texture(uIds, uv).r * 255.0 + 0.5);
}

void main() {
  vec2 uv = vUV;
  vec3 color = texture(uEarth, uv).rgb;
  vec3 lines = texture(uLines, uv).rgb;
  float id = idAt(uv);
  bool playable = id > 0.5 && id < 254.5;
  float lum = dot(color, vec3(0.3, 0.55, 0.15));

  if (playable) {
    vec4 d0 = texelFetch(uData, ivec2(int(id), 0), 0);
    vec4 d1 = texelFetch(uData, ivec2(int(id), 1), 0);

    if (id == uHover) color = mix(color, vec3(1.0), 0.07);
    if (id == uSelected) color = mix(color, vec3(1.0), 0.13);

    float customers = d0.x;
    float loyal = d0.y;
    float switched = d1.w;
    if (customers > 0.0005) {
      float aspect = uMapSize.x / uMapSize.y;
      vec2 scaled = uv * vec2(aspect, 1.0);
      float dist = length((uv - d1.xy) * vec2(aspect, 1.0));
      float reach = clamp(dist / max(d1.z, 0.0005), 0.0, 1.0);
      float people = lines.b;

      // Who catches it first: close to the source, where people live, plus some luck.
      float base = reach * 0.42 + (1.0 - people) * 0.3 + noise(scaled * 42.0) * 0.28;

      vec2 grid = uMapSize / DOT;
      vec2 g = uv * grid;
      vec2 corner = floor(g - 0.5);
      float aa = clamp(uPixel / DOT, 0.03, 0.8);
      float redCover = 0.0;
      float loyalCover = 0.0;
      float rivalCover = 0.0;
      float fresh = 0.0;
      float grain = 0.0;

      // Scattered round dots rather than a grid: each pixel checks the four nearest cells.
      for (int yi = 0; yi < 2; yi++) {
        for (int xi = 0; xi < 2; xi++) {
          vec2 cell = corner + vec2(float(xi), float(yi));
          float h = hash(cell);
          vec2 jitter = hash2(cell) - 0.5;
          vec2 center = cell + 0.5 + jitter * 0.55;
          float d = length(g - center);
          float order = clamp(base * 0.6 + h * 0.4, 0.0, 0.999);
          float depth = clamp((customers - order) / 0.26, 0.0, 1.0);
          if (customers > order) {
            float radius = mix(0.36, 1.25, depth) * (0.82 + 0.36 * fract(h * 13.7));
            float cover = 1.0 - smoothstep(radius - aa, radius + aa, d);
            if (cover > redCover) {
              redCover = cover;
              fresh = 1.0 - depth;
              grain = h;
            }
          }
          float order2 = clamp(base * 0.5 + fract(h * 5.77) * 0.5, 0.0, 0.999);
          if (loyal > order2) {
            float depth2 = clamp((loyal - order2) / 0.24, 0.0, 1.0);
            float radius = mix(0.4, 1.3, depth2);
            loyalCover = max(loyalCover, 1.0 - smoothstep(radius - aa, radius + aa, d));
          }
          float order3 = clamp(base * 0.5 + fract(h * 9.13) * 0.5, 0.0, 0.999);
          if (switched > order3) {
            float depth3 = clamp((switched - order3) / 0.24, 0.0, 1.0);
            float radius = mix(0.4, 1.2, depth3);
            rivalCover = max(rivalCover, 1.0 - smoothstep(radius - aa, radius + aa, d));
          }
        }
      }

      // Vivid red that keeps a little of the terrain under it.
      // Cells differ in shade, so a fully red country still looks like it is made of people.
      vec3 red = mix(vec3(0.96, 0.1, 0.12), vec3(0.68, 0.01, 0.04), smoothstep(0.1, 0.9, grain));
      red *= 0.76 + lum * 0.56;
      red = mix(red, vec3(1.0, 0.42, 0.38), fresh * 0.55);
      color = mix(color, red, redCover * 0.97);

      // A new market glows where it began.
      float blobSize = 0.011 + 0.03 * sqrt(customers);
      float blob = exp(-pow(dist / blobSize, 2.0)) * (1.0 - smoothstep(0.35, 0.8, customers));
      float beat = 0.9 + 0.1 * sin(uTime * 2.4);
      color = mix(color, vec3(1.0, 0.05, 0.06), blob * 0.92 * beat);

      // Regulars turn the land the colour of deep gochujang.
      // Mottled, with the ground still showing through in places.
      float mottle = noise(scaled * 150.0) * 0.6 + noise(scaled * 420.0) * 0.4;
      vec3 deep = mix(vec3(0.15, 0.012, 0.02), vec3(0.36, 0.04, 0.045), mottle);
      deep *= 0.6 + lum * 1.0;
      color = mix(color, deep, loyalCover * mix(0.8, 0.97, mottle));

      color = mix(color, vec3(0.2, 0.82, 0.86), rivalCover * (1.0 - loyalCover) * 0.95);
    }
  }

  // Dark coast, pale borders.
  color = mix(color, vec3(0.03, 0.09, 0.13), lines.r * 0.34);
  if (id > 0.5) color = mix(color, vec3(0.97, 0.93, 0.82), lines.g * 0.26);

  // Outline for the selected country, found by looking at neighbouring ids.
  if (uSelected > 0.5 || uHover > 0.5) {
    vec2 px = vec2(1.4 * max(uPixel, 0.7)) / uMapSize;
    float a = idAt(uv + vec2(px.x, 0.0));
    float b = idAt(uv - vec2(px.x, 0.0));
    float c = idAt(uv + vec2(0.0, px.y));
    float e = idAt(uv - vec2(0.0, px.y));
    if (a != id || b != id || c != id || e != id) {
      if (uSelected > 0.5 && (id == uSelected || a == uSelected || b == uSelected || c == uSelected || e == uSelected)) color = vec3(1.0);
      else if (uHover > 0.5 && (id == uHover || a == uHover || b == uHover || c == uHover || e == uHover)) color = mix(color, vec3(1.0), 0.75);
    }
  }

  finalColor = vec4(color, 1.0);
}
`;
