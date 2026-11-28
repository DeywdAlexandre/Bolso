export type TransactionType = "income" | "expense";

export type Category = {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: TransactionType;
  isDefault?: boolean;
  updatedAt?: string; // ISO
};

export type AccountKind = "bank" | "wallet" | "savings" | "card";

export type PaymentMethod = "pix" | "debit" | "credit" | "cash" | "boleto" | "transfer" | "other";

/** Banco, carteira (dinheiro) ou poupança. O saldo é `initialBalance` + lançamentos da conta desde `balanceDate`. */
export type Account = {
  id: string;
  name: string;
  kind: AccountKind;
  color: string;
  /** Saldo na data `balanceDate` (YYYY-MM-DD). Lançamentos anteriores já estão embutidos nele. */
  initialBalance: number;
  balanceDate: string;
  /** Cartão de crédito: dia em que a fatura fecha (1-31). */
  closingDay?: number;
  /** Cartão de crédito: dia de vencimento da fatura (1-31). */
  dueDay?: number;
  /** Cartão de crédito: limite total. */
  creditLimit?: number;
  archived?: boolean;
  createdAt: string;
  updatedAt?: string; // ISO
};

/** Dinheiro que muda de uma conta para outra (saque, Pix para si mesmo...). Não é gasto nem entrada. */
export type Transfer = {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  date: string;
  note?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

export type Transaction = {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  description: string;
  date: string;
  /** Conta de onde saiu / para onde entrou. Ausente = "Sem conta". */
  accountId?: string;
  paymentMethod?: PaymentMethod;
  /** Compra parcelada: todas as parcelas compartilham o grupo; `installmentIndex` vai de 1 a `installmentTotal`. */
  installmentGroupId?: string;
  installmentIndex?: number;
  installmentTotal?: number;
  recurringId?: string;
  /** Lançamento criado por uma importação de fatura (permite desfazer a importação). */
  importId?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

/** Uma fatura de cartão importada de PDF/imagem: guarda o que foi lido para mostrar faturas pagas e desfazer. */
export type CardImport = {
  id: string;
  cardId: string;
  fileName?: string;
  /** Mês de fechamento da fatura lida (YYYY-MM). */
  invoiceKey: string;
  closingDate?: string;
  dueDate?: string;
  /** A fatura lida já estava paga: nada dela virou gasto. */
  alreadyPaid: boolean;
  /** Total da fatura segundo o PDF. */
  total?: number;
  /** Parcelas de faturas já fechadas (assumidas pagas) que não viraram lançamento: mês (YYYY-MM) → soma. */
  closedParcels: Record<string, number>;
  /** Quantos lançamentos foram criados. */
  count: number;
  createdAt: string;
};

export type Recurring = {
  id: string;
  type: TransactionType;
  amount: number;
  categoryId: string;
  description: string;
  dayOfMonth: number;
  active: boolean;
  accountId?: string;
  paymentMethod?: PaymentMethod;
  isSubscription?: boolean;
  /** Quando ativo, o lançamento é criado automaticamente ao abrir o app no dia do vencimento (ou depois). */
  autoApply?: boolean;
  lastApplied?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

// --- NOVOS TIPOS PARA METAS ---
export type GoalType = "target_value" | "monthly_habit";

export type Goal = {
  id: string;
  name: string;
  type: GoalType;
  targetAmount?: number;
  monthlyAmount?: number;
  targetDate?: string; // ISO
  currentAmount: number;
  isYielding: boolean;
  estimatedYield: number; // Porcentagem mensal (ex: 1.0)
  icon: string;
  color: string;
  notes?: string;
  lastInterestAccrual?: string; // ISO
  createdAt: string;
  updatedAt?: string; // ISO
};

export type GoalDepositType = "deposit" | "yield" | "withdraw";

export type GoalDeposit = {
  id: string;
  goalId: string;
  amount: number;
  type: GoalDepositType;
  date: string;
  notes?: string;
  transactionId?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};
// ------------------------------

export type ThemeMode = "system" | "light" | "dark";

export type TabName = "index" | "finance" | "vehicles" | "goals" | "loans" | "shifts";
export type ModuleTabName = Exclude<TabName, "index">;

export type Settings = {
  model: string;
  currency: string;
  themeMode: ThemeMode;
  biometricsEnabled?: boolean;
  /** Bloqueia prints e oculta o conteúdo do app na tela de apps recentes (Android/iOS). */
  screenPrivacyEnabled?: boolean;
  /** Quando ativo, o Finn lê suas respostas em voz alta (TTS offline pt-BR). */
  finnVoiceEnabled?: boolean;
  /** Chave Pix do usuário para incluir automaticamente nas cobranças de Empréstimos. */
  pixKey?: string;
  /** Conta usada em lançamentos automáticos (fixos, empréstimos, veículos...) quando nenhuma é informada. */
  defaultAccountId?: string;
  /** Últimos valores escolhidos no formulário de lançamento (vêm pré-selecionados). */
  lastAccountId?: string;
  lastPaymentMethod?: PaymentMethod;
  /** Abas fixadas na barra inferior (Início + 2 favoritos; o restante fica no botão Mais). */
  activeTabs?: TabName[];
  /** Módulos ocultos apenas nos widgets da tela Início (continuam acessíveis no menu Mais). */
  hiddenWidgets?: ModuleTabName[];
};

export type ChatRole = "user" | "assistant" | "system" | "tool";

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  toolCalls?: ToolCall[];
  toolCallId?: string;
  name?: string;
  createdAt: number;
};

export type ToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type FuelType = "gasolina" | "etanol" | "diesel" | "gnv" | "flex";

/** Combustível efetivamente colocado em um abastecimento. */
export type FuelUsed = "gasolina" | "gasolina_aditivada" | "etanol" | "diesel" | "gnv";

export type Vehicle = {
  id: string;
  name: string;
  plate?: string;
  year?: number;
  fuelType: FuelType;
  color?: string;
  icon?: string;
  initialOdometer?: number;
  /** Capacidade do tanque em litros (para estimar autonomia e economia por tanque). */
  tankCapacityLiters?: number;
  /** Intervalo padrão entre trocas de óleo em km (ex.: 5000 ou 10000). */
  defaultOilIntervalKm?: number;
  /** Foto do veículo (caminho de arquivo local no app). */
  photo?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

export type VehicleReminderKind =
  | "ipva"
  | "seguro"
  | "licenciamento"
  | "revisao"
  | "pneus"
  | "freios"
  | "filtros"
  | "correia"
  | "bateria"
  | "outro";

/** Vencimento/manutenção de um veículo por data, quilometragem ou ambos (IPVA, seguro, revisão, pneus…). */
export type VehicleReminder = {
  id: string;
  vehicleId: string;
  kind: VehicleReminderKind;
  title: string;
  /** Data de vencimento (YYYY-MM-DD). Opcional quando o lembrete é apenas por km. */
  dueDate?: string;
  /** Quilometragem alvo para alerta (ex.: 50000). */
  dueKm?: number;
  /** Ao concluir, o vencimento avança um ano em vez de encerrar o lembrete. */
  repeatsYearly?: boolean;
  /** Ao concluir, o vencimento por km avança este intervalo (ex.: 10000 km). */
  repeatEveryKm?: number;
  /** Custo estimado (usado como sugestão ao concluir e lançar no extrato). */
  estimatedCost?: number;
  notes?: string;
  /** Preenchido quando um lembrete sem repetição é concluído. */
  doneAt?: string; // ISO
  createdAt: string;
  updatedAt?: string; // ISO
};

export type TankStatus = "full" | "reserve" | "partial";

export type Fueling = {
  id: string;
  vehicleId: string;
  date: string;
  odometer: number;
  liters: number;
  pricePerLiter: number;
  totalCost: number;
  tankStatus: TankStatus;
  /** Combustível abastecido (essencial para carros Flex compararem Gasolina x Etanol). */
  fuelUsed?: FuelUsed;
  /** Nome do posto (opcional, para ranking de preços). */
  station?: string;
  notes?: string;
  expenseTransactionId?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

export type OilChange = {
  id: string;
  vehicleId: string;
  date: string;
  odometer: number;
  nextChangeKm: number;
  cost?: number;
  notes?: string;
  expenseTransactionId?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

export type LoanContact = {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  photo?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

export type LoanType = "monthly_interest" | "fixed_installments";
export type LoanDirection = "lend" | "borrow"; // lend = emprestei, borrow = peguei

export type Loan = {
  id: string;
  contactId: string;
  type: LoanType;
  direction: LoanDirection;
  description: string;
  principalAmount: number;
  interestRate: number; // Porcentagem (ex: 10 para 10%)
  installmentsCount?: number; // Para fixed_installments
  startDate: string;
  status: "active" | "completed";
  initialTransactionId?: string; // ID da transação inicial no extrato principal
  createdAt: string;
  updatedAt?: string; // ISO
};

export type LoanPayment = {
  id: string;
  loanId: string;
  amount: number;
  interestPaid: number;
  principalPaid: number;
  date: string;
  isMainExtratEntry: boolean;
  transactionId?: string; // ID da transação vinculada no extrato principal
  createdAt: string;
  updatedAt?: string; // ISO
};

export type VehicleExpenseCategory =
  | "manutencao"
  | "lavagem"
  | "pneus"
  | "documentacao"
  | "seguro"
  | "pedagio"
  | "acessorios"
  | "outro";

export type VehicleExpense = {
  id: string;
  vehicleId: string;
  date: string;
  description: string;
  amount: number;
  category?: VehicleExpenseCategory;
  odometer?: number;
  transactionId?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

// --- NOVOS TIPOS PARA ESCALAS DE SERVIÇO (SHIFTS) ---
export type ShiftRecurrenceType = "rotative" | "weekly" | "fixed_dates";

export type ShiftRule = {
  id: string;
  name: string;
  type: "ordinary" | "extra";
  value?: number; // Opcional (valor por plantão, se extra)
  location?: string; // Local/hospital/pagador (ex: "Hospital Santa Casa")
  recurrenceType: ShiftRecurrenceType;
  workHours?: number; // Horas de trabalho para rotativo (ex: 12)
  offHours?: number;  // Horas de folga para rotativo (ex: 36)
  startDate: string;  // Data de início do ciclo (ISO)
  weekDays?: number[]; // Dias da semana (0-6) para escala fixa semanal
  startTime: string; // Ex: "07:00"
  endTime: string;   // Ex: "19:00"
  color?: string;
  /** Último dia (YYYY-MM-DD) até onde os plantões desta escala já foram gerados. */
  generatedUntil?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

export type Shift = {
  id: string;
  ruleId?: string; // Opcional, se gerado por uma regra
  name: string;
  type: "ordinary" | "extra";
  value?: number; // Remuneração se for extra
  location?: string; // Local/hospital/pagador (ex: "Cooperativa", "Prefeitura")
  expectedPayDate?: string; // Data prevista de pagamento (YYYY-MM-DD)
  date: string; // Data do plantão (YYYY-MM-DD)
  startTime: string; // Ex: "07:00"
  endTime: string;   // Ex: "19:00"
  isPaid?: boolean; // Se o plantão extra já foi recebido
  transactionId?: string; // Transação criada no extrato principal
  color?: string; // Cor customizada do plantão
  notes?: string; // Observações (setor, lote, cobertura, etc.)
  createdAt: string;
  updatedAt?: string; // ISO
};

export type ShiftTemplate = {
  id: string;
  name: string;
  type: "ordinary" | "extra";
  value?: number;
  location?: string;
  startTime: string;
  endTime: string;
  color?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

/** Permuta / troca de plantão com um colega ("me deve" ou "eu devo"). */
export type ShiftSwapDirection = "owed_to_me" | "i_owe";
export type ShiftSwapStatus = "pending" | "settled";

export type ShiftSwap = {
  id: string;
  colleagueName: string;
  direction: ShiftSwapDirection;
  shiftName: string;
  originalDate: string; // YYYY-MM-DD
  hours: number; // ex.: 12
  status: ShiftSwapStatus;
  settledDate?: string; // YYYY-MM-DD
  notes?: string;
  createdAt: string;
  updatedAt?: string; // ISO
};

/** Teto mensal de gastos por categoria de despesa. */
export type CategoryBudget = {
  id: string;
  categoryId: string;
  monthlyLimit: number;
  createdAt: string;
  updatedAt?: string; // ISO
};
// ----------------------------------------------------
