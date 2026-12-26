# Meu controle financeiro

Aplicação web para editar lançamentos, revisar faturas e baixar uma cópia atualizada da planilha.

Todo o processamento ocorre no navegador. Não há backend, API própria, banco de dados, analytics nem armazenamento permanente. A planilha e as faturas não são enviadas para terceiros.

## Modelos compatíveis

- Planilha 1 combina abas mensais e a aba Parcelas.
- Planilha 2 usa Data, Tipo, O que, Quanto e Quem, com totais mensais por pessoa.

A documentação detalhada está em [docs/estrutura-fontes.md](docs/estrutura-fontes.md).

## Funcionalidades

- Upload local da planilha `.xlsx`.
- Validação da estrutura esperada.
- Dashboard com gasto mensal, gastos à vista, parcelas ativas, histórico mensal e distribuição por cartão.
- Busca, filtros, ordenação, inclusão, edição e exclusão de lançamentos.
- Gestão separada de parcelas ativas e encerradas.
- Criação manual de um novo mês a partir do modelo mensal mais recente.
- Leitura automática das faturas Bradesco e Mercado Pago.
- Revisão obrigatória antes da importação.
- Criação automática da aba de competência quando uma fatura é importada para um mês ainda ausente.
- Edição de data, descrição, cartão, parcela, destino e valor durante a revisão.
- Detecção de possíveis duplicidades por data, valor, cartão, parcela, descrição e componentes de fórmulas agregadas.
- Alerta ao recarregar ou fechar a página com alterações ainda não exportadas.
- Exportação sobre o pacote Open XML original.
- Funcionamento responsivo e compatível com hospedagem estática.

## Privacidade e estado

O fluxo é:

```text
arquivo local → memória do navegador → edição → download
```

O app não usa `localStorage`, cookies de dados financeiros, IndexedDB ou qualquer persistência remota. Recarregar ou fechar a página remove o estado da sessão. O arquivo baixado continua sendo a fonte oficial.

## Instalação

Requisitos: Node.js 22 ou superior e npm 10 ou superior.

```bash
npm install
npm run dev
```

Abra o endereço local exibido no terminal.

## Verificações

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

Os testes usam dados fictícios gerados em memória.

## Build de produção

```bash
npm run build
```

O conteúdo estático é gerado em `dist/`. O `base` relativo do Vite permite publicar o app em um subdiretório do GitHub Pages sem informar antecipadamente o nome do repositório.

## Publicação no GitHub Pages

O projeto já aponta para [Roger-iin/finance](https://github.com/Roger-iin/finance). A publicação usa a branch `main` e envia somente o conteúdo de `dist/`. O endereço padrão é [roger-iin.github.io/finance/](https://roger-iin.github.io/finance/).

### 1. Configurar uma vez no GitHub

1. Abra [Settings → Pages](https://github.com/Roger-iin/finance/settings/pages) com acesso de administrador.
2. Em **Build and deployment → Source**, selecione **GitHub Actions**. Deixe **Custom domain** vazio para usar o endereço padrão.
3. Em [Settings → Actions → General](https://github.com/Roger-iin/finance/settings/actions), confira se as ações oficiais do GitHub estão permitidas. O workflow já declara as permissões de publicação. Não é preciso criar tokens, cadastrar secrets ou escolher uma pasta de publicação.
4. Se o repositório for privado, confira se o plano permite Pages. Revise a visibilidade do site e do código antes de publicar. Mantenha planilhas e PDFs pessoais fora do Git e da pasta `public/`, pois o Vite copia essa pasta para o site.

### 2. Enviar as alterações

No PowerShell, dentro da pasta do projeto, confirme que está na branch `main` e revise os arquivos antes de confirmar o commit.

```powershell
git status -sb
git add .github/workflows/deploy.yml .gitignore README.md package.json src tests docs
git diff --cached --stat
git commit -m "Adiciona segundo modelo de planilha e prepara publicação no Pages"
git push origin main
```

Se a branch for protegida, envie as mudanças em uma branch de trabalho e abra um pull request para `main`. A publicação começa após o merge.

### 3. Conferir a publicação e atualizar o site

1. Abra [Actions → Publicar no GitHub Pages](https://github.com/Roger-iin/finance/actions/workflows/deploy.yml) e selecione a execução do último commit.
2. Aguarde **build** e **deploy** ficarem verdes. Abra o link exibido em **deploy** e confirme que aparecem Planilha 1 e Planilha 2.
3. Cada novo push em `main` publica uma atualização. Para repetir sem novo commit, use **Run workflow → main → Run workflow**.

Se o build falhar, abra a primeira etapa vermelha. Para reproduzir localmente com Node.js 24, execute `npm ci`, `npm run lint`, `npm run test:ci` e `npm run build`. O comando `test:ci` executa toda a suíte com dados fictícios. Se o deploy falhar, confira a fonte GitHub Actions e eventuais restrições do ambiente `github-pages` em Settings → Environments. Em caso de erro 404, use o endereço informado pelo deploy e confira o caminho `/finance/`.

[Documentação do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## Como a importação da planilha funciona

1. O arquivo é lido por SheetJS somente em memória.
2. O parser valida as abas mensais e os cabeçalhos do modelo escolhido. A Planilha 1 também exige a aba `Parcelas`.
3. Células são transformadas no modelo interno tipado `Transaction`.
4. A interface trabalha somente com esse modelo.
5. Na exportação, as alterações voltam às células corretas.

Datas de compra e competência são campos separados porque as compras de uma fatura podem ocorrer no mês anterior ao vencimento.

## Como a exportação preserva o arquivo

Na Planilha 1, o download sem edições preserva os bytes originais. Na Planilha 2, o aplicativo atualiza os quadros de gastos por pessoa mesmo sem edições. Ao criar um mês, ele copia a aba mais recente e limpa a área de lançamentos do modelo escolhido.

Textos novos usam células `inlineStr`, portanto a tabela original de textos compartilhados não precisa ser reescrita. As propriedades de cálculo são marcadas para que o Excel recalcule os totais ao abrir o arquivo.

## Como as faturas são detectadas

O registro de parsers fica em `src/features/invoices/registry.ts`.

Cada parser implementa:

```ts
interface InvoiceParser {
  id: string;
  name: string;
  canParse(text: string): boolean;
  parse(fileName: string, document: PdfDocumentText): ParsedInvoice;
}
```

- `bradesco.ts` identifica `Fatura Mensal`, Bradesco e a seção de lançamentos. Pagamentos negativos são ignorados.
- `mercadoPago.ts` identifica Mercado Pago, `Detalhes de consumo` e blocos de cartão Visa. Pagamentos e créditos anteriores aos cartões são ignorados.

Os totais extraídos são comparados com o total de compras/consumos quando essa informação está disponível.

## Adicionar um novo parser de fatura

1. Crie um arquivo em `src/features/invoices/parsers/`.
2. Implemente `InvoiceParser`.
3. Faça `canParse` usar marcas estáveis e exclusivas do documento.
4. Normalize cada compra para `InvoiceTransaction`.
5. Exclua pagamentos, créditos, totais, juros e mensagens.
6. Registre o parser em `invoiceParsers`.
7. Adicione testes com uma fixture local, sem incluir dados financeiros no repositório público.

## Testes críticos

A suíte cobre:

- estrutura, abas e campos dos dois modelos;
- normalização de datas, valores e parcelas;
- leitura de compras Bradesco;
- leitura de múltiplos cartões Mercado Pago;
- detecção de duplicidades;
- exportação sem alterações com igualdade byte a byte;
- exportação com alteração limitada à aba esperada e às propriedades de recálculo.

## Limitações conhecidas

- Novas abas mensais são criadas somente a partir de uma planilha compatível já carregada. O modelo usado é a aba mensal de competência mais recente.
- PDFs digitalizados como imagem, protegidos por senha ou com layout diferente precisam de um parser próprio. Não há OCR nem envio para serviços externos.
- O navegador não executa o mecanismo completo de fórmulas do Excel. O dashboard calcula seus próprios indicadores e o Excel recalcula a planilha ao abri-la.
- Se um valor que originalmente era uma fórmula manual for editado, somente essa célula passa a conter o novo valor numérico. As outras fórmulas permanecem intactas.
- A planilha não contém categorias. Categorização por categoria fica desativada até que uma coluna real seja adicionada ao arquivo-fonte.
- O sistema sinaliza duplicidades, mas deixa a decisão final com o usuário.
