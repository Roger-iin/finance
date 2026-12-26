# Modelos de planilha e formatos de fatura

## Planilha 1

### Aba Parcelas

- `A1:E1`: título mesclado `Contas`.
- `A2:E2`: cabeçalhos `Produto`, `Parcelas`, `Cartão`, `Valor`, `Pagamento até`.
- `A3:E...`: parcelas e cobranças recorrentes ainda ativas.
- `B`: usa rótulos como `02/02`, `06/24` e `Anual`.
- `E`: usa uma data mensal com formato `mmm-yy` ou o texto `Sempre`.
- `H:I`: resumos calculados. `H5` soma `D3:D997`; `I12:I18` agrupam valores por cartão e `I19:I20` somam grupos.
- `L1:Q1`: título `Contas Pagas`.
- `L2:Q2`: cabeçalhos `Produto`, `Parcelas`, `Cartão`, `Valor`, `Valor total`, `Mês`.
- `L3:Q...`: arquivo histórico de parcelamentos encerrados.
- `P`: fórmula por linha `O × M`.
- `Q`: mês final do parcelamento quando disponível.

Um novo parcelamento deve ser acrescentado na primeira linha livre após o último registro ativo em `A:E`, mantendo os estilos das colunas. Um registro encerrado pertence à área `L:Q`. O aplicativo não move registros automaticamente entre essas áreas porque a planilha não contém uma regra verificável para essa transição.

### Abas mensais

Cada aba mensal segue o mesmo desenho:

- `A1:D1`: título mesclado `Contas a vista`.
- `A2:D2`: cabeçalhos `Data`, `Produto`, `Cartão`, `Valor`.
- `A3:D...`: despesas da fatura/competência. A data pode ser `-` para valores agregados.
- `D`: pode conter valor numérico ou fórmula manual de soma, como o agrupamento de abastecimentos.
- `H:I`: total à vista e divisão de valores devidos por outras pessoas.
- `J`: total a pagar do mês.
- `L:M`: composição do total, salário, sobra, observações e valores realmente pagos.

As datas dos lançamentos normalmente pertencem ao ciclo anterior, enquanto o nome da aba representa o mês de vencimento/controle. Por isso o modelo interno mantém separadamente `data da compra` e `competência`.

Novos gastos à vista devem ser anexados em `A:D` na aba da competência escolhida. Quando a competência ainda não existe, o sistema cria a aba na ordem cronológica, copiando a aba mensal mais recente e limpando somente os lançamentos em `A:D`. Abas existentes não são renomeadas nem reordenadas.

### Campos disponíveis

A planilha não possui coluna de categoria, tipo de receita/despesa, conta bancária ou observação por lançamento. Consequentemente, o aplicativo não grava campos fictícios. Os filtros e indicadores usam os campos reais: data, descrição/produto, cartão, valor, competência e parcela.

## Planilha 2

Cada aba mensal usa as colunas B a F para Data, Tipo, O que, Quanto e Quem. O aplicativo recalcula os quadros individuais na coluna H ao exportar.

## Faturas

- Bradesco usa a seção Histórico de Lançamentos e parcelas no formato nn/nn.
- Mercado Pago agrupa as compras por cartão e usa o formato Parcela n de n.
- Pagamentos, créditos e totais ficam fora dos lançamentos.

## Estratégia de preservação

Na Planilha 1, sem alterações, a exportação devolve exatamente os bytes do arquivo importado. Com alterações, o aplicativo mantém o pacote Open XML original e modifica somente as células correspondentes aos lançamentos, preservando as demais partes do arquivo. Células de texto novas usam `inlineStr`, evitando reescrever a tabela global de textos. Fórmulas fora das regiões editadas, estilos, mesclagens, larguras e configurações de impressão permanecem intactos.

O Excel recalcula as fórmulas ao abrir o arquivo atualizado. Bibliotecas executadas no navegador não reproduzem integralmente o mecanismo de cálculo do Excel, portanto a prévia do aplicativo calcula seus próprios indicadores a partir do modelo interno.
