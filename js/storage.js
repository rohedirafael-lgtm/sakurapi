(function () {
  'use strict';

  window.SakuRapi = window.SakuRapi || {};
  const U = window.SakuRapi.utils;

  const storageKeys = {
    user: 'sakuRapiUser',
    transactions: 'sakuRapiTransactions',
    budgets: 'sakuRapiBudgets',
    savingsGoals: 'sakuRapiSavingsGoals',
    savingsAccounts: 'sakuRapiSavingsAccounts',
    savingsTransfers: 'sakuRapiSavingsTransfers',
    drafts: 'sakuRapiDrafts',
    uiState: 'sakuRapiUiState'
  };

  const defaultIncomeCategories = [
    'Uang saku',
    'Hadiah',
    'Freelance',
    'Penjualan',
    'Lainnya'
  ];

  const defaultExpenseCategories = {
    needs: [
      'Makanan',
      'Transportasi',
      'Perlengkapan sekolah',
      'Kesehatan',
      'Kebutuhan pribadi',
      'Lainnya'
    ],
    wants: [
      'Jajan',
      'Hiburan',
      'Game',
      'Hobi',
      'Nongkrong',
      'Belanja',
      'Lainnya'
    ]
  };

  const validMethods = ['50-30-20', '80-20', 'zero-based'];

  const memoryFallback = {};

  function rawGet(key) {
    try {
      const val = window.localStorage.getItem(key);
      if (val !== null) return val;
    } catch {}
    return Object.prototype.hasOwnProperty.call(memoryFallback, key)
      ? memoryFallback[key]
      : null;
  }

  function rawSet(key, strVal) {
    memoryFallback[key] = strVal;
    try {
      window.localStorage.setItem(key, strVal);
    } catch {}
  }

  function rawRemove(key) {
    delete memoryFallback[key];
    try {
      window.localStorage.removeItem(key);
    } catch {}
  }

  function safeParse(key, fallbackValue) {
    const str = rawGet(key);
    if (!str) return fallbackValue;
    try {
      const parsed = JSON.parse(str);
      return parsed !== null && parsed !== undefined ? parsed : fallbackValue;
    } catch {

      return fallbackValue;
    }
  }

  function sanitizeInt(val, minVal) {
    const n = Math.round(Number(val));
    if (!Number.isFinite(n)) return minVal || 0;
    return typeof minVal === 'number' ? Math.max(minVal, n) : n;
  }

  function sanitizeDate(dateStr) {
    if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      return dateStr;
    }
    return U.getTodayISO();
  }

  function getDefaultUser() {
    return {
      name: '',
      monthlyIncome: 0,
      preferredBudgetMethod: '50-30-20',
      theme: 'light',
      onboardingCompleted: false,
      customIncomeCategories: [],
      customExpenseCategories: { needs: [], wants: [] }
    };
  }

  function sanitizeUser(u) {
    const def = getDefaultUser();
    if (!u || typeof u !== 'object') return def;
    return {
      name: typeof u.name === 'string' ? u.name.trim().slice(0, 60) : '',
      monthlyIncome: sanitizeInt(u.monthlyIncome, 0),
      preferredBudgetMethod: validMethods.includes(u.preferredBudgetMethod)
        ? u.preferredBudgetMethod
        : '50-30-20',
      theme: u.theme === 'dark' ? 'dark' : 'light',
      onboardingCompleted: Boolean(u.onboardingCompleted),
      customIncomeCategories: Array.isArray(u.customIncomeCategories)
        ? u.customIncomeCategories.filter(c => typeof c === 'string' && c.trim()).map(c => c.trim())
        : [],
      customExpenseCategories: {
        needs: Array.isArray(u.customExpenseCategories && u.customExpenseCategories.needs)
          ? u.customExpenseCategories.needs.filter(c => typeof c === 'string' && c.trim()).map(c => c.trim())
          : [],
        wants: Array.isArray(u.customExpenseCategories && u.customExpenseCategories.wants)
          ? u.customExpenseCategories.wants.filter(c => typeof c === 'string' && c.trim()).map(c => c.trim())
          : []
      }
    };
  }

  function getUser() {
    return sanitizeUser(safeParse(storageKeys.user, null));
  }

  function saveUser(partialOrFull) {
    const current = getUser();
    const merged = sanitizeUser(Object.assign({}, current, partialOrFull || {}));
    rawSet(storageKeys.user, JSON.stringify(merged));
    return merged;
  }

  function getIncomeCategories() {
    const user = getUser();
    const set = new Set(defaultIncomeCategories);
    user.customIncomeCategories.forEach(c => set.add(c));
    return Array.from(set);
  }

  function getExpenseCategories(expenseType) {
    const user = getUser();
    const type = expenseType === 'wants' ? 'wants' : 'needs';
    const set = new Set(defaultExpenseCategories[type]);
    user.customExpenseCategories[type].forEach(c => set.add(c));
    return Array.from(set);
  }

  function addCustomCategory(txType, expenseType, categoryName) {
    const clean = String(categoryName || '').trim().slice(0, 40);
    if (!clean) return false;
    const user = getUser();
    if (txType === 'income') {
      const existing = getIncomeCategories().map(c => c.toLowerCase());
      if (!existing.includes(clean.toLowerCase())) {
        user.customIncomeCategories.push(clean);
        saveUser(user);
      }
      return clean;
    } else {
      const eType = expenseType === 'wants' ? 'wants' : 'needs';
      const existing = getExpenseCategories(eType).map(c => c.toLowerCase());
      if (!existing.includes(clean.toLowerCase())) {
        user.customExpenseCategories[eType].push(clean);
        saveUser(user);
      }
      return clean;
    }
  }

  function sanitizeTransaction(tx) {
    if (!tx || typeof tx !== 'object') return null;
    const amount = sanitizeInt(tx.amount, 0);
    if (amount <= 0) return null;
    const type = tx.type === 'income' ? 'income' : (tx.type === 'expense' ? 'expense' : null);
    if (!type) return null;
    const name = typeof tx.name === 'string' ? tx.name.trim().slice(0, 80) : '';
    if (!name) return null;
    const expenseType = type === 'expense'
      ? (tx.expenseType === 'wants' ? 'wants' : 'needs')
      : '';
    return {
      id: typeof tx.id === 'string' && tx.id ? tx.id : U.generateId('tx'),
      name,
      amount,
      type,
      category: typeof tx.category === 'string' && tx.category.trim()
        ? tx.category.trim().slice(0, 40)
        : 'Lainnya',
      expenseType,
      date: sanitizeDate(tx.date),
      notes: typeof tx.notes === 'string' ? tx.notes.trim().slice(0, 200) : ''
    };
  }

  function getTransactions() {
    const raw = safeParse(storageKeys.transactions, []);
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const valid = [];
    for (const item of raw) {
      const clean = sanitizeTransaction(item);
      if (clean && !seen.has(clean.id)) {
        seen.add(clean.id);
        valid.push(clean);
      }
    }
    return valid;
  }

  function saveTransactions(list) {
    const valid = Array.isArray(list) ? list.map(sanitizeTransaction).filter(Boolean) : [];
    rawSet(storageKeys.transactions, JSON.stringify(valid));
    return valid;
  }

  function addTransaction(txData) {
    const list = getTransactions();
    const clean = sanitizeTransaction(Object.assign({}, txData, { id: U.generateId('tx') }));
    if (!clean) return null;
    list.unshift(clean);
    saveTransactions(list);
    return clean;
  }

  function updateTransaction(id, txData) {
    const list = getTransactions();
    const idx = list.findIndex(t => t.id === id);
    if (idx === -1) return null;
    const updated = sanitizeTransaction(Object.assign({}, list[idx], txData, { id }));
    if (!updated) return null;
    list[idx] = updated;
    saveTransactions(list);
    return updated;
  }

  function deleteTransaction(id) {
    const list = getTransactions();
    const filtered = list.filter(t => t.id !== id);
    if (filtered.length === list.length) return false;
    saveTransactions(filtered);
    return true;
  }

  function createDefaultZeroBasedCategories(baseIncome) {
    const inc = sanitizeInt(baseIncome, 0);
    const template = [
      { name: 'Makanan', group: 'needs', pct: 25 },
      { name: 'Transportasi', group: 'needs', pct: 15 },
      { name: 'Perlengkapan sekolah', group: 'needs', pct: 10 },
      { name: 'Hiburan', group: 'wants', pct: 10 },
      { name: 'Hobi', group: 'wants', pct: 10 },
      { name: 'Dana Darurat', group: 'savings', pct: 10 },
      { name: 'Tabungan', group: 'savings', pct: 15 },
      { name: 'Alokasi Investasi', group: 'savings', pct: 5 }
    ];
    let allocated = 0;
    const cats = template.map((item) => {
      const amt = Math.floor((inc * item.pct) / 100);
      allocated += amt;
      return {
        id: U.generateId('zb'),
        name: item.name,
        group: item.group,
        amount: amt
      };
    });
    if (inc > 0 && allocated !== inc) {
      const savingsItem = cats.find(c => c.name === 'Tabungan') || cats[0];
      savingsItem.amount = Math.max(0, savingsItem.amount + (inc - allocated));
    }
    return cats;
  }

  function sanitizeBudgetEntry(b) {
    if (!b || typeof b !== 'object') return null;
    const month = sanitizeInt(b.month, 1);
    const year = sanitizeInt(b.year, 2000);
    if (month < 1 || month > 12 || year < 2000 || year > 2100) return null;

    const method = validMethods.includes(b.method) ? b.method : '50-30-20';
    const rawAlloc = b.allocations && typeof b.allocations === 'object' ? b.allocations : {};

    let r50Needs = sanitizeInt(rawAlloc.needsPct !== undefined ? rawAlloc.needsPct : 50, 0);
    let r50Wants = sanitizeInt(rawAlloc.wantsPct !== undefined ? rawAlloc.wantsPct : 30, 0);
    let r50Savings = sanitizeInt(rawAlloc.savingsPct !== undefined ? rawAlloc.savingsPct : 20, 0);
    if (r50Needs + r50Wants + r50Savings !== 100) {
      r50Needs = 50;
      r50Wants = 30;
      r50Savings = 20;
    }

    let r80Expenses = sanitizeInt(rawAlloc.expenses80Pct !== undefined ? rawAlloc.expenses80Pct : 80, 0);
    let r80Savings = sanitizeInt(rawAlloc.savings20Pct !== undefined ? rawAlloc.savings20Pct : 20, 0);
    if (r80Expenses + r80Savings !== 100) {
      r80Expenses = 80;
      r80Savings = 20;
    }
    let r80NeedsShare = sanitizeInt(
      rawAlloc.needs80SharePct !== undefined ? rawAlloc.needs80SharePct : Math.round(r80Expenses * 0.625),
      0
    );
    let r80WantsShare = sanitizeInt(
      rawAlloc.wants80SharePct !== undefined ? rawAlloc.wants80SharePct : (r80Expenses - r80NeedsShare),
      0
    );
    if (r80NeedsShare + r80WantsShare !== r80Expenses) {
      r80NeedsShare = Math.floor(r80Expenses * 0.625);
      r80WantsShare = r80Expenses - r80NeedsShare;
    }

    const categories = Array.isArray(b.categories)
      ? b.categories
          .filter(c => c && typeof c === 'object' && typeof c.name === 'string' && c.name.trim())
          .map(c => ({
            id: typeof c.id === 'string' && c.id ? c.id : U.generateId('zb'),
            name: c.name.trim().slice(0, 50),
            group: ['needs', 'wants', 'savings'].includes(c.group) ? c.group : 'needs',
            amount: sanitizeInt(c.amount, 0)
          }))
      : [];

    const customIncome = b.customMonthlyIncome !== null && b.customMonthlyIncome !== undefined
      ? sanitizeInt(b.customMonthlyIncome, 0)
      : null;

    return {
      month,
      year,
      method,
      customMonthlyIncome: customIncome,
      allocations: {
        needsPct: r50Needs,
        wantsPct: r50Wants,
        savingsPct: r50Savings,
        expenses80Pct: r80Expenses,
        savings20Pct: r80Savings,
        needs80SharePct: r80NeedsShare,
        wants80SharePct: r80WantsShare
      },
      categories
    };
  }

  function getBudgets() {
    const raw = safeParse(storageKeys.budgets, []);
    if (!Array.isArray(raw)) return [];
    const map = new Map();
    for (const item of raw) {
      const clean = sanitizeBudgetEntry(item);
      if (clean) {
        map.set(`${clean.year}-${clean.month}`, clean);
      }
    }
    return Array.from(map.values());
  }

  function saveBudgets(list) {
    const valid = Array.isArray(list) ? list.map(sanitizeBudgetEntry).filter(Boolean) : [];
    rawSet(storageKeys.budgets, JSON.stringify(valid));
    return valid;
  }

  function getEffectiveBudgetIncome(month, year, budgetEntry) {
    if (budgetEntry && budgetEntry.customMonthlyIncome !== null && budgetEntry.customMonthlyIncome > 0) {
      return budgetEntry.customMonthlyIncome;
    }
    const user = getUser();
    const txs = getTransactions();
    let recordedIncome = 0;
    for (const t of txs) {
      if (t.type === 'income') {
        const ym = U.parseYearMonthFromDate(t.date);
        if (ym && ym.month === month && ym.year === year) {
          recordedIncome += t.amount;
        }
      }
    }
    return Math.max(user.monthlyIncome, recordedIncome);
  }

  function getOrCreateMonthlyBudget(month, year) {
    const list = getBudgets();
    let found = list.find(b => b.month === month && b.year === year);
    if (found) {

      if (found.categories.length === 0) {
        const inc = getEffectiveBudgetIncome(month, year, found);
        found.categories = createDefaultZeroBasedCategories(inc);
        saveBudgets(list);
      }
      return found;
    }
    const user = getUser();
    const baseInc = getEffectiveBudgetIncome(month, year, null);
    const created = sanitizeBudgetEntry({
      month,
      year,
      method: user.preferredBudgetMethod || '50-30-20',
      customMonthlyIncome: null,
      allocations: {
        needsPct: 50,
        wantsPct: 30,
        savingsPct: 20,
        expenses80Pct: 80,
        savings20Pct: 20,
        needs80SharePct: 50,
        wants80SharePct: 30
      },
      categories: createDefaultZeroBasedCategories(baseInc)
    });
    list.push(created);
    saveBudgets(list);
    return created;
  }

  function updateMonthlyBudget(month, year, updaterFnOrObj) {
    const list = getBudgets();
    let idx = list.findIndex(b => b.month === month && b.year === year);
    let current = idx >= 0 ? list[idx] : getOrCreateMonthlyBudget(month, year);
    const freshList = getBudgets();
    idx = freshList.findIndex(b => b.month === month && b.year === year);
    if (idx >= 0) current = freshList[idx];

    const updatedRaw = typeof updaterFnOrObj === 'function'
      ? updaterFnOrObj(JSON.parse(JSON.stringify(current)))
      : Object.assign({}, current, updaterFnOrObj);

    const sanitized = sanitizeBudgetEntry(Object.assign({}, updatedRaw, { month, year }));
    if (!sanitized) return current;
    if (idx >= 0) {
      freshList[idx] = sanitized;
    } else {
      freshList.push(sanitized);
    }
    saveBudgets(freshList);
    return sanitized;
  }

  function sanitizeGoal(g) {
    if (!g || typeof g !== 'object') return null;
    const name = typeof g.name === 'string' ? g.name.trim().slice(0, 70) : '';
    const targetAmount = sanitizeInt(g.targetAmount, 0);
    if (!name || targetAmount <= 0) return null;
    return {
      id: typeof g.id === 'string' && g.id ? g.id : U.generateId('goal'),
      name,
      targetAmount,
      currentAmount: sanitizeInt(g.currentAmount, 0),
      targetDate: typeof g.targetDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.targetDate)
        ? g.targetDate
        : '',
      description: typeof g.description === 'string' ? g.description.trim().slice(0, 180) : ''
    };
  }

  function getSavingsGoals() {
    const raw = safeParse(storageKeys.savingsGoals, []);
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const res = [];
    for (const item of raw) {
      const clean = sanitizeGoal(item);
      if (clean && !seen.has(clean.id)) {
        seen.add(clean.id);
        res.push(clean);
      }
    }
    return res;
  }

  function saveSavingsGoals(list) {
    const valid = Array.isArray(list) ? list.map(sanitizeGoal).filter(Boolean) : [];
    rawSet(storageKeys.savingsGoals, JSON.stringify(valid));
    return valid;
  }

  function sanitizeSavingsAccounts(acc) {
    if (!acc || typeof acc !== 'object') {
      return { generalSavings: 0, emergencyFund: 0, investmentAllocation: 0 };
    }
    return {
      generalSavings: sanitizeInt(acc.generalSavings, 0),
      emergencyFund: sanitizeInt(acc.emergencyFund, 0),
      investmentAllocation: sanitizeInt(acc.investmentAllocation, 0)
    };
  }

  function getSavingsAccounts() {
    return sanitizeSavingsAccounts(safeParse(storageKeys.savingsAccounts, null));
  }

  function saveSavingsAccounts(acc) {
    const clean = sanitizeSavingsAccounts(acc);
    rawSet(storageKeys.savingsAccounts, JSON.stringify(clean));
    return clean;
  }

  function sanitizeTransfer(tr) {
    if (!tr || typeof tr !== 'object') return null;
    const amount = sanitizeInt(tr.amount, 0);
    if (amount <= 0) return null;

    const dir = ['toSavings', 'fromSavings', 'externalDeposit'].includes(tr.direction)
      ? tr.direction
      : 'toSavings';
    return {
      id: typeof tr.id === 'string' && tr.id ? tr.id : U.generateId('str'),
      amount,
      direction: dir,
      date: sanitizeDate(tr.date),
      targetLabel: typeof tr.targetLabel === 'string' ? tr.targetLabel.slice(0, 60) : ''
    };
  }

  function getSavingsTransfers() {
    const raw = safeParse(storageKeys.savingsTransfers, []);
    if (!Array.isArray(raw)) return [];
    return raw.map(sanitizeTransfer).filter(Boolean);
  }

  function addSavingsTransfer(entry) {
    const list = getSavingsTransfers();
    const clean = sanitizeTransfer(Object.assign({ id: U.generateId('str'), date: U.getTodayISO() }, entry));
    if (!clean) return null;
    list.push(clean);
    rawSet(storageKeys.savingsTransfers, JSON.stringify(list));
    return clean;
  }

  function calculateFinancials(month, year) {
    const cur = U.getCurrentMonthYear();
    const targetMonth = month || cur.month;
    const targetYear = year || cur.year;

    const user = getUser();
    const txs = getTransactions();
    const goals = getSavingsGoals();
    const accounts = getSavingsAccounts();
    const transfers = getSavingsTransfers();
    const budget = getOrCreateMonthlyBudget(targetMonth, targetYear);

    let totalIncomeAllTime = 0;
    let totalExpensesAllTime = 0;

    let monthlyIncome = 0;
    let monthlyExpenses = 0;
    let monthlyNeedsExpenses = 0;
    let monthlyWantsExpenses = 0;
    const expenseByCategory = {};

    for (const tx of txs) {
      if (tx.type === 'income') {
        totalIncomeAllTime += tx.amount;
      } else {
        totalExpensesAllTime += tx.amount;
      }

      const ym = U.parseYearMonthFromDate(tx.date);
      if (ym && ym.month === targetMonth && ym.year === targetYear) {
        if (tx.type === 'income') {
          monthlyIncome += tx.amount;
        } else {
          monthlyExpenses += tx.amount;
          if (tx.expenseType === 'wants') {
            monthlyWantsExpenses += tx.amount;
          } else {
            monthlyNeedsExpenses += tx.amount;
          }
          expenseByCategory[tx.category] = (expenseByCategory[tx.category] || 0) + tx.amount;
        }
      }
    }

    let netSavingsTransfers = 0;
    let monthlySavingsContributions = 0;

    for (const tr of transfers) {
      if (tr.direction === 'toSavings') {
        netSavingsTransfers += tr.amount;
      } else if (tr.direction === 'fromSavings') {
        netSavingsTransfers -= tr.amount;
      }
      const ym = U.parseYearMonthFromDate(tr.date);
      if (ym && ym.month === targetMonth && ym.year === targetYear) {
        if (tr.direction === 'toSavings' || tr.direction === 'externalDeposit') {
          monthlySavingsContributions += tr.amount;
        } else if (tr.direction === 'fromSavings') {
          monthlySavingsContributions = Math.max(0, monthlySavingsContributions - tr.amount);
        }
      }
    }

    const availableBalance = totalIncomeAllTime - totalExpensesAllTime - netSavingsTransfers;

    const monthlyNetCashFlow = monthlyIncome - monthlyExpenses;
    const allTimeNetCashFlow = totalIncomeAllTime - totalExpensesAllTime;

    const accountsTotal = accounts.generalSavings + accounts.emergencyFund + accounts.investmentAllocation;
    const goalsTotal = goals.reduce((acc, g) => acc + g.currentAmount, 0);
    const totalSavings = accountsTotal + goalsTotal;

    const budgetIncome = getEffectiveBudgetIncome(targetMonth, targetYear, budget);

    const incomeBasisForRate = monthlyIncome > 0 ? monthlyIncome : user.monthlyIncome;
    const savingsRate = incomeBasisForRate > 0
      ? Math.round((monthlySavingsContributions / incomeBasisForRate) * 1000) / 10
      : 0;

    let plannedExpensesBudget = 0;
    let plannedNeedsBudget = 0;
    let plannedWantsBudget = 0;
    let plannedSavingsBudget = 0;
    let totalAllocatedBudget = 0;
    let unallocatedMoney = 0;

    if (budget.method === '50-30-20') {
      plannedNeedsBudget = Math.round((budgetIncome * budget.allocations.needsPct) / 100);
      plannedWantsBudget = Math.round((budgetIncome * budget.allocations.wantsPct) / 100);
      plannedSavingsBudget = budgetIncome - plannedNeedsBudget - plannedWantsBudget;
      plannedExpensesBudget = plannedNeedsBudget + plannedWantsBudget;
      totalAllocatedBudget = budgetIncome;
      unallocatedMoney = 0;
    } else if (budget.method === '80-20') {
      plannedExpensesBudget = Math.round((budgetIncome * budget.allocations.expenses80Pct) / 100);
      plannedSavingsBudget = budgetIncome - plannedExpensesBudget;
      plannedNeedsBudget = Math.round((budgetIncome * budget.allocations.needs80SharePct) / 100);
      plannedWantsBudget = plannedExpensesBudget - plannedNeedsBudget;
      totalAllocatedBudget = budgetIncome;
      unallocatedMoney = 0;
    } else {

      for (const c of budget.categories) {
        totalAllocatedBudget += c.amount;
        if (c.group === 'needs') {
          plannedNeedsBudget += c.amount;
          plannedExpensesBudget += c.amount;
        } else if (c.group === 'wants') {
          plannedWantsBudget += c.amount;
          plannedExpensesBudget += c.amount;
        } else {
          plannedSavingsBudget += c.amount;
        }
      }
      unallocatedMoney = budgetIncome - totalAllocatedBudget;
    }

    const remainingExpenseBudget = plannedExpensesBudget - monthlyExpenses;
    const budgetUsedPct = plannedExpensesBudget > 0
      ? Math.round((monthlyExpenses / plannedExpensesBudget) * 1000) / 10
      : (monthlyExpenses > 0 ? 100 : 0);

    return {
      month: targetMonth,
      year: targetYear,
      user,
      budget,
      availableBalance,
      totalIncomeAllTime,
      totalExpensesAllTime,
      allTimeNetCashFlow,
      monthlyIncome,
      monthlyExpenses,
      monthlyNeedsExpenses,
      monthlyWantsExpenses,
      monthlyNetCashFlow,
      expenseByCategory,
      accounts,
      accountsTotal,
      goals,
      goalsTotal,
      totalSavings,
      monthlySavingsContributions,
      savingsRate,
      budgetIncome,
      plannedExpensesBudget,
      plannedNeedsBudget,
      plannedWantsBudget,
      plannedSavingsBudget,
      totalAllocatedBudget,
      unallocatedMoney,
      remainingExpenseBudget,
      budgetUsedPct
    };
  }

  function readObject(key) {
    const raw = safeParse(key, {});
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  }

  function getDraft(formId) {
    return readObject(storageKeys.drafts)[formId] || null;
  }

  function saveDraft(formId, data) {
    const drafts = readObject(storageKeys.drafts);
    drafts[formId] = data;
    rawSet(storageKeys.drafts, JSON.stringify(drafts));
  }

  function clearDraft(formId) {
    const drafts = readObject(storageKeys.drafts);
    if (!(formId in drafts)) return;
    delete drafts[formId];
    rawSet(storageKeys.drafts, JSON.stringify(drafts));
  }

  function getUiState() {
    return readObject(storageKeys.uiState);
  }

  function saveUiState(partial) {
    const merged = Object.assign({}, getUiState(), partial || {});
    rawSet(storageKeys.uiState, JSON.stringify(merged));
    return merged;
  }

  function resetAllData() {
    Object.values(storageKeys).forEach(rawRemove);
  }

  window.SakuRapi.storage = {
    storageKeys,
    defaultIncomeCategories,
    defaultExpenseCategories,
    validMethods,
    getUser,
    saveUser,
    getIncomeCategories,
    getExpenseCategories,
    addCustomCategory,
    getTransactions,
    saveTransactions,
    addTransaction,
    updateTransaction,
    deleteTransaction,
    createDefaultZeroBasedCategories,
    getBudgets,
    getOrCreateMonthlyBudget,
    updateMonthlyBudget,
    getEffectiveBudgetIncome,
    getSavingsGoals,
    saveSavingsGoals,
    getSavingsAccounts,
    saveSavingsAccounts,
    getSavingsTransfers,
    addSavingsTransfer,
    calculateFinancials,
    getDraft,
    saveDraft,
    clearDraft,
    getUiState,
    saveUiState,
    resetAllData
  };
})();
