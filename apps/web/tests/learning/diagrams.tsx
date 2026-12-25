// Renders every Sune diagram on the server for the unit suite.
import { renderToStaticMarkup } from "react-dom/server.edge";
import { prepareCase } from "../../features/learning/case.ts";
import { CubeDiagram } from "../../features/learning/cube-diagram.tsx";
import { suneCase } from "./fixtures.ts";

const playable = prepareCase(suneCase);

export const html = playable.boundaries.map((_, index) =>
  renderToStaticMarkup(
    <CubeDiagram playable={playable} index={index} arrow label="Start" />,
  ),
);
