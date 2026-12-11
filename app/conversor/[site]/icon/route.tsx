import { ImageResponse } from "next/og";
import { askedIconSize } from "@/shared/lib/static-icons";
import { activeFrequencySite } from "../public-data";

export async function GET(request: Request, { params }: { params: Promise<{ site: string }> }) {
  if (!await activeFrequencySite(params)) return new Response("No encontrado", { status: 404 });
  const size = askedIconSize(new URL(request.url).searchParams.get("size"));
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%", alignItems: "center", justifyContent: "center", gap: size * 0.0625, background: "#245b44" }}>
      {[0.19, 0.32, 0.46, 0.32, 0.19].map((height, index) => (
        <span key={index} style={{ width: size * 0.047, height: size * height, background: "#ffffff", borderRadius: size * 0.024 }} />
      ))}
    </div>,
    { width: size, height: size, headers: { "Cache-Control": "public, max-age=86400, s-maxage=86400" } },
  );
}
