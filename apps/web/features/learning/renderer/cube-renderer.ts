// Rounded 3×3 on plain WebGL 2. Two instanced draw calls per frame: 26
// pieces and 54 stickers. Loaded on demand by the lesson stage only.
import { FACES } from "@repo/ui/motion/cube-model";
import type { Face, Vec } from "@repo/ui/motion/cube-model";
import { BODY, COLORS } from "@repo/ui/motion/pose";
import type { Pose } from "@repo/ui/motion/pose";
import { transform, viewMatrix } from "../camera.ts";
import type { View } from "../camera.ts";
import { roundedBox } from "./geometry.ts";
import type { Mesh } from "./geometry.ts";
import { fragmentShader, vertexShader } from "./shaders.ts";

const rgb = (hex: string) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

type Sticker = { piece: number; face: Face };

/** Solved-order pieces, matching the shared cube model. */
function layout() {
  const homes: Vec[] = [];
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) if (x || y || z) homes.push([x, y, z]);
  const stickers: Sticker[] = homes.flatMap((home, piece) =>
    (Object.keys(FACES) as Face[])
      .filter((face) => {
        const [x, y, z] = FACES[face];
        return home[0] * x + home[1] * y + home[2] * z === 1;
      })
      .map((face) => ({ piece, face })),
  );
  return { homes, stickers };
}

export type CubeRenderer = ReturnType<typeof createCubeRenderer>;

export function createCubeRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgl2", {
    alpha: true,
    antialias: true,
    depth: true,
    powerPreference: "low-power",
  });
  if (!context) throw new Error("WebGL 2 is unavailable");
  const gl = context;
  const { homes, stickers } = layout();
  const matrices = new Float32Array(26 * 16);
  let lastPoses: readonly Pose[] = [];
  let resources: ReturnType<typeof build> | null = null;
  let disposed = false;

  function compile(type: number, source: string) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  function mesh({ vertices, indices }: Mesh, instances: number[]) {
    const array = gl.createVertexArray();
    const buffers = [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()];
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]!);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    for (const [location, offset] of [
      [0, 0],
      [1, 12],
    ] as const) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 24, offset);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[1]!);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(instances), gl.STATIC_DRAW);
    for (const [location, size, offset] of [
      [2, 1, 0],
      [3, 3, 4],
      [4, 3, 16],
    ] as const) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 28, offset);
      gl.vertexAttribDivisor(location, 1);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[2]!);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return {
      array,
      buffers,
      count: indices.length,
      instances: instances.length / 7,
    };
  }

  function build() {
    const program = gl.createProgram()!;
    const shaders = [
      compile(gl.VERTEX_SHADER, vertexShader),
      compile(gl.FRAGMENT_SHADER, fragmentShader),
    ];
    for (const shader of shaders) gl.attachShader(program, shader);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error("The cube shader did not compile");
    for (const shader of shaders) gl.deleteShader(shader);
    const body = rgb(BODY);
    return {
      program,
      view: gl.getUniformLocation(program, "view"),
      pieces: gl.getUniformLocation(program, "pieces"),
      sticker: gl.getUniformLocation(program, "sticker"),
      body: mesh(
        roundedBox([0.985, 0.985, 0.985], 0.125, 3),
        homes.flatMap((_, piece) => [piece, 0, 0, 1, ...body]),
      ),
      caps: mesh(
        roundedBox([0.872, 0.872, 0.5], 0.148, 4, 0.1, true),
        stickers.flatMap(({ piece, face }) => [
          piece,
          ...FACES[face],
          ...rgb(COLORS[face]),
        ]),
      ),
    };
  }

  try {
    resources = build();
  } catch (error) {
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    throw error;
  }

  return {
    /** Rebuilds GPU resources after the browser restored the context. */
    restore() {
      if (!disposed) resources = build();
    },
    /** Sets the drawing buffer. Returns false when nothing changed. */
    resize(width: number, height: number) {
      if (canvas.width === width && canvas.height === height) return false;
      canvas.width = width;
      canvas.height = height;
      return true;
    },
    draw(poses: readonly Pose[], view: View) {
      if (disposed || !resources || gl.isContextLost()) return;
      lastPoses = poses;
      poses.forEach(({ r, t }, index) => {
        // Column-major for the GPU.
        matrices.set(
          [
            [r[0]!, r[3]!, r[6]!, 0],
            [r[1]!, r[4]!, r[7]!, 0],
            [r[2]!, r[5]!, r[8]!, 0],
            [...t, 1],
          ].flat(),
          index * 16,
        );
      });
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.useProgram(resources.program);
      gl.uniformMatrix3fv(resources.view, true, viewMatrix(view));
      gl.uniformMatrix4fv(resources.pieces, false, matrices);
      for (const part of [resources.body, resources.caps]) {
        gl.uniform1i(resources.sticker, part === resources.caps ? 1 : 0);
        gl.bindVertexArray(part.array);
        gl.drawElementsInstanced(
          gl.TRIANGLES,
          part.count,
          gl.UNSIGNED_SHORT,
          0,
          part.instances,
        );
      }
      gl.bindVertexArray(null);
    },
    /**
     * Color, center and outward normal of each drawn sticker, read back from
     * the submitted transforms instead of the lesson state. For tests.
     */
    inspect() {
      return stickers.map(({ piece, face }) => {
        const { r, t } = lastPoses[piece]!;
        const normal = transform(r, FACES[face]);
        return {
          face,
          normal,
          center: t.map((value, i) => value + normal[i]! * 0.505) as [
            number,
            number,
            number,
          ],
        };
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (resources) {
        for (const part of [resources.body, resources.caps]) {
          gl.deleteVertexArray(part.array);
          for (const buffer of part.buffers) gl.deleteBuffer(buffer);
        }
        gl.deleteProgram(resources.program);
        resources = null;
      }
      // Browsers cap live contexts, so give this one back right away.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
