# Espaço Sunset CRM

Sistema interno do Espaço Sunset (eventos): clientes, contratos com PDF, agenda de eventos,
contas a receber, contas a pagar, fornecedores e fluxo de caixa.

Feito na mesma base técnica do CRM da Transpaulista (React + Vite + Supabase + Vercel),
mas com **projeto Supabase e projeto Vercel próprios**: os dados ficam totalmente separados.

## Telas

| Tela | O que faz |
|---|---|
| Painel | Próximos eventos, orçamentos em aberto, a receber e a pagar do mês, contas vencendo |
| Agenda de Eventos | Calendário do mês com todos os eventos (cor por situação). Clique num dia para criar evento |
| Contratos | Cliente, evento, serviços, desconto, parcelas, cláusulas e **PDF do contrato**. Avisa se já existe evento na mesma data |
| Clientes | Cadastro PF/PJ, contratos do cliente e financeiro do cliente, botão de WhatsApp |
| Contas a Receber | Parcelas dos contratos (geradas sozinhas quando o contrato fica **Assinado**) e outros recebimentos |
| Contas a Pagar | Fornecedores, despesas fixas (dá para repetir por N meses) e custos ligados a um evento |
| Fluxo de Caixa | Previsto × realizado por mês, resultado por evento e despesas por categoria |
| Fornecedores | Cadastro com categoria e PIX |
| Configurações | Dados da empresa que saem no contrato e as cláusulas padrão |
| Usuários | Criar usuários, perfis, senhas provisórias, esconder telas |

## Perfis

- **Comercial**: clientes, contratos, agenda e fornecedores. Não vê o financeiro.
- **Financeiro**: tudo do Comercial + contas a pagar/receber e fluxo de caixa.
- **Diretoria**: acesso total (Usuários, Configurações, apagar registros).

## Rodar no computador

```bash
npm install
npm run dev
```

Sem configurar nada, roda em **modo de teste** (dados no navegador). Usuários de teste, senha `sunset2026`:
`diretoria@`, `financeiro@`, `comercial@` + `espacosunset.com.br`.

## Colocar no ar (Supabase + Vercel novos)

1. **Supabase**: crie um projeto novo em https://supabase.com (ex.: `espaco-sunset`).
2. **SQL Editor → New query**: cole todo o `supabase/schema.sql` e clique em **Run**.
3. **Authentication → Users → Add user**: crie o seu usuário (marque *Auto Confirm User*) e rode o
   `insert` que está no fim do `schema.sql` (troque nome e e-mail) para torná-lo Diretoria.
4. **Project Settings → API**: copie *Project URL*, a chave *anon/publishable* e a *service_role/secret*.
5. **Vercel**: Add New → Project → escolha este repositório (a Vercel detecta Vite sozinha).
   Em **Settings → Environment Variables** cadastre as três variáveis do `.env.example` e faça **Redeploy**.
6. Entre com o seu usuário, vá em **Configurações** e preencha CNPJ, endereço e PIX da empresa.
   Os demais usuários são criados pela tela **Usuários**.

A chave *service_role* fica só no servidor (`api/users.js`); nunca coloque ela em variável `VITE_`.

## Onde mudar cada coisa

| O quê | Arquivo |
|---|---|
| Tipos de evento, formas de pagamento, categorias de despesa | `src/lib/types.ts` |
| Cláusulas padrão do contrato (modelo inicial) | `src/lib/seed.ts` (depois, pela tela Configurações) |
| Layout do PDF do contrato | `src/lib/contractPdf.ts` |
| Menu e quem vê o quê | `NAV` em `src/components/Layout.tsx` e `src/main.tsx` |
| Cores e fontes | `src/index.css` e `tailwind.config.js` |
| Regras de acesso no banco | `supabase/schema.sql` |
