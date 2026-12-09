// Atlas Muscular: transcreve um clipe de áudio (ditado da refeição) em pt-BR usando OpenAI.
// Recebe { audio: "data:audio/...;base64,..." } e devolve { texto }.
import { createClient } from "npm:@supabase/supabase-js@2";

const LIMITE_DIARIO = 120; // transcrições por usuário a cada 24 h
const MAX_BASE64 = 6_000_000; // ~4,5 MB de áudio por clipe
const MODELO = Deno.env.get("OPENAI_TRANSCRIBE_MODEL") || "gpt-4o-mini-transcribe";
const MODELO_RESERVA = "whisper-1";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const PROMPT = "A pessoa está ditando o que comeu, em português do Brasil. Escreva os alimentos, " +
  "porções caseiras (colher, concha, fatia, copo), marcas e unidades como foram ditos.";

const EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};
const extensao = (mime: string) => EXT[mime.split(";")[0].toLowerCase()] || "webm";

function bytesDeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pedir(chave: string, modelo: string, bytes: Uint8Array, mime: string): Promise<Response> {
  const fd = new FormData();
  fd.append("file", new Blob([bytes], { type: mime }), `audio.${extensao(mime)}`);
  fd.append("model", modelo);
  fd.append("language", "pt");
  fd.append("response_format", "json");
  fd.append("prompt", PROMPT);
  return await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${chave}` },
    body: fd,
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);

  // 1) Só pessoas logadas
  const auth = req.headers.get("Authorization") ?? "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: u } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ erro: "Entre na sua conta para ditar por voz." }, 401);

  const chave = Deno.env.get("OPENAI_API_KEY");
  if (!chave) return json({ erro: "A transcrição ainda não foi configurada (falta OPENAI_API_KEY no Supabase)." }, 503);

  // 2) Limite diário por pessoa (à parte do treino e da análise de refeição)
  const desde = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from("ia_uso").select("*", { count: "exact", head: true })
    .eq("user_id", u.user.id).eq("tipo", "transcricao").gte("criado_em", desde);
  if ((count ?? 0) >= LIMITE_DIARIO) return json({ erro: `Limite de ${LIMITE_DIARIO} ditados por dia atingido. Digite a refeição ou tente amanhã.` }, 429);

  // 3) Pedido
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  const audio = String(b.audio ?? "");
  // Aceita parâmetros no tipo, ex.: "data:audio/webm;codecs=opus;base64,..."
  const m = audio.match(/^data:(audio\/[a-z0-9.+-]+)(?:;[a-z0-9._=+-]+)*;base64,(.+)$/i);
  if (!m) return json({ erro: "Áudio inválido ou vazio." }, 400);
  if (audio.length > MAX_BASE64) return json({ erro: "Áudio grande demais. Fale em trechos mais curtos." }, 413);

  const mime = m[1].toLowerCase();
  let bytes: Uint8Array;
  try { bytes = bytesDeBase64(m[2]); } catch { return json({ erro: "Áudio inválido." }, 400); }
  if (bytes.length < 800) return json({ erro: "Áudio muito curto. Segure o microfone e fale." }, 400);

  // 4) Transcrição (com modelo de reserva se o principal não existir)
  let res = await pedir(chave, MODELO, bytes, mime);
  if (res.status === 400 || res.status === 404) {
    const corpo = await res.clone().json().catch(() => null);
    if (/model/i.test(corpo?.error?.message ?? "")) res = await pedir(chave, MODELO_RESERVA, bytes, mime);
  }
  if (res.status === 429) return json({ erro: "A transcrição está ocupada ou sem créditos. Tente em alguns segundos." }, 429);
  if (!res.ok) {
    const corpo = await res.json().catch(() => ({}));
    console.error("OpenAI transcrição", res.status, corpo?.error?.message);
    return json({ erro: `Erro na transcrição (${res.status}).` }, 502);
  }

  const dados = await res.json().catch(() => ({}));
  const texto = String(dados?.text ?? "").trim();
  if (!texto) return json({ texto: "" });

  await admin.from("ia_uso").insert({ user_id: u.user.id, tipo: "transcricao" });
  return json({ texto, restantes: LIMITE_DIARIO - (count ?? 0) - 1 });
});
