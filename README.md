# Espaço Sunset CRM

Sistema interno do Espaço Sunset (eventos): clientes, contratos com PDF, agenda de eventos,
contas a receber, contas a pagar, fornecedores e fluxo de caixa.

Feito na mesma base técnica do CRM da Transpaulista (React + Vite + Supabase + Vercel),
mas com **projeto Supabase e projeto Vercel próprios**: os dados ficam totalmente separados.

## Telas

| Tela | O que faz |
|---|---|
| Painel | Próximos eventos, orçamentos em aberto, a receber e a pagar do mês, contas vencendo |
| Agenda | Calendário (mês ou lista) com eventos, compromissos (visitas, degustações, reuniões, lembretes), vencimentos de contas a pagar/receber e, se ligada, a agenda do Google. O "+" de cada dia lança compromisso, evento ou conta |
| Contratos | Cliente, evento, serviços (com descrição do que está incluso), desconto, parcelas com forma de pagamento e **PDF no modelo de locação do salão** (texto justificado, marca d'água, tabela de parcelas, assinaturas e testemunhas). Avisa se já existe evento na mesma data |
| Clientes | Cadastro PF/PJ, contratos do cliente e financeiro do cliente, botão de WhatsApp |
| Contas a Receber | Parcelas dos contratos (geradas sozinhas quando o contrato fica **Assinado**) e outros recebimentos |
| Contas a Pagar | Fornecedores, despesas fixas (dá para repetir por N meses) e custos ligados a um evento |
| Fluxo de Caixa | Previsto × realizado por mês, resultado por evento e despesas por categoria |
| Fornecedores | Cadastro com categoria e PIX |
| Configurações | Dados da empresa que saem no contrato, cláusulas padrão e agendas do Google |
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

## Agenda do Google (só leitura)

1. Rode uma vez no Supabase o arquivo `supabase/002_google_agenda.sql` (deixa o endereço secreto visível só para a Diretoria).
2. No Google Agenda (computador, na conta do Google onde está a agenda): ⚙ **Configurações** → clique na agenda à esquerda →
   **Integrar agenda** → copie o **Endereço secreto no formato iCal**.
3. No CRM: **Configurações → Agenda do Google → Adicionar agenda**, cole o endereço, clique em **Testar** e em **Salvar agendas**.

O servidor (`api/calendar.js`) busca a agenda no Google a cada vez que a tela Agenda abre. O Google pode levar alguns
minutos para refletir mudanças nesse endereço.

## Compromissos na agenda

Rode uma vez no Supabase o arquivo `supabase/003_compromissos.sql` (cria a tabela de compromissos).
Até rodar, o resto do sistema funciona normalmente; só não dá para salvar compromissos.

## Modelo do contrato

O texto do contrato fica em **Configurações → Modelo do contrato**. Os trechos entre `{{ }}` são preenchidos pelo sistema
(empresa, locatário, evento, valores por extenso, nº de páginas…); a lista completa aparece na própria tela.
`**texto**` sai em negrito, `# ` é título centralizado, `- ` é item de lista e `[[parcelas]]`, `[[assinaturas]]`,
`[[testemunhas]]`, `[[nova pagina]]` montam essas partes. Cada contrato guarda o próprio texto e pode ser personalizado.

## Me Eventos (sincronização)

O CRM copia do Me Eventos, pela API oficial, **todo dia às 6h** (e pelo botão **Configurações → Me Eventos → Sincronizar agora**):

- **eventos** → Contratos (Próximos = Assinado, Anteriores = Realizado, Cancelado = Cancelado; Debutante vira 15 Anos);
- **clientes desses eventos** → Clientes (se o cliente já existe no CRM com o mesmo CPF/CNPJ ou nome, só completa os dados);
- **financeiro** (parcelas) → Contas a Receber do contrato, já marcadas como recebidas quando estão pagas no Me Eventos;
- **tudo o que a API devolve** (inclusive orçamentos) → tabela `meeventos_raw`, como cópia de segurança. O botão
  **Baixar cópia completa** gera um arquivo `.json` com ela.

Receitas da planilha de caixa que são o mesmo pagamento de uma parcela do Me Eventos (mesmo valor, data próxima, mesmo
nome, ou um PIX que pagou 2–3 parcelas juntas) são trocadas pela parcela do Me Eventos, para não contar duas vezes. A
importação da planilha também passa a pular essas receitas. As que sobram (vassourinha, frigobar, multa…) aparecem no
resultado da sincronização para conferir.

Sincronizar de novo não duplica nada (cada registro tem um id fixo `me-…`). Mudanças feitas no CRM são preservadas:
itens, texto do contrato, desconto, parcelas extras e baixas feitas no CRM. Um cancelamento feito no CRM não é desfeito.

**Configurar (uma vez):**

1. Rode no Supabase o arquivo `supabase/004_meeventos.sql` (cria a tabela da cópia completa).
2. No Me Eventos: **Loja de Apps → API Me Eventos** → copie o token. Não mande o token por WhatsApp, e-mail ou chat.
3. Na Vercel: **Settings → Environment Variables**, cadastre:
   - `MEEVENTOS_TOKEN` = o token;
   - `MEEVENTOS_URL` = `https://app6.meeventos.com.br/espacosunset` (opcional, esse já é o padrão);
   - `CRON_SECRET` = um texto longo qualquer (a Vercel usa para rodar a sincronização diária).
4. **Redeploy** e depois **Configurações → Me Eventos → Sincronizar agora**.

**Ao cancelar o plano do Me Eventos:** clique em **Desligar sincronização** (e, se quiser, em **Baixar cópia completa**
antes). Tudo o que já foi copiado continua no CRM normalmente.

## Funil de vendas

Tela **Funil de vendas** (Comercial): cada interessado é um card no quadro **Novo → Em contato → Visita agendada →
Proposta enviada → Negociação → Fechado / Perdido**. Arraste o card para mudar de etapa (no celular, use a caixinha de
etapa no card). Cada mudança e cada anotação ficam no histórico do interessado.

- **Próximo contato:** data do retorno; os atrasados e os de hoje aparecem em vermelho/laranja e no indicador "Retornos para hoje".
- **Agendar visita:** cria o compromisso na Agenda e move para "Visita agendada".
- **Gerar contrato:** cadastra o cliente (se ainda não existe) e abre um contrato novo preenchido. Quando o contrato é
  salvo como Assinado, o interessado vai sozinho para **Fechado**.
- **Perdido** pede o motivo (preço, data indisponível, fechou com outro espaço…), que alimenta a taxa de conversão.
- A sincronização com o Me Eventos traz os **orçamentos** para o funil: em aberto com evento futuro = Proposta enviada;
  aprovado = Fechado; encerrado ou com data já passada = Perdido. A etapa que vocês mudarem no CRM é mantida.

Rode uma vez no Supabase o arquivo `supabase/005_funil.sql` (cria a tabela do funil).

## Estoque

Tela **Estoque** (Operação): material de limpeza e descartáveis. Cada item tem unidade (fardo, galão, frasco…), valor
unitário e um mínimo para avisar quando está acabando.

- **Entrada:** compra (quantidade, valor pago por unidade e data). O valor do item passa a ser o da última compra.
- **Retirar:** uso (quantidade, data que pegou, quem pegou e, se quiser, para qual evento).
- **Contagem:** quando conferir o estoque e o número for outro, lance a quantidade contada (ela passa a valer).
- A aba **Movimentações** mostra tudo por mês, item e tipo, com o total gasto.

Com o estoque vazio, o botão **Cadastrar os itens básicos** cria: papel toalha, papel higiênico, sabonete líquido,
multiuso, detergente, saco de lixo e álcool 70%. Rode uma vez no Supabase o arquivo `supabase/006_estoque.sql`.

## Checklist de evento

Tela **Checklist de evento** (Operação): para cada evento (contrato Enviado, Assinado ou Realizado) uma lista de
tarefas por fase: **antes do evento, montagem, durante e pós-evento**. Ao marcar, fica registrado quem fez e quando.
Dá para pôr uma observação em cada tarefa, acrescentar tarefas só naquele evento e **imprimir** a lista.
O botão **Checklist** no contrato abre direto o checklist do evento.

A Diretoria muda o modelo em **Editar modelo** (uma tarefa por linha; `# Fase` abre uma fase).
Rode uma vez no Supabase o arquivo `supabase/007_checklist.sql`.

## Orçamentos

Tela **Orçamentos** (Comercial): monta a proposta (para quem, evento, serviços e valores, desconto e validade; as condições e os
dados de pagamento ficam só no contrato), gera o **PDF** com a marca e **envia pelo WhatsApp**. Avisa se a data já tem contrato.
Os serviços já usados aparecem como sugestão ao digitar. A validade padrão fica em **Configurações**.

- Ligado ao **Funil de vendas**: o botão **Fazer orçamento** no interessado abre a proposta preenchida; ao enviar,
  o interessado vai para "Proposta enviada" com o valor. Orçamento feito sem interessado cria um no funil.
- **Aprovado: gerar contrato** cadastra o cliente (se precisar) e cria o contrato com os mesmos serviços e valores;
  quando o contrato é assinado, o interessado vai para **Fechado**.
- Rode uma vez no Supabase o arquivo `supabase/008_orcamentos.sql` (ou o `004-008_tudo.sql`, que tem todos).
- **Escolher dos serviços:** lista os serviços ativos da tela **Serviços**, com os que combinam com o tipo, o ano e o
  dia da semana do evento primeiro; **Usar** coloca o serviço com a descrição, que sai no PDF. O nome também aparece
  como sugestão ao digitar.

## Serviços

Tela **Serviços** (Comercial): os modelos de serviços e produtos que entram nos orçamentos (nome, valor, para qual
evento e o que está incluso). Rode uma vez no Supabase o arquivo `supabase/009_servicos.sql`.

- Os Produtos e Serviços do Me Eventos entram sozinhos (na sincronização, ou em **Trazer do Me Eventos**). Só os
  novos são acrescentados: o que foi editado ou excluído no CRM não é mexido nem volta.
- **Novo serviço** para ocasiões especiais (ex.: pacote de Dia dos Namorados); **Duplicar** cria uma cópia já com o
  ano seguinte no nome; **Excluir** tira da lista e dos orçamentos (os orçamentos já feitos não mudam).
- **Para os próximos anos:** marque vários (dá para filtrar por ano) e clique em **Duplicar para outro ano**: escolha
  o ano, o reajuste em % e o arredondamento, e veja os valores novos antes de criar. Os que já existem são pulados.
- **Desativar** esconde do orçamento sem apagar (por exemplo, a tabela do ano que já passou).

**Excluir no funil:** qualquer pessoa da equipe exclui um interessado pela ficha (**Excluir do funil**), pela lixeira
que aparece ao passar o mouse no card, ou vários de uma vez na visão **Lista** (marque e clique em **Excluir
selecionados**). Logo depois aparece **Desfazer**. Os excluídos não voltam com a sincronização do Me Eventos.
