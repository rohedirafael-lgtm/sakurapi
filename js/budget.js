(function () {
  'use strict';

  window.SakuRapi = window.SakuRapi || {};
  const U = window.SakuRapi.utils;
  const S = window.SakuRapi.storage;

  const initMY = U.getCurrentMonthYear();
  const state = {
    month: initMY.month,
    year: initMY.year,
    editingZbId: null
  };

  let budgetChartInstance = null;

  function getProgressBarClass(pct) {
    if (pct > 100) return 'red';
    if (pct >= 80) return 'amber';
    return 'green';
  }

  function navigateMonth(delta) {
    let m = state.month + delta;
    let y = state.year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    state.month = m;
    state.year = y;
    renderBudgetPage();
  }

  function jumpToCurrentMonth() {
    const cur = U.getCurrentMonthYear();
    state.month = cur.month;
    state.year = cur.year;
    renderBudgetPage();
  }

  function selectBudgetMethod(method) {
    if (!S.validMethods.includes(method)) return;
    S.updateMonthlyBudget(state.month, state.year, { method });

    const cur = U.getCurrentMonthYear();
    if (state.month === cur.month && state.year === cur.year) {
      S.saveUser({ preferredBudgetMethod: method });
    }
    window.SakuRapi.app.showToast(`Metode anggaran diubah ke ${U.getMethodLabel(method)}.`, 'success');
    window.SakuRapi.app.refreshAllViews();
  }

  function renderBudgetComparisonChart(fin) {
    const canvas = document.getElementById('budgetCompareChart');
    const emptyEl = document.getElementById('budgetChartEmpty');
    if (!canvas) return;

    if (budgetChartInstance) {
      budgetChartInstance.destroy();
      budgetChartInstance = null;
    }

    const hasAnyValue =
      fin.plannedNeedsBudget > 0 ||
      fin.plannedWantsBudget > 0 ||
      fin.plannedSavingsBudget > 0 ||
      fin.monthlyNeedsExpenses > 0 ||
      fin.monthlyWantsExpenses > 0 ||
      fin.monthlySavingsContributions > 0;

    if (!hasAnyValue || typeof window.Chart === 'undefined') {
      if (emptyEl) emptyEl.classList.remove('hidden');
      return;
    }
    if (emptyEl) emptyEl.classList.add('hidden');

    const labelColor = U.cssVar('--text-secondary');
    const gridColor = U.cssVar('--border');

    budgetChartInstance = new window.Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ['Kebutuhan', 'Keinginan', 'Tabungan & Investasi'],
        datasets: [
          {
            label: 'Rencana Anggaran',
            data: [fin.plannedNeedsBudget, fin.plannedWantsBudget, fin.plannedSavingsBudget],
            backgroundColor: U.cssVar('--primary'),
            borderRadius: 8
          },
          {
            label: 'Realisasi Aktual',
            data: [fin.monthlyNeedsExpenses, fin.monthlyWantsExpenses, fin.monthlySavingsContributions],
            backgroundColor: U.cssVar('--accent-blue'),
            borderRadius: 8
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: labelColor, font: { family: "'Hanken Grotesk', sans-serif", weight: '600' } }
          },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                return `${ctx.dataset.label}: ${U.formatRupiah(ctx.raw)}`;
              }
            }
          }
        },
        scales: {
          x: {
            ticks: { color: labelColor, font: { family: "'Hanken Grotesk', sans-serif", weight: '600' } },
            grid: { display: false }
          },
          y: {
            beginAtZero: true,
            ticks: {
              color: labelColor,
              callback: function (v) {
                if (v >= 1000000) return 'Rp' + (v / 1000000).toFixed(1).replace('.0', '') + 'jt';
                if (v >= 1000) return 'Rp' + Math.round(v / 1000) + 'rb';
                return 'Rp' + v;
              }
            },
            grid: { color: gridColor }
          }
        }
      }
    });
  }

  function render503020Section(fin) {
    const alloc = fin.budget.allocations;
    const needsPctUsed = fin.plannedNeedsBudget > 0
      ? Math.round((fin.monthlyNeedsExpenses / fin.plannedNeedsBudget) * 100)
      : (fin.monthlyNeedsExpenses > 0 ? 100 : 0);
    const wantsPctUsed = fin.plannedWantsBudget > 0
      ? Math.round((fin.monthlyWantsExpenses / fin.plannedWantsBudget) * 100)
      : (fin.monthlyWantsExpenses > 0 ? 100 : 0);
    const savPctUsed = fin.plannedSavingsBudget > 0
      ? Math.round((fin.monthlySavingsContributions / fin.plannedSavingsBudget) * 100)
      : 0;

    const remNeeds = fin.plannedNeedsBudget - fin.monthlyNeedsExpenses;
    const remWants = fin.plannedWantsBudget - fin.monthlyWantsExpenses;
    const remSavings = fin.plannedSavingsBudget - fin.monthlySavingsContributions;

    return `
      <div class="allocation-cards-grid">
        <div class="alloc-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="card-title">Kebutuhan (Needs)</span>
            <span class="badge badge-primary">${alloc.needsPct}%</span>
          </div>
          <div class="alloc-numbers">
            <div><span class="alloc-num-label">Target</span><span class="alloc-num-val">${U.formatRupiah(fin.plannedNeedsBudget)}</span></div>
            <div><span class="alloc-num-label">Terpakai</span><span class="alloc-num-val">${U.formatRupiah(fin.monthlyNeedsExpenses)}</span></div>
            <div><span class="alloc-num-label">Sisa</span><span class="alloc-num-val" style="color:${remNeeds < 0 ? 'var(--danger)' : 'var(--success)'}">${U.formatRupiah(remNeeds)}</span></div>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${getProgressBarClass(needsPctUsed)}" style="width:${Math.min(100, needsPctUsed)}%"></div>
          </div>
          <div class="card-subtitle">Terpakai ${needsPctUsed}% dari alokasi kebutuhan</div>
        </div>

        <div class="alloc-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="card-title">Keinginan (Wants)</span>
            <span class="badge badge-secondary">${alloc.wantsPct}%</span>
          </div>
          <div class="alloc-numbers">
            <div><span class="alloc-num-label">Target</span><span class="alloc-num-val">${U.formatRupiah(fin.plannedWantsBudget)}</span></div>
            <div><span class="alloc-num-label">Terpakai</span><span class="alloc-num-val">${U.formatRupiah(fin.monthlyWantsExpenses)}</span></div>
            <div><span class="alloc-num-label">Sisa</span><span class="alloc-num-val" style="color:${remWants < 0 ? 'var(--danger)' : 'var(--success)'}">${U.formatRupiah(remWants)}</span></div>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${getProgressBarClass(wantsPctUsed)}" style="width:${Math.min(100, wantsPctUsed)}%"></div>
          </div>
          <div class="card-subtitle">Terpakai ${wantsPctUsed}% dari alokasi keinginan</div>
        </div>

        <div class="alloc-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="card-title">Tabungan & Investasi</span>
            <span class="badge badge-success">${alloc.savingsPct}%</span>
          </div>
          <div class="alloc-numbers">
            <div><span class="alloc-num-label">Target</span><span class="alloc-num-val">${U.formatRupiah(fin.plannedSavingsBudget)}</span></div>
            <div><span class="alloc-num-label">Terkumpul</span><span class="alloc-num-val">${U.formatRupiah(fin.monthlySavingsContributions)}</span></div>
            <div><span class="alloc-num-label">Kurang</span><span class="alloc-num-val">${U.formatRupiah(Math.max(0, remSavings))}</span></div>
          </div>
          <div class="progress-track">
            <div class="progress-fill purple" style="width:${Math.min(100, savPctUsed)}%"></div>
          </div>
          <div class="card-subtitle">Tercapai ${savPctUsed}% dari target menabung bulan ini</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Kustomisasi Persentase 50/30/20</div>
            <div class="card-subtitle">Sesuaikan persentase sesuai prioritasmu. Tersimpan otomatis saat total tepat 100%.</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="reset503020Btn">Reset Default (50/30/20)</button>
        </div>
        <form id="form503020Custom">
          <div class="savings-cat-grid" style="margin-bottom:0.85rem;">
            <div>
              <label class="form-label" for="inp50Needs">Kebutuhan (%)</label>
              <input type="number" id="inp50Needs" class="form-control" min="0" max="100" step="1" value="${alloc.needsPct}" required>
            </div>
            <div>
              <label class="form-label" for="inp50Wants">Keinginan (%)</label>
              <input type="number" id="inp50Wants" class="form-control" min="0" max="100" step="1" value="${alloc.wantsPct}" required>
            </div>
            <div>
              <label class="form-label" for="inp50Savings">Tabungan & Investasi (%)</label>
              <input type="number" id="inp50Savings" class="form-control" min="0" max="100" step="1" value="${alloc.savingsPct}" required>
            </div>
          </div>
          <div id="err503020" class="form-error"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.75rem;flex-wrap:wrap;gap:0.5rem;">
            <span id="sum503020Preview" class="badge badge-primary">Total Saat Ini: ${alloc.needsPct + alloc.wantsPct + alloc.savingsPct}%</span>
          </div>
        </form>
      </div>
    `;
  }

  function render8020Section(fin) {
    const alloc = fin.budget.allocations;
    const expPctUsed = fin.plannedExpensesBudget > 0
      ? Math.round((fin.monthlyExpenses / fin.plannedExpensesBudget) * 100)
      : (fin.monthlyExpenses > 0 ? 100 : 0);
    const savPctUsed = fin.plannedSavingsBudget > 0
      ? Math.round((fin.monthlySavingsContributions / fin.plannedSavingsBudget) * 100)
      : 0;
    const remExp = fin.plannedExpensesBudget - fin.monthlyExpenses;
    const remNeeds = fin.plannedNeedsBudget - fin.monthlyNeedsExpenses;
    const remWants = fin.plannedWantsBudget - fin.monthlyWantsExpenses;

    return `
      <div class="equal-grid">
        <div class="alloc-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="card-title">Total Alokasi Pengeluaran</span>
            <span class="badge badge-primary">${alloc.expenses80Pct}%</span>
          </div>
          <div class="alloc-numbers">
            <div><span class="alloc-num-label">Alokasi</span><span class="alloc-num-val">${U.formatRupiah(fin.plannedExpensesBudget)}</span></div>
            <div><span class="alloc-num-label">Pengeluaran</span><span class="alloc-num-val">${U.formatRupiah(fin.monthlyExpenses)}</span></div>
            <div><span class="alloc-num-label">Sisa</span><span class="alloc-num-val" style="color:${remExp < 0 ? 'var(--danger)' : 'var(--success)'}">${U.formatRupiah(remExp)}</span></div>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${getProgressBarClass(expPctUsed)}" style="width:${Math.min(100, expPctUsed)}%"></div>
          </div>
          <div style="padding-top:0.4rem;border-top:1px solid var(--border);font-size:0.82rem;display:flex;flex-direction:column;gap:0.35rem;">
            <div style="display:flex;justify-content:space-between;">
              <span>• Porsi Kebutuhan (${alloc.needs80SharePct}%): <strong>${U.formatRupiah(fin.plannedNeedsBudget)}</strong></span>
              <span>Sisa: ${U.formatRupiah(remNeeds)}</span>
            </div>
            <div style="display:flex;justify-content:space-between;">
              <span>• Porsi Keinginan (${alloc.wants80SharePct}%): <strong>${U.formatRupiah(fin.plannedWantsBudget)}</strong></span>
              <span>Sisa: ${U.formatRupiah(remWants)}</span>
            </div>
          </div>
        </div>

        <div class="alloc-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="card-title">Tabungan & Investasi</span>
            <span class="badge badge-success">${alloc.savings20Pct}%</span>
          </div>
          <div class="alloc-numbers">
            <div><span class="alloc-num-label">Alokasi</span><span class="alloc-num-val">${U.formatRupiah(fin.plannedSavingsBudget)}</span></div>
            <div><span class="alloc-num-label">Terkumpul</span><span class="alloc-num-val">${U.formatRupiah(fin.monthlySavingsContributions)}</span></div>
            <div><span class="alloc-num-label">Kurang</span><span class="alloc-num-val">${U.formatRupiah(Math.max(0, fin.plannedSavingsBudget - fin.monthlySavingsContributions))}</span></div>
          </div>
          <div class="progress-track">
            <div class="progress-fill purple" style="width:${Math.min(100, savPctUsed)}%"></div>
          </div>
          <div class="card-subtitle">Sisihkan tabungan di awal sebesar ${alloc.savings20Pct}%, lalu kelola sisanya untuk kebutuhan & keinginan.</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Kustomisasi Alokasi 80/20 & Pembagian Kebutuhan/Keinginan</div>
            <div class="card-subtitle">Atur porsi Kebutuhan + Keinginan (= Total Pengeluaran) serta porsi Tabungan. Tersimpan otomatis saat total tepat 100%.</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" id="reset8020Btn">Reset Default (80/20)</button>
        </div>
        <form id="form8020Custom">
          <div class="savings-cat-grid" style="margin-bottom:0.85rem;">
            <div>
              <label class="form-label" for="inp80NeedsShare">Porsi Kebutuhan (%)</label>
              <input type="number" id="inp80NeedsShare" class="form-control" min="0" max="100" step="1" value="${alloc.needs80SharePct}" required>
            </div>
            <div>
              <label class="form-label" for="inp80WantsShare">Porsi Keinginan (%)</label>
              <input type="number" id="inp80WantsShare" class="form-control" min="0" max="100" step="1" value="${alloc.wants80SharePct}" required>
            </div>
            <div>
              <label class="form-label" for="inp80Savings">Tabungan & Investasi (%)</label>
              <input type="number" id="inp80Savings" class="form-control" min="0" max="100" step="1" value="${alloc.savings20Pct}" required>
            </div>
          </div>
          <div id="err8020" class="form-error"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.75rem;flex-wrap:wrap;gap:0.5rem;">
            <span id="sum8020Preview" class="badge badge-primary">Pengeluaran ${alloc.expenses80Pct}% + Tabungan ${alloc.savings20Pct}% = 100%</span>
          </div>
        </form>
      </div>
    `;
  }

  function renderZeroBasedSection(fin) {
    const unalloc = fin.unallocatedMoney;
    let statusBanner = '';
    if (fin.budgetIncome === 0 && fin.totalAllocatedBudget === 0) {
      statusBanner = `
        <div class="alert-banner warning">
          <span>Pemasukan bulanan masih Rp0. Atur uang saku bulanan di atas atau catat pemasukan agar kamu bisa membagi anggaran hingga Rp0 tersisa.</span>
        </div>
      `;
    } else if (unalloc === 0) {
      statusBanner = `
        <div class="alert-banner success">
          <span>Status Seimbang (Rp0 Tersisa): Setiap rupiah pemasukanmu bulan ini sudah memiliki tujuan yang jelas!</span>
          <span class="badge badge-success">Seimbang • Rp0</span>
        </div>
      `;
    } else if (unalloc > 0) {
      statusBanner = `
        <div class="alert-banner warning">
          <span>Belum Seimbang: Masih ada <strong>${U.formatRupiah(unalloc)}</strong> yang belum dialokasikan. Rekomendasi: arahkan sisa dana ini ke Tabungan, Dana Darurat, atau kebutuhan sekolah.</span>
          <span class="badge badge-warning">Belum Dialokasikan: ${U.formatRupiah(unalloc)}</span>
        </div>
      `;
    } else {
      statusBanner = `
        <div class="alert-banner danger">
          <span>Peringatan Kelebihan Alokasi: Total rencana anggaran melebihi pemasukan bulanan sebesar <strong>${U.formatRupiah(Math.abs(unalloc))}</strong>! Kurangi salah satu kategori agar kembali seimbang.</span>
          <span class="badge badge-danger">Over-Alokasi: ${U.formatRupiah(unalloc)}</span>
        </div>
      `;
    }

    const rowsHtml = fin.budget.categories.map(cat => {
      let actual = 0;
      if (cat.group === 'savings') {

        actual = 0;
      } else {
        actual = fin.expenseByCategory[cat.name] || 0;
      }
      const rem = cat.amount - actual;
      const groupBadge = cat.group === 'needs'
        ? '<span class="badge badge-primary">Kebutuhan</span>'
        : (cat.group === 'wants'
            ? '<span class="badge badge-secondary">Keinginan</span>'
            : '<span class="badge badge-success">Tabungan/Investasi</span>');

      return `
        <div class="zb-row">
          <div>
            <div style="font-weight:700;">${U.escapeHtml(cat.name)}</div>
            <div style="margin-top:0.2rem;">${groupBadge}</div>
          </div>
          <div>
            <span class="alloc-num-label">Alokasi Rencana</span>
            <span class="alloc-num-val">${U.formatRupiah(cat.amount)}</span>
          </div>
          <div>
            <span class="alloc-num-label">${cat.group === 'savings' ? 'Jenis Pos' : 'Terpakai'}</span>
            <span class="alloc-num-val">${cat.group === 'savings' ? 'Pos Simpanan' : U.formatRupiah(actual)}</span>
          </div>
          <div>
            <span class="alloc-num-label">${cat.group === 'savings' ? 'Target Pos' : 'Sisa Kategori'}</span>
            <span class="alloc-num-val" style="color:${cat.group !== 'savings' && rem < 0 ? 'var(--danger)' : 'var(--text)'}">
              ${cat.group === 'savings' ? U.formatRupiah(cat.amount) : U.formatRupiah(rem)}
            </span>
          </div>
          <div class="tx-actions">
            <button type="button" class="mini-icon-btn" data-action="edit-zb-cat" data-id="${U.escapeHtml(cat.id)}" title="Edit Kategori">
              <i data-lucide="pencil"></i>
            </button>
            <button type="button" class="mini-icon-btn delete" data-action="delete-zb-cat" data-id="${U.escapeHtml(cat.id)}" title="Hapus Kategori">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        </div>
      `;
    }).join('');

    return `
      ${statusBanner}
      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Daftar Pos Anggaran Zero-Based</div>
            <div class="card-subtitle">Rumus: Total Pemasukan (${U.formatRupiah(fin.budgetIncome)}) - Total Alokasi (${U.formatRupiah(fin.totalAllocatedBudget)}) = <strong>${U.formatRupiah(unalloc)}</strong></div>
          </div>
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="autoScaleZbBtn">Bagi Proporsional Otomatis</button>
            <button type="button" class="btn btn-primary btn-sm" id="openAddZbCatBtn">
              <i data-lucide="plus"></i> Tambah Kategori
            </button>
          </div>
        </div>
        <div>
          ${rowsHtml || '<div class="empty-state"><p class="empty-state-desc">Belum ada pos kategori anggaran. Klik Tambah Kategori untuk mulai membagi pemasukanmu.</p></div>'}
        </div>
      </div>
    `;
  }

  function refreshKeepingFocus(focusId) {
    window.SakuRapi.app.refreshAllViews();
    const el = focusId ? document.getElementById(focusId) : null;
    if (el) el.focus();
  }

  function readPercentInputs(inputs) {
    const filled = inputs.every(el => el.value.trim() !== '');
    const values = inputs.map(el => Math.round(Number(el.value)));
    const valid = filled && values.every(v => Number.isFinite(v) && v >= 0);
    return { values, valid };
  }

  function bind503020Form(fin) {
    const form = document.getElementById('form503020Custom');
    if (!form) return;

    const inputs = ['inp50Needs', 'inp50Wants', 'inp50Savings'].map(id => document.getElementById(id));
    const preview = document.getElementById('sum503020Preview');
    const errEl = document.getElementById('err503020');
    const alloc = fin.budget.allocations;

    const updatePreview = function () {
      const sum = inputs.reduce((acc, el) => acc + (Number(el.value) || 0), 0);
      preview.textContent = `Total Saat Ini: ${sum}%`;
      preview.className = sum === 100 ? 'badge badge-success' : 'badge badge-danger';
    };

    const autosave = function (focusId) {
      const { values, valid } = readPercentInputs(inputs);
      if (!valid) {
        errEl.textContent = 'Persentase tidak boleh bernilai negatif atau kosong.';
        return;
      }
      const [needs, wants, savings] = values;
      const total = needs + wants + savings;
      if (total !== 100) {
        errEl.textContent = `Total persentase harus tepat 100% (saat ini ${total}%). Perubahan belum disimpan.`;
        return;
      }
      errEl.textContent = '';
      if (needs === alloc.needsPct && wants === alloc.wantsPct && savings === alloc.savingsPct) return;
      S.updateMonthlyBudget(state.month, state.year, function (budget) {
        budget.allocations.needsPct = needs;
        budget.allocations.wantsPct = wants;
        budget.allocations.savingsPct = savings;
        return budget;
      });
      refreshKeepingFocus(focusId);
    };

    inputs.forEach(el => {
      el.addEventListener('input', updatePreview);
      el.addEventListener('focusout', function (e) {
        autosave(e.relatedTarget ? e.relatedTarget.id : '');
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      autosave(document.activeElement ? document.activeElement.id : '');
    });

    const resetBtn = document.getElementById('reset503020Btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        S.updateMonthlyBudget(state.month, state.year, function (budget) {
          budget.allocations.needsPct = 50;
          budget.allocations.wantsPct = 30;
          budget.allocations.savingsPct = 20;
          return budget;
        });
        window.SakuRapi.app.showToast('Persentase dikembalikan ke 50/30/20.', 'info');
        window.SakuRapi.app.refreshAllViews();
      });
    }
  }

  function bind8020Form(fin) {
    const form = document.getElementById('form8020Custom');
    if (!form) return;

    const inputs = ['inp80NeedsShare', 'inp80WantsShare', 'inp80Savings'].map(id => document.getElementById(id));
    const preview = document.getElementById('sum8020Preview');
    const errEl = document.getElementById('err8020');
    const alloc = fin.budget.allocations;

    const updatePreview = function () {
      const expenses = (Number(inputs[0].value) || 0) + (Number(inputs[1].value) || 0);
      const savings = Number(inputs[2].value) || 0;
      const total = expenses + savings;
      preview.textContent = `Pengeluaran ${expenses}% + Tabungan ${savings}% = ${total}%`;
      preview.className = total === 100 ? 'badge badge-success' : 'badge badge-danger';
    };

    const autosave = function (focusId) {
      const { values, valid } = readPercentInputs(inputs);
      if (!valid) {
        errEl.textContent = 'Persentase tidak boleh bernilai negatif atau kosong.';
        return;
      }
      const [needsShare, wantsShare, savings] = values;
      const expenses = needsShare + wantsShare;
      if (expenses + savings !== 100) {
        errEl.textContent = `Total Pengeluaran (${expenses}%) + Tabungan (${savings}%) harus tepat 100%. Perubahan belum disimpan.`;
        return;
      }
      errEl.textContent = '';
      const unchanged = needsShare === alloc.needs80SharePct &&
        wantsShare === alloc.wants80SharePct &&
        savings === alloc.savings20Pct;
      if (unchanged) return;
      S.updateMonthlyBudget(state.month, state.year, function (budget) {
        budget.allocations.expenses80Pct = expenses;
        budget.allocations.savings20Pct = savings;
        budget.allocations.needs80SharePct = needsShare;
        budget.allocations.wants80SharePct = wantsShare;
        return budget;
      });
      refreshKeepingFocus(focusId);
    };

    inputs.forEach(el => {
      el.addEventListener('input', updatePreview);
      el.addEventListener('focusout', function (e) {
        autosave(e.relatedTarget ? e.relatedTarget.id : '');
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      autosave(document.activeElement ? document.activeElement.id : '');
    });

    const resetBtn = document.getElementById('reset8020Btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', function () {
        S.updateMonthlyBudget(state.month, state.year, function (budget) {
          budget.allocations.expenses80Pct = 80;
          budget.allocations.savings20Pct = 20;
          budget.allocations.needs80SharePct = 50;
          budget.allocations.wants80SharePct = 30;
          return budget;
        });
        window.SakuRapi.app.showToast('Alokasi dikembalikan ke default 80/20.', 'info');
        window.SakuRapi.app.refreshAllViews();
      });
    }
  }

  function bindZeroBasedControls(fin) {
    const addBtn = document.getElementById('openAddZbCatBtn');
    if (addBtn) {
      addBtn.addEventListener('click', function () {
        openZbCategoryModal(null);
      });
    }

    const autoScaleBtn = document.getElementById('autoScaleZbBtn');
    if (autoScaleBtn) {
      autoScaleBtn.addEventListener('click', function () {
        if (fin.budgetIncome <= 0) {
          window.SakuRapi.app.showToast('Atur nominal pemasukan bulanan terlebih dahulu.', 'warning');
          return;
        }
        S.updateMonthlyBudget(state.month, state.year, function (budget) {
          budget.categories = S.createDefaultZeroBasedCategories(fin.budgetIncome);
          return budget;
        });
        window.SakuRapi.app.showToast('Pos anggaran dibagi seimbang sesuai pemasukan bulanan.', 'success');
        window.SakuRapi.app.refreshAllViews();
      });
    }
  }

  function bindDynamicMethodControls(fin) {
    bind503020Form(fin);
    bind8020Form(fin);
    bindZeroBasedControls(fin);
  }

  function openZbCategoryModal(catId) {
    const modal = document.getElementById('zbCategoryModal');
    const titleEl = document.getElementById('zbModalTitle');
    const nameInput = document.getElementById('zbCatNameInput');
    const groupSelect = document.getElementById('zbCatGroupSelect');
    const amtInput = document.getElementById('zbCatAmountInput');
    const errEl = document.getElementById('zbCatFormError');

    if (!modal) return;
    if (errEl) errEl.textContent = '';
    state.editingZbId = catId || null;

    const budget = S.getOrCreateMonthlyBudget(state.month, state.year);
    if (state.editingZbId) {
      const existing = budget.categories.find(c => c.id === state.editingZbId);
      if (!existing) return;
      if (titleEl) titleEl.textContent = 'Edit Pos Kategori Zero-Based';
      if (nameInput) nameInput.value = existing.name;
      if (groupSelect) groupSelect.value = existing.group;
      if (amtInput) amtInput.value = existing.amount > 0 ? U.formatThousandDots(existing.amount) : '0';
    } else {
      if (titleEl) titleEl.textContent = 'Tambah Pos Kategori Baru';
      if (nameInput) nameInput.value = '';
      if (groupSelect) groupSelect.value = 'needs';
      if (amtInput) amtInput.value = '';
    }

    modal.classList.remove('hidden');
  }

  function closeZbCategoryModal() {
    const modal = document.getElementById('zbCategoryModal');
    if (modal) modal.classList.add('hidden');
    state.editingZbId = null;
  }

  function handleSaveZbCategory(e) {
    e.preventDefault();
    const nameInput = document.getElementById('zbCatNameInput');
    const groupSelect = document.getElementById('zbCatGroupSelect');
    const amtInput = document.getElementById('zbCatAmountInput');
    const errEl = document.getElementById('zbCatFormError');

    const name = (nameInput ? nameInput.value : '').trim();
    const group = groupSelect ? groupSelect.value : 'needs';
    const amount = U.parseRupiahInput(amtInput ? amtInput.value : '');

    if (!name) {
      if (errEl) errEl.textContent = 'Nama pos kategori wajib diisi.';
      return;
    }

    S.updateMonthlyBudget(state.month, state.year, function (b) {
      if (state.editingZbId) {
        const idx = b.categories.findIndex(c => c.id === state.editingZbId);
        if (idx >= 0) {
          b.categories[idx].name = name;
          b.categories[idx].group = group;
          b.categories[idx].amount = amount;
        }
      } else {
        b.categories.push({
          id: U.generateId('zb'),
          name,
          group,
          amount
        });
      }
      return b;
    });

    if (group === 'needs' || group === 'wants') {
      S.addCustomCategory('expense', group, name);
    }

    closeZbCategoryModal();
    window.SakuRapi.app.showToast('Anggaran berhasil disimpan.', 'success');
    window.SakuRapi.app.refreshAllViews();
  }

  function confirmDeleteZbCategory(catId) {
    const budget = S.getOrCreateMonthlyBudget(state.month, state.year);
    const cat = budget.categories.find(c => c.id === catId);
    if (!cat) return;

    window.SakuRapi.app.openConfirmDialog({
      title: 'Hapus Pos Anggaran?',
      message: `Yakin ingin menghapus pos "${cat.name}" (${U.formatRupiah(cat.amount)}) dari anggaran bulan ini?`,
      confirmText: 'Ya, Hapus',
      danger: true,
      onConfirm: function () {
        S.updateMonthlyBudget(state.month, state.year, function (b) {
          b.categories = b.categories.filter(c => c.id !== catId);
          return b;
        });
        window.SakuRapi.app.showToast('Pos anggaran berhasil dihapus.', 'info');
        window.SakuRapi.app.refreshAllViews();
      }
    });
  }

  function renderBudgetPage() {
    const fin = S.calculateFinancials(state.month, state.year);
    const cur = U.getCurrentMonthYear();
    const isCurrentMonth = state.month === cur.month && state.year === cur.year;

    const monthLabelEl = document.getElementById('budgetMonthLabel');
    const jumpTodayBtn = document.getElementById('budgetJumpCurrentBtn');
    if (monthLabelEl) monthLabelEl.textContent = U.formatMonthYearIndo(state.month, state.year);
    if (jumpTodayBtn) jumpTodayBtn.classList.toggle('hidden', isCurrentMonth);

    document.querySelectorAll('[data-budget-method]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.budgetMethod === fin.budget.method);
    });

    const incEl = document.getElementById('bovMonthlyIncome');
    const allocEl = document.getElementById('bovTotalAllocated');
    const actualEl = document.getElementById('bovActualExpenses');
    const remEl = document.getElementById('bovRemainingBudget');
    const savEl = document.getElementById('bovSavingsAllocation');
    const pctTextEl = document.getElementById('bovProgressText');
    const barEl = document.getElementById('bovProgressBar');
    const warnBanner = document.getElementById('budgetOverspendWarning');

    if (incEl) incEl.textContent = U.formatRupiah(fin.budgetIncome);
    if (allocEl) allocEl.textContent = U.formatRupiah(fin.totalAllocatedBudget);
    if (actualEl) actualEl.textContent = U.formatRupiah(fin.monthlyExpenses);
    if (remEl) {
      remEl.textContent = U.formatRupiah(fin.remainingExpenseBudget);
      remEl.style.color = fin.remainingExpenseBudget < 0 ? 'var(--danger)' : 'var(--success)';
    }
    if (savEl) savEl.textContent = U.formatRupiah(fin.plannedSavingsBudget);
    if (pctTextEl) {
      pctTextEl.textContent = `${fin.budgetUsedPct}% dari batas anggaran pengeluaran (${U.formatRupiah(fin.plannedExpensesBudget)})`;
    }
    if (barEl) {
      barEl.style.width = `${Math.min(100, fin.budgetUsedPct)}%`;
      barEl.className = `progress-fill ${getProgressBarClass(fin.budgetUsedPct)}`;
    }

    if (warnBanner) {
      if (fin.plannedExpensesBudget > 0 && fin.monthlyExpenses > fin.plannedExpensesBudget) {
        warnBanner.classList.remove('hidden');
        warnBanner.innerHTML = `
          <span><i data-lucide="alert-triangle" style="width:16px;height:16px;vertical-align:middle;margin-right:6px;"></i>Pengeluaranmu sudah melebihi anggaran bulan ini sebesar <strong>${U.formatRupiah(fin.monthlyExpenses - fin.plannedExpensesBudget)}</strong>!</span>
          <span class="badge badge-danger">Melebihi Anggaran</span>
        `;
      } else {
        warnBanner.classList.add('hidden');
      }
    }

    const detailContainer = document.getElementById('budgetMethodDetailContainer');
    if (detailContainer) {
      if (fin.budget.method === '50-30-20') {
        detailContainer.innerHTML = render503020Section(fin);
      } else if (fin.budget.method === '80-20') {
        detailContainer.innerHTML = render8020Section(fin);
      } else {
        detailContainer.innerHTML = renderZeroBasedSection(fin);
      }
      bindDynamicMethodControls(fin);
    }

    renderBudgetComparisonChart(fin);
    U.refreshIcons();
  }

  function bindBudgetEvents() {
    const prevBtn = document.getElementById('budgetPrevMonthBtn');
    const nextBtn = document.getElementById('budgetNextMonthBtn');
    const curBtn = document.getElementById('budgetJumpCurrentBtn');
    if (prevBtn) prevBtn.addEventListener('click', () => navigateMonth(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => navigateMonth(1));
    if (curBtn) curBtn.addEventListener('click', jumpToCurrentMonth);

    document.querySelectorAll('[data-budget-method]').forEach(btn => {
      btn.addEventListener('click', function () {
        selectBudgetMethod(this.dataset.budgetMethod);
      });
    });

    const zbAmt = document.getElementById('zbCatAmountInput');
    U.attachCurrencyFormatter(zbAmt);

    const zbForm = document.getElementById('zbCategoryForm');
    if (zbForm) zbForm.addEventListener('submit', handleSaveZbCategory);

    const closeZb = document.getElementById('closeZbModalBtn');
    const cancelZb = document.getElementById('cancelZbModalBtn');
    if (closeZb) closeZb.addEventListener('click', closeZbCategoryModal);
    if (cancelZb) cancelZb.addEventListener('click', closeZbCategoryModal);

    const editIncBtn = document.getElementById('editBudgetIncomeBtn');
    if (editIncBtn) {
      editIncBtn.addEventListener('click', function () {
        const modal = document.getElementById('budgetIncomeModal');
        const inp = document.getElementById('budgetIncomeModalInput');
        const fin = S.calculateFinancials(state.month, state.year);
        if (inp) inp.value = fin.budgetIncome > 0 ? U.formatThousandDots(fin.budgetIncome) : '';
        if (modal) modal.classList.remove('hidden');
      });
    }

    const incModalInput = document.getElementById('budgetIncomeModalInput');
    U.attachCurrencyFormatter(incModalInput);

    const closeIncModal = document.getElementById('closeBudgetIncomeModalBtn');
    const cancelIncModal = document.getElementById('cancelBudgetIncomeModalBtn');
    const hideIncModal = function () {
      const m = document.getElementById('budgetIncomeModal');
      if (m) m.classList.add('hidden');
    };
    if (closeIncModal) closeIncModal.addEventListener('click', hideIncModal);
    if (cancelIncModal) cancelIncModal.addEventListener('click', hideIncModal);

    const incForm = document.getElementById('budgetIncomeForm');
    if (incForm) {
      incForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const val = U.parseRupiahInput(incModalInput ? incModalInput.value : '');
        const cur = U.getCurrentMonthYear();
        if (state.month === cur.month && state.year === cur.year) {
          S.saveUser({ monthlyIncome: val });
          S.updateMonthlyBudget(state.month, state.year, { customMonthlyIncome: val });
        } else {
          S.updateMonthlyBudget(state.month, state.year, { customMonthlyIncome: val });
        }
        hideIncModal();
        window.SakuRapi.app.showToast('Target pemasukan anggaran berhasil diperbarui.', 'success');
        window.SakuRapi.app.refreshAllViews();
      });
    }
  }

  window.SakuRapi.budget = {
    openZbCategoryModal,
    confirmDeleteZbCategory,
    renderBudgetPage,
    bindBudgetEvents,
    getState: () => state
  };
})();
