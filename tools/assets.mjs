import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Document, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { weld, meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import fs from "node:fs";
await MeshoptEncoder.ready;
const palette = {
  wood: ["#894429", 0.22, 0.3],
  walnut: ["#492022", 0.2, 0.38],
  gold: ["#f4b952", 0.91, 0.22],
  lacquer: ["#182743", 0.35, 0.25],
  felt: ["#0e2844", 0, 0.66],
  black: ["#090f21", 0.32, 0.31],
  silver: ["#94b0c8", 0.75, 0.34],
  ice: ["#51d4ff", 0.2, 0.2],
  paper: ["#e8d8ba", 0, 0.7],
};
let group = {};
function part(g, k, x, y, z, rx = 0, ry = 0, rz = 0) {
  g.rotateX(rx);
  g.rotateY(ry);
  g.rotateZ(rz);
  g.translate(x, y, z);
  g.deleteAttribute("uv");
  (group[k] ??= []).push(g.index ? g.toNonIndexed() : g);
}
function box(k, x, y, z, w, h, d, r = 0.04, rx = 0) {
  part(new RoundedBoxGeometry(w, h, d, 2, r), k, x, y, z, rx);
}
function turn(k, a, x = 0, y = 0, z = 0) {
  part(
    new T.LatheGeometry(
      a.map(([r, h]) => new T.Vector2(r, h)),
      56,
    ),
    k,
    x,
    y,
    z,
  );
}
function drum(k, r, y, h, x = 0, z = 0) {
  part(new T.CylinderGeometry(r, r, h, 48), k, x, y + h / 2, z);
}
async function save(file) {
  const doc = new Document(),
    buffer = doc.createBuffer(),
    scene = doc.createScene(),
    mesh = doc.createMesh();
  scene.addChild(doc.createNode(file).setMesh(mesh));
  let min = Infinity;
  for (let a of Object.values(group))
    for (let g of a) {
      g.computeBoundingBox();
      min = Math.min(min, g.boundingBox.min.y);
    }
  for (let [k, gs] of Object.entries(group)) {
    const g = mergeGeometries(gs);
    g.translate(0, -min, 0);
    const [color, metal, rough] = palette[k];
    const mat = doc
      .createMaterial(k)
      .setBaseColorFactor([...new T.Color(color).toArray(), 1])
      .setMetallicFactor(metal)
      .setRoughnessFactor(rough)
      .setDoubleSided(true);
    if (k === "ice") mat.setEmissiveFactor([0.08, 0.48, 0.92]);
    const prim = doc.createPrimitive().setMaterial(mat);
    for (let a of ["position", "normal"])
      prim.setAttribute(
        a.toUpperCase(),
        doc
          .createAccessor()
          .setType("VEC3")
          .setArray(g.attributes[a].array)
          .setBuffer(buffer),
      );
    mesh.addPrimitive(prim);
  }
  await doc.transform(
    weld(),
    meshopt({ encoder: MeshoptEncoder, level: "medium" }),
  );
  await new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.encoder": MeshoptEncoder })
    .write("public/" + file + ".glb", doc);
  group = {};
}
turn("lacquer", [
  [0, 0],
  [0.77, 0],
  [0.82, 0.07],
  [0.79, 0.16],
  [0.61, 0.28],
  [0.56, 0.78],
  [0.85, 0.82],
  [0.87, 0.88],
  [0, 0.88],
]);
for (let y of [0.12, 0.8]) drum("gold", y < 0.5 ? 0.803 : 0.842, y, 0.026);
drum("felt", 0.85, 0.88, 0.032);
for (let i = 0; i < 40; i++) {
  const a = (i * Math.PI) / 20;
  part(
    new T.CylinderGeometry(0.012, 0.019, 0.49, 6),
    "gold",
    0.597 * Math.sin(a),
    0.518,
    0.597 * Math.cos(a),
  );
}
box("silver", -0.35, 0.933, -0.08, 0.51, 0.035, 0.33);
box("black", -0.35, 1.105, 0.08, 0.52, 0.34, 0.031, 0.018, 0.18);
box("silver", -0.35, 1.11, 0.1, 0.05, 0.04, 0.015);
box("paper", 0.3, 0.937, -0.15, 0.27, 0.016, 0.33);
for (let x of [-0.63, 0.59]) {
  drum("black", 0.189, 0.05, 0.07, x, -0.655);
  drum("silver", 0.032, 0.1, 0.45, x, -0.655);
  box("lacquer", x, 0.54, -0.655, 0.44, 0.12, 0.44, 0.06);
  box("lacquer", x, 0.855, -0.866, 0.45, 0.7, 0.135, 0.065, -0.1);
}
await save("desk");
turn("walnut", [
  [0, 0],
  [0.96, 0],
  [1, 0.1],
  [0.91, 0.22],
  [0.61, 0.35],
  [0.74, 1.13],
  [1, 1.21],
  [0.98, 1.31],
  [0, 1.31],
]);
for (let y of [0.09, 1.19, 1.31]) drum("gold", 1.006, y, 0.042);
drum("black", 0.97, 1.352, 0.04);
drum("wood", 0.47, 1.392, 0.095);
drum("gold", 0.48, 1.42, 0.04);
await save("podium");
for (let y of [0.01, 0.39]) drum("gold", 0.242, y, 0.06);
turn("wood", [
  [0, 0],
  [0.21, 0],
  [0.215, 0.04],
  [0.18, 0.09],
  [0.18, 0.36],
  [0.22, 0.43],
  [0.21, 0.46],
  [0, 0.46],
]);
drum("gold", 0.19, 0.172, 0.115);
part(
  new T.CylinderGeometry(0.052, 0.083, 1.12, 24),
  "walnut",
  -0.65,
  0.23,
  0,
  0,
  0,
  -Math.PI / 2,
);
for (let x of [-0.25, -0.94, -1.12, -1.19])
  part(
    new T.CylinderGeometry(0.086, 0.086, 0.036, 24),
    "gold",
    x,
    0.23,
    0,
    0,
    0,
    Math.PI / 2,
  );
await save("gavel");
drum("black", 0.71, 0, 0.23);
drum("gold", 0.65, 0.22, 0.055);
turn("gold", [
  [0, 0.22],
  [0.51, 0.24],
  [0.48, 0.31],
  [0.18, 0.41],
  [0.131, 0.73],
  [0.21, 0.97],
  [0.56, 1.08],
  [0.7, 1.25],
  [0.78, 1.6],
  [0.83, 2.15],
  [0.91, 2.28],
  [0.82, 2.31],
  [0.7, 1.57],
  [0.54, 1.27],
  [0, 1.19],
]);
for (let x of [-0.84, 0.84])
  part(new T.TorusGeometry(0.43, 0.059, 14, 50), "gold", x, 1.73, 0);
drum("lacquer", 0.164, 0.52, 0.25);
await save("cup");
// Linear radiance studio probe, encoded as RGBE.
const w = 128,
  h = 64,
  out = Buffer.alloc(w * h * 4);
for (let j = 0; j < h; j++)
  for (let i = 0; i < w; i++) {
    const y = j / h,
      x = i / w,
      light = (a, b, r) => Math.exp(-((x - a) ** 2 + (y - b) ** 2) / r);
    const warm = 12 * light(0.22, 0.29, 0.005),
      cool = 9 * light(0.78, 0.3, 0.007),
      base = 0.07 + 0.25 * (1 - y) + 1.1 * light(0.5, 0.15, 0.025);
    const rgb = [
        base + warm + cool * 0.26,
        base + warm * 0.68 + cool * 0.56,
        base + warm * 0.32 + cool,
      ],
      e = Math.ceil(Math.log2(Math.max(...rgb)));
    out.set(
      [
        ...rgb.map((v) => Math.min(255, Math.round((256 * v) / 2 ** e))),
        128 + e,
      ],
      4 * (i + j * w),
    );
  }
fs.writeFileSync(
  "public/studio.hdr",
  Buffer.concat([
    Buffer.from("#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 64 +X 128\n"),
    out,
  ]),
);
