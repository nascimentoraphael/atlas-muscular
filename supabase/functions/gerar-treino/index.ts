// Atlas Muscular: gera treinos com IA (Claude) a partir do catálogo de exercícios do site.
// Segredo necessário: ANTHROPIC_API_KEY (Supabase → Edge Functions → Secrets).
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";
import { CATALOGO, EQUIPAMENTOS, IDS, MUSCULOS } from "./catalogo.ts";

const LIMITE_DIARIO = 20; // gerações por usuário a cada 24 h

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const SYSTEM = `Você é um treinador de musculação experiente que monta treinos em português do Brasil para o site Atlas Muscular.

Regras:
- Use SOMENTE exercícios do catálogo abaixo, referenciados pelo id exato.
- Respeite o equipamento disponível, o nível da pessoa, a duração por sessão e o número de dias pedidos.
- Se a pessoa citar dor, lesão ou limitação, evite exercícios que sobrecarreguem a região e diga isso nas observações. Não faça diagnóstico.
- Ordene cada sessão de forma lógica: compostos antes de isolados, core e alongamentos no fim.
- Séries, repetições e descanso devem combinar com o objetivo (força: 3–6 reps e 2–3 min; hipertrofia: 6–12 reps e 60–120 s; resistência: 15–20 reps e 30–45 s; mobilidade: 30–60 s por posição).
- "reps" é texto curto, como "8–10", "12", "30 s" ou "máx.".
- Equilibre os grupos musculares ao longo da semana e não repita o mesmo exercício em dias seguidos sem motivo.
- Textos curtos e diretos. Nada de markdown.

Músculos: ${Object.entries(MUSCULOS).map(([k, v]) => `${k} (${v})`).join(", ")}
Equipamentos: ${Object.entries(EQUIPAMENTOS).map(([k, v]) => `${k} (${v})`).join(", ")}

Catálogo (id|nome|músculo principal|secundários|equipamento|nível):
${CATALOGO}`;

const ITEM = {
  type: "object",
  properties: {
    id: { type: "string", enum: [...IDS] },
    series: { type: "integer" },
    reps: { type: "string" },
    descanso: { type: "integer", description: "segundos" },
    obs: { type: "string", description: "dica curta de execução ou progressão; pode ser vazia" },
  },
  required: ["id", "series", "reps", "descanso", "obs"],
  additionalProperties: false,
};
const SCHEMA = {
  type: "object",
  properties: {
    titulo: { type: "string" },
    resumo: { type: "string", description: "2 a 3 frases explicando a lógica do treino" },
    objetivo: { type: "string", enum: ["forca", "hipertrofia", "resistencia", "mobilidade"] },
    semanas: { type: "integer" },
    aquecimento: { type: "string" },
    dias: {
      type: "array",
      items: {
        type: "object",
        properties: { nome: { type: "string" }, foco: { type: "string" }, itens: { type: "array", items: ITEM } },
        required: ["nome", "foco", "itens"],
        additionalProperties: false,
      },
    },
    dicas: { type: "array", items: { type: "string" } },
  },
  required: ["titulo", "resumo", "objetivo", "semanas", "aquecimento", "dias", "dicas"],
  additionalProperties: false,
};

const limpa = (v: unknown, max = 400) => String(v ?? "").slice(0, max);
const lista = (v: unknown, validos: Record<string, string>) =>
  (Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && x in validos);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);

  // 1) Só pessoas logadas
  const auth = req.headers.get("Authorization") ?? "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: u } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ erro: "Entre na sua conta para usar o treino com IA." }, 401);

  const chave = Deno.env.get("ANTHROPIC_API_KEY");
  if (!chave) return json({ erro: "A IA ainda não foi configurada (falta ANTHROPIC_API_KEY no Supabase)." }, 503);

  // 2) Limite diário por pessoa
  const desde = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from("ia_uso").select("*", { count: "exact", head: true })
    .eq("user_id", u.user.id).gte("criado_em", desde);
  if ((count ?? 0) >= LIMITE_DIARIO) return json({ erro: `Limite de ${LIMITE_DIARIO} gerações por dia atingido. Tente amanhã.` }, 429);

  // 3) Pedido
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  const dias = Math.min(6, Math.max(1, Number(b.dias) || 1));
  const duracao = Math.min(120, Math.max(15, Number(b.duracao) || 45));
  const equip = lista(b.equip, EQUIPAMENTOS);
  const musculos = lista(b.musculos, MUSCULOS);
  const pedido = [
    `Objetivo: ${limpa(b.objetivo, 30) || "hipertrofia"}`,
    `Nível: ${limpa(b.nivel, 30) || "intermediario"}`,
    `Sexo do modelo escolhido no site: ${b.modelo === "f" ? "feminino" : "masculino"}`,
    `Dias por semana: ${dias}${dias === 1 ? " (uma sessão única)" : ""}`,
    `Duração por sessão: ${duracao} minutos`,
    `Equipamento disponível: ${equip.length ? equip.join(", ") : "academia completa"}`,
    `Músculos prioritários: ${musculos.length ? musculos.join(", ") : "corpo todo, equilibrado"}`,
    `Pedido da pessoa, com suas palavras: ${limpa(b.texto, 1200) || "(nenhum detalhe extra)"}`,
  ].join("\n");

  // 4) Claude
  const client = new Anthropic({ apiKey: chave });
  let r;
  try {
    r = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: pedido }],
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ erro: "A IA está ocupada. Tente em alguns segundos." }, 429);
    if (e instanceof Anthropic.APIError) return json({ erro: `Erro da IA (${e.status}).` }, 502);
    return json({ erro: "Não foi possível falar com a IA." }, 502);
  }
  if (r.stop_reason === "refusal") return json({ erro: "A IA não pôde montar esse treino. Reformule o pedido." }, 422);
  if (r.stop_reason === "max_tokens") return json({ erro: "O treino ficou grande demais. Peça menos dias ou menos exercícios." }, 422);

  const texto = r.content.filter((c) => c.type === "text").map((c) => (c as { text: string }).text).join("");
  let treino;
  try { treino = JSON.parse(texto); } catch { return json({ erro: "Resposta da IA veio incompleta. Tente de novo." }, 502); }
  for (const d of treino.dias ?? []) d.itens = (d.itens ?? []).filter((it: { id: string }) => IDS.has(it.id));
  treino.dias = (treino.dias ?? []).filter((d: { itens: unknown[] }) => d.itens.length);
  if (!treino.dias.length) return json({ erro: "A IA não encontrou exercícios que combinem. Ajuste as opções." }, 422);

  await admin.from("ia_uso").insert({ user_id: u.user.id });
  return json({ treino, restantes: LIMITE_DIARIO - (count ?? 0) - 1 });
});
