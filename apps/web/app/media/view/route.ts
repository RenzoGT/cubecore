import { proxyMedia } from "../../../features/social/integration/api-proxy.ts";

export const dynamic = "force-dynamic";
export const GET = (request: Request) => proxyMedia("view", request);
export const HEAD = GET;
