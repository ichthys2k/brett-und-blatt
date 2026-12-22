export function parseRange(header: string | null, size: number): { start: number; end: number } | false | null;
export function onRequest(context: { request: Request; env: { ASSETS: { fetch(request: Request): Promise<Response> } } }): Promise<Response>;
