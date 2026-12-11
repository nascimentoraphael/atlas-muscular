// Atlas Muscular: estima calorias e macros de uma refeição a partir de até 3 fotos (e/ou descrição em texto).
// Usa os mesmos segredos de "gerar-treino": OPENAI_API_KEY (prioridade; modelo em OPENAI_MODEL) ou ANTHROPIC_API_KEY.
// Se o modelo configurado não existir/estiver bloqueado, tenta automaticamente os modelos de reserva com visão.
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const LIMITE_DIARIO = 30; // análises por usuário a cada 24 h
const MAX_IMAGEM = 2_000_000; // caracteres do data URL (~1,5 MB)
const MAX_FOTOS = 3; // a mesma refeição em ângulos diferentes

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const SYSTEM = `Você é um nutricionista que estima, em português do Brasil, as calorias e os macronutrientes de refeições a partir de uma ou mais fotos e descrições, para o diário alimentar do site Atlas Muscular.

Como estimar:
- Identifique cada alimento visível separadamente (ex.: arroz, feijão, bife, salada, molho, bebida).
- Estime a porção em gramas (ou ml para bebidas, tratando 1 ml ≈ 1 g) usando referências da foto: tamanho do prato (~26 cm), talheres, copos, mãos, embalagens.
- Quando houver mais de uma foto, trate todas como a mesma refeição em ângulos diferentes: combine as informações, use a melhor foto para estimar cada porção e NÃO conte o mesmo alimento duas vezes.
- Considere o preparo provável e inclua gordura de cocção quando o alimento parecer frito, refogado ou com molho. Prefira valores típicos da culinária brasileira (tabela TACO como referência).
- Se a pessoa descrever a refeição ou corrigir porções no texto, o texto prevalece sobre o que as fotos sugerem.
- "porcao" é uma medida caseira curta, como "4 colheres de sopa", "1 concha média", "1 unidade", "1 copo (200 ml)".
- kcal deve ser coerente com os macros (proteína 4, carboidrato 4, gordura 9 kcal/g; álcool 7 kcal/g quando houver).
- "confianca": alta se os alimentos e porções estão claros; media no caso comum; baixa se as fotos estão ruins, a comida está escondida ou há muitos ingredientes misturados. Com mais de uma foto, a confiança tende a ser maior.
- Em "observacoes", 1 a 2 frases curtas: o que mais pode mudar a estimativa (óleo, molho, açúcar escondido, tamanho real). Nada de sermão nem julgamento sobre a comida.
- Se nenhuma foto mostrar comida nem bebida, responda nao_e_comida = true e itens vazio.
- Nada de markdown.`;

const ITEM = {
  type: "object",
  properties: {
    nome: { type: "string" },
    porcao: { type: "string" },
    gramas: { type: "number" },
    kcal: { type: "number" },
    proteina: { type: "number", description: "gramas" },
    carboidrato: { type: "number", description: "gramas" },
    gordura: { type: "number", description: "gramas" },
  },
  required: ["nome", "porcao", "gramas", "kcal", "proteina", "carboidrato", "gordura"],
  additionalProperties: false,
};
const SCHEMA = {
  type: "object",
  properties: {
    nao_e_comida: { type: "boolean" },
    titulo: { type: "string", description: "nome curto da refeição, ex.: 'Prato feito com frango'" },
    itens: { type: "array", items: ITEM },
    confianca: { type: "string", enum: ["alta", "media", "baixa"] },
    observacoes: { type: "string" },
  },
  required: ["nao_e_comida", "titulo", "itens", "confianca", "observacoes"],
  additionalProperties: false,
};

type Resultado = { texto: string } | { erro: string; status: number };
type ModeloIndisponivel = { modeloIndisponivel: string };
const RECUSA = { erro: "A IA não conseguiu analisar as fotos. Tente outras imagens.", status: 422 };

// Modelos de reserva (todos com suporte a imagem), na ordem em que serão tentados se o
// modelo configurado em OPENAI_MODEL não existir ou não estiver liberado para a chave.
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

async function viaOpenAIComFallback(chave: string, pedido: string, imagens: string[]): Promise<Resultado> {
  for (const modelo of modelosOpenAI()) {
    const r = await viaOpenAI(chave, pedido, imagens, modelo);
    if (!("modeloIndisponivel" in r)) return r;
    console.warn(`OpenAI: modelo "${modelo}" indisponível; tentando o próximo.`);
  }
  return { erro: "Nenhum modelo da OpenAI disponível para esta chave. Confira OPENAI_MODEL e as permissões da chave.", status: 502 };
}

async function viaOpenAI(chave: string, pedido: string, imagens: string[], modelo: string): Promise<Resultado | ModeloIndisponivel> {
  const raciocinio = /^(gpt-5|o\d)/.test(modelo);
  const conteudo: unknown[] = [
    ...imagens.map((url) => ({ type: "image_url", image_url: { url, detail: "high" } })),
    { type: "text", text: pedido },
  ];
  let res: Response;
  try {
    res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: modelo,
        ...(raciocinio ? { reasoning_effort: "low", max_completion_tokens: 8000 } : { max_tokens: 3000 }),
        response_format: { type: "json_schema", json_schema: { name: "refeicao", strict: true, schema: SCHEMA } },
        messages: [{ role: "system", content: SYSTEM }, { role: "user", content: conteudo }],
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
  return { texto: escolha?.message?.content ?? "" };
}

async function viaClaude(chave: string, pedido: string, imagens: string[]): Promise<Resultado> {
  const client = new Anthropic({ apiKey: chave });
  // deno-lint-ignore no-explicit-any
  const conteudo: any[] = [];
  for (const imagem of imagens) {
    const [, tipo, dados] = imagem.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/) ?? [];
    if (tipo && dados) conteudo.push({ type: "image", source: { type: "base64", media_type: tipo, data: dados } });
  }
  conteudo.push({ type: "text", text: pedido });
  let r;
  try {
    r = await client.beta.messages.create({
      model: "claude-opus-5-5",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: conteudo }],
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return { erro: "A IA está ocupada. Tente em alguns segundos.", status: 429 };
    if (e instanceof Anthropic.APIError) return { erro: `Erro da IA (${e.status}).`, status: 502 };
    return { erro: "Não foi possível falar com a IA.", status: 502 };
  }
  if (r.stop_reason === "refusal") return RECUSA;
  return { texto: r.content.filter((c) => c.type === "text").map((c) => (c as { text: string }).text).join("") };
}

const n = (v: unknown, max: number) => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(max, Math.max(0, Math.round(x * 10) / 10)) : 0;
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);

  // 1) Só pessoas logadas
  const auth = req.headers.get("Authorization") ?? "";
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: u } = await admin.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u?.user) return json({ erro: "Entre na sua conta para analisar refeições com IA." }, 401);

  const chaveOpenAI = Deno.env.get("OPENAI_API_KEY");
  const chave = Deno.env.get("ANTHROPIC_API_KEY");
  if (!chaveOpenAI && !chave) return json({ erro: "A IA ainda não foi configurada (falta OPENAI_API_KEY ou ANTHROPIC_API_KEY no Supabase)." }, 503);

  // 2) Limite diário por pessoa (contado à parte do treino com IA)
  const desde = new Date(Date.now() - 864e5).toISOString();
  const { count } = await admin.from("ia_uso").select("*", { count: "exact", head: true })
    .eq("user_id", u.user.id).eq("tipo", "refeicao").gte("criado_em", desde);
  if ((count ?? 0) >= LIMITE_DIARIO) return json({ erro: `Limite de ${LIMITE_DIARIO} análises por dia atingido. Adicione manualmente ou tente amanhã.` }, 429);

  // 3) Pedido
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  // Aceita a lista nova "imagens" (1 a 3) e, por compatibilidade, o campo antigo "imagem".
  const brutas: unknown[] = Array.isArray(b.imagens) ? b.imagens : typeof b.imagem === "string" && b.imagem ? [b.imagem] : [];
  const imagens = brutas
    .filter((x): x is string => typeof x === "string" && x.length > 0)
    .slice(0, MAX_FOTOS);
  const texto = String(b.texto ?? "").slice(0, 600).trim();
  for (const imagem of imagens) {
    if (imagem.length > MAX_IMAGEM || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imagem)) {
      return json({ erro: "Imagem inválida ou grande demais." }, 400);
    }
  }
  if (!imagens.length && texto.length < 3) return json({ erro: "Envie pelo menos uma foto ou descreva a refeição." }, 400);
  const tipo = String(b.tipo ?? "").slice(0, 20);
  const pedido = [
    imagens.length > 1
      ? `Estime as calorias e os macros da refeição usando as ${imagens.length} fotos (ângulos diferentes da mesma refeição).`
      : imagens.length === 1
        ? "Estime as calorias e os macros da refeição na foto."
        : "Estime as calorias e os macros da refeição descrita (sem foto).",
    imagens.length > 1 && "Combine as fotos: não conte o mesmo alimento duas vezes; use a melhor foto para estimar cada porção.",
    tipo && `Refeição: ${tipo}.`,
    texto && `Descrição ou correções da pessoa: ${texto}`,
  ].filter(Boolean).join("\n");

  // 4) IA
  const r = chaveOpenAI ? await viaOpenAIComFallback(chaveOpenAI, pedido, imagens) : await viaClaude(chave!, pedido, imagens);
  if ("erro" in r) return json({ erro: r.erro }, r.status);

  let ref;
  try { ref = JSON.parse(r.texto); } catch { return json({ erro: "Resposta da IA veio incompleta. Tente de novo." }, 502); }
  if (ref.nao_e_comida) return json({ erro: "Não encontrei comida nas fotos. Tente outra imagem ou descreva a refeição." }, 422);
  ref.itens = (Array.isArray(ref.itens) ? ref.itens : []).slice(0, 25).map((it: Record<string, unknown>) => ({
    nome: String(it.nome ?? "").slice(0, 80) || "Alimento",
    porcao: String(it.porcao ?? "").slice(0, 60),
    gramas: n(it.gramas, 3000),
    kcal: n(it.kcal, 5000),
    proteina: n(it.proteina, 500),
    carboidrato: n(it.carboidrato, 800),
    gordura: n(it.gordura, 400),
  }));
  if (!ref.itens.length) return json({ erro: "Não consegui identificar os alimentos. Tente outra foto ou descreva a refeição." }, 422);

  await admin.from("ia_uso").insert({ user_id: u.user.id, tipo: "refeicao" });
  return json({ refeicao: ref, restantes: LIMITE_DIARIO - (count ?? 0) - 1 });
});
