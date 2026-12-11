# Ativar contas (Supabase)

1. Crie uma conta grátis em https://supabase.com e clique em **New project**.
   Escolha um nome (ex.: `atlas-muscular`), uma senha para o banco e a região **South America (São Paulo)**.
2. No projeto, abra **SQL Editor → New query**, cole o conteúdo de `ferramentas/supabase-setup.sql` e clique em **Run**.
3. Em **Project Settings → API** (ou **Data API / API Keys**), copie:
   - **Project URL** (ex.: `https://abcd1234.supabase.co`)
   - **anon / publishable key**
   Cole os dois em `config.js`. **Nunca** use a `service_role` / secret key no site.
4. Em **Authentication → URL Configuration**:
   - **Site URL**: o endereço publicado do site (ou `http://localhost:8765` enquanto testa).
   - **Redirect URLs**: adicione `http://localhost:8765/**` e o endereço publicado seguido de `**`.
5. (Opcional) Login com Google: **Authentication → Providers → Google**. É preciso criar um
   "OAuth client ID" no Google Cloud (tipo *Web application*) com o redirect
   `https://SEU-PROJETO.supabase.co/auth/v1/callback`. Sem isso, o login por e-mail e senha funciona normalmente.

## O que é sincronizado
Histórico de treinos, treinos montados, planos (próprios e o plano ativo), favoritos, vídeos fixados
(links do YouTube), treino do gerador, modelo ♂/♀ e perfil. Vídeos enviados do computador ficam
só no aparelho. A chave do YouTube nunca é enviada.

## Treino com IA (OpenAI ou Claude)

A página **✨ Treino IA** chama a Edge Function `gerar-treino` (código em `supabase/functions/gerar-treino/`),
que usa a API da OpenAI ou do Claude e só escolhe exercícios do catálogo do site.

1. Configure **um** dos segredos em **Edge Functions → Secrets → Add new secret**:
   - `OPENAI_API_KEY` — chave `sk-…` da OpenAI (tem prioridade se as duas existirem).
     Opcional: `OPENAI_MODEL` com o modelo desejado (padrão `gpt-5-mini`).
   - `ANTHROPIC_API_KEY` — chave `sk-ant-…` da Claude (usada quando não há chave da OpenAI).
2. Pronto. Não precisa redeploy. Nunca coloque essas chaves em `config.js` nem no GitHub.

- Se o modelo definido em `OPENAI_MODEL` não existir ou não estiver liberado para a chave, a função
  tenta sozinha os modelos de reserva (`gpt-4o-mini`, `gpt-4.1-mini`, `gpt-5-mini`, `gpt-4o`), então
  um nome de modelo errado não derruba a IA.
- Só quem está logado pode gerar, com limite de 20 gerações por pessoa a cada 24 h (tabela `ia_uso`).
- Se mudar exercícios em `data.js`, rode `node ferramentas/gerar-catalogo.mjs` e publique a função de novo.

## Diário alimentar (calorias por foto)

A página **🍽️ Dieta** chama a Edge Function `analisar-refeicao` (código em `supabase/functions/analisar-refeicao/`).
Ela usa a mesma chave da IA do treino (`OPENAI_API_KEY` ou `ANTHROPIC_API_KEY`), sem configuração extra,
e tem o mesmo fallback automático de modelo.

- A foto é reduzida no navegador (até 1280 px) e enviada só para a análise; não fica guardada no servidor.
  O diário guarda apenas o texto (alimentos, gramas, kcal e macros). A miniatura fica só no aparelho.
- Limite de 30 análises por pessoa a cada 24 h, contado à parte do treino com IA (coluna `ia_uso.tipo`).
- Entrada manual e meta diária funcionam sem login; a análise com IA exige conta.
