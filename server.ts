// Guardiões da Floresta Online — servidor standalone, zero dependências.
// Roda com Node >= 22.18 (`node server.ts`, type-stripping nativo) ou Bun
// (`bun run server.ts`). Salas em memória: vários grupos ao mesmo tempo,
// isolados por código + senha. Reiniciar apaga as salas.
//
//   GET  /health   -> { ok, rooms, uptimeSeconds }
//   POST /actions  -> { action, args }  =>  resultado da action em JSON
//                     erro              =>  { error: "mensagem" } (400)
//
// Variáveis: PORT (3000), HOST (0.0.0.0), CORS_ORIGIN (*),
//             ROOM_TTL_HOURS (6 — sala sem acesso por esse tempo é apagada)
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { basename, dirname, extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { ACTION_NAMES, cleanupRooms, roomCount, runAction } from "./game.ts";

// Pasta deste arquivo (não depende da pasta de onde o processo foi iniciado).
const BASE_DIR = dirname(fileURLToPath(import.meta.url));

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST ?? "0.0.0.0";
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? "*";
const ROOM_TTL_MS = Number(process.env.ROOM_TTL_HOURS ?? 6) * 60 * 60 * 1000;
const MAX_BODY_BYTES = 64 * 1024;
const startedAt = Date.now();

const cleanupTimer = setInterval(() => cleanupRooms(ROOM_TTL_MS), 10 * 60 * 1000);
cleanupTimer.unref?.();

function sendJson(res: any, status: number, data: unknown) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Access-Control-Allow-Origin": CORS_ORIGIN,
    "Cache-Control": "no-store",
  });
  res.end(body);
}

const server = createServer(async (req: any, res: any) => {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": CORS_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Content-Length": "0",
    });
    res.end();
    return;
  }

  if (url.pathname === "/health") {
    if (req.method !== "GET" && req.method !== "HEAD") {
      sendJson(res, 405, { error: "Método não permitido." });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      service: "guardioes-da-floresta",
      rooms: roomCount(),
      actions: ACTION_NAMES,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    });
    return;
  }

  if (url.pathname !== "/actions") {
    // Jogo (frontend) servido do mesmo domínio: um deploy só.
    // Aceita as duas estruturas: public/index.html + public/assets/...
    // ou o index.html único (tudo embutido) na raiz, ao lado do server.ts.
    if (req.method === "GET" || req.method === "HEAD") {
      let rel: string;
      try {
        rel = url.pathname === "/" ? "index.html" : normalize(decodeURIComponent(url.pathname)).replace(/^[/\\]+/, "");
      } catch {
        sendJson(res, 400, { error: "Endereço inválido." });
        return;
      }
      const types: any = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".webp": "image/webp",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".svg": "image/svg+xml",
        ".ico": "image/x-icon",
        ".json": "application/json; charset=utf-8",
      };
      // Nunca servir código-fonte nem arquivos de configuração do servidor.
      if ([".ts", ".mts", ".cts", ".env", ".yaml", ".yml", ".toml"].includes(extname(rel).toLowerCase())) {
        sendJson(res, 404, { error: "Arquivo não encontrado." });
        return;
      }
      // Candidatos em ordem: estrutura completa, raiz, e assets achatados
      // (upload pelo celular costuma perder as pastas).
      const candidates = [
        join(BASE_DIR, "public", rel),
        join(BASE_DIR, rel),
        join(BASE_DIR, "public", "assets", basename(rel)),
        join(BASE_DIR, "assets", basename(rel)),
      ];
      for (const candidate of candidates) {
        const full = resolve(candidate);
        if (full !== BASE_DIR && !full.startsWith(BASE_DIR + sep)) continue;
        try {
          const data = await readFile(full);
          res.writeHead(200, {
            "Content-Type": types[extname(full).toLowerCase()] ?? "application/octet-stream",
            "Content-Length": data.length,
            "Cache-Control": extname(full) === ".html" ? "no-cache" : "public, max-age=86400",
          });
          res.end(req.method === "HEAD" ? undefined : data);
          return;
        } catch { /* tenta o próximo candidato */ }
      }
      sendJson(res, 404, { error: "Arquivo não encontrado." });
      return;
    }
    sendJson(res, 404, { error: "Rota não encontrada." }); return;
  }
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Use POST /actions com { action, args }." });
    return;
  }

  let raw = "";
  let tooBig = false;
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > MAX_BODY_BYTES) {
      tooBig = true;
      break;
    }
  }
  if (tooBig) {
    sendJson(res, 413, { error: "Pedido grande demais." });
    return;
  }

  let payload: any;
  try {
    payload = JSON.parse(raw || "{}");
  } catch {
    sendJson(res, 400, { error: "JSON inválido." });
    return;
  }
  const action = payload?.action;
  if (typeof action !== "string" || !ACTION_NAMES.includes(action)) {
    sendJson(res, 400, { error: `Ação desconhecida: ${String(action)}` });
    return;
  }

  try {
    const result = await runAction(action, payload.args ?? {});
    sendJson(res, 200, result ?? { ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro inesperado no servidor.";
    sendJson(res, 400, { error: message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Guardiões da Floresta ouvindo em http://${HOST}:${PORT} (POST /actions, GET /health)`);
});
