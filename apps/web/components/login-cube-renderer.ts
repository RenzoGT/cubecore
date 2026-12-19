type Coordinate = [number, number, number];

const sides: { axis: Coordinate; turn: string; color: string }[] = [
  { axis: [0, 0, 1], turn: "rotateY(0deg)", color: "#ff651f" },
  { axis: [0, 0, -1], turn: "rotateY(180deg)", color: "#de2547" },
  { axis: [1, 0, 0], turn: "rotateY(90deg)", color: "#1e9ddd" },
  { axis: [-1, 0, 0], turn: "rotateY(-90deg)", color: "#20b977" },
  { axis: [0, -1, 0], turn: "rotateX(90deg)", color: "#ffca2b" },
  { axis: [0, 1, 0], turn: "rotateX(-90deg)", color: "#edf4fa" },
];

const up: Coordinate = [0, -1, 0];
const right: Coordinate = [1, 0, 0];

// Sune followed by its inverse, starting and ending in the same physical pose.
const sequence = [
  [right, 1],
  [up, 1],
  [right, -1],
  [up, 1],
  [right, 1],
  [up, 2],
  [right, -1],
  [right, 1],
  [up, -2],
  [right, -1],
  [up, -1],
  [right, 1],
  [up, -1],
  [right, -1],
] as const;
const pitch = 25;
const turnDuration = 1000 / 3;

export function mountLoginCube(host: HTMLElement, onFailure: () => void) {
  if (
    !CSS.supports("transform-style", "preserve-3d") ||
    typeof DOMMatrix !== "function"
  )
    throw new Error("CUBE_RENDERER");

  const rig = document.createElement("div");
  rig.className = "login-cube-rig";
  const pieces: { piece: HTMLDivElement; pose: DOMMatrix }[] = [];
  for (const x of [-1, 0, 1])
    for (const y of [-1, 0, 1])
      for (const z of [-1, 0, 1]) {
        if (!x && !y && !z) continue;
        const piece = document.createElement("div");
        piece.className = "login-cube-piece";
        for (const { axis, turn, color } of sides) {
          const face = document.createElement("div");
          face.className = "login-cube-face";
          face.style.transform = turn + " translateZ(11.5px)";
          if (x * axis[0] + y * axis[1] + z * axis[2] === 1)
            face.style.setProperty("--sticker", color);
          piece.append(face);
        }
        rig.append(piece);
        pieces.push({
          piece,
          pose: new DOMMatrix().translate(x * pitch, y * pitch, z * pitch),
        });
      }
  host.replaceChildren(rig);

  let frame = 0;
  let started: number | undefined;
  let elapsed = 0;
  let step = 0;
  let turnTime = 0;

  function draw(at: number, completed: boolean) {
    const [axis, turns] = sequence[step]!;
    const progress = Math.min(1, at / turnDuration);
    const eased = progress * progress * (3 - 2 * progress);
    for (const item of pieces) {
      const { piece, pose } = item;
      const inLayer =
        axis[0] * pose.m41 + axis[1] * pose.m42 + axis[2] * pose.m43 >
        pitch / 2;
      const next = inLayer
        ? new DOMMatrix()
            .rotateAxisAngle(...axis, 90 * turns * eased)
            .multiply(pose)
        : pose;
      piece.style.transform = next.toString();
      if (completed && inLayer) item.pose = next;
    }
    rig.style.transform = "rotateY(" + (-31 + elapsed * 0.016) + "deg)";
  }

  function tick(now: number) {
    try {
      const delta = started === undefined ? 0 : Math.min(now - started, 40);
      started = now;
      elapsed += delta;
      turnTime += delta;
      if (turnTime >= turnDuration) {
        draw(turnDuration, true);
        turnTime -= turnDuration;
        step = (step + 1) % sequence.length;
      }
      draw(turnTime, false);
      frame = requestAnimationFrame(tick);
    } catch {
      frame = 0;
      onFailure();
    }
  }

  draw(0, false);
  return {
    play() {
      if (!frame) frame = requestAnimationFrame(tick);
    },
    pause() {
      cancelAnimationFrame(frame);
      frame = 0;
      started = undefined;
    },
    dispose() {
      cancelAnimationFrame(frame);
      rig.remove();
    },
  };
}
