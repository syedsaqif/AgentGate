import { fbmSimplex2d, simplex2d } from "@vgpu/wgsl-std/noise/simplex";
import { hash2 } from "@vgpu/wgsl-std/hash";

struct Params {
  resolution: vec2f,
  mouse: vec2f,
  time: f32,
  scroll: f32,
  intensity: f32,
  _pad: f32,
}

@group(0) @binding(0) var<uniform> params: Params;

fn palette(t: f32, caustic: f32) -> vec3f {
  let ink = vec3f(0.012, 0.016, 0.027);
  let slate = vec3f(0.055, 0.078, 0.135);
  let silver = vec3f(0.28, 0.34, 0.48);
  let lime = vec3f(0.722, 0.949, 0.227);

  var col = mix(ink, slate, smoothstep(0.08, 0.62, t));
  col = mix(col, silver, smoothstep(0.55, 0.92, t) * 0.42);
  col = col + lime * (smoothstep(0.68, 1.0, t) * 0.16 + caustic * 0.14);
  return col;
}

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let safeRes = max(params.resolution, vec2f(1.0, 1.0));
  let aspect = safeRes.x / safeRes.y;
  let t = params.time * 0.14;

  // Aspect-corrected coordinates with gentle scroll drift
  var p = (uv - vec2f(0.5)) * vec2f(aspect, 1.0);
  p.y = p.y + params.scroll * 0.22;

  // Pointer coordinates in same space for subtle gravitational caustic
  let m = (params.mouse - vec2f(0.5)) * vec2f(aspect, 1.0);
  let dVec = p - m;
  let dist = length(dVec);
  let pointerInfluence = exp(-dist * 3.1) * params.intensity;

  // Domain-warped FBM flow field
  let warpA = vec2f(
    fbmSimplex2d(p * 1.45 + vec2f(t * 0.65, -t * 0.4), 3, 2.05, 0.5),
    fbmSimplex2d(p * 1.45 + vec2f(-t * 0.45, t * 0.55) + vec2f(4.2, 1.7), 3, 2.05, 0.5)
  );

  let warped = p * 1.2 + warpA * (0.48 + pointerInfluence * 0.22) - dVec * (pointerInfluence * 0.18);
  let field = fbmSimplex2d(warped + vec2f(t * 0.3, t * 0.2), 4, 2.0, 0.52) * 0.5 + 0.5;
  let ridge = 1.0 - abs(simplex2d(warped * 1.8 - vec2f(t * 0.35)));
  let energy = clamp(field * 0.72 + pow(clamp(ridge, 0.0, 1.0), 3.0) * 0.42, 0.0, 1.0);

  // Top-horizon ambient bloom + pointer caustic
  let horizon = exp(-length((uv - vec2f(0.52, 0.14)) * vec2f(1.0, 1.8)) * 2.2);
  let caustic = exp(-dist * 4.2) * (0.35 + 0.65 * energy) * params.intensity;

  var color = palette(energy * (0.65 + horizon * 0.45), caustic);

  // Subtle architectural micro-grid illuminated by energy & pointer
  let gridScale = 14.0;
  let gp = abs(fract(p * gridScale - vec2f(0.5)) - vec2f(0.5)) / fwidth(p * gridScale);
  let lineDist = min(gp.x, gp.y);
  let gridMask = 1.0 - min(lineDist, 1.0);
  let gridAlpha = gridMask * (0.012 + pointerInfluence * 0.055 + horizon * 0.018);
  color = color + mix(vec3f(0.42, 0.48, 0.62), vec3f(0.722, 0.949, 0.227), pointerInfluence) * gridAlpha;

  // Vignette framing
  let vig = 1.0 - smoothstep(0.45, 1.35, length((uv - vec2f(0.5)) * vec2f(aspect * 0.78, 1.0)));
  color = mix(vec3f(0.012, 0.016, 0.027), color, clamp(vig * 0.85 + 0.15, 0.0, 1.0));

  // Sub-LSB dithering to eliminate dark-mode banding
  let grain = (hash2(uv * safeRes + vec2f(params.time * 13.7, params.time * 7.3)).x - 0.5) * (1.5 / 255.0);
  color = clamp(color + vec3f(grain), vec3f(0.0), vec3f(1.0));

  return vec4f(color, 1.0);
}
