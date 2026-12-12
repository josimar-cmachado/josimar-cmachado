# RodaLucro (nome provisório): MVP

App para motoristas de aplicativo descobrirem **quanto lucram de verdade**: faturamento menos combustível, desgaste do carro, custos fixos rateados e gastos do dia.

Esta é a versão do **teste beta**: um PWA (app web instalável) que funciona offline e guarda todos os dados **somente no aparelho** do motorista.

## O que já faz

| Área | Funcionalidades |
|---|---|
| Cadastro inicial | Carro (consumo estimado, odômetro), custos fixos (aluguel/financiamento, seguro, celular), plataformas, dias por semana, meta, reserva de manutenção |
| Turno | Iniciar com 1 toque; encerrar com km final, ganhos por plataforma, nº de corridas (opcional) e gastos do dia; ajuste de horário caso o motorista tenha esquecido de iniciar |
| Lucro | Lucro do dia, da semana e do mês; ganho/km, custo/km, lucro/hora; meta diária com quanto falta; comparação com a média dos últimos 30 dias |
| Abastecimento | Preenche 2 de 3 campos (valor, preço, litros); tanque cheio; "esqueci o anterior"; consumo real por trecho |
| Vale a pena? | Calculadora de corrida com veredito verde/amarelo/vermelho com base no custo real do motorista |
| Manutenção | Lembretes por km com barra de progresso (óleo e pneus pré-cadastrados) |
| Relatórios | Semana/mês, comparativo de plataformas, ganho por corrida, tendência das últimas 8 semanas |
| Beta | Eventos de uso locais (sem valores financeiros) exportáveis, botão de feedback, backup/restauração em arquivo |

## Regras de cálculo

- **Lucro** = faturamento − (km × combustível por km) − (km × reserva de manutenção) − (custos fixos por dia trabalhado × dias trabalhados) − gastos do dia.
- **Combustível por km** = preço médio por litro dos últimos 5 abastecimentos ÷ consumo médio. Enquanto não houver histórico, usa os valores do cadastro.
  - Regime de competência: o combustível entra pelos km rodados, e não pela data do abastecimento.
  - Consequência: quando o consumo ou o preço médio mudam, o lucro de dias anteriores é recalculado com o custo atual. Isso é aceitável no beta. Para "congelar" o histórico, a versão seguinte deve gravar o custo por km em cada turno ao encerrá-lo.
- **Consumo**: só entre dois abastecimentos de tanque cheio. Os parciais no meio somam litros. Um trecho com "esqueci o anterior" é descartado. A média é ponderada (km totais ÷ litros totais) dos últimos 6 trechos.
- **Custos fixos por dia** = custos semanais (mensais × 12 ÷ 52) ÷ dias planejados por semana. É cobrado uma vez por dia trabalhado, mesmo com vários turnos.
- **Manutenção registrada como gasto** não é descontada de novo, porque já está coberta pela reserva por km.
- **Vale a pena?** Vermelho: não paga combustível + desgaste. Amarelo: paga, mas fica abaixo do custo total por km (incluindo fixos ÷ km médios por dia). Verde: cobre tudo.

Toda a lógica está em `src/domain/calc.ts`, com testes em `src/domain/calc.test.ts`.

## Rodar localmente

Requer Node.js 20 ou superior.

```bash
cd motorista-app
npm install
npm run dev        # desenvolvimento em http://localhost:5173
npm test           # testes do núcleo de cálculo
npm run build      # gera a versão final em dist/
npm run preview    # serve a versão final em http://localhost:4173
```

## Publicar para o beta

O conteúdo de `dist/` é um site estático. Pode ser hospedado em qualquer serviço de páginas estáticas com HTTPS (GitHub Pages, Netlify, Vercel, Cloudflare Pages). O HTTPS é obrigatório para instalar o app e funcionar offline.

No Android, o participante abre o link no Chrome e toca em **"Instalar app"** ou **"Adicionar à tela inicial"**.

## Estrutura

```
src/
  domain/    regras de negócio puras (cálculos, datas, formatação) + testes
  data/      banco local (IndexedDB via Dexie), backup, eventos de uso
  ui/        componentes visuais e navegação
  screens/   telas
```

## Limitações conhecidas (para as próximas versões)

- Um veículo por aparelho
- Sem sincronização na nuvem: se o aparelho for perdido sem backup, os dados se perdem
- Km por plataforma não são separados, então não há ganho/km por plataforma
- Lembretes só aparecem dentro do app (sem notificação push)
- O lucro histórico é recalculado quando o custo por km muda (ver Regras de cálculo)
- Ícone provisório em SVG (algumas versões do Android preferem PNG 192/512 px)
