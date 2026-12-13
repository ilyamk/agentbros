export const lensVertex = `#version 300 es
out vec2 uv;
void main() {
  vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(v.x, 1.0 - v.y);
  gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const lensFragment = `#version 300 es
precision highp float;
precision highp int;
in vec2 uv;
out vec4 pixel;
uniform sampler2D plate;
uniform sampler2D subject;
uniform sampler2D room;
uniform int mode;
uniform float amount;
uniform bool hasDistance;
uniform float time;
uniform float phase;
uniform float frame;
uniform float seed;
uniform vec2 focus;
uniform vec2 light;
uniform vec2 size;
uniform vec3 accent;

const vec3 lum = vec3(.2126, .7152, .0722);
vec3 source(vec2 p) {
  return texture(plate, p).rgb;
}
vec3 backdrop(vec2 p) {
  return texture(room, p).rgb;
}
float alpha(vec2 p) {
  if (min(p.x, p.y) < .0 || max(p.x, p.y) > 1.) return 0.;
  return texture(subject, p).a;
}
float hash(vec2 p) {
  vec3 c = fract(vec3(p.xyx) * .1031);
  c += dot(c, c.yzx + 33.33);
  return fract((c.x + c.y) * c.z);
}
float noise(vec2 p) {
  vec2 f = fract(p), i = floor(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1.,0.)), f.x),
             mix(hash(i + vec2(0.,1.)), hash(i + 1.), f.x), f.y);
}
vec3 lin(vec3 c) {
  return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c));
}
vec3 srgb(vec3 c) {
  c = max(vec3(0.), c);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(vec3(.0031308), c));
}
vec3 addLight(vec3 base, vec3 e) {
  return srgb(lin(base) + e * (1. - lin(base)));
}
float vignette(vec2 p) {
  return smoothstep(.15, .78, length((p - .5) * vec2(.7, 1.)));
}
vec3 barrel(vec2 p) {
  vec2 v = p - focus;
  vec2 lens = v * vec2(.56, 1.);
  float r2 = dot(lens, lens);
  float scale = (1. - amount * (.06 + max(0., phase) * .18)) * (1. + amount * phase * .29 * r2);
  vec2 q = focus + v * scale;
  vec3 c = source(q);
  return c * (1. - .12 * amount * vignette(p));
}
vec3 prism(vec2 p) {
  vec2 axis = mix(focus, light, .72);
  vec2 v = p - axis;
  float r = length(v * vec2(.56, 1.));
  vec2 d = v * smoothstep(.05, .64, r) * .098 * amount;
  vec2 q = .5 + (p - .5) * (1. - .125 * amount);
  vec3 c0 = source(q + d), c1 = source(q), c2 = source(q - d * .82);
  return vec3(c0.r, c1.g, c2.b) * (1. - .09 * amount * vignette(p));
}
vec3 wrapLight(vec2 p) {
  const int rays = 12;
  float a = alpha(p), spill = 0.;
  vec3 lightRoom = vec3(0.);
  for (int i = 0; i < rays; i++) {
    float f = float(i) * 6.2831853 / float(rays);
    float radius = mod(float(i), 2.) < 1. ? 8. : 21.;
    vec2 q = p + vec2(cos(f), sin(f)) * radius / vec2(540., 960.);
    float outside = 1. - alpha(q);
    lightRoom += lin(source(q)) * outside;
    spill += outside;
  }
  float wrap = smoothstep(.02, .78, spill / float(rays)) * a;
  vec3 e = lightRoom / max(spill, .001);
  e *= mix(vec3(1.), lin(accent), .2);
  return addLight(source(p), amount * wrap * (.28 + .18 * pow(1. - p.y, 2.)) * e);
}
vec3 volumetric(vec2 p) {
  vec2 ray = light - p;
  vec3 scatter = vec3(0.);
  for (int i = 0; i < 24; i++) {
    float f = (float(i) + .5) / 24.;
    vec2 q = p + ray * f * .88;
    vec3 c = lin(source(q));
    scatter += c * smoothstep(.24, .87, dot(lum, c)) * (1. - f * .78);
  }
  float beam = .34 + .66 * noise(vec2(10. * atan(ray.x * .56, -ray.y + .0001) + seed, time));
  float reach = exp(-1.8 * length(ray * vec2(.56, 1.)));
  vec3 tint = mix(vec3(1., .78, .55), lin(accent), .11);
  return addLight(source(p), scatter / 24. * beam * reach * tint * amount * 1.88);
}
vec3 heat(vec2 p) {
  vec2 rising = p * vec2(11., 20.) + vec2(seed * .37, time * 5.);
  float eddy = noise(rising) * .7 + .3 * noise(rising * 2.34 + 16.);
  float column = smoothstep(.23, .74, p.y) *
    (1. - smoothstep(.11, .68, abs(p.x - .48 - sin(p.y * 3.2 + time * 5.) * .14)));
  vec2 d = vec2(eddy - .5, noise(rising.yx + 31.) - .5) * vec2(.132, .024) * column * amount;
  vec2 q = .5 + (p - .5) * (1. - .041 * amount) + d;
  return mix(source(q), source(q + d * .18), .35);
}
vec3 fog(vec2 p) {
  vec2 wind = p * vec2(4., 8.) + vec2(-time * 1.85, seed * .39);
  float strata = .62 * noise(wind) + .26 * noise(wind * 2.25) + .12 * noise(wind * 4.5);
  float distanceFactor = hasDistance ? texture(room,p).r : smoothstep(.12, .84, p.y);
  float opt = (.25 + strata * 1.09) * distanceFactor * (1. - alpha(p)) * amount;
  vec3 l = lin(source(p));
  vec3 air = mix(lin(vec3(.73, .8, .84)), lin(accent), .095);
  return srgb(mix(l, air, (1. - exp(-opt)) * .78));
}
vec3 erosion(vec2 p) {
  if (amount <= .0) return source(p);
  if (amount >= .999) return mix(source(p), backdrop(p), alpha(p));

  vec3 base = backdrop(p);
  float edge = amount * 1.32 - .15;
  const mat2 windAxes = mat2(.94868, .31623, -.31623, .94868);
  vec2 q = windAxes * (p * vec2(1., 1.77));
  float mask = alpha(p);
  float fray = noise(q * 56. + seed) * .13 + .075 * noise(q * 15. + 23.);
  float frontier = p.x + (1. - p.y) * .15 + fray - edge;
  base = mix(source(p), base, mask * (1. - smoothstep(-.024, .028, frontier)));

  vec2 grid = q * 69.;
  vec2 cell = floor(grid);
  float rand = hash(cell + seed);
  float age = clamp((edge - .60 - .15 * rand) * .65 + amount * .43, 0., 1.);
  vec2 origin = p - vec2(age * (.28 + .28 * rand), age * (.07 - rand * .31));
  float pick = hash(floor(origin * 90.) + seed * .25);
  float sampleFray = noise(origin * 26. + seed) * .15;
  float sampled = alpha(origin) * (1. - smoothstep(-.16, .06, origin.x + (1. - origin.y) * .15 + sampleFray - edge));
  vec2 grain = (fract(grid) - .5 + vec2(hash(cell + 71.) - .5, rand - .5) * .6);
  float radius = (.13 + pick * .22) * (1. - amount * .6);
  float speck = 1. - smoothstep(radius * .55, radius + .014, length(grain));
  float visibility = amount * (1. - smoothstep(.7, 1., amount)) * 2.4;
  return mix(base, source(origin), sampled * speck * min(visibility, .85));
}
vec3 material(vec2 p) {
  vec3 c = source(p);
  float luma = dot(c, lum);
  vec2 texel = 1. / size;
  float gx = dot(source(p + vec2(texel.x * 3., 0.)) - source(p - vec2(texel.x * 3., 0.)), lum);
  float gy = dot(source(p + vec2(0., texel.y * 3.)) - source(p - vec2(0., texel.y * 3.)), lum);
  float grating = (p.x * .83 + p.y * .46 + noise(p * 8.) * .10) - time * 1.13;
  float angle = 22. * grating + 2.75 * gx;
  vec3 coat = .56 + .44 * cos(angle + vec3(0., 2.094, 4.189));
  float offset = (grating - .025) * 4.4;
  float highlight = exp(-offset * offset);
  float diffraction = smoothstep(.19, .80, luma) * .65 + min(.35, length(vec2(gx, gy)));
  c = mix(c, c * (vec3(.64) + coat * .82), .64 * amount * highlight);
  return addLight(c, lin(coat) * .71 * amount * highlight * diffraction);
}
vec3 film(vec2 p) {
  vec3 c = lin(source(p));
  vec2 px = 1. / vec2(540., 960.);
  float halo = 0.;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 6.2831853 / 12.;
    vec3 n = lin(source(p + vec2(cos(a), sin(a)) * (3. + mod(float(i), 3.) * 2.) * px));
    halo += smoothstep(.43, .95, dot(n, lum));
  }
  halo = max(0., halo / 12. - smoothstep(.34, .91, dot(c, lum)) * .68);
  c += vec3(.33, .085, .018) * halo * amount;
  c = pow(c, vec3(1.08, 1.02, .98)) * vec3(1.066, .997, .92);
  vec3 graded = c * (1. + c * .43) / (1. + c * .58) + .006;
  float l = dot(lum, c);
  vec2 cell = floor(p * size * .85);
  float gr = hash(cell + vec2(17. * frame, seed + frame * 113.)) - .5;
  float fine = hash(floor(p * size * 1.7) + vec2(13. + frame, seed * .36)) - .5;
  vec3 outc = srgb(graded) + (gr * .060 + fine * .024) * (1. - .72 * sqrt(l));
  return mix(source(p), outc * (1. - .11 * vignette(p)), amount);
}
void main() {
  vec3 c;
  switch(mode) {
    case 0: c = barrel(uv); break;
    case 1: c = prism(uv); break;
    case 2: c = wrapLight(uv); break;
    case 3: c = volumetric(uv); break;
    case 4: c = heat(uv); break;
    case 5: c = fog(uv); break;
    case 7: c = erosion(uv); break;
    case 8: c = material(uv); break;
    case 9: c = film(uv); break;
    default: c = source(uv);
  }
  pixel = vec4(clamp(c, 0., 1.), 1.);
}
`;
