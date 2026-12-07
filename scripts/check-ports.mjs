// Fails fast if any given port is already bound (stale servers from an earlier run give misleading results).
import net from "node:net";
const ports = process.argv.slice(2).map(Number);
let busy = [];
await Promise.all(ports.map((port) => new Promise((resolve) => {
  const s = net.createServer();
  s.once("error", () => { busy.push(port); resolve(); });
  s.once("listening", () => s.close(resolve));
  s.listen(port, "0.0.0.0");
})));
if (busy.length) { console.error(`Port(s) in use: ${busy.join(", ")}. Stop the stale process(es) and retry.`); process.exit(1); }
