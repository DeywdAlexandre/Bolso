import type { ToolDefinition } from "../openrouter";

export const AI_TOOLS: ToolDefinition[] = [
  {
    type: "function",
    function: {
      name: "add_transaction",
      description:
        "Adiciona uma transação financeira (entrada/income ou gasto/expense). Use quando o usuário mencionar um gasto ou entrada para registrar.",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["income", "expense"], description: "Tipo: 'income' para entrada, 'expense' para gasto" },
          amount: { type: "number", description: "Valor positivo em reais (ex: 50.00)" },
          category: {
            type: "string",
            description: "Nome da categoria (ex: 'Alimentação', 'Salário'). Veja a lista em get_categories.",
          },
          description: { type: "string", description: "Breve descrição opcional (ex: 'almoço no restaurante')" },
          date: { type: "string", description: "Data ISO opcional (YYYY-MM-DD). Padrão é hoje." },
          account: {
            type: "string",
            description: "Nome da conta/banco/carteira de onde saiu ou entrou o dinheiro (veja list_accounts). Sem ela, usa a conta padrão.",
          },
          paymentMethod: {
            type: "string",
            enum: ["pix", "debit", "cash", "boleto", "transfer", "other"],
            description: "Forma de pagamento: pix, debit (débito), cash (dinheiro), boleto, transfer (TED/transferência) ou other. Em cartão de crédito é automático.",
          },
          installments: {
            type: "number",
            description: "Só para compra no cartão de crédito: número de parcelas. Nesse caso 'amount' é o valor TOTAL da compra (ex.: 'notebook em 12x de 100' = amount 1200, installments 12).",
          },
        },
        required: ["type", "amount", "category"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_transaction",
      description:
        "Edita/corrige uma transação já registrada (valor, descrição, categoria, data, conta, forma de pagamento ou tipo).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "ID da transação (se já conhecido via list_transactions)" },
          searchDescription: { type: "string", description: "Descrição para localizar a transação caso não tenha o id" },
          amount: { type: "number", description: "Novo valor positivo em reais" },
          description: { type: "string", description: "Nova descrição" },
          category: { type: "string", description: "Nova categoria" },
          type: { type: "string", enum: ["income", "expense"], description: "Novo tipo" },
          date: { type: "string", description: "Nova data YYYY-MM-DD" },
          account: { type: "string", description: "Nova conta/banco" },
          paymentMethod: { type: "string", enum: ["pix", "debit", "cash", "boleto", "transfer", "other"] },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_transactions",
      description: "Lista transações do usuário com filtros opcionais. Use para consultas como 'meus gastos com comida esse mês'.",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["income", "expense", "all"], description: "Filtrar por tipo" },
          category: { type: "string", description: "Filtrar por nome da categoria" },
          month: { type: "number", description: "Mês 1-12 (opcional)" },
          year: { type: "number", description: "Ano 4 dígitos (opcional)" },
          account: { type: "string", description: "Filtrar por nome da conta/banco" },
          limit: { type: "number", description: "Máximo de resultados (padrão 20)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_summary",
      description: "Retorna resumo financeiro (total de entradas, gastos, saldo, gastos por categoria) para um período.",
      parameters: {
        type: "object",
        properties: {
          month: { type: "number", description: "Mês 1-12. Se omitido junto a year, usa mês atual." },
          year: { type: "number", description: "Ano 4 dígitos. Se omitido, usa ano atual." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_spending_analysis",
      description:
        "Retorna análise detalhada de gastos: comparação com o período anterior (% de variação total e por categoria), taxa de poupança, média de gasto por dia, dia que mais gastou, top 5 maiores gastos e evolução dos últimos 6 meses.",
      parameters: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["month", "year"], description: "'month' (padrão) ou 'year'" },
          month: { type: "number", description: "Mês 1-12 (padrão: mês atual)" },
          year: { type: "number", description: "Ano 4 dígitos (padrão: ano atual)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_categories",
      description: "Retorna a lista de categorias disponíveis (entrada e gasto).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "add_category",
      description: "Cria uma nova categoria personalizada de entrada ou gasto.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nome da categoria (ex: 'Petshop', 'Freelance')" },
          type: { type: "string", enum: ["income", "expense"], description: "Tipo da categoria" },
          icon: { type: "string", description: "Ícone Feather opcional (ex: 'tag', 'heart', 'shopping-bag')" },
          color: { type: "string", description: "Cor hexadecimal opcional (ex: '#22C55E')" },
        },
        required: ["name", "type"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_recurring",
      description:
        "Lista todas as contas fixas, receitas fixas e assinaturas do usuário, mostrando totais mensais, total de assinaturas e quais já foram pagas/lançadas neste mês.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "add_recurring",
      description: "Adiciona um gasto/entrada recorrente ou assinatura que se repete todo mês em um dia específico (ex: aluguel, Netflix).",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["income", "expense"] },
          amount: { type: "number", description: "Valor positivo em reais" },
          category: { type: "string", description: "Nome da categoria" },
          description: { type: "string", description: "Descrição (ex: 'Netflix', 'Aluguel')" },
          dayOfMonth: { type: "number", description: "Dia do mês (1-31)" },
          account: { type: "string", description: "Nome da conta/banco (veja list_accounts). Sem ela, usa a conta padrão." },
          paymentMethod: { type: "string", enum: ["pix", "debit", "cash", "boleto", "transfer", "other"] },
          isSubscription: { type: "boolean", description: "Marque true para assinaturas recorrentes (streaming, academia, nuvem)" },
          autoApply: { type: "boolean", description: "Marque true para lançar automaticamente no extrato no dia do vencimento" },
        },
        required: ["type", "amount", "category", "dayOfMonth"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "apply_recurring",
      description: "Dá baixa/lança no extrato uma conta fixa ou receita recorrente que o usuário pagou ou recebeu neste mês.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "ID da recorrência (opcional)" },
          description: { type: "string", description: "Descrição ou nome da conta fixa (ex: 'Aluguel', 'Netflix')" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_recurring",
      description: "Pausa, reativa, altera (valor/dia/autoApply/assinatura) ou exclui uma conta fixa ou assinatura.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "ID da recorrência (opcional)" },
          description: { type: "string", description: "Descrição da recorrência (ex: 'Spotify')" },
          action: { type: "string", enum: ["pause", "resume", "update", "delete"], description: "Ação a executar" },
          amount: { type: "number", description: "Novo valor em reais (opcional)" },
          dayOfMonth: { type: "number", description: "Novo dia do mês 1-31 (opcional)" },
          autoApply: { type: "boolean", description: "Ativar/desativar lançamento automático" },
          isSubscription: { type: "boolean", description: "Marcar/desmarcar como assinatura" },
        },
        required: ["action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_accounts",
      description:
        "Lista as contas do usuário (bancos, carteira, poupança, cartões) com o saldo atual de cada uma, o valor 'Sem conta' e o total.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "add_account",
      description: "Cadastra uma nova conta (banco, carteira, poupança) ou cartão de crédito.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nome da conta ou cartão (ex: 'Inter', 'Carteira', 'Nubank Crédito')" },
          kind: { type: "string", enum: ["bank", "wallet", "savings", "card"], description: "Tipo da conta (padrão: 'bank')" },
          balance: { type: "number", description: "Saldo inicial hoje em reais (padrão: 0)" },
          closingDay: { type: "number", description: "Dia de fechamento da fatura (obrigatório para kind='card')" },
          dueDay: { type: "number", description: "Dia de vencimento da fatura (obrigatório para kind='card')" },
          creditLimit: { type: "number", description: "Limite do cartão em reais (opcional para kind='card')" },
          color: { type: "string", description: "Cor hexadecimal opcional" },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "correct_account_balance",
      description: "Ajusta/concilia o saldo de uma conta para que ela passe a exibir exatamente o valor real informado hoje.",
      parameters: {
        type: "object",
        properties: {
          account: { type: "string", description: "Nome da conta (veja list_accounts)" },
          desiredBalance: { type: "number", description: "Saldo real atual em reais" },
        },
        required: ["account", "desiredBalance"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_card_invoice",
      description:
        "Detalha a fatura de um cartão de crédito: total, fechamento, vencimento, situação (aberta/fechada/vencida/paga), valor pago e faltante, e os itens. Também devolve as parcelas faltantes e limite disponível.",
      parameters: {
        type: "object",
        properties: {
          card: { type: "string", description: "Nome do cartão (veja list_accounts)" },
          month: { type: "string", description: "Mês em que a fatura fecha, no formato YYYY-MM. Sem ele, usa a fatura atual." },
        },
        required: ["card"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "transfer_between_accounts",
      description:
        "Move dinheiro de uma conta para outra (ex.: sacar do banco para a carteira, Pix para si mesmo, pagar fatura do cartão). Não é gasto nem entrada.",
      parameters: {
        type: "object",
        properties: {
          from: { type: "string", description: "Nome da conta de origem (veja list_accounts)" },
          to: { type: "string", description: "Nome da conta de destino" },
          amount: { type: "number", description: "Valor positivo em reais" },
          date: { type: "string", description: "Data ISO opcional (YYYY-MM-DD). Padrão é hoje." },
          note: { type: "string", description: "Observação opcional" },
        },
        required: ["from", "to", "amount"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_transaction",
      description: "Remove uma transação. Forneça o id se já souber, senão uma descrição para buscar.",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string" },
          description: { type: "string" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_loan_contact",
      description: "Adiciona uma nova pessoa ao módulo de Empréstimos.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nome completo da pessoa" },
          phone: { type: "string", description: "Telefone/WhatsApp opcional (ex: '11999998888')" },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_loan_contacts",
      description: "Lista as pessoas cadastradas no módulo de empréstimos, seus saldos a receber/pagar, quantidade de atrasos e próximo vencimento.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "add_loan",
      description:
        "Cria um novo empréstimo vinculado a um contato existente (use add_loan_contact antes se a pessoa ainda não estiver cadastrada).",
      parameters: {
        type: "object",
        properties: {
          contactName: { type: "string", description: "Nome da pessoa cadastrada" },
          direction: { type: "string", enum: ["lend", "borrow"], description: "'lend' se você emprestou dinheiro; 'borrow' se você pegou emprestado" },
          type: { type: "string", enum: ["monthly_interest", "fixed_installments"], description: "'monthly_interest' (juros mensais) ou 'fixed_installments' (parcelas fixas)" },
          amount: { type: "number", description: "Valor principal em reais" },
          interestRate: { type: "number", description: "Taxa de juros em % (ex: 5 para 5%, 0 para sem juros; padrão 0)" },
          description: { type: "string", description: "Descrição do empréstimo (ex: 'Reforma da casa')" },
          installmentsCount: { type: "number", description: "Número de parcelas (para fixed_installments)" },
          startDate: { type: "string", description: "Data de início YYYY-MM-DD (opcional, padrão hoje)" },
        },
        required: ["contactName", "direction", "type", "amount", "description"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_loans",
      description: "Lista os empréstimos com saldo real restante, juros, próximo vencimento e status de atraso.",
      parameters: {
        type: "object",
        properties: {
          contactName: { type: "string", description: "Opcional: nome da pessoa para filtrar" },
          onlyOverdue: { type: "boolean", description: "Opcional: true para listar apenas empréstimos atrasados" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_loan_payment",
      description: "Registra um pagamento ou recebimento referente a um empréstimo.",
      parameters: {
        type: "object",
        properties: {
          loanDescription: { type: "string", description: "Descrição do empréstimo para identificar qual pagar (ex: 'reforma')" },
          amount: { type: "number", description: "Valor pago/recebido em reais" },
          addToExtrat: { type: "boolean", description: "Se deve lançar também no extrato principal (padrão true)" },
          account: { type: "string", description: "Nome da conta que recebeu ou pagou o valor (ex: 'Nubank'). Sem isso usa a conta padrão." },
          paymentMethod: { type: "string", description: "Forma: pix, debit, cash, boleto, transfer ou other" },
        },
        required: ["loanDescription", "amount"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "send_loan_message",
      description:
        "Gera (e abre no WhatsApp/Compartilhar) uma mensagem educada de cobrança/resumo (com chave Pix automática se configurada) ou um recibo do último pagamento de um empréstimo.",
      parameters: {
        type: "object",
        properties: {
          loanDescription: { type: "string", description: "Descrição do empréstimo (opcional se contactName informado)" },
          contactName: { type: "string", description: "Nome do contato (opcional se loanDescription informado)" },
          mode: { type: "string", enum: ["charge", "receipt"], description: "'charge' para cobrança/lembrete (padrão) ou 'receipt' para recibo do último pagamento" },
          openWhatsApp: { type: "boolean", description: "true para abrir o WhatsApp/Share diretamente (padrão true); false para apenas gerar o texto" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "generate_loan_report",
      description: "Gera e compartilha um arquivo PDF com o extrato detalhado de um empréstimo.",
      parameters: {
        type: "object",
        properties: {
          loanDescription: { type: "string", description: "Descrição do empréstimo para gerar o PDF" },
        },
        required: ["loanDescription"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_vehicles",
      description: "Lista os veículos cadastrados na garagem do usuário.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "add_vehicle",
      description: "Cadastra um novo veículo (carro ou moto) na garagem do usuário.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nome/modelo do veículo (ex: 'HB20 2022', 'Honda CG 160')" },
          plate: { type: "string", description: "Placa opcional (ex: 'ABC1D23')" },
          year: { type: "number", description: "Ano do veículo (opcional)" },
          fuelType: { type: "string", enum: ["flex", "gasolina", "etanol", "diesel", "gnv"], description: "Tipo de combustível (padrão: 'flex')" },
          initialOdometer: { type: "number", description: "Quilometragem inicial (opcional)" },
          tankCapacityLiters: { type: "number", description: "Capacidade do tanque em litros (opcional)" },
          oilIntervalKm: { type: "number", description: "Intervalo de troca de óleo em km (padrão: 10000)" },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_fueling",
      description: "Registra um novo abastecimento de combustível (e opcionalmente lança o gasto no extrato principal).",
      parameters: {
        type: "object",
        properties: {
          vehicleName: { type: "string", description: "Nome ou placa do veículo (ex: 'Honda Civic' ou 'ABC-1234')" },
          amount: { type: "number", description: "Valor total pago em reais" },
          liters: { type: "number", description: "Quantidade de litros abastecidos" },
          odometer: { type: "number", description: "Quilometragem atual (odômetro) do veículo" },
          date: { type: "string", description: "Opcional: Data ISO (YYYY-MM-DD). Padrão é hoje." },
          tankStatus: { type: "string", enum: ["full", "reserve", "partial"], description: "Estado do tanque ao chegar no posto. Use 'full' se encheu, 'reserve' se estava na reserva, ou 'partial' se foi comum (padrão)." },
          fuelUsed: { type: "string", enum: ["gasolina", "gasolina_aditivada", "etanol", "diesel", "gnv"], description: "Opcional: Combustível colocado no abastecimento (útil em veículos Flex)." },
          station: { type: "string", description: "Opcional: Nome do posto de combustível." },
          createTransaction: { type: "boolean", description: "Se deve lançar também como gasto de Transporte no extrato (padrão true)." },
          account: { type: "string", description: "Opcional: conta/cartão utilizado no pagamento." },
          paymentMethod: { type: "string", enum: ["pix", "debit", "cash", "boleto", "transfer", "other"] },
        },
        required: ["vehicleName", "amount", "liters", "odometer"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_oil_change",
      description: "Registra uma troca de óleo do motor.",
      parameters: {
        type: "object",
        properties: {
          vehicleName: { type: "string", description: "Nome ou placa do veículo" },
          odometer: { type: "number", description: "Quilometragem no momento da troca" },
          nextChangeOdometer: { type: "number", description: "Quilometragem prevista para a próxima troca" },
          date: { type: "string", description: "Opcional: Data ISO. Padrão é hoje." },
        },
        required: ["vehicleName", "odometer", "nextChangeOdometer"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_vehicle_stats",
      description:
        "Retorna o consumo (KM/L médio), comparação real por combustível (Gasolina vs Etanol), autonomia estimada, trechos medidos, melhor/pior trecho, trecho em andamento, ranking de postos e status de manutenção de um veículo.",
      parameters: {
        type: "object",
        properties: {
          vehicleName: { type: "string", description: "Nome ou placa do veículo" },
          limit: { type: "number", description: "Quantos trechos recentes devolver (padrão 10)" },
        },
        required: ["vehicleName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_vehicle_expense",
      description: "Registra um gasto extra ou manutenção variada com o veículo (lava-jato, mecânica, pneus, etc) e opcionalmente lança no extrato.",
      parameters: {
        type: "object",
        properties: {
          vehicleName: { type: "string", description: "Nome ou placa do veículo" },
          description: { type: "string", description: "Descrição do gasto (ex: 'Lava-jato', 'Conserto pneu')" },
          amount: { type: "number", description: "Valor total pago em reais" },
          odometer: { type: "number", description: "Opcional: Quilometragem atual" },
          date: { type: "string", description: "Opcional: Data ISO. Padrão é hoje." },
          createTransaction: { type: "boolean", description: "Se deve lançar também no extrato principal (padrão true)." },
          account: { type: "string", description: "Opcional: conta/cartão usado." },
          paymentMethod: { type: "string", enum: ["pix", "debit", "cash", "boleto", "transfer", "other"] },
        },
        required: ["vehicleName", "description", "amount"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_vehicle_reminders",
      description:
        "Lista lembretes de manutenção e vencimentos (IPVA, seguro, revisão, pneus, freios, filtros, óleo) por data e por quilometragem de um veículo ou de todos.",
      parameters: {
        type: "object",
        properties: {
          vehicleName: { type: "string", description: "Opcional: nome ou placa do veículo para filtrar." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_vehicle_reminder",
      description:
        "Cria um lembrete de manutenção ou vencimento para um veículo por data (YYYY-MM-DD), por quilometragem (dueKm) ou ambos.",
      parameters: {
        type: "object",
        properties: {
          vehicleName: { type: "string", description: "Nome ou placa do veículo" },
          title: { type: "string", description: "Título do lembrete (ex: 'Rodízio de pneus', 'IPVA 2027')" },
          kind: {
            type: "string",
            enum: ["ipva", "seguro", "licenciamento", "revisao", "pneus", "freios", "filtros", "correia", "bateria", "outro"],
            description: "Categoria do lembrete.",
          },
          dueDate: { type: "string", description: "Opcional: data de vencimento YYYY-MM-DD." },
          dueKm: { type: "number", description: "Opcional: quilometragem alvo (ex: 60000)." },
          repeatsYearly: { type: "boolean", description: "Se repete todo ano." },
          repeatEveryKm: { type: "number", description: "Intervalo em km para repetir ao concluir (ex: 10000)." },
          estimatedCost: { type: "number", description: "Custo estimado em reais." },
          notes: { type: "string", description: "Observação opcional." },
        },
        required: ["vehicleName", "title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "complete_vehicle_reminder",
      description: "Marca um lembrete de manutenção/vencimento do veículo como concluído (e cria automaticamente a próxima recorrência se anual ou por km).",
      parameters: {
        type: "object",
        properties: {
          title: { type: "string", description: "Título ou parte do título do lembrete (ex: 'IPVA', 'revisão')" },
          vehicleName: { type: "string", description: "Opcional: nome do veículo para desambiguar" },
          odometer: { type: "number", description: "Opcional: quilometragem atual para calcular a próxima manutenção por km" },
        },
        required: ["title"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_goals",
      description:
        "Lista as metas de economia/investimento atuais com progresso, aporte mensal sugerido, rendimentos acumulados e referência de reserva de emergência (6x gastos reais).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "add_goal_deposit",
      description: "Registra um aporte (depósito) ou resgate (retirada) em uma meta de economia específica.",
      parameters: {
        type: "object",
        properties: {
          goalTitle: { type: "string", description: "Título ou parte do título da meta" },
          amount: { type: "number", description: "Valor positivo em reais" },
          type: {
            type: "string",
            enum: ["deposit", "withdraw"],
            description: "'deposit' para aporte (padrão) ou 'withdraw' para resgate/retirada.",
          },
          account: {
            type: "string",
            description: "Opcional: nome da conta/banco (veja list_accounts). Sem ela usa a conta padrão.",
          },
          paymentMethod: {
            type: "string",
            enum: ["pix", "debit", "cash", "boleto", "transfer", "other"],
            description: "Opcional: forma de pagamento.",
          },
          createTransaction: {
            type: "boolean",
            description: "Se deve lançar também no extrato principal (padrão true).",
          },
          notes: { type: "string", description: "Observação opcional." },
        },
        required: ["goalTitle", "amount"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_goal",
      description:
        "Cria uma nova meta de economia (por valor alvo ou hábito mensal). Para Reserva de Emergência, pode calcular o valor automaticamente com base nos gastos reais do usuário.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nome da meta (ex: 'Reserva de Emergência', 'Viagem')" },
          type: { type: "string", enum: ["target_value", "monthly_habit"], description: "Tipo da meta (padrão: target_value)." },
          targetAmount: { type: "number", description: "Valor alvo em reais (para target_value). Pode omitir se useEmergencyFundEstimate=true." },
          monthlyAmount: { type: "number", description: "Valor mensal em reais (para monthly_habit)." },
          months: { type: "number", description: "Prazo em meses (padrão: 12)." },
          yieldPctMonthly: { type: "number", description: "Rendimento mensal em % (padrão: 0.9 para 100% CDI; 0 para sem juros)." },
          useEmergencyFundEstimate: { type: "boolean", description: "Calcula automaticamente o alvo como N vezes a média real de despesas mensais." },
          emergencyMonths: { type: "number", description: "Multiplicador de meses para reserva de emergência (ex: 3, 6, 12; padrão: 6)." },
          notes: { type: "string", description: "Observação opcional (ex: onde o dinheiro fica aplicado)." },
        },
        required: ["name"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_goal",
      description: "Edita uma meta existente (nome, valor alvo, valor mensal, prazo em meses, taxa de rendimento ou notas).",
      parameters: {
        type: "object",
        properties: {
          goalTitle: { type: "string", description: "Nome (ou parte) da meta a editar" },
          newName: { type: "string", description: "Novo nome da meta (opcional)" },
          targetAmount: { type: "number", description: "Novo valor alvo em reais" },
          monthlyAmount: { type: "number", description: "Novo valor mensal (para monthly_habit)" },
          months: { type: "number", description: "Novo prazo em meses a partir de hoje" },
          yieldPctMonthly: { type: "number", description: "Nova taxa de rendimento mensal em %" },
          notes: { type: "string", description: "Nova observação" },
        },
        required: ["goalTitle"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "delete_goal",
      description: "Exclui uma meta de economia pelo nome.",
      parameters: {
        type: "object",
        properties: {
          goalTitle: { type: "string", description: "Nome (ou parte) da meta a excluir" },
        },
        required: ["goalTitle"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "simulate_goal",
      description:
        "Simula uma meta existente ou um cenário hipotético com juros compostos: quanto guardar por mês, em quantos meses atinge o alvo, ou quantos meses economiza guardando um valor extra.",
      parameters: {
        type: "object",
        properties: {
          goalTitle: { type: "string", description: "Opcional: nome de uma meta existente para simular." },
          targetAmount: { type: "number", description: "Opcional: valor alvo hipotético em reais." },
          currentAmount: { type: "number", description: "Opcional: saldo inicial hipotético." },
          monthlyAmount: { type: "number", description: "Opcional: aporte mensal em reais." },
          extraMonthly: { type: "number", description: "Opcional: aporte extra mensal para simular antecipação do prazo." },
          months: { type: "number", description: "Opcional: prazo em meses (padrão 12)." },
          yieldPctMonthly: { type: "number", description: "Opcional: taxa mensal em % (padrão 0.9)." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_shifts",
      description: "Lista os plantões e serviços agendados do mês, faturamento, local, conflitos e insights (dias trabalhados, folgas, R$/h).",
      parameters: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["ordinary", "extra", "all"], description: "Filtrar por tipo" },
          month: { type: "number", description: "Mês (1-12)" },
          year: { type: "number", description: "Ano (ex: 2026)" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_shift_insights",
      description:
        "Analisa a escala de um mês: dias trabalhados vs folgas, maior sequência de dias seguidos, conflitos de horário, valor/hora nos plantões extras e distribuição por local.",
      parameters: {
        type: "object",
        properties: {
          month: { type: "number", description: "Mês (1-12). Padrão: mês atual." },
          year: { type: "number", description: "Ano (ex: 2026). Padrão: ano atual." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_shift_rules",
      description: "Lista as regras de escalas recorrentes (12x36, semanais) e os modelos de plantão salvos.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "manage_shift_rule",
      description: "Estende uma escala recorrente por mais meses ou exclui a regra.",
      parameters: {
        type: "object",
        properties: {
          ruleName: { type: "string", description: "Nome (ou parte) da escala recorrente" },
          action: { type: "string", enum: ["extend", "delete"], description: "'extend' para gerar mais meses ou 'delete' para remover" },
          months: { type: "number", description: "Quantos meses estender (padrão 6)" },
        },
        required: ["ruleName", "action"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_shift_rule",
      description: "Cria uma escala/regra de plantões recorrentes (ex: 12x36 ou semanal fixa) e gera automaticamente a agenda futura.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nome da escala/serviço (ex: 'UTI Noturno')" },
          location: { type: "string", description: "Opcional: local/hospital/unidade (ex: 'Hospital Unimed')" },
          type: { type: "string", enum: ["ordinary", "extra"], description: "Ordinário ou Extra (remunerado)" },
          value: { type: "number", description: "Valor a receber por plantão (apenas para Extra)" },
          recurrenceType: { type: "string", enum: ["rotative", "weekly"], description: "Tipo de escala: rotative (ex: 12x36) ou weekly (semanal fixa)" },
          startDate: { type: "string", description: "Data de início da escala no formato YYYY-MM-DD" },
          workHours: { type: "number", description: "Horas de trabalho no ciclo rotativo (ex: 12)" },
          offHours: { type: "number", description: "Horas de folga no ciclo rotativo (ex: 36)" },
          weekDays: {
            type: "array",
            items: { type: "number" },
            description: "Dias da semana (0=Dom, 1=Seg, ..., 6=Sáb) para escala semanal fixa",
          },
          startTime: { type: "string", description: "Horário de início (ex: '07:00')" },
          endTime: { type: "string", description: "Horário de término (ex: '19:00')" },
        },
        required: ["name", "type", "recurrenceType", "startDate", "startTime", "endTime"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "add_shift_single",
      description: "Adiciona um plantão avulso específico para uma data única (e alerta se houver conflito de horário).",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Nome do plantão" },
          location: { type: "string", description: "Opcional: hospital/local/setor" },
          type: { type: "string", enum: ["ordinary", "extra"], description: "Ordinário ou Extra" },
          value: { type: "number", description: "Valor a receber por plantão (apenas para Extra)" },
          date: { type: "string", description: "Data do plantão (YYYY-MM-DD)" },
          expectedPayDate: { type: "string", description: "Opcional: data prevista de pagamento (YYYY-MM-DD)" },
          startTime: { type: "string", description: "Horário de início (ex: '07:00')" },
          endTime: { type: "string", description: "Horário de término (ex: '19:00')" },
          notes: { type: "string", description: "Observação opcional" },
        },
        required: ["name", "type", "date", "startTime", "endTime"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "update_shift",
      description: "Edita um plantão existente (data, horário, nome, valor, tipo, local, observações ou previsão de pagamento).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "ID do plantão (opcional)" },
          shiftDate: { type: "string", description: "Data atual do plantão YYYY-MM-DD" },
          shiftName: { type: "string", description: "Nome atual do plantão" },
          newName: { type: "string", description: "Novo nome" },
          newDate: { type: "string", description: "Nova data YYYY-MM-DD" },
          startTime: { type: "string", description: "Novo horário início (HH:MM)" },
          endTime: { type: "string", description: "Novo horário fim (HH:MM)" },
          type: { type: "string", enum: ["ordinary", "extra"] },
          value: { type: "number", description: "Novo valor (extra)" },
          location: { type: "string", description: "Novo local" },
          notes: { type: "string", description: "Novas observações" },
          expectedPayDate: { type: "string", description: "Nova data prevista de pagamento YYYY-MM-DD" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "remove_shift",
      description: "Remove/cancela um plantão da agenda (e desfaz a receita vinculada se houver).",
      parameters: {
        type: "object",
        properties: {
          id: { type: "string", description: "ID do plantão (opcional)" },
          shiftDate: { type: "string", description: "Data do plantão YYYY-MM-DD" },
          shiftName: { type: "string", description: "Nome (ou parte) do plantão" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "toggle_shift_paid",
      description: "Marca ou desmarca um plantão extra como recebido e lança o valor no extrato financeiro.",
      parameters: {
        type: "object",
        properties: {
          shiftDate: { type: "string", description: "Data do plantão (YYYY-MM-DD)" },
          shiftName: { type: "string", description: "Nome ou parte do nome do plantão" },
          account: { type: "string", description: "Opcional: conta/banco onde caiu o pagamento" },
          paymentMethod: { type: "string", enum: ["pix", "debit", "cash", "boleto", "transfer", "other"] },
        },
        required: ["shiftDate", "shiftName"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "receive_shifts_batch",
      description: "Marca vários plantões extras pendentes como recebidos de uma só vez (por mês e/ou local/hospital) e lança no extrato.",
      parameters: {
        type: "object",
        properties: {
          month: { type: "number", description: "Mês (1-12) opcional" },
          year: { type: "number", description: "Ano opcional" },
          locationOrName: { type: "string", description: "Filtro opcional por hospital, local ou nome do plantão" },
          account: { type: "string", description: "Opcional: conta onde recebeu" },
          paymentMethod: { type: "string", enum: ["pix", "debit", "cash", "boleto", "transfer", "other"] },
          singleTransaction: { type: "boolean", description: "true para lançar tudo somado em 1 entrada (padrão true); false para 1 entrada por plantão" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_morning_briefing",
      description:
        "Retorna o briefing completo do dia atual: escalas/plantões de hoje, conflitos da escala, plantões não pagos/atrasados, permutas pendentes, alertas de veículos (óleo e manutenções por data/km), alertas de orçamento (>=80%), projeção de saldo 30d, contas recorrentes, empréstimos (com atrasos) e metas.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_budgets",
      description: "Lista os orçamentos/tetos mensais por categoria com gasto atual, restante, percentual usado e status (ok, warning >=80%, exceeded >=100%).",
      parameters: {
        type: "object",
        properties: {
          month: { type: "number", description: "Mês (1-12). Padrão: mês atual." },
          year: { type: "number", description: "Ano (ex.: 2026). Padrão: ano atual." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "set_budget",
      description: "Define ou atualiza o limite mensal de gastos para uma categoria de despesa.",
      parameters: {
        type: "object",
        properties: {
          category: { type: "string", description: "Nome da categoria de despesa (ex.: 'Alimentação', 'Lazer')." },
          monthlyLimit: { type: "number", description: "Teto mensal em reais (ex.: 1000)." },
        },
        required: ["category", "monthlyLimit"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "remove_budget",
      description: "Remove o teto mensal configurado para uma categoria.",
      parameters: {
        type: "object",
        properties: {
          category: { type: "string", description: "Nome da categoria." },
        },
        required: ["category"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_cashflow_forecast",
      description: "Projeta o saldo futuro para 30, 60 e 90 dias cruzando faturas futuras do cartão, despesas/receitas fixas, plantões extras a receber e parcelas de empréstimos.",
      parameters: {
        type: "object",
        properties: {
          days: { type: "number", enum: [30, 60, 90], description: "Janela de detalhamento de eventos (30, 60 ou 90 dias). Padrão: 30." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_shift_swaps",
      description: "Lista permutas/trocas de plantões pendentes (quem deve para quem, total de horas) e plantões extras já realizados mas ainda não pagos (incluindo atrasados).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "add_shift_swap",
      description: "Registra uma troca/permuta de plantão com um colega (ex.: 'passei meu plantão do dia 12/12 para o Dr. Fulano, ele me deve 12h').",
      parameters: {
        type: "object",
        properties: {
          colleagueName: { type: "string", description: "Nome do colega." },
          direction: { type: "string", enum: ["owed_to_me", "i_owe"], description: "'owed_to_me' se o colega deve plantão para o usuário; 'i_owe' se o usuário deve ao colega." },
          shiftName: { type: "string", description: "Nome do plantão/local (ex.: 'UTI Noturno')." },
          originalDate: { type: "string", description: "Data do plantão trocado (YYYY-MM-DD)." },
          hours: { type: "number", description: "Carga horária do plantão (padrão: 12)." },
          notes: { type: "string", description: "Observação opcional." },
        },
        required: ["colleagueName", "direction"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "settle_shift_swap",
      description: "Marca uma permuta de plantão pendente com um colega como quitada/devolvida.",
      parameters: {
        type: "object",
        properties: {
          colleagueName: { type: "string", description: "Nome (ou parte do nome) do colega." },
          originalDate: { type: "string", description: "Data opcional (YYYY-MM-DD) para desambiguar." },
        },
        required: ["colleagueName"],
      },
    },
  },
];
