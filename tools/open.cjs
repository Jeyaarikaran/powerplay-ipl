const { spawn } = require("node:child_process");
(async () => {
  for (let i = 0; i < 30; i++) {
    try {
      const result = await fetch("http://127.0.0.1:3000/health");
      if (result.ok && (await result.json()).state) {
        spawn("explorer.exe", ["http://127.0.0.1:3000/"], {
          stdio: "ignore",
          detached: true,
        }).unref();
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
})();
