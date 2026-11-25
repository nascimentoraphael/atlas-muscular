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

## Treino com IA (Claude)

A página **✨ Treino IA** chama a Edge Function `gerar-treino` (código em `supabase/functions/gerar-treino/`),
que usa a API do Claude e só escolhe exercícios do catálogo do site.

1. Crie uma chave em https://platform.claude.com (API Keys).
2. No Supabase: **Edge Functions → Secrets → Add new secret**
   - Nome: `ANTHROPIC_API_KEY`
   - Valor: a sua chave (`sk-ant-…`)
3. Pronto. Não precisa redeploy. Nunca coloque essa chave em `config.js` nem no GitHub.

- Só quem está logado pode gerar, com limite de 20 gerações por pessoa a cada 24 h (tabela `ia_uso`).
- Se mudar exercícios em `data.js`, rode `node ferramentas/gerar-catalogo.mjs` e publique a função de novo.
