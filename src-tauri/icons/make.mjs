// Draws every icon size from the two sources. Run from the repository root:
// node src-tauri/icons/make.mjs
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const icons = import.meta.dirname;
const temp = mkdtempSync(join(tmpdir(), "crivo-icons-"));

/** The PNG of `source` at each size. */
function draw(source, sizes) {
  const out = join(temp, source);
  const cli = join(icons, "../../node_modules/@tauri-apps/cli/tauri.js");
  execFileSync(process.execPath, [cli, "icon", join(icons, source), "-p", sizes.join(), "-o", out]);
  return sizes.map((size) => ({ size, path: join(out, `${size}x${size}.png`) }));
}

// Up to 32 px the unlit holes would only blur the C.
const small = draw("icon-small.svg", [16, 24, 32]);
const large = draw("icon.svg", [48, 64, 128, 256, 512]);
const at = (size) => [...small, ...large].find((png) => png.size === size).path;

copyFileSync(at(32), join(icons, "32x32.png"));
copyFileSync(at(128), join(icons, "128x128.png"));
copyFileSync(at(256), join(icons, "128x128@2x.png"));
copyFileSync(at(512), join(icons, "icon.png"));

// An ICO is a list of PNGs. Tauri takes the first for the window, so 32 goes first.
const images = [32, 16, 24, 48, 64, 256].map((size) => ({ size, data: readFileSync(at(size)) }));
const head = Buffer.alloc(6 + 16 * images.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(images.length, 4);
let offset = head.length;
images.forEach(({ size, data }, i) => {
  const entry = 6 + 16 * i;
  // 0 stands for 256.
  head.writeUInt8(size % 256, entry);
  head.writeUInt8(size % 256, entry + 1);
  head.writeUInt16LE(1, entry + 4);
  head.writeUInt16LE(32, entry + 6);
  head.writeUInt32LE(data.length, entry + 8);
  head.writeUInt32LE(offset, entry + 12);
  offset += data.length;
});
writeFileSync(join(icons, "icon.ico"), Buffer.concat([head, ...images.map((image) => image.data)]));

rmSync(temp, { recursive: true, force: true });
