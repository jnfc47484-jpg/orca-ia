# Orça IA

Aplicação React/Vite para profissionais autônomos, com demonstração pública, autenticação Supabase, painel de conta, dados privados e checkout Kiwify.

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

Reinicie o Vite depois de editar as variáveis. A chave anon/publishable é pública e é protegida por RLS; nunca coloque a chave `service_role` ou segredos do provedor de pagamento em variáveis `VITE_*`.

## Publicação gratuita no GitHub Pages

O workflow [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) publica o build Vite no GitHub Pages sempre que há push para `main`. GitHub Pages gratuito exige um repositório público; o endereço fica no formato `https://<usuario>.github.io/<repositorio>/`.

1. Configure os secrets `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas configurações do repositório, em **Settings → Secrets and variables → Actions**. São valores públicos do frontend; nunca configure a chave `service_role` ou segredos de pagamento como `VITE_*`.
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

## Checkout Kiwify e acesso Pro

O botão de compra abre `https://pay.kiwify.com.br/ym4PFt8` depois que o usuário entra na conta. O checkout permanece em pagamento único de R$ 97,00. A URL foi conectada, mas a confirmação de pagamento da Kiwify ainda não está integrada ao Supabase.

**Importante:** clicar no botão, voltar do checkout ou informar um e-mail não libera o Pro. Para ativar o plano automaticamente com segurança, ainda é necessário configurar e validar um webhook autenticado da Kiwify no servidor, associar a compra à conta e só então atualizar o registro de acesso. Não foi criada nenhuma confirmação fictícia. As Edge Functions Stripe existentes não são chamadas pelo botão atual e não processam pagamentos Kiwify.

## Checklist de validação antes de publicar

Com o Supabase configurado:

1. Cadastre uma conta, confirme o e-mail, saia e entre novamente; verifique nome e e-mail no painel.
2. Solicite recuperação de senha, use o link recebido e autentique-se com a nova senha.
3. Configure um webhook Kiwify em ambiente de teste; confirme que o acesso permanece bloqueado até a notificação autenticada de pagamento aprovado.
4. No painel Pro, crie e edite um cliente, um serviço e um orçamento; recarregue a página e entre novamente para confirmar persistência.
5. Confira status, histórico da compra e data de confirmação no painel.
6. Crie um segundo usuário e tente acessar IDs do primeiro usuário; a leitura/escrita deve ser negada por RLS.
7. Teste o webhook Kiwify incluindo assinatura inválida, evento duplicado, pagamento pendente e reembolso.

Esses testes de integração ainda não foram executados: faltam a configuração e as credenciais seguras do webhook Kiwify. Não há credenciais nem confirmação de pagamento fictícias no código.

## O que já é funcional sem credenciais

- Landing page, animações e demonstração pública continuam disponíveis.
- A demonstração identifica apenas palavras-chave localmente; não chama um modelo de IA e não salva nem envia mensagens.
- O orçamento de demonstração permite edição e impressão/salvamento PDF, sem persistência.
- As telas de login, cadastro e recuperação usam Supabase Auth quando configurado; dados Pro são lidos e gravados pelo cliente Supabase com RLS.
- O botão direciona para o checkout Kiwify; o webhook de pagamento e a liberação automática do Pro ainda precisam ser implementados e validados.
