import { replyTo } from "./parse.ts";
import type { ParseJob } from "./parse.ts";

addEventListener("message", ({ data }: MessageEvent<ParseJob>) => {
  void replyTo(data).then((reply) => postMessage(reply));
});
