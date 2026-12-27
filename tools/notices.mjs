import fs from "node:fs";
const entries = Object.entries(
  JSON.parse(fs.readFileSync("package-lock.json")).packages,
).filter(([k, v]) => k && !v.dev);
const content = entries
  .map(([path, v]) => {
    const k = path.split("node_modules/").pop();
    if (!fs.existsSync(path)) return "";
    const license = fs
      .readdirSync(path)
      .find((s) => /^licen[cs]e(\.md|\.txt)?$/i.test(s));
    return [
      k + " " + v.version + " · " + v.license,
      v.resolved,
      license ? fs.readFileSync(path + "/" + license, "utf8") : "",
    ].join("\n");
  })
  .join("\n\n");
fs.writeFileSync("THIRD_PARTY_NOTICES.txt", content);
