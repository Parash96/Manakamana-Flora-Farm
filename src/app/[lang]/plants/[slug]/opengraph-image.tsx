import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getStore } from "@/data/store";
import { isLang } from "@/i18n/paths";

export const alt = "Manakamana Flora Farm";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const PUBLIC = path.join(process.cwd(), "public");

/** First product photo as a JPEG data URI (satori can't read WebP). Null when it can't be loaded. */
async function photoDataUri(url: string | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    let input: Buffer;
    if (/^https?:\/\//.test(url)) {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      input = Buffer.from(await res.arrayBuffer());
    } else {
      const rel = path.normalize(url).replace(/^([/\\])+/, "");
      const file = path.join(PUBLIC, rel);
      if (!file.startsWith(PUBLIC + path.sep)) return null;
      input = await readFile(file);
    }
    const jpg = await sharp(input).resize(600, 630, { fit: "cover" }).jpeg({ quality: 82 }).toBuffer();
    return `data:image/jpeg;base64,${jpg.toString("base64")}`;
  } catch {
    return null;
  }
}

const font = (name: string) => readFile(path.join(process.cwd(), "src/assets/fonts", name));

/** Per-plant social card: photo on the left, name and local name on the brand's dark green. */
export default async function Image({ params }: { params: Promise<{ lang: string; slug: string }> }) {
  const { lang, slug } = await params;
  const product = isLang(lang) ? await getStore().getProduct(slug) : null;
  const [photo, fraunces, mukta] = await Promise.all([
    photoDataUri(product?.images[0]?.url),
    font("fraunces-latin.ttf"),
    font("mukta-devanagari-600.ttf"),
  ]);
  const name = product?.name ?? "Manakamana Flora Farm";
  const local = product?.localName ?? "";

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#0F1A14", color: "#F4F1E8" }}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} width={600} height={630} alt="" style={{ width: 600, height: 630, objectFit: "cover" }} />
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, padding: "56px 56px 48px 56px" }}>
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 3, color: "#7BC67B", textTransform: "uppercase" }}>Manakamana Flora Farm</div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: name.length > 18 ? 60 : 76, lineHeight: 1.05, fontFamily: "Fraunces" }}>{name}</div>
            {local ? <div style={{ display: "flex", marginTop: 20, fontSize: 52, color: "#F4F1E8", fontFamily: "Mukta" }}>{local}</div> : null}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: "#C9734A" }}>Hattigauda, Kathmandu</div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Fraunces", data: fraunces, weight: 600, style: "normal" },
        { name: "Mukta", data: mukta, weight: 600, style: "normal" },
      ],
    },
  );
}
