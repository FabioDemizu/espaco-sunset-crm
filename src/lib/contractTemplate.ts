import type { Client, Company, Contract } from './types';
import { brl, dateBR } from './format';
import { extenso, numExtenso, reaisExtenso } from './extenso';

/**
 * Modelo do contrato (texto editável em Configurações).
 *
 * Como escrever:
 *   # TÍTULO            → título centralizado em negrito
 *   ## TÍTULO           → subtítulo centralizado em negrito
 *   ### TÍTULO          → título de seção, à esquerda, em negrito
 *   **texto**           → negrito
 *   {{campo}}           → preenchido pelo sistema (lista em CONTRACT_FIELDS)
 *   - texto             → item de lista (com recuo)
 *   [[parcelas]]        → tabela de vencimentos, valores e forma de pagamento
 *   [[assinaturas]]     → assinaturas da LOCADORA e do LOCATÁRIO
 *   [[testemunhas]]     → campos para duas testemunhas
 *   [[nova pagina]]     → começa uma página nova
 * Parágrafos são separados por uma linha em branco.
 */
export const DEFAULT_TEMPLATE = `# INSTRUMENTO PARTICULAR DE CONSTITUIÇÃO DE CONTRATO DE LOCAÇÃO PARA SALÃO DE EVENTOS

Por este instrumento particular, de um lado o {{empresa.razao}}, inscrita no CNPJ nº {{empresa.cnpj}}, com sede na cidade de {{empresa.cidade}}, sito a {{empresa.endereco}}, neste ato representada por {{empresa.representante}}, portador do RG n° {{empresa.representante_rg}} e inscrito no CPF nº {{empresa.representante_cpf}}, doravante denominada LOCADORA, e, de outro lado {{locatario.qualificacao}}, doravante denominado(a) simplesmente LOCATÁRIO, têm entre si como justo e acordado o que segue:

1. A LOCADORA disporá do salão de eventos de sua propriedade sito no parágrafo acima, em função do evento **{{evento.nome}}**, a ser realizado no estabelecimento da LOCADORA, **no dia {{evento.data}} ({{evento.dia_semana}}), a partir das {{evento.inicio}}, para {{evento.convidados}} pessoas.**

a. O salão ficará disponível para preparação (decoração, abastecimento, montagens, etc.) no dia anterior ao evento, caso haja disponibilidade, das 08h30 às 17h e/ou no dia do evento a partir das 8h30 horas.

b. Fica estabelecida a duração contratual de **{{evento.duracao_extenso}} horas para a realização do evento a partir do horário de convite**, momento em que, o imóvel deverá ser restituído a Locadora, independentemente de qualquer notificação ou aviso, em suas mesmas e perfeitas condições.

c. Após o horário contratual estabelecido, caso solicitado pelo LOCATÁRIO, poderão ser contratadas horas adicionais até o limite máximo de 3 (três) horas consecutivas, contadas a partir do final do tempo contratual, e/ou até o horário limite de 06h (seis horas da manhã) do dia seguinte ao evento, o que vencer primeiro.

d. O LOCATÁRIO compromete-se a pagar o valor correspondente a 12% (doze por cento) do valor da locação do salão por hora excedente, com ou sem aviso prévio, com pagamento mínimo de 1 (uma) hora.

e. O pagamento das horas adicionais contratadas, deverão ser quitadas rigorosamente após o término do evento.

f. O LOCATÁRIO se compromete a fornecer todas as informações necessárias como nome do evento, tipo do evento, expectativa de público, equipe técnica, fornecedores contratados, se haverá assessoria ou cerimonial, para a perfeita realização do evento, assumindo integralmente a responsabilidade pela precisão destas.

g. É DE SUMA IMPORTÂNCIA a marcação de visitas técnicas entre o LOCADOR e LOCATÁRIO, podendo ocorrer de forma online ou presencial (Vide cláusula NORMAS E TERMOS DE USO DO SALÃO 2.0).

2. Com a contratação do serviço **PEDIDO Nº: {{contrato.numero}}**: {{contrato.itens}} O LOCATÁRIO pagará à LOCADORA a importância de **{{contrato.valor}} ({{contrato.valor_extenso}})**, da seguinte forma:

[[parcelas]]

**{{empresa.dados_pagamento}}**

2.1 A LOCADORA disponibilizará o gerador em Stand-by após a efetuação do pagamento sendo o valor a parte do salão, com a importância conforme tabela vigente.

2.1.1 Caso o gerador seja acionado por qualquer eventualidade, ficará sob responsabilidade do LOCATÁRIO o pagamento após o término do evento a importância do valor conforme tabela por horas utilizadas.

2.2 O valor deverá ser totalmente quitado rigorosamente nos prazos acima, sob pena de não realização do evento.

3. A LOCADORA apresenta ao LOCATÁRIO, as "NORMAS E TERMOS DE USO DO SALÃO", em anexo, sendo parte integrante do presente contrato, comprometendo-se o LOCATÁRIO a observar, por si e por seus convidados, as respectivas normas sob pena de rescisão contratual, com as devidas consequências decorrentes.

4. Declara o LOCATÁRIO que o uso do salão será restrito para o evento citado na cláusula 1 do presente contrato, não se desviando, em hipótese alguma, de seus objetivos. É de responsabilidade do LOCATÁRIO a condução do comportamento de seus convidados, bem como caberá ao mesmo a exigência de que seja(m) retirado(s) o(s) convidado(s) que infringir(em) as regras de conduta.

4.1 Durante a locação ora pactuada, o LOCATÁRIO assume toda e qualquer responsabilidade/obrigação, por todo e qualquer fato e/ou evento que venha a ocorrer nas dependências do imóvel locado, ou em decorrência de sua utilização, por si, por convidados, por prepostos, por contratados, por espectadores, por terceiros e para terceiros, quer seja esta responsabilidade/obrigação civil, criminal, administrativa, tributária, trabalhista, ambiental ou qualquer outra que venha a surgir em decorrência da locação ora contratada.

5. Todas as obrigações do presente contrato são exigíveis, independentemente de quaisquer notificações judiciais e/ou extrajudiciais.

6. Caso o LOCATÁRIO, em qualquer caso, vier a desistir da realização da locação ajustada neste contrato, seja por qualquer motivo, deverá formalizar por escrito, bem como pagar multa de acordo com os prazos descritos abaixo:

6.1 no prazo de até 210 dias antes do evento, pagará multa de 60% do valor total do contrato;

6.2 no prazo de até 180 dias antes do evento, pagará multa de 70% do valor total do contrato;

6.3 no prazo de até 150 dias antes do evento, pagará multa de 80% do valor total do contrato;

6.4 no prazo de 120 dias do evento, pagará multa de 95% do valor total do contrato.

O montante quitado não será devolvido ao LOCATÁRIO em caso de desistência, a título de cobertura de perdas financeiras, devido a reserva da data pelo LOCADOR ao LOCATÁRIO, porém será assumido como parte da multa contratual deste item.

6.5 Caso o LOCATÁRIO, vier a ADIAR a realização da locação ajustada neste contrato, deverá formalizar por escrito, bem como pagar uma taxa de acordo com os prazos descritos abaixo:

6.6 no prazo de 120 dias, pagará uma taxa de 10% do valor total do contrato;

6.7 no prazo de 90 dias, pagará uma taxa de 20% do valor total do contrato;

6.8 no prazo de 60 dias, pagará uma taxa de 30% do valor total do contrato;

6.9 no prazo de 30 dias, pagará uma taxa de 40% do valor total do contrato;

O montante quitado não será devolvido ao LOCATÁRIO em caso de desistência, a título de cobertura de perdas financeiras, devido a reserva da data pelo LOCADOR ao LOCATÁRIO, porém será assumido como parte da multa contratual deste item.

7. Ao final do evento, serão contabilizados eventuais danos ocorridos no salão, casa e nos bens móveis disponibilizados pela LOCADORA a fim de que sejam ressarcidos pelo LOCATÁRIO, a posteriori.

7.1 O valor do ressarcimento não se limita ao valor constante da cláusula 2, haja vista a existência de materiais com valores superiores ao do presente contrato.

8. A LOCADORA não se responsabiliza no caso do evento não se realizar por motivos que não possam ser a ela acarretados, não havendo, portanto, restituição do pagamento. Entretanto, caso o motivo seja pontual e reversível, outra data será oferecida pela LOCADORA para a realização do evento.

9. Fica eleito o foro da Comarca de Limeira/SP para dirimir quaisquer dúvidas decorrentes do presente instrumento.

10. E assim, por estarem justos e contratados, assinam o presente instrumento em 02 (duas) vias de igual teor e forma, na presença das testemunhas abaixo.

{{empresa.cidade_curta}}, {{contrato.data_extenso}}

[[assinaturas]]

[[testemunhas]]

## NORMAS E TERMOS DE USO DO SALÃO

I - ASPECTOS INTERNOS:

1. A LOCADORA disponibilizará no dia e horário do evento, conforme cláusula 1, mobiliário como: mesas e cadeiras do modelo Tiffany de ferro (ouro velho) para até **{{evento.convidados_extenso}}** pessoas, mesa bolo/buffet de 2,20m e aparadores (2) de 1,5m cada um. O custo deste fornecimento já está incluso no valor especificado na cláusula 2 e compõe as demais regras deste contrato, inclusive com relação ao zelo e eventual necessidade de ressarcimento.

2. Sobre ensaios e Visitas Técnicas, serão disponibilizadas durante a semana em horário comercial das 8h30 às 17h30, sendo obrigatório o agendamento conforme agenda da LOCADORA. Essas podem acontecer de forma presencial ou online.

3. O LOCATÁRIO assume a responsabilidade de consumo de bebidas (admitindo ciência da proibição de consumo de bebidas alcoólicas para menores de 18 anos) alimentação e outras aquisições, efetuadas por si ou seus convidados, no dia do evento, em sua duração total.

4. AO LOCATÁRIO fica reservado o direito de colocar material de publicidade sobre as mesas ou em locais visíveis. Entretanto, fica proibida a colocação de material de publicidade de estabelecimentos concorrentes da LOCADORA.

5. A TÍTULO DE DIREITOS AUTORAIS, o LOCATÁRIO fica ciente sobre a vinculação de sua imagem em nossos canais de comunicação e redes sociais a fim de divulgação da locadora.

6. Não caberá a LOCADORA qualquer responsabilidade pela não realização do evento discriminado no contrato do qual este anexo é parte integrante, na data programada, em caso de: calamidade pública, desabamento, ou catástrofes de qualquer natureza.

7. O LOCATÁRIO deverá seguir rigorosamente as Leis Municipais, como intensidade do som (lei do silêncio), por todo o período contratado, cumprindo, desta forma a política da boa vizinhança.

8. O LOCATÁRIO responsabilizar-se-á por possíveis danos que sofrerem as instalações, móveis ou decoração do ambiente, caso esses danos sejam provocados por si, seus convidados ou terceiros prestadores de serviços contratados por ela ou não.

9. O LOCATÁRIO fica ciente que em caso de utilização da piscina durante o evento, este, NÃO poderá mais entrar no salão enquanto permanecer molhado.

10. É proibido manusear o quadro de força sem autorização do gerente do evento.

NORMAS E TERMOS DE USO DAS ACOMODAÇÕES ESPAÇO SUNSET (Se houver)

- Fica sob responsabilidade do LOCATÁRIO cuidar e zelar pela total conservação do imóvel locado e todos os seus acessórios, assumindo a total responsabilidade em indenizar ao Locador por todo e qualquer dano resultante da utilização do imóvel durante sua permanência.

- Após a saída do LOCATÁRIO as acomodações serão vistoriadas.

- É de responsabilidade do locatário prezar pelos seus pertences enquanto permanecer na casa.

- Todos os objetos deixados, que não sejam perecíveis, serão guardados e ficarão disponíveis para retirada, por até 10 (dez) dias caso o responsável manifeste interesse em buscá-lo. Os objetos perecíveis serão descartados, após a saída dos hóspedes.

- Toda a louça cedida pelo locador deverá ser lavada e guardada em seus devidos lugares.

- Os eletrodomésticos deverão ser retirados da tomada, após utilização.

- Tenha cuidado ao manusear tomadas, eletrodomésticos, utensílios de cozinha, forno e fogão.

- O LOCATÁRIO caso não contratado o ESPAÇO NOIVA será fechado, caso haja a permanência do mesmo dentro das acomodações.

- O LOCATÁRIO fica ciente sobre a organização da SUÍTE NUPCIAL, caso seja contratada a pernoite, esta, feito sob responsabilidade do gerente do salão e assessoria. A organização consiste em, arrumar a cama, dobrar e guardar as roupas, checagem do ar, banheiros, toalhas e frigobar.

- Não retirar as chaves de suas respectivas fechaduras, a perda delas, acarretará cobranças.

- A consumação do frigobar será cobrada.

- Caso o locatário vier a trazer seu pet, e porventura este sujar ou danificar móveis e objetos, os custos serão repassados ao locatário após o evento.

- É expressamente proibida a entrada de pessoas não autorizadas na denominada "sala do cerimonial".

- É expressamente proibido manusear produtos de limpeza que estejam dentro da dispensa e itens de enxoval sem licença do gerente de evento.

II - CAPACIDADE E SEGURANÇA:

- A lotação do salão são de 400 (quatrocentas) pessoas acomodadas e 602 (seiscentos e duas) pessoas totalizando lotação máxima. Dessa maneira, ciente, compromete-se o LOCATÁRIO a não exceder, em hipótese alguma, a lotação fixada. Eventual infração provocará responsabilidade civil e criminal decorrente do excesso praticado.

- As normas de segurança estarão afixadas no salão e dependências de acesso conforme prescrito pelos órgãos competentes. É imprescindível que o LOCATÁRIO exerça junto a seus convidados o respeito a tais normas de segurança.

- A LOCADORA poderá exigir a presença de um fiscal zelador para observância das normas pelo que concorda expressamente o LOCATÁRIO. Como responsável integral, o LOCATÁRIO nomeará um de seus convidados para receber as eventuais solicitações do fiscal nomeado pela LOCADORA.

- É obrigação do LOCATÁRIO buscar as devidas e necessárias licenças para a realização do evento. Ainda se responsabilizará pela apresentação aos órgãos competentes de toda e qualquer documentação pertinente ao evento, como autorizações, alvarás, recolhimentos de taxas ou tributos relacionados a prestação de serviços contratados pelo LOCATÁRIO e outros que julgarem necessários a realização do evento.

III - DECORAÇÃO:

- O LOCATÁRIO, caso implemente decoração no evento, compromete-se a decorar o(s) ambiente(s) locado(s) de forma a não prejudicar as normas de segurança ou danificá-lo. Ainda, ao final do evento, terá prazo de 2 horas para retirar tal decoração. Se a LOCADORA tiver que fazê-lo, por omissão do LOCATÁRIO, será cobrada multa de 10% do valor total da locação.

- Não será permitido o uso de tochas, fogos de artifício ou qualquer outro artefato que não atenda as normas de segurança regidas pelo corpo de bombeiros e demais órgãos competentes, que possam vir a causar incêndio.

IV - SOM:

- O limite de decibéis autorizado pelos órgãos reguladores deverá ser respeitado durante a realização do evento, sob pena de interrupção da fonte geradora e cabimento de multas que serão imputadas ao LOCATÁRIO.

V - ECAD:

- Em caso de haver execução musical no evento, será cobrada do LOCATÁRIO, a taxa correspondente estipulada pelo ECAD a qual deverá ser paga quando do término da realização do mesmo.

VI - OBRIGAÇÕES EXCLUSIVAS DO LOCATÁRIO:

- Cuidar e zelar pela total conservação do imóvel locado e todos os seus acessórios, assumindo a total responsabilidade em indenizar ao Locador por todo e qualquer dano resultante da utilização do imóvel;

- Buscar as devidas e necessárias licenças para a realização da festa ou evento que for patrocinar na utilização do imóvel locado;

- Utilizar o imóvel com responsabilidade, devendo respeitar seu tamanho, com relação ao limite de pessoas que comporta, sendo 400 (quatrocentas) pessoas sentadas;

- Contratar empresa de segurança, cadastrada no DPF e demais órgãos competentes, com o número mínimo de 1 (um) segurança para cada 100 (cem) convidados; e 1 (um) banheirista para a limpeza durante o evento dos banheiros sociais e de serviço;

- É necessária a contratação de vassourinha para o evento para a realização da limpeza imediata de eventuais derramamentos de alimentos ou líquidos, visando prevenir acidentes, quedas e assegurar a segurança e conforto dos convidados durante o evento.

- Responsabilizar-se por eventual taxa devida ao ECAD - Escritório Central de Arrecadação e Distribuição - Direitos Autorais, em caso de utilização de som no evento e apresentar o comprovante de pagamento a LOCADORA;

- Responsabilizar-se pela apresentação aos órgãos competentes, como autorizações, alvarás do evento, recolhimentos de taxas ou tributos relacionados a prestação de serviços contratados pelo LOCATÁRIO e outros que julgarem necessários a realização do evento;

- Responsabilizar-se por todo e qualquer fato e/ou evento, quer seja ele oriundo de força maior, caso fortuito ou qualquer outra perturbação de ordem pública, que prejudique a utilização do imóvel ora locado;

- Não mudar a destinação do imóvel, ao propósito para o qual foi contratado, sem a devida e expressa concordância da LOCADORA;

- Cuidar para que seu pessoal (convidados, prestadores de serviços, etc.) não entre em outras áreas que fujam da parte ora locada, ficando a LOCADORA desde já autorizada a retirar quem quer que seja. Portanto, o LOCATÁRIO não poderá permitir o acesso a tais áreas (escritórios administrativos e depósitos fechados e outros designados pela LOCADORA);

- São expressamente proibidas a entrada e saída de pessoas pelas portas de emergência antes ou durante o evento. Tais portas devem ser usadas apenas em situações emergenciais;

- Cuidar para que seus aparelhos de som, equipamento e caixas ocupem somente o ambiente interno do salão;

- Responsabilizar-se pelos níveis de som, em decibéis, desenvolvidos durante a locação;

- Responsabilizar-se única e exclusivamente, por todo material e pessoal que utilizará em seu evento, uma vez que cabe a LOCADORA somente a locação do imóvel;

- Não sublocar, ceder ou emprestar, a qualquer título, oneroso ou gratuito, em nenhuma hipótese, o imóvel ora locado;

- Responsabilizar-se por qualquer dano ou furto praticado e/ou ocorrido no imóvel locado, sejam eles de propriedade da LOCADORA ou não (bens de terceiros), bem como em seus acessórios, ocorridos em todo o período da locação (incluídos os períodos de preparação e desmontagem);

- Contratar ambulância e demais serviços médicos que venham a ser necessários para a realização do evento;

- Não cozinhar, lavar pratos, talheres, copos ou outros utensílios de cozinha fora do restaurante/cozinha; não preparar bebidas fora do bar e não realizar frituras fora da copa;

- Proibir expressamente que fumem dentro do imóvel, sob pena de responsabilizar-se pela indevida ocorrência (Lei n° 13.541, de 7 de maio de 2009: "Fica proibido no território do Estado de São Paulo, em ambientes de uso coletivo, públicos ou privados, o consumo de cigarros, cigarrilhas, charutos ou de qualquer outro produto fumígeno, derivado ou não do tabaco. Aplica-se o disposto no caput deste artigo, aos recintos de uso coletivo, total ou parcialmente fechados em qualquer de seus lados por parede, divisória, teto ou telhado, ainda que provisórios, onde haja permanência ou circulação de pessoas");

- Proibir a realização de qualquer show, apresentação ou utilização de objetos que utilizem fogo, de modo a garantir a integridade do imóvel locado e segurança dos convidados;

- Comunicar com antecedência a necessidade de realizar ensaios, agendando-os, o que será permitido pela LOCADORA de acordo com a disponibilidade de salão;

- Nos ensaios, as obrigações e responsabilidades do LOCATÁRIO serão as mesmas constantes do presente contrato;

- Responsabilizar-se pela proibição de oferecimento de bebidas alcoólicas para menores de 18 (dezoito) anos, sob pena de responder pela indevida ocorrência;

- Aos Locatários, que contratarem aquele que ofertará apenas a mão de obra de buffet, declara ciente sobre a limpeza da cozinha pós evento, e recolhimento de lixo dentro do salão (como copos, taças, guardanapos, forminhas de doces, entre outros).

VII - OBRIGAÇÕES PÓS-EVENTO:

Caso a cozinha e suas dependências não sejam entregues nas mesmas condições de limpeza, organização e conservação em que foram disponibilizadas ao LOCATÁRIO, este ficará responsável pelo pagamento de taxa de utilização e limpeza no valor de R$ 800,00 (oitocentos reais).

Parágrafo único. Considera-se descarte inadequado de resíduos, para todos os fins deste contrato, incluindo, mas não se limitando a:

- (i) utilização de sacos de lixo inadequados, frágeis ou não reforçados;

- (ii) ausência de fechamento adequado dos sacos;

- (iii) descarte de resíduos ou restos de alimentos diretamente no container de lixo, sem acondicionamento apropriado;

- (iv) despejo de resíduos a granel ou fora dos recipientes apropriados.

Na ocorrência de qualquer das hipóteses acima, será aplicada multa ao LOCATÁRIO no valor de R$ 500,00 (quinhentos reais), por ocorrência constatada.

Em caso de descumprimento de quaisquer das obrigações previstas nesta cláusula, o LOCATÁRIO ficará ainda sujeito ao pagamento de multa adicional correspondente a 10% (dez por cento) do valor total do contrato, por infração, sem prejuízo do ressarcimento integral de eventuais danos causados, os quais serão apurados após vistoria realizada ao término do evento.

Obs. Tendo em vista a existência de materiais disponibilizados pela LOCADORA, em valor superior ao do presente contrato, eventual reparação dos danos, que se dará mediante apresentação de orçamento por parte da CONTRATADA, não se limitará ao valor do contrato.

A LOCADORA fornecerá gás de cozinha.

O presente contrato, juntamente com o anexo, contém {{contrato.paginas_extenso}} páginas.`;

/** Campos que podem ser usados no modelo (aparecem como ajuda em Configurações). */
export const CONTRACT_FIELDS: [string, string][] = [
  ['empresa.razao', 'Razão social da empresa'],
  ['empresa.cnpj', 'CNPJ da empresa'],
  ['empresa.endereco', 'Endereço da empresa'],
  ['empresa.cidade', 'Cidade/UF da empresa (ex.: Limeira - SP)'],
  ['empresa.cidade_curta', 'Só o nome da cidade (ex.: Limeira)'],
  ['empresa.representante', 'Representante legal da empresa'],
  ['empresa.representante_rg', 'RG do representante'],
  ['empresa.representante_cpf', 'CPF do representante'],
  ['empresa.dados_pagamento', 'Dados bancários / PIX'],
  ['locatario.qualificacao', 'Texto completo do locatário (PF ou empresa com representante)'],
  ['locatario.nome', 'Nome / razão social do cliente'],
  ['locatario.documento', 'CPF ou CNPJ do cliente'],
  ['locatario.assinante', 'Quem assina pelo cliente'],
  ['evento.nome', 'Nome do evento'],
  ['evento.tipo', 'Tipo do evento'],
  ['evento.data', 'Data do evento (11/12/2026)'],
  ['evento.dia_semana', 'Dia da semana (sexta-feira)'],
  ['evento.inicio', 'Horário de início'],
  ['evento.fim', 'Horário de término'],
  ['evento.convidados', 'Nº de convidados (58)'],
  ['evento.convidados_extenso', 'Convidados por extenso (58 (cinquenta e oito))'],
  ['evento.duracao_extenso', 'Duração em horas por extenso (6 (seis))'],
  ['contrato.numero', 'Número do contrato / pedido'],
  ['contrato.itens', 'Serviços contratados, com descrição'],
  ['contrato.valor', 'Valor total (R$ 3.000,00)'],
  ['contrato.valor_extenso', 'Valor por extenso (três mil reais)'],
  ['contrato.data_extenso', 'Data do contrato (28 de outubro de 2026)'],
  ['contrato.paginas_extenso', 'Nº de páginas do PDF (07 (sete))'],
];

const WEEKDAY = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const dateLong = (iso: string) => { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${d} de ${MONTHS[m - 1]} de ${y}`; };
const weekdayOf = (iso: string) => (iso ? WEEKDAY[new Date(`${iso}T12:00:00`).getDay()] : '');

/** Horas entre início e fim (passando da meia-noite), arredondado. */
export function hoursBetween(start: string, end: string) {
  if (!start || !end) return 0;
  const [h1, m1] = start.split(':').map(Number), [h2, m2] = end.split(':').map(Number);
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins <= 0) mins += 24 * 60;
  return Math.round(mins / 60);
}

/** Texto do locatário: pessoa física ou empresa com representante. Partes vazias ficam de fora. */
function qualificacao(c: Client | undefined) {
  if (!c) return '________________';
  const addr = [c.address, c.city].filter(Boolean).join(', ');
  if (c.kind === 'PJ') {
    const rep = c.repName
      ? ` e representada neste ato por **${c.repName}**${c.repRg ? ` portador(a) do RG ${c.repRg}` : ''}${c.repCpf ? ` e inscrito(a) no CPF nº ${c.repCpf}` : ''}${c.repAddress ? `, residente e domiciliado(a) na ${c.repAddress}` : ''}`
      : '';
    return `a empresa **${c.name}**${c.doc ? `, inscrita no CNPJ nº ${c.doc}` : ''}${addr ? `, com sede na ${addr}` : ''}${rep}`;
  }
  return `**${c.name}**${c.rg ? `, portador(a) do RG nº ${c.rg}` : ''}${c.doc ? `${c.rg ? ' e' : ','} inscrito(a) no CPF nº ${c.doc}` : ''}${addr ? `, residente e domiciliado(a) na ${addr}` : ''}`;
}

/** Valores de todos os campos {{…}} para um contrato. */
export function contractFields(k: Contract, client: Client | undefined, company: Company, total: number, pages = 0): Record<string, string> {
  const hours = k.durationHours || hoursBetween(k.startTime, k.endTime) || 6;
  const itens = k.items.filter((i) => i.description.trim() || i.price).map((i) => {
    const head = `**${String(i.qty).replace('.', ',')} un ${i.description.trim()} (${brl(i.qty * i.price)})**`;
    return i.details?.trim() ? `${head} ${i.details.trim().replace(/\s*\n\s*/g, ' ')}` : head;
  }).join('; ');
  const disc = k.discount ? ` Desconto concedido: ${brl(k.discount)}.` : '';
  return {
    'empresa.razao': company.legalName || company.name,
    'empresa.cnpj': company.cnpj,
    'empresa.endereco': company.address,
    'empresa.cidade': company.city,
    'empresa.cidade_curta': (company.city || '').split(/\s*[-/]\s*/)[0],
    'empresa.representante': company.repName,
    'empresa.representante_rg': company.repRg,
    'empresa.representante_cpf': company.repCpf,
    'empresa.dados_pagamento': company.paymentInfo,
    'locatario.qualificacao': qualificacao(client),
    'locatario.nome': client?.name ?? '',
    'locatario.documento': client?.doc ?? '',
    'locatario.assinante': (client?.kind === 'PJ' && client.repName) || client?.name || '',
    'evento.nome': k.title || k.eventType,
    'evento.tipo': k.eventType,
    'evento.data': dateBR(k.eventDate),
    'evento.dia_semana': weekdayOf(k.eventDate),
    'evento.inicio': k.startTime,
    'evento.fim': k.endTime,
    'evento.convidados': String(k.guests || ''),
    'evento.convidados_extenso': k.guests ? numExtenso(k.guests) : '____',
    'evento.duracao': String(hours),
    'evento.duracao_extenso': numExtenso(hours),
    'contrato.numero': String(k.number || ''),
    'contrato.itens': `${itens}.${disc}`.replace(/\.\./g, '.'),
    'contrato.valor': brl(total),
    'contrato.valor_extenso': reaisExtenso(total),
    'contrato.data_extenso': dateLong(k.contractDate || k.signedAt || k.createdAt),
    'contrato.paginas': String(pages).padStart(2, '0'),
    'contrato.paginas_extenso': pages ? numExtenso(pages, 2) : '__',
    'contrato.parcelas_qtd': `${k.installments.length} (${extenso(k.installments.length)})`,
  };
}

/** Troca os {{campos}}. Campo vazio vira uma linha para preencher à mão. */
export function fillTemplate(text: string, fields: Record<string, string>) {
  return text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key: string) => {
    const v = fields[key];
    return v === undefined ? `{{${key}}}` : v.trim() ? v : '________________';
  });
}

/** O texto usa o modelo com campos? (contratos antigos guardavam só as cláusulas) */
export const isTemplate = (text: string) => /\{\{\s*[\w.]+\s*\}\}|\[\[/.test(text);
