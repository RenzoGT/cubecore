import type { Face } from "@repo/ui/motion/cube-model";
import { COLORS } from "@repo/ui/motion/pose";
import type { RecognitionDiagram as Diagram } from "./generated/catalog.ts";

// URFDLB facelet order. For OLL the adjacent rows are shown from above.
export function RecognitionDiagram({ diagram }: { diagram: Diagram }) {
  const lastLayer = diagram.kind === "LAST_LAYER";
  const square = 10;
  const pad = 2;
  const top = Array.from({ length: 9 }, (_, index) => [
    index,
    (index % 3) + 1,
    Math.floor(index / 3) + 1,
  ]);
  const strip = [
    ...[47, 46, 45].map((index, at) => [index, at + 1, 0]),
    ...[11, 10, 9].map((index, at) => [index, 4, at + 1]),
    ...[18, 19, 20].map((index, at) => [index, at + 1, 4]),
    ...[36, 37, 38].map((index, at) => [index, 0, at + 1]),
  ];
  const net = [
    [3, 0],
    [6, 3],
    [3, 3],
    [3, 6],
    [0, 3],
    [9, 3],
  ].flatMap(([left, top], face) =>
    Array.from({ length: 9 }, (_, at) => [
      face * 9 + at,
      left! + (at % 3),
      top! + Math.floor(at / 3),
    ]),
  );
  return (
    <svg
      className="learn-recognition"
      role="img"
      aria-label={diagram.alt}
      viewBox={lastLayer ? "0 0 50 50" : "0 0 120 90"}
    >
      {(lastLayer ? [...top, ...strip] : net).map(([index, x, y]) => {
        const color = diagram.facelets[index!] as Face;
        return (
          <rect
            key={index}
            x={x! * square + pad / 2}
            y={y! * square + pad / 2}
            width={square - pad}
            height={square - pad}
            rx="1.4"
            fill={
              lastLayer && color !== "U"
                ? "var(--learn-unoriented)"
                : COLORS[color]
            }
          />
        );
      })}
    </svg>
  );
}
