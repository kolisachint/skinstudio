import home from "./prototypes/index.html";
import simpleApp from "./prototypes/simple/index.html";
import animatedApp from "./prototypes/animated/index.html";
import professionalApp from "./prototypes/professional/index.html";
import simple from "./docs/design/prototype/skinstudio-simple-v2.html" with { type: "text" };
import animated from "./docs/design/prototype/skinstudio-animated-v2.html" with { type: "text" };
import professional from "./docs/design/prototype/skinstudio-professional-v2.html" with { type: "text" };

// /simple shows the viewer with frames. /simple/app is the bare app, for a real tablet or phone.
// Demo data lives in the browser tab, so a reload starts again.
const view = (html: unknown) => () => new Response(String(html), { headers: { "content-type": "text/html; charset=utf-8" } });

const server = Bun.serve({
  port: Number(process.env["PORT"] ?? 4173),
  routes: {
    "/": home,
    "/simple": view(simple), "/simple/app": simpleApp,
    "/animated": view(animated), "/animated/app": animatedApp,
    "/professional": view(professional), "/professional/app": professionalApp,
  },
  fetch: () => new Response("Not found", { status: 404 }),
});
console.log(`The Skin Studio prototypes: ${server.url}`);
