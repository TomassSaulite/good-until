import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";

// Embed the same dependency-free ESM entry used by the local demo.
// Keeping it as a module also lets the built page work offline via file://.
async function render() {
  const read = (path) => readFile(path, "utf8");
  const [html, css, js, core, license] = await Promise.all([
    read("demo/index.html"),
    read("demo/style.css"),
    read("demo/demo.js"),
    readFile("dist/index.js", "base64"),
    read("LICENSE"),
  ]);
  const script = js.replace(
    "../dist/index.js",
    "data:text/javascript;base64," + core,
  );
  return html
    .replace(
      '<link rel="stylesheet" href="style.css" />',
      () => `<style>${css}</style>`,
    )
    .replace(
      '<script type="module" src="demo.js"></script>',
      () => `<!--\n${license}-->\n<script type="module">${script}</script>`,
    );
}

await mkdir("site", { recursive: true });
await writeFile("site/index.html", await render());
if (process.argv.includes("--serve")) {
  createServer(async (req, res) => {
    if (!["/", "/index.html"].includes(req.url))
      return res.writeHead(404).end();
    try {
      const html = await render();
      res
        .writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        })
        .end(html);
    } catch (error) {
      console.error(error);
      res.writeHead(500).end("Demo build failed. See terminal.");
    }
  }).listen(8000, "127.0.0.1", () => console.log("http://127.0.0.1:8000"));
}
