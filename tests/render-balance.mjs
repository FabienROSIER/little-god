import { chromium } from "@playwright/test";
import { create, tick } from "../src/sim.ts";
import { realm } from "../src/realm.ts";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const city = create(42);
  for (let i = 0; i < 32000 && city.people.length < 60; i++) tick(city);
  const r = realm(city);
  for (const l of r.lands) l.known = true;
  Object.assign(r.lands[1], { owner: 0, pop: 20, fort: 3, route: true });
  r.next = 999999;
  await p.addInitScript((s) => {
    localStorage.setItem("little-god-v1", JSON.stringify(s));
    window.calls = window.tris = 0;
    for (const key of [
      "drawElements",
      "drawElementsInstanced",
      "drawArrays",
      "drawArraysInstanced",
    ]) {
      const gl = WebGL2RenderingContext.prototype,
        fn = gl[key];
      gl[key] = function (...args) {
        window.calls++;
        window.tris +=
          (args[key.includes("Elements") ? 1 : 2] *
            (key.includes("Instanced") ? args.at(-1) : 1)) /
          3;
        return fn.apply(this, args);
      };
    }
  }, city);
  p.on("pageerror", console.error);
  await p.goto(process.env.PUBLIC_URL || "http://127.0.0.1:4173/little-god/");
  await p.tap("#resume");
  await p.tap("#archipel");
  await p.tap("#land-1");
  for (const scene of ["carte", "colonie"]) {
    if (scene === "colonie") await p.tap("[data-action=zoom]");
    console.log(
      scene,
      await p.evaluate(async () => {
        const frame = () => new Promise(requestAnimationFrame);
        for (let i = 0; i < 5; i++) await frame();
        const canvas = document.querySelector("canvas"),
          gl = canvas.getContext("webgl2");
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const t = await frame();
        window.calls = window.tris = 0;
        const n = 15;
        for (let i = 0; i < n; i++) await frame();
        return {
          gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          pixels: canvas.width * canvas.height,
          ms: Math.round((performance.now() - t) / n),
          calls: Math.round(window.calls / n),
          triangles: Math.round(window.tris / n),
        };
      }),
    );
  }
} finally {
  await browser.close();
}
