// Pre-renders the app icons and the social cards into public/icons/ (see shared/lib/static-icons.ts).
// Run after changing a source image: npm run icons. The output is committed, so builds and functions never resize at runtime.
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { iconSizes, iconSources, iqusionOgImage, katawmgilOgImage, nekurelOgImage, staticIcon, yakuchilOgImage } from "../shared/lib/static-icons.ts";

const root = join(import.meta.dirname, "..", "public");
const NEKUREL_GREEN = "#102b20";
const png = (image) => image.png({ compressionLevel: 9 });
const jpeg = (image) => image.jpeg({ quality: 86, mozjpeg: true });

/** The Ñekurel logo (5:4) centred on the brand green; `maskable` keeps it inside the central 80% and drops the rounded corners. */
async function nekurelIcon(size, maskable) {
  const width = Math.round(size * (maskable ? 0.8 : 1));
  const logo = await sharp(join(root, "nekurel-logo.png")).resize(width, Math.round(width * 0.8), { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  const radius = maskable ? 0 : Math.round(size * 0.22);
  const background = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${radius}" fill="${NEKUREL_GREEN}"/></svg>`);
  return png(sharp(background).composite([{ input: logo, gravity: "center" }]));
}

async function nekurelOg() {
  const logo = await sharp(join(root, "nekurel-logo.png")).resize(788, 630, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
  return jpeg(sharp({ create: { width: 1200, height: 630, channels: 3, background: NEKUREL_GREEN } }).composite([{ input: logo, gravity: "center" }]));
}

// Yakuchil's and Katawmgil's logos are posters: an emblem on top, the name below. The icons cut the emblem out; `maskable` takes more of
// the ground around it, so Android's shapes never clip it.
const posters = {
  // 900 × 1600: the emblem in its glowing halo.
  yakuchil: { file: join(root, "yakuchil-logo.jpeg"), any: { left: 150, top: 100, width: 600, height: 600 }, maskable: { left: 100, top: 60, width: 700, height: 700 } },
  // 1086 × 1448: the face behind the golden mask.
  katawmgil: { file: join(root, "zakiel-logo.jpeg"), any: { left: 330, top: 120, width: 660, height: 660 }, maskable: { left: 250, top: 60, width: 800, height: 800 } },
  // 1024 × 1536: the halo, the «I» and the name. Only the halo would cut the «I», so the icon is the whole logo (a square from the middle),
  // still clear at 32 px. The name reaches the sides, so `maskable` shrinks it to 80% on a blurred copy of the poster (`padded`).
  iqusion: { file: join(root, "iqusion-logo.jpeg"), any: { left: 0, top: 256, width: 1024, height: 1024 }, maskable: { left: 0, top: 256, width: 1024, height: 1024 }, padded: true },
};

async function posterIcon(poster, size, maskable) {
  if (maskable && poster.padded) {
    const ground = await sharp(poster.file).resize(size, size, { fit: "cover" }).blur(Math.max(1, size / 24)).toBuffer();
    const inner = Math.round(size * 0.8);
    const front = await sharp(poster.file).extract(poster.maskable).resize(inner, inner).toBuffer();
    return png(sharp(ground).composite([{ input: front, gravity: "center" }]));
  }
  const emblem = sharp(poster.file).extract(maskable ? poster.maskable : poster.any).resize(size, size);
  if (maskable) return png(emblem);
  const corners = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${Math.round(size * 0.22)}"/></svg>`);
  return png(sharp(await emblem.toBuffer()).composite([{ input: corners, blend: "dest-in" }]));
}

/** The whole poster, centred on a blurred and darkened copy of itself that fills the 1200 × 630 card. */
async function posterOg(poster) {
  const backdrop = await sharp(poster.file).resize(1200, 630, { fit: "cover" }).blur(40).modulate({ brightness: 0.45 }).toBuffer();
  const front = await sharp(poster.file).resize({ height: 630 }).toBuffer();
  return jpeg(sharp(backdrop).composite([{ input: front, gravity: "center" }]));
}

/**
 * BetaOmega's own icons (the apps page and the panel), from its logo (1199 × 1312: the symbol in a glowing sphere among clouds).
 * Kept at their old names in public/ so installed panels and the push notifications pick up the new logo. `any` is the sphere with
 * rounded corners; `maskable` takes the whole width, so Android's shapes never clip the symbol.
 */
const betaomega = { file: join(root, "betaomega-logo.jpeg"), any: { left: 40, top: 85, width: 1120, height: 1120 }, maskable: { left: 0, top: 56, width: 1199, height: 1199 } };
async function betaomegaIcons() {
  for (const size of [32, 180, 192, 512]) await (await posterIcon(betaomega, size, false)).toFile(join(root, `betayomega-icon-${size}.png`));
  await (await posterIcon(betaomega, 512, true)).toFile(join(root, "betayomega-icon-maskable-512.png"));
}

const composed = {
  "/nekurel-app-icon": nekurelIcon,
  "/yakuchil-icon": (size, maskable) => posterIcon(posters.yakuchil, size, maskable),
  "/katawmgil-icon": (size, maskable) => posterIcon(posters.katawmgil, size, maskable),
  "/iqusion-icon": (size, maskable) => posterIcon(posters.iqusion, size, maskable),
};

await mkdir(join(root, "icons"), { recursive: true });
for (const source of iconSources) {
  const compose = composed[source.replace(/(-maskable)?\.png$/, "")];
  for (const size of iconSizes) {
    const image = compose ? await compose(size, source.endsWith("-maskable.png")) : png(sharp(join(root, source)).resize(size, size));
    await image.toFile(join(root, staticIcon(source, size)));
  }
}
await (await nekurelOg()).toFile(join(root, nekurelOgImage));
await (await posterOg(posters.yakuchil)).toFile(join(root, yakuchilOgImage));
await (await posterOg(posters.katawmgil)).toFile(join(root, katawmgilOgImage));
await (await posterOg(posters.iqusion)).toFile(join(root, iqusionOgImage));
await betaomegaIcons();
console.log(`${iconSources.length * iconSizes.length + 4} images in public/icons/, and BetaOmega's 5 in public/`);
