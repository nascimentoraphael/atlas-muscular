// Atlas Muscular: gera treinos com IA a partir do catálogo de exercícios do site.
// Segredos (Supabase → Edge Functions → Secrets): OPENAI_API_KEY (usa a OpenAI; modelo opcional em OPENAI_MODEL)
// ou ANTHROPIC_API_KEY (usa o Claude). Se as duas existirem, a OpenAI tem prioridade.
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
- Se vierem medidas corporais, use-as só para adaptar o treino: com IMC ou cintura elevados, prefira exercícios de baixo impacto, mais estabilidade e progressão gradual; com peso caindo rápido, cuide do volume. Nunca comente aparência, não julgue o corpo e não dê dieta. Se fizer sentido, cite em uma frase no resumo como as medidas influenciaram o treino.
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
// Medidas opcionais: aceita só números em faixas plausíveis
const FAIXAS: Record<string, [string, string, number, number]> = {
  peso: ["peso", "kg", 20, 400], altura: ["altura", "cm", 90, 250], imc: ["IMC", "", 8, 90], gordura: ["gordura corporal", "%", 2, 70],
  cintura: ["cintura", "cm", 30, 250], quadril: ["quadril", "cm", 40, 250], rcq: ["relação cintura/quadril", "", 0.4, 2],
  peito: ["peito", "cm", 40, 250], abdomen: ["abdômen", "cm", 30, 250], braco: ["braço", "cm", 10, 80], coxa: ["coxa", "cm", 20, 120],
  panturrilha: ["panturrilha", "cm", 15, 80], pescoco: ["pescoço", "cm", 20, 70], variacaoPeso90d: ["variação de peso em 90 dias", "kg", -100, 100],
};
function medidasTexto(v: unknown) {
  if (!v || typeof v !== "object") return "";
  const m = v as Record<string, unknown>;
  const partes = Object.entries(FAIXAS).flatMap(([k, [nome, u, min, max]]) => {
    const n = m[k] == null || m[k] === "" ? NaN : Number(m[k]);
    return Number.isFinite(n) && n >= min && n <= max && (k === "variacaoPeso90d" || n > 0) ? [`${nome} ${n}${u ? " " + u : ""}`] : [];
  });
  if (!partes.length) return "";
  const sexo = m.sexo === "f" ? "feminino" : m.sexo === "m" ? "masculino" : "";
  return `Medidas corporais informadas${sexo ? ` (referência ${sexo})` : ""}: ${partes.join(", ")}`;
}
const lista = (v: unknown, validos: Record<string, string>) =>
  (Array.isArray(v) ? v : []).filter((x) => typeof x === "string" && x in validos);

type Resultado = { texto: string } | { erro: string; status: number };
type ModeloIndisponivel = { modeloIndisponivel: string };
const GRANDE = { erro: "O treino ficou grande demais. Peça menos dias ou menos exercícios.", status: 422 };
const RECUSA = { erro: "A IA não pôde montar esse treino. Reformule o pedido.", status: 422 };

// Modelos de reserva na ordem em que serão tentados se o modelo configurado em
// OPENAI_MODEL não existir ou não estiver liberado para a chave.
const MODELOS_RESERVA = ["gpt-4o-mini", "gpt-4.1-mini", "gpt-5-mini", "gpt-4o"];

function modelosOpenAI(): string[] {
  const principal = (Deno.env.get("OPENAI_MODEL") || "gpt-5-mini").trim();
  return [...new Set([principal, ...MODELOS_RESERVA].filter(Boolean))];
}

// 404 (ou 400/403 citando modelo) costuma significar "modelo não existe / não liberado".
function modeloIndisponivel(status: number, erro?: { code?: string; message?: string }): boolean {
  const msg = String(erro?.message ?? "").toLowerCase();
  if (erro?.code === "model_not_found") return true;
  if (status === 404) return true;
  return (status === 400 || status === 403) && /model/.test(msg) &&
    /(not found|does not exist|not available|not supported|unsupported|invalid|not a chat)/.test(msg);
}

async function viaOpenAIComFallback(chave: string, pedido: string): Promise<Resultado> {
  for (const modelo of modelosOpenAI()) {
    const r = await viaOpenAI(chave, pedido, modelo);
    if (!("modeloIndisponivel" in r)) return r;
    console.warn(`OpenAI: modelo "${modelo}" indisponível; tentando o próximo.`);
  }
  return { erro: "Nenhum modelo da OpenAI disponível para esta chave. Confira OPENAI_MODEL e as permissões da chave.", status: 502 };
}

async function viaOpenAI(chave: string, pedido: string, modelo: string): Promise<Resultado | ModeloIndisponivel> {
  const raciocinio = /^(gpt-5|o\d)/.test(modelo);
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelo,
        ...(raciocinio ? { reasoning_effort: "low", max_completion_tokens: 16000 } : { max_tokens: 8000 }),
        response_format: { type: "json_schema", json_schema: { name: "treino", strict: true, schema: SCHEMA } },
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: pedido }],
      }),
    });
  } catch {
    return { erro: "Não foi possível falar com a IA.", status: 502 };
  }
  const corpo = await res.json().catch(() => ({}));
  if (modeloIndisponivel(res.status, corpo?.error)) return { modeloIndisponivel: modelo };
  if (res.status === 429) return { erro: "A IA está ocupada ou sem créditos. Tente em alguns segundos.", status: 429 };
  if (!res.ok) {
    console.error("OpenAI", modelo, res.status, corpo?.error?.message);
    return { erro: `Erro da IA (${res.status}).`, status: 502 };
  }
  const escolha = corpo.choices?.[0];
  if (escolha?.message?.refusal) return RECUSA;
  if (escolha?.finish_reason === "length") return GRANDE;
  return { texto: escolha?.message?.content ?? "" };
}

async function viaClaude(chave: string, pedido: string): Promise<Resultado> {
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
    if (e instanceof Anthropic.RateLimitError) return { erro: "A IA está ocupada. Tente em alguns segundos.", status: 429 };
    if (e instanceof Anthropic.APIError) return { erro: `Erro da IA (${e.status}).`, status: 502 };
    return { erro: "Não foi possível falar com a IA.", status: 502 };
  }
  if (r.stop_reason === "refusal") return RECUSA;
  if (r.stop_reason === "max_tokens") return GRANDE;
  return { texto: r.content.filter((c) => c.type === "text").map((c) => (c as { text: string }).text).join("") };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);

  // 1) Só pessoas logadas
  const auth = req.headers.get("Authorization") ?? "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: u } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ erro: "Entre na sua conta para usar o treino com IA." }, 401);

  const chaveOpenAI = Deno.env.get("OPENAI_API_KEY");
  const chave = Deno.env.get("ANTHROPIC_API_KEY");
  if (!chaveOpenAI && !chave) return json({ erro: "A IA ainda não foi configurada (falta OPENAI_API_KEY ou ANTHROPIC_API_KEY no Supabase)." }, 503);

  // 2) Limite diário por pessoa
  const desde = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from("ia_uso").select("*", { count: "exact", head: true })
    .eq("user_id", u.user.id).eq("tipo", "treino").gte("criado_em", desde);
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
    medidasTexto(b.medidas),
    `Pedido da pessoa, com suas palavras: ${limpa(b.texto, 1200) || "(nenhum detalhe extra)"}`,
  ].filter(Boolean).join("\n");

  // 4) IA
  const r = chaveOpenAI ? await viaOpenAIComFallback(chaveOpenAI, pedido) : await viaClaude(chave!, pedido);
  if ("erro" in r) return json({ erro: r.erro }, r.status);
  const texto = r.texto;

  let treino;
  try { treino = JSON.parse(texto); } catch { return json({ erro: "Resposta da IA veio incompleta. Tente de novo." }, 502); }
  for (const d of treino.dias ?? []) d.itens = (d.itens ?? []).filter((it: { id: string }) => IDS.has(it.id));
  treino.dias = (treino.dias ?? []).filter((d: { itens: unknown[] }) => d.itens.length);
  if (!treino.dias.length) return json({ erro: "A IA não encontrou exercícios que combinem. Ajuste as opções." }, 422);

  await admin.from("ia_uso").insert({ user_id: u.user.id, tipo: "treino" });
  return json({ treino, restantes: LIMITE_DIARIO - (count ?? 0) - 1 });
});
