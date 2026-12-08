# Orça IA

Aplicação React/Vite para profissionais autônomos, com demonstração pública local, autenticação Supabase, painel de conta, dados privados e integração Stripe preparada para confirmação de compra via webhook.

## Executar localmente

Requer Node.js 20.19+ ou 22.12+.

```sh
npm install
Copy-Item .env.example .env.local
npm run dev
```

Edite `.env.local` somente com:

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable-or-anon-key>
```

Reinicie o Vite depois de editar as variáveis. A chave anon/publishable é pública e é protegida por RLS; nunca coloque a chave `service_role`, a chave secreta Stripe ou segredo de webhook em variáveis `VITE_*`.

## Publicação gratuita no GitHub Pages

O workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) publica o build Vite no GitHub Pages sempre que há push para `main`. GitHub Pages gratuito exige um repositório público; o endereço fica no formato `https://<usuario>.github.io/<repositorio>/`.

1. Configure os secrets `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas configurações do repositório, em **Settings → Secrets and variables → Actions**. São valores públicos do frontend; nunca configure a chave `service_role` ou segredos Stripe como `VITE_*`.
2. Em **Settings → Pages**, escolha **GitHub Actions** como fonte de publicação.
3. Envie as alterações para `main`; acompanhe o workflow em **Actions** e só considere o site publicado depois que o job finalizar com sucesso.
4. Após o primeiro deploy, configure no Supabase **Authentication → URL Configuration** o endereço do Pages como Site URL e permita `https://<usuario>.github.io/<repositorio>/**` em Redirect URLs.

O build usa caminhos relativos para funcionar no endereço de projeto do GitHub Pages. O `.env.local` fica excluído pelo `.gitignore` e não deve ser enviado ao repositório.

## Banco, autenticação e RLS

1. Crie um projeto Supabase.
2. No SQL Editor, execute [`supabase/migrations/20261208000000_accounts_and_purchases.sql`](./supabase/migrations/20261208000000_accounts_and_purchases.sql). A migração cria os perfis, compras, clientes, serviços, orçamentos e lembretes; também copia os registros das antigas tabelas `quotes` e `service_catalog` quando elas existem.
3. Configure em **Authentication → URL Configuration** as URLs local e de produção permitidas para redirect. Habilite confirmação de e-mail e configure SMTP de produção antes de publicar o cadastro.
4. Preencha `.env.local` e teste cadastro, confirmação, login, recuperação e redefinição de senha.

A sessão é gerenciada pelo Supabase Auth. Cada tabela privada tem RLS. Clientes, serviços, orçamentos e lembretes exigem acesso Pro; o perfil tem acesso de leitura próprio e só permite editar campos de perfil. A tabela `purchases` não permite escrita do cliente autenticado. `plan`, `access_status` e a data de compra são atualizados por trigger no banco quando uma compra é inserida/alterada por uma operação confiável do servidor.

O arquivo [`supabase/schema.sql`](./supabase/schema.sql) é o esquema inicial anterior e pode existir em projetos que já foram configurados. Para novos projetos e upgrades, use a migração acima, que inclui a estrutura necessária e trata dados legados.

## Checkout Stripe e acesso Pro

O checkout usa Stripe **em pagamento único de R$ 97,00**. O frontend invoca a Edge Function autenticada `create-checkout-session`; a função cria a sessão em nome do usuário validado. O retorno `?checkout=success` mostra apenas uma mensagem de espera e **não concede acesso**.

1. Instale o Supabase CLI e associe este projeto a um projeto Supabase (`supabase link --project-ref <project-ref>`).
2. Configure os segredos das Edge Functions; use chaves Stripe de teste durante a validação:

   ```sh
   supabase secrets set SITE_URL=http://localhost:5173 STRIPE_SECRET_KEY=sk_test_...
   ```

   O ambiente Edge Functions do Supabase fornece `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`. Se `SUPABASE_SERVICE_ROLE_KEY` não estiver disponível no seu ambiente, configure-a como segredo **somente no servidor**. Nunca a copie para o frontend.

3. Publique as funções:

   ```sh
   supabase functions deploy create-checkout-session
   supabase functions deploy stripe-webhook
   ```

4. No Stripe, cadastre o endpoint `https://<project-ref>.supabase.co/functions/v1/stripe-webhook` e habilite os eventos:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `checkout.session.async_payment_failed`
   - `charge.refunded`
5. Salve o segredo de assinatura recebido (`whsec_...`) no Supabase:

   ```sh
   supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
   ```

6. Configure a URL real de produção em `SITE_URL` e as URLs de redirect no Supabase Auth. Para desenvolvimento local, alinhe `SITE_URL` com a origem local utilizada pelo navegador.

O webhook confere a assinatura Stripe sobre o corpo bruto, o usuário e o produto da sessão, o modo de pagamento, a moeda BRL e o valor exato de 9.700 centavos. A confirmação gera um registro imutável para o cliente e um trigger recalcula o plano. Reembolsos integrais revogam o acesso se não houver outra compra confirmada. O projeto não está conectado a uma conta Stripe e, portanto, a conclusão do fluxo real ainda depende dessas configurações.

## Checklist de validação antes de publicar

Com o Supabase configurado:

1. Cadastre uma conta, confirme o e-mail, saia e entre novamente; verifique nome e e-mail no painel.
2. Solicite recuperação de senha, use o link recebido e autentique-se com a nova senha.
3. Em ambiente Stripe de teste, compre o plano uma vez; confirme que o acesso permanece bloqueado no retorno do checkout e só fica ativo depois da entrega do webhook assinado.
4. No painel Pro, crie e edite um cliente, um serviço e um orçamento; recarregue a página e entre novamente para confirmar persistência.
5. Confira status, histórico da compra e data de confirmação no painel.
6. Crie um segundo usuário e tente acessar IDs do primeiro usuário; a leitura/escrita deve ser negada por RLS.
7. Teste o webhook com Stripe CLI/test mode, incluindo assinatura inválida, evento duplicado, pagamento pendente e reembolso integral.

Esses testes de integração não foram executados neste workspace: faltam URL/chave do Supabase, projeto vinculado, segredo Stripe e endpoint de webhook. Não há credenciais ou confirmação de pagamento fictícias no código.

## O que já é funcional sem credenciais

- Landing page, animações e demonstração pública continuam disponíveis.
- A demonstração identifica apenas palavras-chave localmente; não chama um modelo de IA e não salva nem envia mensagens.
- O orçamento de demonstração permite edição e impressão/salvamento PDF, sem persistência.
- As telas de login, cadastro e recuperação usam Supabase Auth quando configurado; dados Pro são lidos e gravados pelo cliente Supabase com RLS.
- O checkout e o webhook estão preparados para Stripe, mas só funcionam após migração, configuração de segredos, deploy e validação em modo de teste.
