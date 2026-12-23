import { proxyMedia } from "../../../features/social/integration/api-proxy.ts";

export const dynamic = "force-dynamic";
export const PUT = (request: Request) => proxyMedia("upload", request);
