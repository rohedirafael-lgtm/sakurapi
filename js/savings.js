(function () {
  'use strict';

  window.SakuRapi = window.SakuRapi || {};
  const U = window.SakuRapi.utils;
  const S = window.SakuRapi.storage;

  const accountLabels = {
    generalSavings: 'Tabungan Umum',
    emergencyFund: 'Dana Darurat',
    investmentAllocation: 'Alokasi Investasi'
  };

  let editingGoalId = null;

  let fundOp = null;

  function openGoalModal(goalId) {
    const modal = document.getElementById('goalModal');
    const titleEl = document.getElementById('goalModalTitle');
    const nameInp = document.getElementById('goalNameInput');
    const targetInp = document.getElementById('goalTargetInput');
    const curInp = document.getElementById('goalCurrentInput');
    const curWrap = document.getElementById('goalCurrentWrap');
    const sourceSel = document.getElementById('goalSourceSelect');
    const dateInp = document.getElementById('goalDateInput');
    const descInp = document.getElementById('goalDescInput');
    const errEl = document.getElementById('goalFormError');

    if (!modal) return;
    if (errEl) errEl.textContent = '';
    editingGoalId = goalId || null;

    if (editingGoalId) {
      const g = S.getSavingsGoals().find(item => item.id === editingGoalId);
      if (!g) return;
      if (titleEl) titleEl.textContent = 'Edit Target Tabungan';
      if (nameInp) nameInp.value = g.name;
      if (targetInp) targetInp.value = U.formatThousandDots(g.targetAmount);
      if (curInp) curInp.value = g.currentAmount > 0 ? U.formatThousandDots(g.currentAmount) : '';

      if (curWrap) curWrap.classList.add('hidden');
      if (dateInp) dateInp.value = g.targetDate || '';
      if (descInp) descInp.value = g.description || '';
    } else {
      if (titleEl) titleEl.textContent = 'Buat Target Tabungan Baru';
      if (nameInp) nameInp.value = '';
      if (targetInp) targetInp.value = '';
      if (curInp) curInp.value = '';
      if (curWrap) curWrap.classList.remove('hidden');
      if (sourceSel) sourceSel.value = 'external';
      if (dateInp) dateInp.value = '';
      if (descInp) descInp.value = '';
      U.restoreFormDraft('goalForm');
    }

    modal.classList.remove('hidden');
  }

  function closeGoalModal() {
    const modal = document.getElementById('goalModal');
    if (modal) modal.classList.add('hidden');
    editingGoalId = null;
  }

  function handleSaveGoal(e) {
    e.preventDefault();
    const nameInp = document.getElementById('goalNameInput');
    const targetInp = document.getElementById('goalTargetInput');
    const curInp = document.getElementById('goalCurrentInput');
    const sourceSel = document.getElementById('goalSourceSelect');
    const dateInp = document.getElementById('goalDateInput');
    const descInp = document.getElementById('goalDescInput');
    const errEl = document.getElementById('goalFormError');

    const name = (nameInp ? nameInp.value : '').trim();
    const targetAmount = U.parseRupiahInput(targetInp ? targetInp.value : '');
    const initialCurrent = U.parseRupiahInput(curInp ? curInp.value : '');
    const initialSource = sourceSel ? sourceSel.value : 'external';
    const targetDate = dateInp ? dateInp.value : '';
    const description = (descInp ? descInp.value : '').trim();

    if (!name) {
      if (errEl) errEl.textContent = 'Mohon isi nama target tabungan.';
      return;
    }
    if (targetAmount <= 0) {
      if (errEl) errEl.textContent = 'Target nominal harus lebih besar dari Rp0.';
      return;
    }

    const goals = S.getSavingsGoals();

    if (editingGoalId) {
      const idx = goals.findIndex(g => g.id === editingGoalId);
      if (idx >= 0) {
        goals[idx].name = name;
        goals[idx].targetAmount = targetAmount;
        goals[idx].targetDate = targetDate;
        goals[idx].description = description;
        S.saveSavingsGoals(goals);
        window.SakuRapi.app.showToast('Target tabungan berhasil diperbarui.', 'success');
      }
    } else {
      if (initialCurrent > 0 && initialSource === 'balance') {
        const fin = S.calculateFinancials();
        if (initialCurrent > fin.availableBalance) {
          if (errEl) {
            errEl.textContent = `Saldo tersedia (${U.formatRupiah(fin.availableBalance)}) tidak mencukupi. Pilih sumber "Tabungan Sebelumnya (Luar Saldo)" jika uangnya sudah kamu miliki terpisah.`;
          }
          return;
        }
      }

      const newGoal = {
        id: U.generateId('goal'),
        name,
        targetAmount,
        currentAmount: initialCurrent,
        targetDate,
        description
      };
      goals.unshift(newGoal);
      S.saveSavingsGoals(goals);

      if (initialCurrent > 0) {
        S.addSavingsTransfer({
          amount: initialCurrent,
          direction: initialSource === 'balance' ? 'toSavings' : 'externalDeposit',
          targetLabel: name
        });
      }
      U.clearFormDraft('goalForm');
      window.SakuRapi.app.showToast('Target tabungan berhasil dibuat.', 'success');
    }

    closeGoalModal();
    window.SakuRapi.app.refreshAllViews();
  }

  function confirmDeleteGoal(goalId) {
    const goals = S.getSavingsGoals();
    const g = goals.find(item => item.id === goalId);
    if (!g) return;

    window.SakuRapi.app.openConfirmDialog({
      title: 'Hapus Target Tabungan?',
      message: `Yakin ingin menghapus target "${g.name}"? ${g.currentAmount > 0 ? 'Dana terkumpul sebesar ' + U.formatRupiah(g.currentAmount) + ' akan dipindahkan otomatis ke Tabungan Umum agar tidak hilang.' : ''}`,
      confirmText: 'Ya, Hapus Target',
      danger: true,
      onConfirm: function () {
        if (g.currentAmount > 0) {
          const acc = S.getSavingsAccounts();
          acc.generalSavings += g.currentAmount;
          S.saveSavingsAccounts(acc);
        }
        const remaining = goals.filter(item => item.id !== goalId);
        S.saveSavingsGoals(remaining);
        window.SakuRapi.app.showToast('Target tabungan berhasil dihapus.', 'info');
        window.SakuRapi.app.refreshAllViews();
      }
    });
  }

  function openFundModal(targetType, targetKey, action) {
    const modal = document.getElementById('savingsFundModal');
    const titleEl = document.getElementById('savingsFundModalTitle');
    const subEl = document.getElementById('savingsFundSubtitle');
    const amtInp = document.getElementById('savingsFundAmountInput');
    const srcGroup = document.getElementById('savingsFundSourceGroup');
    const destGroup = document.getElementById('savingsFundDestGroup');
    const eduNote = document.getElementById('savingsFundEduNote');
    const errEl = document.getElementById('savingsFundError');

    if (!modal) return;
    if (errEl) errEl.textContent = '';
    if (amtInp) amtInp.value = '';

    fundOp = { targetType, targetKey, action };

    let currentSaved = 0;
    let label = '';

    if (targetType === 'goal') {
      const g = S.getSavingsGoals().find(i => i.id === targetKey);
      if (!g) return;
      currentSaved = g.currentAmount;
      label = g.name;
    } else {
      const acc = S.getSavingsAccounts();
      currentSaved = acc[targetKey] || 0;
      label = accountLabels[targetKey] || 'Tabungan';
    }

    const fin = S.calculateFinancials();

    if (action === 'add') {
      if (titleEl) titleEl.textContent = `Tambah Simpanan: ${label}`;
      if (subEl) {
        subEl.textContent = `Saldo tersedia saat ini: ${U.formatRupiah(fin.availableBalance)} • Terkumpul di pos ini: ${U.formatRupiah(currentSaved)}`;
      }
      if (srcGroup) srcGroup.classList.remove('hidden');
      if (destGroup) destGroup.classList.add('hidden');
    } else {
      if (titleEl) titleEl.textContent = `Tarik Simpanan: ${label}`;
      if (subEl) {
        subEl.textContent = `Maksimal yang dapat ditarik dari pos ini: ${U.formatRupiah(currentSaved)}`;
      }
      if (srcGroup) srcGroup.classList.add('hidden');
      if (destGroup) destGroup.classList.remove('hidden');
    }

    if (eduNote) {
      eduNote.classList.toggle('hidden', !(targetType === 'account' && targetKey === 'investmentAllocation'));
    }

    modal.classList.remove('hidden');
    if (amtInp) setTimeout(() => amtInp.focus(), 40);
  }

  function closeFundModal() {
    const modal = document.getElementById('savingsFundModal');
    if (modal) modal.classList.add('hidden');
    fundOp = null;
  }

  function handleSaveFundOperation(e) {
    e.preventDefault();
    if (!fundOp) return;

    const amtInp = document.getElementById('savingsFundAmountInput');
    const srcSel = document.getElementById('savingsFundSourceSelect');
    const destSel = document.getElementById('savingsFundDestSelect');
    const errEl = document.getElementById('savingsFundError');

    const amount = U.parseRupiahInput(amtInp ? amtInp.value : '');
    if (amount <= 0) {
      if (errEl) errEl.textContent = 'Masukkan nominal lebih besar dari Rp0.';
      return;
    }

    const fin = S.calculateFinancials();

    if (fundOp.action === 'add') {
      const source = srcSel ? srcSel.value : 'balance';
      if (source === 'balance' && amount > fin.availableBalance) {
        if (errEl) {
          errEl.textContent = `Saldo tersedia (${U.formatRupiah(fin.availableBalance)}) tidak mencukupi. Kurangi nominal atau pilih "Setoran Baru (Uang Luar Saldo)".`;
        }
        return;
      }

      if (fundOp.targetType === 'goal') {
        const goals = S.getSavingsGoals();
        const idx = goals.findIndex(g => g.id === fundOp.targetKey);
        if (idx === -1) return;
        goals[idx].currentAmount += amount;
        S.saveSavingsGoals(goals);
        S.addSavingsTransfer({
          amount,
          direction: source === 'balance' ? 'toSavings' : 'externalDeposit',
          targetLabel: goals[idx].name
        });
      } else {
        const acc = S.getSavingsAccounts();
        acc[fundOp.targetKey] = (acc[fundOp.targetKey] || 0) + amount;
        S.saveSavingsAccounts(acc);
        S.addSavingsTransfer({
          amount,
          direction: source === 'balance' ? 'toSavings' : 'externalDeposit',
          targetLabel: accountLabels[fundOp.targetKey]
        });
      }
      window.SakuRapi.app.showToast('Tabungan berhasil ditambahkan!', 'success');
    } else {

      const dest = destSel ? destSel.value : 'balance';
      if (fundOp.targetType === 'goal') {
        const goals = S.getSavingsGoals();
        const idx = goals.findIndex(g => g.id === fundOp.targetKey);
        if (idx === -1) return;
        if (amount > goals[idx].currentAmount) {
          if (errEl) errEl.textContent = `Nominal melebihi saldo tabungan target (${U.formatRupiah(goals[idx].currentAmount)}).`;
          return;
        }
        goals[idx].currentAmount -= amount;
        S.saveSavingsGoals(goals);
        if (dest === 'balance') {
          S.addSavingsTransfer({
            amount,
            direction: 'fromSavings',
            targetLabel: goals[idx].name
          });
        }
      } else {
        const acc = S.getSavingsAccounts();
        const availableInCat = acc[fundOp.targetKey] || 0;
        if (amount > availableInCat) {
          if (errEl) errEl.textContent = `Nominal melebihi saldo ${accountLabels[fundOp.targetKey]} (${U.formatRupiah(availableInCat)}).`;
          return;
        }
        acc[fundOp.targetKey] = availableInCat - amount;
        S.saveSavingsAccounts(acc);
        if (dest === 'balance') {
          S.addSavingsTransfer({
            amount,
            direction: 'fromSavings',
            targetLabel: accountLabels[fundOp.targetKey]
          });
        }
      }
      window.SakuRapi.app.showToast('Penarikan tabungan berhasil dicatat.', 'info');
    }

    closeFundModal();
    window.SakuRapi.app.refreshAllViews();
  }

  function openTransferCategoryModal() {
    const modal = document.getElementById('categoryTransferModal');
    const amtInp = document.getElementById('transferAmountInput');
    const errEl = document.getElementById('transferFormError');
    if (!modal) return;
    if (amtInp) amtInp.value = '';
    if (errEl) errEl.textContent = '';
    modal.classList.remove('hidden');
  }

  function closeTransferCategoryModal() {
    const modal = document.getElementById('categoryTransferModal');
    if (modal) modal.classList.add('hidden');
  }

  function handleTransferBetweenCategories(e) {
    e.preventDefault();
    const fromSel = document.getElementById('transferFromSelect');
    const toSel = document.getElementById('transferToSelect');
    const amtInp = document.getElementById('transferAmountInput');
    const errEl = document.getElementById('transferFormError');

    const fromKey = fromSel ? fromSel.value : 'generalSavings';
    const toKey = toSel ? toSel.value : 'emergencyFund';
    const amount = U.parseRupiahInput(amtInp ? amtInp.value : '');

    if (fromKey === toKey) {
      if (errEl) errEl.textContent = 'Kategori asal dan tujuan tidak boleh sama.';
      return;
    }
    if (amount <= 0) {
      if (errEl) errEl.textContent = 'Nominal pindah kategori harus lebih besar dari Rp0.';
      return;
    }

    const acc = S.getSavingsAccounts();
    if (amount > (acc[fromKey] || 0)) {
      if (errEl) {
        errEl.textContent = `Saldo ${accountLabels[fromKey]} (${U.formatRupiah(acc[fromKey] || 0)}) tidak mencukupi.`;
      }
      return;
    }

    acc[fromKey] -= amount;
    acc[toKey] = (acc[toKey] || 0) + amount;
    S.saveSavingsAccounts(acc);

    closeTransferCategoryModal();
    window.SakuRapi.app.showToast(
      `Berhasil memindahkan ${U.formatRupiah(amount)} ke ${accountLabels[toKey]} tanpa mengurangi saldo utama.`,
      'success'
    );
    window.SakuRapi.app.refreshAllViews();
  }

  function renderSavingsPage() {
    const fin = S.calculateFinancials();

    const totalEl = document.getElementById('savTotalAllEl');
    const rateEl = document.getElementById('savRateBadgeEl');
    const availEl = document.getElementById('savAvailBalanceEl');
    const genEl = document.getElementById('savGeneralVal');
    const emgEl = document.getElementById('savEmergencyVal');
    const invEl = document.getElementById('savInvestmentVal');
    const goalsContainer = document.getElementById('savingsGoalsContainer');

    if (totalEl) totalEl.textContent = U.formatRupiah(fin.totalSavings);
    if (rateEl) rateEl.textContent = `Rasio Menabung Bulan Ini: ${fin.savingsRate}%`;
    if (availEl) availEl.textContent = U.formatRupiah(fin.availableBalance);
    if (genEl) genEl.textContent = U.formatRupiah(fin.accounts.generalSavings);
    if (emgEl) emgEl.textContent = U.formatRupiah(fin.accounts.emergencyFund);
    if (invEl) invEl.textContent = U.formatRupiah(fin.accounts.investmentAllocation);

    if (!goalsContainer) return;

    if (fin.goals.length === 0) {
      goalsContainer.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-state-icon"><i data-lucide="piggy-bank"></i></div>
          <div class="empty-state-title">Belum Ada Target Tabungan Impian</div>
          <p class="empty-state-desc">Yuk mulai kebiasaan menabung! Buat target seperti membeli laptop, sepeda, perlengkapan sekolah, atau liburan.</p>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-create-goal">
            <i data-lucide="plus"></i> Buat Target Pertama
          </button>
        </div>
      `;
      U.refreshIcons();
      return;
    }

    goalsContainer.innerHTML = fin.goals.map(g => {
      const pctRaw = g.targetAmount > 0 ? Math.round((g.currentAmount / g.targetAmount) * 100) : 0;
      const pctBar = Math.min(100, pctRaw);
      const remaining = Math.max(0, g.targetAmount - g.currentAmount);
      const isCompleted = g.currentAmount >= g.targetAmount;
      const goalId = U.escapeHtml(g.id);
      const dateLabel = g.targetDate
        ? `Target ${U.formatDateIndo(g.targetDate)}`
        : 'Tanpa batas tanggal';

      return `
        <div class="goal-card">
          <div class="goal-cover ${isCompleted ? 'done' : ''}">
            <i data-lucide="${isCompleted ? 'party-popper' : 'target'}"></i>
            <span class="goal-cover-pct">${pctRaw}%</span>
          </div>
          <div class="goal-main">
            <div class="goal-name">${U.escapeHtml(g.name)}</div>
            <div class="goal-line">
              <i data-lucide="calendar"></i>
              <span>${U.escapeHtml(dateLabel)}</span>
            </div>
            <div class="goal-line">
              <span class="goal-tag">TERKUMPUL</span>
              <span><strong>${U.formatRupiah(g.currentAmount)}</strong> dari ${U.formatRupiah(g.targetAmount)}</span>
            </div>
            ${g.description ? `<p class="card-subtitle">${U.escapeHtml(g.description)}</p>` : ''}
            <div class="progress-track">
              <div class="progress-fill ${isCompleted ? 'green' : 'purple'}" style="width:${pctBar}%"></div>
            </div>
            <span class="goal-remaining">${isCompleted ? 'Target tercapai' : 'Kurang ' + U.formatRupiah(remaining)}</span>
            <div class="goal-actions">
              <button type="button" class="btn btn-primary btn-sm" data-action="goal-add-fund" data-id="${goalId}">
                <i data-lucide="plus"></i> Tambah
              </button>
              <button type="button" class="btn btn-outline btn-sm" data-action="goal-withdraw-fund" data-id="${goalId}">
                <i data-lucide="minus"></i> Tarik
              </button>
              <button type="button" class="mini-icon-btn" data-action="edit-goal" data-id="${goalId}" title="Edit Target" aria-label="Edit Target">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="mini-icon-btn delete" data-action="delete-goal" data-id="${goalId}" title="Hapus Target" aria-label="Hapus Target">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    U.refreshIcons();
  }

  function bindSavingsEvents() {
    U.attachCurrencyFormatter(document.getElementById('goalTargetInput'));
    U.attachCurrencyFormatter(document.getElementById('goalCurrentInput'));
    U.attachCurrencyFormatter(document.getElementById('savingsFundAmountInput'));
    U.attachCurrencyFormatter(document.getElementById('transferAmountInput'));

    const openGoalBtn = document.getElementById('openAddGoalBtn');
    if (openGoalBtn) openGoalBtn.addEventListener('click', () => openGoalModal(null));

    const closeGoal = document.getElementById('closeGoalModalBtn');
    const cancelGoal = document.getElementById('cancelGoalModalBtn');
    if (closeGoal) closeGoal.addEventListener('click', closeGoalModal);
    if (cancelGoal) {
      cancelGoal.addEventListener('click', function () {
        U.clearFormDraft('goalForm');
        closeGoalModal();
      });
    }

    const goalForm = document.getElementById('goalForm');
    if (goalForm) {
      goalForm.addEventListener('submit', handleSaveGoal);
      goalForm.addEventListener('input', function () {
        if (!editingGoalId) U.saveFormDraft('goalForm');
      });
    }

    const closeFund = document.getElementById('closeSavingsFundModalBtn');
    const cancelFund = document.getElementById('cancelSavingsFundModalBtn');
    if (closeFund) closeFund.addEventListener('click', closeFundModal);
    if (cancelFund) cancelFund.addEventListener('click', closeFundModal);

    const fundForm = document.getElementById('savingsFundForm');
    if (fundForm) fundForm.addEventListener('submit', handleSaveFundOperation);

    const openTransferBtn = document.getElementById('openTransferCategoryBtn');
    if (openTransferBtn) openTransferBtn.addEventListener('click', openTransferCategoryModal);

    const closeTr = document.getElementById('closeTransferModalBtn');
    const cancelTr = document.getElementById('cancelTransferModalBtn');
    if (closeTr) closeTr.addEventListener('click', closeTransferCategoryModal);
    if (cancelTr) cancelTr.addEventListener('click', closeTransferCategoryModal);

    const trForm = document.getElementById('categoryTransferForm');
    if (trForm) trForm.addEventListener('submit', handleTransferBetweenCategories);
  }

  window.SakuRapi.savings = {
    openGoalModal,
    confirmDeleteGoal,
    openFundModal,
    openTransferCategoryModal,
    renderSavingsPage,
    bindSavingsEvents
  };
})();
