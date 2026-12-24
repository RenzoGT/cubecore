// Rounded box as an indexed triangle mesh. Each of the six sides is a grid
// whose outer rows bend along the edges and corners, so the bevel is real
// geometry with smooth normals.

export type Mesh = {
  /** Position and unit normal, six floats per vertex. */
  vertices: Float32Array;
  indices: Uint16Array;
};

export type Size = readonly [number, number, number];

export function roundedBox(
  size: Size,
  radius: number,
  segments: number,
  /** Applied after rounding. A thin sticker keeps its wide corner radius. */
  flatten = 1,
  /** Leaves out the -z side, for shapes that sit on another surface. */
  open = false,
): Mesh {
  // Grid lines: a bend at the low edge, a flat middle, a bend at the high edge.
  const lines: { side: -1 | 1; slope: number }[] = [];
  for (let i = segments; i >= 0; i--)
    lines.push({ side: -1, slope: -Math.tan((Math.PI / 4) * (i / segments)) });
  for (let i = 0; i <= segments; i++)
    lines.push({ side: 1, slope: Math.tan((Math.PI / 4) * (i / segments)) });

  const vertices: number[] = [];
  const indices: number[] = [];
  const inner = size.map((length) => length / 2 - radius);
  for (let axis = 0; axis < 3; axis++)
    for (const sign of [-1, 1]) {
      if (open && axis === 2 && sign === -1) continue;
      const first = vertices.length / 6;
      const u = (axis + 1) % 3;
      const v = (axis + 2) % 3;
      for (const row of lines)
        for (const column of lines) {
          const normal = [0, 0, 0];
          normal[axis] = sign;
          normal[u] = column.slope;
          normal[v] = row.slope;
          const length = Math.hypot(...normal);
          const point = normal.map((n) => (n / length) * radius);
          point[axis]! += sign * inner[axis]!;
          point[u]! += column.side * inner[u]!;
          point[v]! += row.side * inner[v]!;
          point[2]! *= flatten;
          normal[2]! /= flatten;
          const scaled = Math.hypot(...normal);
          // Sides that meet must share exact positions, or pinholes appear.
          vertices.push(
            ...point.map((value) => Math.round(value * 1e5) / 1e5),
            ...normal.map((n) => n / scaled),
          );
        }
      const width = lines.length;
      for (let r = 0; r < width - 1; r++)
        for (let c = 0; c < width - 1; c++) {
          const a = first + r * width + c;
          const quad = [a, a + 1, a + width + 1, a, a + width + 1, a + width];
          // Counter-clockwise seen from outside on both sides of the axis.
          indices.push(...(sign === 1 ? quad : quad.reverse()));
        }
    }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint16Array(indices),
  };
}
