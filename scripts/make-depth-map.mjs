// Makes the depth map of a site's backdrop (sites.options.backdropDepth, drawn by shared/ui/depth-picture.tsx): grey, near = white, at half
// the picture's width, blurred a little so the picture bends without steps. It runs once per picture and the output is committed.
//
// The model, Depth Anything V2 Small (Apache-2.0), runs through @huggingface/transformers, which is not a dependency of the app: install it
// in a folder of its own and point NODE_PATH at it, e.g.
//   npm install --prefix ../depth-tools @huggingface/transformers
//   NODE_PATH=../depth-tools/node_modules node scripts/make-depth-map.mjs public/iqusion-fondo.jpeg public/iqusion-fondo-depth.webp
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: node scripts/make-depth-map.mjs <picture> <depth map .webp>");

const require = createRequire(join(process.env.NODE_PATH ?? process.cwd(), "noop.js"));
const { pipeline, RawImage } = await import(pathToFileURL(require.resolve("@huggingface/transformers")).href);
const estimate = await pipeline("depth-estimation", "onnx-community/depth-anything-v2-small", { dtype: "fp32" });
const { depth } = await estimate(await RawImage.read(input));
const { width } = await sharp(input).metadata();
await sharp(Buffer.from(depth.data), { raw: { width: depth.width, height: depth.height, channels: 1 } })
  .resize(Math.round(width / 2))
  .blur(1.5)
  .webp({ quality: 80 })
  .toFile(output);
console.log(`${output} written`);
