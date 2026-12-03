(function () {
  'use strict';

  window.SakuRapi = window.SakuRapi || {};
  const U = window.SakuRapi.utils;
  const S = window.SakuRapi.storage;

  const filterTypes = ['all', 'income', 'expense', 'needs', 'wants'];
  const savedFilters = S.getUiState().filters || {};
  const filterState = {
    search: typeof savedFilters.search === 'string' ? savedFilters.search : '',
    type: filterTypes.includes(savedFilters.type) ? savedFilters.type : 'all',
    category: typeof savedFilters.category === 'string' ? savedFilters.category : 'all',
    month: typeof savedFilters.month === 'string' ? savedFilters.month : 'all',
    sort: savedFilters.sort === 'oldest' ? 'oldest' : 'newest'
  };

  let editingTxId = null;
  let currentModalType = 'expense';
  let currentModalExpenseType = 'needs';

  function applyFilterChange() {
    S.saveUiState({ filters: Object.assign({}, filterState) });
    renderTransactionsPage();
  }

  function saveTransactionDraft() {
    if (editingTxId) return;
    U.saveFormDraft('transactionForm', {
      modalType: currentModalType,
      modalExpenseType: currentModalExpenseType
    });
  }

  function restoreTransactionDraft() {
    const draft = S.getDraft('transactionForm');
    if (!draft || draft.modalType !== currentModalType) return;
    currentModalExpenseType = draft.modalExpenseType === 'wants' ? 'wants' : 'needs';
    syncTransactionModalUI();
    populateCategoryOptions(draft.txCategoryInput || '');
    U.restoreFormDraft('transactionForm');
    const catSelect = document.getElementById('txCategoryInput');
    const customWrap = document.getElementById('txCustomCategoryWrap');
    if (catSelect && !catSelect.value) catSelect.selectedIndex = 0;
    if (catSelect && customWrap) {
      customWrap.classList.toggle('hidden', catSelect.value !== 'newCategory');
    }
  }

  function discardTransactionDraft() {
    U.clearFormDraft('transactionForm');
    closeTransactionModal();
  }

  function populateCategoryOptions(selectedCategory) {
    const catSelect = document.getElementById('txCategoryInput');
    if (!catSelect) return;

    const list = currentModalType === 'income'
      ? S.getIncomeCategories()
      : S.getExpenseCategories(currentModalExpenseType);

    let html = '';
    for (const c of list) {
      const sel = c === selectedCategory ? ' selected' : '';
      html += `<option value="${U.escapeHtml(c)}"${sel}>${U.escapeHtml(c)}</option>`;
    }
    html += '<option value="newCategory">+ Tambah Kategori Baru...</option>';
    catSelect.innerHTML = html;

    if (selectedCategory && list.includes(selectedCategory)) {
      catSelect.value = selectedCategory;
    }

    const customWrap = document.getElementById('txCustomCategoryWrap');
    if (customWrap) customWrap.classList.add('hidden');
  }

  function syncTransactionModalUI() {
    const btnInc = document.getElementById('txSwitchIncome');
    const btnExp = document.getElementById('txSwitchExpense');
    const expTypeGroup = document.getElementById('txExpenseTypeGroup');
    const nameLabel = document.getElementById('txNameLabel');
    const nameInput = document.getElementById('txNameInput');
    const btnNeeds = document.getElementById('txExpNeedsBtn');
    const btnWants = document.getElementById('txExpWantsBtn');

    if (btnInc && btnExp) {
      btnInc.classList.toggle('active', currentModalType === 'income');
      btnExp.classList.toggle('active', currentModalType === 'expense');
    }

    if (expTypeGroup) {
      expTypeGroup.classList.toggle('hidden', currentModalType !== 'expense');
    }

    if (nameLabel && nameInput) {
      if (currentModalType === 'income') {
        nameLabel.textContent = 'Nama Pemasukan';
        nameInput.placeholder = 'Contoh: Uang saku bulanan';
      } else {
        nameLabel.textContent = 'Nama Pengeluaran';
        nameInput.placeholder = 'Contoh: Makan siang di kantin';
      }
    }

    if (btnNeeds && btnWants) {
      btnNeeds.classList.toggle('active', currentModalExpenseType === 'needs');
      btnWants.classList.toggle('active', currentModalExpenseType === 'wants');
    }
  }

  function openTransactionModal(initialType, txIdToEdit, presetCategory) {
    const modal = document.getElementById('transactionModal');
    const titleEl = document.getElementById('txModalTitle');
    const nameInput = document.getElementById('txNameInput');
    const amountInput = document.getElementById('txAmountInput');
    const dateInput = document.getElementById('txDateInput');
    const notesInput = document.getElementById('txNotesInput');
    const customCatInput = document.getElementById('txCustomCategoryInput');
    const errEl = document.getElementById('txFormError');

    if (!modal) return;
    if (errEl) errEl.textContent = '';
    if (customCatInput) customCatInput.value = '';

    editingTxId = txIdToEdit || null;

    if (editingTxId) {
      const existing = S.getTransactions().find(t => t.id === editingTxId);
      if (!existing) return;
      currentModalType = existing.type;
      currentModalExpenseType = existing.expenseType || 'needs';
      if (titleEl) titleEl.textContent = 'Edit Transaksi';
      syncTransactionModalUI();
      populateCategoryOptions(existing.category);
      if (nameInput) nameInput.value = existing.name;
      if (amountInput) amountInput.value = U.formatThousandDots(existing.amount);
      if (dateInput) dateInput.value = existing.date;
      if (notesInput) notesInput.value = existing.notes || '';
    } else {
      currentModalType = initialType === 'income' ? 'income' : 'expense';
      currentModalExpenseType = 'needs';
      if (titleEl) {
        titleEl.textContent = currentModalType === 'income'
          ? 'Catat Pemasukan Baru'
          : 'Catat Pengeluaran Baru';
      }
      syncTransactionModalUI();
      populateCategoryOptions(presetCategory || '');
      if (nameInput) nameInput.value = '';
      if (amountInput) amountInput.value = '';
      if (dateInput) dateInput.value = U.getTodayISO();
      if (notesInput) notesInput.value = '';
      if (!presetCategory) restoreTransactionDraft();
    }

    modal.classList.remove('hidden');
    if (nameInput) setTimeout(() => nameInput.focus(), 40);
  }

  function closeTransactionModal() {
    const modal = document.getElementById('transactionModal');
    if (modal) modal.classList.add('hidden');
    editingTxId = null;
  }

  function handleSaveTransaction(e) {
    e.preventDefault();
    const nameInput = document.getElementById('txNameInput');
    const amountInput = document.getElementById('txAmountInput');
    const catSelect = document.getElementById('txCategoryInput');
    const customCatInput = document.getElementById('txCustomCategoryInput');
    const dateInput = document.getElementById('txDateInput');
    const notesInput = document.getElementById('txNotesInput');
    const errEl = document.getElementById('txFormError');

    const name = (nameInput ? nameInput.value : '').trim();
    const amount = U.parseRupiahInput(amountInput ? amountInput.value : '');
    let category = catSelect ? catSelect.value : 'Lainnya';
    const date = dateInput ? dateInput.value : U.getTodayISO();
    const notes = (notesInput ? notesInput.value : '').trim();

    if (!name) {
      if (errEl) errEl.textContent = 'Mohon isi nama transaksi terlebih dahulu.';
      return;
    }
    if (amount <= 0) {
      if (errEl) errEl.textContent = 'Nominal harus lebih besar dari Rp0.';
      return;
    }
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      if (errEl) errEl.textContent = 'Mohon pilih tanggal transaksi yang valid.';
      return;
    }

    if (category === 'newCategory') {
      const customVal = (customCatInput ? customCatInput.value : '').trim();
      if (!customVal) {
        if (errEl) errEl.textContent = 'Mohon tulis nama kategori kustom baru.';
        return;
      }
      category = S.addCustomCategory(currentModalType, currentModalExpenseType, customVal);
    }

    const payload = {
      name,
      amount,
      type: currentModalType,
      category,
      expenseType: currentModalType === 'expense' ? currentModalExpenseType : '',
      date,
      notes
    };

    if (editingTxId) {
      S.updateTransaction(editingTxId, payload);
      window.SakuRapi.app.showToast('Transaksi berhasil diperbarui.', 'success');
    } else {
      S.addTransaction(payload);
      U.clearFormDraft('transactionForm');
      window.SakuRapi.app.showToast('Transaksi berhasil ditambahkan.', 'success');
    }

    closeTransactionModal();
    window.SakuRapi.app.refreshAllViews();
  }

  function quickRecordMonthlyAllowance() {
    const user = S.getUser();
    if (user.monthlyIncome <= 0) {
      openTransactionModal('income');
      return;
    }
    S.addTransaction({
      name: 'Uang Saku Bulanan',
      amount: user.monthlyIncome,
      type: 'income',
      category: 'Uang saku',
      expenseType: '',
      date: U.getTodayISO(),
      notes: 'Pencatatan cepat uang saku bulanan'
    });
    window.SakuRapi.app.showToast('Uang saku bulanan berhasil dicatat!', 'success');
    window.SakuRapi.app.refreshAllViews();
  }

  function confirmDeleteTransaction(txId) {
    const tx = S.getTransactions().find(t => t.id === txId);
    if (!tx) return;
    window.SakuRapi.app.openConfirmDialog({
      title: 'Hapus Transaksi?',
      message: `Yakin ingin menghapus transaksi "${tx.name}" sebesar ${U.formatRupiah(tx.amount)}? Data di Beranda dan Anggaran akan ikut diperbarui.`,
      confirmText: 'Ya, Hapus',
      danger: true,
      onConfirm: function () {
        S.deleteTransaction(txId);
        window.SakuRapi.app.showToast('Transaksi berhasil dihapus.', 'info');
        window.SakuRapi.app.refreshAllViews();
      }
    });
  }

  function applyQuickFilter(opts) {
    if (typeof opts.search === 'string') {
      filterState.search = opts.search;
      const sInput = document.getElementById('filterSearchInput');
      if (sInput) sInput.value = opts.search;
    }
    if (opts.type) {
      filterState.type = opts.type;
    }
    applyFilterChange();
  }

  function buildFilterOptions() {
    const catFilter = document.getElementById('filterCategorySelect');
    const monthFilter = document.getElementById('filterMonthSelect');
    const allTxs = S.getTransactions();

    if (catFilter) {
      const catSet = new Set();
      S.getIncomeCategories().forEach(c => catSet.add(c));
      S.getExpenseCategories('needs').forEach(c => catSet.add(c));
      S.getExpenseCategories('wants').forEach(c => catSet.add(c));
      allTxs.forEach(t => catSet.add(t.category));

      let html = '<option value="all">Semua Kategori</option>';
      Array.from(catSet).sort().forEach(c => {
        const sel = filterState.category === c ? ' selected' : '';
        html += `<option value="${U.escapeHtml(c)}"${sel}>${U.escapeHtml(c)}</option>`;
      });
      catFilter.innerHTML = html;
      if (filterState.category !== 'all' && !catSet.has(filterState.category)) {
        filterState.category = 'all';
      }
      catFilter.value = filterState.category;
    }

    if (monthFilter) {
      const cur = U.getCurrentMonthYear();
      const curKey = `${cur.year}-${String(cur.month).padStart(2, '0')}`;
      const monthSet = new Set([curKey]);
      allTxs.forEach(t => {
        if (t.date && t.date.length >= 7) {
          monthSet.add(t.date.slice(0, 7));
        }
      });

      const sortedMonths = Array.from(monthSet).sort().reverse();
      let html = '<option value="all">Semua Bulan</option>';
      sortedMonths.forEach(ym => {
        const parts = ym.split('-');
        const label = U.formatMonthYearIndo(parseInt(parts[1], 10), parseInt(parts[0], 10));
        const sel = filterState.month === ym ? ' selected' : '';
        html += `<option value="${ym}"${sel}>${label}</option>`;
      });
      monthFilter.innerHTML = html;
      if (filterState.month !== 'all' && !monthSet.has(filterState.month)) {
        filterState.month = 'all';
      }
      monthFilter.value = filterState.month;
    }
  }

  function getFilteredTransactions() {
    const all = S.getTransactions();
    const q = filterState.search.trim().toLowerCase();

    const filtered = all.filter(tx => {
      if (filterState.type === 'income' && tx.type !== 'income') return false;
      if (filterState.type === 'expense' && tx.type !== 'expense') return false;
      if (filterState.type === 'needs' && !(tx.type === 'expense' && tx.expenseType === 'needs')) return false;
      if (filterState.type === 'wants' && !(tx.type === 'expense' && tx.expenseType === 'wants')) return false;

      if (filterState.category !== 'all' && tx.category !== filterState.category) return false;
      if (filterState.month !== 'all' && (!tx.date || !tx.date.startsWith(filterState.month))) return false;

      if (q) {
        const hay = `${tx.name} ${tx.category} ${tx.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (a.date === b.date) return 0;
      return filterState.sort === 'newest'
        ? (a.date < b.date ? 1 : -1)
        : (a.date > b.date ? 1 : -1);
    });

    return filtered;
  }

  function renderTransactionRowHTML(tx, showActions) {
    const isInc = tx.type === 'income';
    const sign = isInc ? '+' : '-';
    const kind = isInc ? 'income' : 'expense';
    const typeLabel = isInc ? 'Pemasukan' : (tx.expenseType === 'wants' ? 'Keinginan' : 'Kebutuhan');
    const txId = U.escapeHtml(tx.id);

    const notesPart = tx.notes
      ? `<div class="activity-note">${U.escapeHtml(tx.notes)}</div>`
      : '';

    const actionsHtml = showActions
      ? `<div class="activity-actions">
           <button type="button" class="btn btn-primary btn-sm" data-action="edit-tx" data-id="${txId}">Edit</button>
           <button type="button" class="mini-icon-btn delete" data-action="delete-tx" data-id="${txId}" title="Hapus Transaksi" aria-label="Hapus Transaksi">
             <i data-lucide="trash-2"></i>
           </button>
         </div>`
      : '';

    return `
      <div class="activity-card">
        <div class="activity-date">${U.formatDateIndo(tx.date)}</div>
        <div class="activity-body">
          <div class="activity-thumb ${kind}">
            <i data-lucide="${isInc ? 'arrow-down-left' : 'arrow-up-right'}"></i>
          </div>
          <div class="activity-info">
            <div class="activity-name">${U.escapeHtml(tx.name)}</div>
            <div class="activity-status">
              <i data-lucide="check-circle-2"></i>
              <span>${typeLabel}, ${U.escapeHtml(tx.category)}</span>
            </div>
            ${notesPart}
          </div>
          <div class="activity-side">
            <div class="activity-amount ${kind}">${sign}${U.formatRupiah(tx.amount)}</div>
            ${actionsHtml}
          </div>
        </div>
      </div>
    `;
  }

  function syncTypeTabs() {
    document.querySelectorAll('[data-type-tab]').forEach(tab => {
      tab.classList.toggle('active', tab.dataset.typeTab === filterState.type);
    });
  }

  function renderTransactionsPage() {
    buildFilterOptions();
    syncTypeTabs();
    const listContainer = document.getElementById('transactionsListContainer');
    const sumIncomeEl = document.getElementById('txFilterIncomeSum');
    const sumExpenseEl = document.getElementById('txFilterExpenseSum');
    const sumNetEl = document.getElementById('txFilterNetSum');
    const countBadge = document.getElementById('txResultCountBadge');

    if (!listContainer) return;

    const allTxs = S.getTransactions();
    const filtered = getFilteredTransactions();

    let incSum = 0;
    let expSum = 0;
    for (const t of filtered) {
      if (t.type === 'income') incSum += t.amount;
      else expSum += t.amount;
    }

    if (sumIncomeEl) sumIncomeEl.textContent = U.formatRupiah(incSum);
    if (sumExpenseEl) sumExpenseEl.textContent = U.formatRupiah(expSum);
    if (sumNetEl) sumNetEl.textContent = U.formatRupiah(incSum - expSum);
    if (countBadge) countBadge.textContent = `${filtered.length} Transaksi`;

    if (allTxs.length === 0) {
      listContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i data-lucide="receipt"></i></div>
          <div class="empty-state-title">Belum Ada Riwayat Transaksi</div>
          <p class="empty-state-desc">Belum ada transaksi. Yuk, catat pemasukan atau pengeluaran pertamamu!</p>
          <div style="display:flex;gap:0.6rem;justify-content:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-success btn-sm" data-action="open-income-modal">
              <i data-lucide="plus"></i> Catat Pemasukan
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="open-expense-modal">
              <i data-lucide="minus"></i> Catat Pengeluaran
            </button>
          </div>
        </div>
      `;
      U.refreshIcons();
      return;
    }

    if (filtered.length === 0) {
      listContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-state-icon"><i data-lucide="search-x"></i></div>
          <div class="empty-state-title">Tidak Ada Transaksi yang Cocok</div>
          <p class="empty-state-desc">Coba ubah kata kunci pencarian atau atur ulang filter kategori dan bulan.</p>
          <button type="button" class="btn btn-outline btn-sm" data-action="reset-tx-filters">Reset Filter</button>
        </div>
      `;
      U.refreshIcons();
      return;
    }

    listContainer.innerHTML = filtered.map(tx => renderTransactionRowHTML(tx, true)).join('');
    U.refreshIcons();
  }

  function resetFilters() {
    filterState.search = '';
    filterState.type = 'all';
    filterState.category = 'all';
    filterState.month = 'all';
    filterState.sort = 'newest';

    const sInput = document.getElementById('filterSearchInput');
    const heroSearch = document.getElementById('heroSearchInput');
    const sortSelect = document.getElementById('filterSortSelect');
    if (sInput) sInput.value = '';
    if (heroSearch) heroSearch.value = '';
    if (sortSelect) sortSelect.value = 'newest';

    applyFilterChange();
  }

  function bindTransactionEvents() {
    const amountInput = document.getElementById('txAmountInput');
    U.attachCurrencyFormatter(amountInput);

    const btnInc = document.getElementById('txSwitchIncome');
    const btnExp = document.getElementById('txSwitchExpense');
    if (btnInc) {
      btnInc.addEventListener('click', function () {
        currentModalType = 'income';
        syncTransactionModalUI();
        populateCategoryOptions('');
        saveTransactionDraft();
      });
    }
    if (btnExp) {
      btnExp.addEventListener('click', function () {
        currentModalType = 'expense';
        syncTransactionModalUI();
        populateCategoryOptions('');
        saveTransactionDraft();
      });
    }

    const btnNeeds = document.getElementById('txExpNeedsBtn');
    const btnWants = document.getElementById('txExpWantsBtn');
    if (btnNeeds) {
      btnNeeds.addEventListener('click', function () {
        currentModalExpenseType = 'needs';
        syncTransactionModalUI();
        populateCategoryOptions('');
        saveTransactionDraft();
      });
    }
    if (btnWants) {
      btnWants.addEventListener('click', function () {
        currentModalExpenseType = 'wants';
        syncTransactionModalUI();
        populateCategoryOptions('');
        saveTransactionDraft();
      });
    }

    const catSelect = document.getElementById('txCategoryInput');
    if (catSelect) {
      catSelect.addEventListener('change', function () {
        const wrap = document.getElementById('txCustomCategoryWrap');
        if (wrap) {
          wrap.classList.toggle('hidden', this.value !== 'newCategory');
        }
      });
    }

    const form = document.getElementById('transactionForm');
    if (form) {
      form.addEventListener('submit', handleSaveTransaction);
      form.addEventListener('input', saveTransactionDraft);
    }

    const closeBtn = document.getElementById('closeTxModalBtn');
    const cancelBtn = document.getElementById('cancelTxModalBtn');
    if (closeBtn) closeBtn.addEventListener('click', closeTransactionModal);
    if (cancelBtn) cancelBtn.addEventListener('click', discardTransactionDraft);

    const sInput = document.getElementById('filterSearchInput');
    const cSelect = document.getElementById('filterCategorySelect');
    const mSelect = document.getElementById('filterMonthSelect');
    const sortSelect = document.getElementById('filterSortSelect');

    if (sInput) sInput.value = filterState.search;
    if (sortSelect) sortSelect.value = filterState.sort;

    if (sInput) {
      sInput.addEventListener('input', function () {
        filterState.search = this.value;
        applyFilterChange();
      });
    }
    document.querySelectorAll('[data-type-tab]').forEach(tab => {
      tab.addEventListener('click', function () {
        filterState.type = this.dataset.typeTab;
        applyFilterChange();
      });
    });
    if (cSelect) {
      cSelect.addEventListener('change', function () {
        filterState.category = this.value;
        applyFilterChange();
      });
    }
    if (mSelect) {
      mSelect.addEventListener('change', function () {
        filterState.month = this.value;
        applyFilterChange();
      });
    }
    if (sortSelect) {
      sortSelect.addEventListener('change', function () {
        filterState.sort = this.value;
        applyFilterChange();
      });
    }
  }

  window.SakuRapi.transactions = {
    openTransactionModal,
    closeTransactionModal,
    quickRecordMonthlyAllowance,
    confirmDeleteTransaction,
    applyQuickFilter,
    renderTransactionRowHTML,
    renderTransactionsPage,
    resetFilters,
    bindTransactionEvents
  };
})();
