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
