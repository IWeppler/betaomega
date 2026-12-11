import { activeFrequencySite } from "../public-data";

export async function GET(_request: Request, { params }: { params: Promise<{ site: string }> }) {
  if (!await activeFrequencySite(params)) return new Response("No encontrado", { status: 404 });
  return new Response("User-agent: *\nAllow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
