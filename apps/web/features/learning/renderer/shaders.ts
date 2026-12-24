// Analytic studio lighting from the approved rounded cube study
// (docs/design/cube-3d/player.src.js). It needs no texture or environment
// map. Colors are display-referred sRGB and all vectors use view space.
import { DISTANCE, HALF_FRAME } from "../camera.ts";

const NEAR = DISTANCE - 4;
const FAR = DISTANCE + 4;
const float = (value: number) => value.toFixed(6);

export const vertexShader = `#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float piece;
layout(location=3) in vec3 facing;
layout(location=4) in vec3 tint;
uniform mat3 view;
uniform mat4 pieces[26];
uniform bool sticker;
out vec3 vPoint;
out vec3 vNormal;
flat out vec3 vTint;
void main() {
  vec3 p = position;
  vec3 n = normal;
  if (sticker) {
    // Turn the cap from +z to its side and dome it slightly.
    n += vec3(position.xy * 0.105, 0.0);
    vec3 up = abs(facing.y) > 0.5 ? vec3(0.0, 0.0, -facing.y) : vec3(0.0, 1.0, 0.0);
    mat3 side = mat3(cross(up, facing), up, facing);
    p = side * p + facing * 0.48;
    n = side * n;
  }
  mat4 pose = pieces[int(piece)];
  vPoint = view * (pose * vec4(p, 1.0)).xyz;
  vNormal = view * (mat3(pose) * n);
  vTint = tint;
  float depth = ${float(DISTANCE)} - vPoint.z;
  gl_Position = vec4(
    vPoint.xy * ${float(DISTANCE / HALF_FRAME)},
    ${float((FAR + NEAR) / (FAR - NEAR))} * depth - ${float((2 * FAR * NEAR) / (FAR - NEAR))},
    depth
  );
}`;

export const fragmentShader = `#version 300 es
precision highp float;
uniform bool sticker;
in vec3 vPoint;
in vec3 vNormal;
flat in vec3 vTint;
out vec4 color;
float lamp(vec3 r, vec3 direction, vec3 spread) {
  vec3 d = (r - normalize(direction)) / spread;
  return exp(-dot(d, d));
}
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vec3(0.0, 0.0, ${float(DISTANCE)}) - vPoint);
  vec3 r = reflect(-v, n);
  float key = max(dot(n, normalize(vec3(-0.65, 1.0, 0.6))), 0.0);
  float fill = max(dot(n, normalize(vec3(0.9, 0.2, 0.6))), 0.0);
  float rim = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  float a = lamp(r, vec3(-0.65, 0.75, 0.25), vec3(0.33, 0.50, 0.54));
  float b = lamp(r, vec3(0.8, 0.54, -0.23), vec3(0.36, 0.27, 0.46));
  float c = lamp(r, vec3(0.0, 0.9, -0.7), vec3(0.95, 0.34, 0.29));
  float strip = lamp(r, vec3(-1.0, 0.3, -0.55), vec3(0.14, 0.85, 0.22));
  float lower = lamp(r, vec3(0.55, -0.75, 0.12), vec3(0.45, 0.2, 0.68));
  float reflection = 0.21 * a + 0.37 * b + 0.42 * c + 0.61 * strip + 0.13 * lower;
  float depth = clamp(vPoint.z * 0.17 + 0.50, 0.0, 1.0);
  float height = clamp(vPoint.y * 0.18 + 0.50, 0.0, 1.0);
  vec3 cool = vec3(0.82, 0.91, 1.0);
  if (sticker) {
    float light = 0.70 + 0.21 * key + 0.13 * fill + 0.1 * height
      + 0.085 * depth - 0.096 * max(n.y, 0.0);
    float sheen = lamp(r, vec3(-0.83, -0.34, -0.14), vec3(0.34, 0.24, 0.36));
    color.rgb = vTint * light + vec3(0.024 * height * height + 0.008 * depth)
      + cool * (reflection * 0.17 + 0.12 * rim + 0.084 * sheen);
  } else {
    color.rgb = vTint * (0.56 + 0.62 * key + 0.42 * fill + 0.23 * height)
      + cool * (0.023 * height + 0.045 * depth + 0.076 * rim + reflection * 0.69);
  }
  color.a = 1.0;
}`;
