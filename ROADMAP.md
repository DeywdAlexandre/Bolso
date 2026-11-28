# 🗺️ Roadmap de Planos Futuros: Projeto Prisma

Este documento registra todas as ideias, melhorias arquiteturais e funcionalidades mapeadas para expansão do **Prisma**. Qualquer agente ou desenvolvedor que retomar o projeto deve consultar este arquivo para dar continuidade aos planos acordados.

---

## 📌 1. Módulo de Plantões & Rotina Profissional — ✅ Implementado

### 🔄 Troca e Permuta de Plantões (`lib/shiftSwaps.ts`, `components/shifts/ShiftSwapsSection.tsx`)
*   [x] Cadastrar permutas vinculadas ao colega (`owed_to_me` vs `i_owe`, carga horária, data e observação).
*   [x] Painel visual **"Me devem"** vs **"Eu devo"** com saldo de horas e quitação com 1 toque.
*   [x] Ferramentas no Finn (`list_shift_swaps`, `add_shift_swap`, `settle_shift_swap`).

### ⏳ Rastreio de Plantões Atrasados / A Receber (`components/shifts/ShiftReceivablesSection.tsx`)
*   [x] Aba **"A Receber"** com plantões extras já realizados e ainda não pagos.
*   [x] Filtro por local de trabalho / hospital / pagador e total acumulado por pagador.
*   [x] Destaque automático de atraso (+30 dias ou prazo estourado) e aviso no briefing matinal do Finn.

---

## 📈 2. Previsibilidade Financeira & Fluxo de Caixa Futuro — ✅ Implementado

### 🔮 Saldo Futuro Projetado (30, 60 e 90 Dias) (`lib/cashflowForecast.ts`, `app/forecast.tsx`)
*   [x] Projeção cruzando faturas futuras do cartão, fixos recorrentes, plantões extras a receber e parcelas de empréstimos.
*   [x] Tela dedicada com cards de 30/60/90 dias, curva SVG de saldo, alerta de saldo negativo e linha do tempo.
*   [x] Ferramenta `get_cashflow_forecast` no Finn + alerta no briefing matinal.

---

## 🎯 3. Orçamentos & Tetos Mensais (Budgeting) — ✅ Implementado

### 📊 Limite de Gastos por Categoria (`lib/budgets.ts`, `hooks/state/useBudgetsState.ts`, `app/budgets.tsx`)
*   [x] Cadastro de tetos mensais por categoria de despesa com persistência offline e backup.
*   [x] Barra de progresso visual Verde (<80%) → Amarelo (80–99%) → Vermelho (≥100%).
*   [x] Ferramentas no Finn (`list_budgets`, `set_budget`, `remove_budget`) + alerta proativo no briefing matinal aos 80%.

---

## 📄 4. Contracheque, Holerite & Descontos em Folha

### 💼 Gestão de Salário Real & Consignados
*   **Funcionalidade**:
    *   Registro de salário bruto vs líquido.
    *   Controle de empréstimos consignados e pagamentos debitados em folha (*Pag Deb Folha*).
    *   Separação clara entre o que cai líquido na conta e os descontos na fonte (previdência, imposto de renda, planos).

---

## 📥 5. Facilidade de Entrada de Dados & Conciliação

### 🏦 Importação de Extratos Bancários (.OFX / CSV)
*   **Funcionalidade**:
    *   Permitir importar arquivos `.OFX` (padrão de extrato de todos os bancos brasileiros: Nubank, Inter, Itaú, BB).
    *   Conciliação automática: identificar o que já foi lançado e sugerir criar apenas transações novas com 1 toque.

### 🏷️ Tags de Projetos Especiais (Ex.: `#viagem`, `#reforma`)
*   **Funcionalidade**:
    *   Adicionar campo de tags na transação para consolidar custos que cruzam várias categorias em um único evento.

---

## 🛠️ 6. Melhorias Técnicas Contínuas

*   [x] **Segurança de Timezone**: Padronização de `format.ts`, `recurring.ts`, `history.tsx`, `cards/import.tsx`, `goals/[id].tsx`, `loans/agenda.tsx`, `loans/loan-detail/[id].tsx` e handlers da IA.
*   [x] **Typecheck Monorepo**: Tipagens do `mockup-sandbox` ajustadas e `pnpm run typecheck` zerado na raiz do monorepo.
*   [x] **Resiliência & Performance**: `undoCardImport` em batch, `applyRecurring` puro, aviso de erro no `saveJson`, timeout `AbortController` no OpenRouter, busca textual + `FlatList` no extrato, memoização dos hooks de estado e modularização de `shifts.tsx` e `loans/loan-detail/[id].tsx`.
