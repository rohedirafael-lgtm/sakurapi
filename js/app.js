(function () {
  'use strict';

  window.SakuRapi = window.SakuRapi || {};
  const U = window.SakuRapi.utils;
  const S = window.SakuRapi.storage;

  let currentTab = 'dashboard';
  let dashBarChart = null;
  let dashDoughnutChart = null;
  let pendingConfirmCallback = null;

  const pageMeta = {
    dashboard: {
      title: 'Beranda Keuangan',
      subtitle: 'Ringkasan arus kas, progres anggaran, dan kebiasaan menabungmu'
    },
    transactions: {
      title: 'Catatan Transaksi',
      subtitle: 'Kelola seluruh pemasukan, kebutuhan, dan keinginan dengan rapi'
    },
    budget: {
      title: 'Perencana Anggaran',
      subtitle: 'Atur rencana bulanan dengan metode 50/30/20, 80/20, atau Zero-Based'
    },
    savings: {
      title: 'Target Tabungan',
      subtitle: 'Wujudkan impianmu dan bangun dana masa depan selangkah demi selangkah'
    }
  };

  function applyTheme(theme) {
    const clean = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', clean);
    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.innerHTML = clean === 'dark'
        ? '<i data-lucide="sun"></i>'
        : '<i data-lucide="moon"></i>';
      btn.title = clean === 'dark' ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap';
    }
    const setLight = document.getElementById('setLightThemeBtn');
    const setDark = document.getElementById('setDarkThemeBtn');
    if (setLight && setDark) {
      setLight.classList.toggle('active', clean === 'light');
      setDark.classList.toggle('active', clean === 'dark');
    }
    U.refreshIcons();
  }

  function toggleTheme() {
    const cur = S.getUser().theme;
    const next = cur === 'dark' ? 'light' : 'dark';
    S.saveUser({ theme: next });
    applyTheme(next);
    refreshAllViews();
  }

  function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const kind = ['success', 'error', 'warning', 'info'].includes(type) ? type : 'info';
    const iconName = kind === 'success'
      ? 'check-circle-2'
      : (kind === 'error' ? 'alert-octagon' : (kind === 'warning' ? 'alert-triangle' : 'info'));

    const toast = document.createElement('div');
    toast.className = `toast ${kind}`;
    toast.innerHTML = `
      <i data-lucide="${iconName}" style="width:18px;height:18px;flex-shrink:0;"></i>
      <span>${U.escapeHtml(message)}</span>
    `;
    container.appendChild(toast);
    U.refreshIcons();

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'all 0.2s ease';
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 220);
    }, 3200);
  }

  function openConfirmDialog(opts) {
    const modal = document.getElementById('confirmDialogModal');
    const titleEl = document.getElementById('confirmDialogTitle');
    const msgEl = document.getElementById('confirmDialogMessage');
    const okBtn = document.getElementById('confirmDialogOkBtn');

    if (!modal) return;
    if (titleEl) titleEl.textContent = opts.title || 'Konfirmasi Tindakan';
    if (msgEl) msgEl.textContent = opts.message || 'Apakah kamu yakin ingin melanjutkan?';
    if (okBtn) {
      okBtn.textContent = opts.confirmText || 'Ya, Lanjutkan';
      okBtn.className = opts.danger ? 'btn btn-danger' : 'btn btn-primary';
    }
    pendingConfirmCallback = typeof opts.onConfirm === 'function' ? opts.onConfirm : null;
    modal.classList.remove('hidden');
  }

  function closeConfirmDialog() {
    const modal = document.getElementById('confirmDialogModal');
    if (modal) modal.classList.add('hidden');
    pendingConfirmCallback = null;
  }

  function switchTab(tabName) {
    if (!pageMeta[tabName]) return;
    currentTab = tabName;
    S.saveUiState({ tab: tabName });

    const shell = document.getElementById('appShell');
    if (shell) shell.dataset.page = tabName;

    document.querySelectorAll('.nav-btn[data-nav]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.nav === tabName);
    });

    ['dashboard', 'transactions', 'budget', 'savings'].forEach(key => {
      const view = document.getElementById(`view-${key}`);
      if (view) view.classList.toggle('hidden', key !== tabName);
    });

    const subBanner = document.getElementById('subpageHeaderBanner');
    const hTitle = document.getElementById('headerPageTitle');
    const hSub = document.getElementById('headerPageSubtitle');
    if (subBanner) {
      subBanner.classList.toggle('hidden', tabName === 'dashboard');
    }
    if (hTitle) hTitle.textContent = pageMeta[tabName].title;
    if (hSub) hSub.textContent = pageMeta[tabName].subtitle;

    refreshAllViews();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function buildContextualTips(fin) {
    const tips = [];

    if (fin.plannedExpensesBudget > 0) {
      if (fin.monthlyExpenses > fin.plannedExpensesBudget) {
        tips.push({
          kind: 'tip-danger',
          icon: 'alert-triangle',
          title: 'Anggaran Terlampaui',
          text: `Pengeluaranmu sudah melebihi anggaran bulan ini sebesar ${U.formatRupiah(fin.monthlyExpenses - fin.plannedExpensesBudget)}. Yuk tahan belanja keinginan sementara waktu!`
        });
      } else if (fin.plannedWantsBudget > 0 && fin.monthlyWantsExpenses >= fin.plannedWantsBudget * 0.8) {
        const wPct = Math.round((fin.monthlyWantsExpenses / fin.plannedWantsBudget) * 100);
        tips.push({
          kind: 'tip-warn',
          icon: 'flame',
          title: 'Waspada Pos Keinginan',
          text: `Pengeluaran keinginanmu hampir mencapai batas anggaran bulan ini (${wPct}%). Utamakan kebutuhan penting dulu ya!`
        });
      } else if (fin.monthlyExpenses > 0) {
        tips.push({
          kind: 'tip-good',
          icon: 'shield-check',
          title: 'Anggaran Terkendali',
          text: 'Pengeluaranmu masih berada dalam batas anggaran. Pertahankan kebiasaan baik ini!'
        });
      } else {
        tips.push({
          kind: 'tip-info',
          icon: 'sparkles',
          title: 'Siap Mengelola Uang Saku',
          text: `Rencana anggaran ${U.getMethodLabel(fin.budget.method)} sebesar ${U.formatRupiah(fin.budgetIncome)} sudah siap. Catat setiap transaksi agar tetap terpantau!`
        });
      }
    } else {
      tips.push({
        kind: 'tip-info',
        icon: 'wallet',
        title: 'Mulai Langkah Pertamamu',
        text: 'Atur uang saku bulanan di Pengaturan atau catat pemasukan pertamamu agar SakuRapi dapat menghitung batas anggaran otomatis.'
      });
    }

    if (fin.goals.length > 0) {
      const sortedGoals = [...fin.goals].sort((a, b) => {
        const pa = a.targetAmount > 0 ? a.currentAmount / a.targetAmount : 0;
        const pb = b.targetAmount > 0 ? b.currentAmount / b.targetAmount : 0;
        return pb - pa;
      });
      const topGoal = sortedGoals[0];
      const topPct = topGoal.targetAmount > 0
        ? Math.min(100, Math.round((topGoal.currentAmount / topGoal.targetAmount) * 100))
        : 0;

      if (topPct >= 100) {
        tips.push({
          kind: 'tip-good',
          icon: 'award',
          title: 'Target Tabungan Tercapai!',
          text: `Luar biasa! Kamu sudah mencapai 100% dari target tabungan "${topGoal.name}". Yuk buat target impian berikutnya!`
        });
      } else if (topPct >= 50) {
        tips.push({
          kind: 'tip-good',
          icon: 'trending-up',
          title: 'Progres Menabung Hebat',
          text: `Terus menabung! Kamu sudah mencapai ${topPct}% dari target tabungan "${topGoal.name}".`
        });
      } else {
        tips.push({
          kind: 'tip-info',
          icon: 'piggy-bank',
          title: 'Semangat Menabung',
          text: `Target "${topGoal.name}" sudah terkumpul ${topPct}% (kurang ${U.formatRupiah(Math.max(0, topGoal.targetAmount - topGoal.currentAmount))}). Sisihkan uang saku secara rutin di awal bulan!`
        });
      }
    } else if (fin.totalSavings === 0) {
      tips.push({
        kind: 'tip-warn',
        icon: 'target',
        title: 'Bangun Kebiasaan Menabung',
        text: 'Kamu belum memiliki target tabungan aktif. Yuk buat 1 target impian atau isi Dana Darurat mulai dari nominal kecil!'
      });
    } else if (fin.savingsRate >= 20) {
      tips.push({
        kind: 'tip-good',
        icon: 'star',
        title: 'Rasio Menabung Ideal',
        text: `Keren! Rasio menabungmu bulan ini mencapai ${fin.savingsRate}% dari pemasukan. Itu kebiasaan finansial yang sangat sehat!`
      });
    }

    if (fin.budget.method === 'zero-based' && fin.unallocatedMoney !== 0 && fin.budgetIncome > 0) {
      if (fin.unallocatedMoney > 0) {
        tips.push({
          kind: 'tip-warn',
          icon: 'compass',
          title: 'Dana Zero-Based Belum Terbagi',
          text: `Masih ada ${U.formatRupiah(fin.unallocatedMoney)} uang bulanan tanpa pos tujuan di menu Anggaran. Beri tugas untuk setiap rupiahmu!`
        });
      } else {
        tips.push({
          kind: 'tip-danger',
          icon: 'alert-circle',
          title: 'Rencana Zero-Based Melebihi Pemasukan',
          text: `Alokasi Zero-Based bulan ini kelebihan ${U.formatRupiah(Math.abs(fin.unallocatedMoney))}. Sesuaikan kembali di menu Anggaran.`
        });
      }
    }

    return tips.slice(0, 3);
  }

  function renderDashboardCharts(fin) {
    const labelColor = U.cssVar('--text-secondary');
    const gridColor = U.cssVar('--border');

    const barCanvas = document.getElementById('dashIncomeExpenseChart');
    const barEmpty = document.getElementById('dashIncExpChartEmpty');
    if (dashBarChart) {
      dashBarChart.destroy();
      dashBarChart = null;
    }

    if (barCanvas) {
      const allTxs = S.getTransactions();
      const months = [];
      let m = fin.month;
      let y = fin.year;
      for (let i = 0; i < 6; i++) {
        months.unshift({ month: m, year: y });
        m -= 1;
        if (m < 1) {
          m = 12;
          y -= 1;
        }
      }

      const incSeries = months.map(() => 0);
      const expSeries = months.map(() => 0);

      for (const tx of allTxs) {
        const ym = U.parseYearMonthFromDate(tx.date);
        if (!ym) continue;
        const idx = months.findIndex(item => item.month === ym.month && item.year === ym.year);
        if (idx >= 0) {
          if (tx.type === 'income') incSeries[idx] += tx.amount;
          else expSeries[idx] += tx.amount;
        }
      }

      const hasAnyTxIn6M = incSeries.some(v => v > 0) || expSeries.some(v => v > 0);
      if (!hasAnyTxIn6M || typeof window.Chart === 'undefined') {
        if (barEmpty) barEmpty.classList.remove('hidden');
      } else {
        if (barEmpty) barEmpty.classList.add('hidden');
        dashBarChart = new window.Chart(barCanvas.getContext('2d'), {
          type: 'bar',
          data: {
            labels: months.map(item => U.formatMonthShortIndo(item.month, item.year)),
            datasets: [
              {
                label: 'Pemasukan',
                data: incSeries,
                backgroundColor: U.cssVar('--primary'),
                borderRadius: 6
              },
              {
                label: 'Pengeluaran',
                data: expSeries,
                backgroundColor: U.cssVar('--danger'),
                borderRadius: 6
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
                  label: ctx => `${ctx.dataset.label}: ${U.formatRupiah(ctx.raw)}`
                }
              }
            },
            scales: {
              x: {
                ticks: { color: labelColor, font: { family: "'Hanken Grotesk', sans-serif" } },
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
    }

    const catCanvas = document.getElementById('dashCategoryChart');
    const catEmpty = document.getElementById('dashCatChartEmpty');
    if (dashDoughnutChart) {
      dashDoughnutChart.destroy();
      dashDoughnutChart = null;
    }

    if (catCanvas) {
      const entries = Object.entries(fin.expenseByCategory).sort((a, b) => b[1] - a[1]);
      if (entries.length === 0 || typeof window.Chart === 'undefined') {
        if (catEmpty) catEmpty.classList.remove('hidden');
      } else {
        if (catEmpty) catEmpty.classList.add('hidden');
        const palette = ['#00AA13', '#0088CC', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#14B8A6', '#6366F1'];
        dashDoughnutChart = new window.Chart(catCanvas.getContext('2d'), {
          type: 'doughnut',
          data: {
            labels: entries.map(e => e[0]),
            datasets: [
              {
                data: entries.map(e => e[1]),
                backgroundColor: entries.map((_, i) => palette[i % palette.length]),
                borderWidth: 2,
                borderColor: U.cssVar('--surface')
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '64%',
            plugins: {
              legend: {
                position: 'bottom',
                labels: { color: labelColor, boxWidth: 12, font: { family: "'Hanken Grotesk', sans-serif", size: 12 } }
              },
              tooltip: {
                callbacks: {
                  label: function (ctx) {
                    const val = ctx.raw || 0;
                    const pct = fin.monthlyExpenses > 0 ? Math.round((val / fin.monthlyExpenses) * 100) : 0;
                    return `${ctx.label}: ${U.formatRupiah(val)} (${pct}%)`;
                  }
                }
              }
            }
          }
        });
      }
    }
  }

  function renderDashboard() {
    const cur = U.getCurrentMonthYear();
    const fin = S.calculateFinancials(cur.month, cur.year);
    const displayName = fin.user.name || 'Teman Hemat';

    const sideMethod = document.getElementById('sidebarMethodText');
    const avatarEl = document.getElementById('headerAvatarInitial');
    const profNameEl = document.getElementById('headerProfileName');
    if (sideMethod) sideMethod.textContent = U.getMethodLabel(fin.user.preferredBudgetMethod);
    if (avatarEl) avatarEl.textContent = displayName.charAt(0).toUpperCase();
    if (profNameEl) profNameEl.textContent = displayName;

    const profileAvatar = document.getElementById('profileAvatarInitial');
    const profileName = document.getElementById('profileCardName');
    const profileMeta = document.getElementById('profileCardMeta');
    const profileStrip = document.getElementById('profileStripText');
    if (profileAvatar) profileAvatar.textContent = displayName.charAt(0).toUpperCase();
    if (profileName) profileName.textContent = displayName;
    if (profileMeta) {
      profileMeta.textContent = `${U.getMethodLabel(fin.user.preferredBudgetMethod)}, uang saku ${U.formatRupiah(fin.user.monthlyIncome)}`;
    }
    if (profileStrip) profileStrip.textContent = `Rasio menabung bulan ini ${fin.savingsRate}%`;

    const greetTitle = document.getElementById('dashGreetingTitle');
    const greetSub = document.getElementById('dashGreetingSub');
    if (greetTitle) {
      greetTitle.textContent = `Halo, ${displayName}! • ${U.formatMonthYearIndo(cur.month, cur.year)}`;
    }
    if (greetSub) {
      greetSub.textContent = 'Manage Your Money, Build Your Future.';
    }

    const balEl = document.getElementById('dashTotalBalance');
    const netMeta = document.getElementById('dashNetCashFlowMeta');
    const incEl = document.getElementById('dashMonthlyIncome');
    const incMeta = document.getElementById('dashIncomeMeta');
    const expEl = document.getElementById('dashMonthlyExpenses');
    const expMeta = document.getElementById('dashExpenseMeta');
    const savEl = document.getElementById('dashTotalSavings');
    const savMeta = document.getElementById('dashSavingsRateMeta');
    const goalsDot = document.getElementById('walletGoalsCountDot');
    const stripText = document.getElementById('greenStripBudgetText');

    if (balEl) {
      balEl.textContent = U.formatRupiah(fin.availableBalance);
      balEl.style.color = fin.availableBalance < 0 ? 'var(--danger)' : 'var(--text)';
    }
    if (netMeta) {
      netMeta.textContent = `Arus Kas Bersih: ${U.formatRupiah(fin.monthlyNetCashFlow)}`;
    }

    if (incEl) incEl.textContent = U.formatRupiah(fin.monthlyIncome);
    if (incMeta) {
      incMeta.textContent = fin.user.monthlyIncome > 0
        ? `Target: ${U.formatRupiah(fin.user.monthlyIncome)}`
        : 'Bulan ini';
    }

    if (expEl) expEl.textContent = U.formatRupiah(fin.monthlyExpenses);
    if (expMeta) {
      expMeta.textContent = `Kebutuhan ${U.formatRupiah(fin.monthlyNeedsExpenses)}`;
    }

    if (savEl) savEl.textContent = U.formatRupiah(fin.totalSavings);
    if (savMeta) {
      savMeta.textContent = `Rasio: ${fin.savingsRate}%`;
    }

    if (goalsDot) {
      goalsDot.textContent = String(3 + fin.goals.length);
    }

    if (stripText) {
      if (fin.plannedExpensesBudget > 0 && fin.remainingExpenseBudget >= 0) {
        stripText.textContent = `Sisa anggaran ${U.formatRupiah(fin.remainingExpenseBudget)} bulan ini. Yuk, pantau rinciannya!`;
      } else if (fin.plannedExpensesBudget > 0 && fin.remainingExpenseBudget < 0) {
        stripText.textContent = `Anggaran lewat ${U.formatRupiah(Math.abs(fin.remainingExpenseBudget))}! Yuk, evaluasi sekarang`;
      } else {
        stripText.textContent = 'Atur anggaran 50/30/20 atau Zero-Based. Yuk, mulai sekarang!';
      }
    }

    const tipsEl = document.getElementById('dashTipsContainer');
    if (tipsEl) {
      const tips = buildContextualTips(fin);
      tipsEl.innerHTML = tips.map(t => `
        <div class="tip-card ${t.kind}">
          <div class="tip-icon"><i data-lucide="${t.icon.toLowerCase()}"></i></div>
          <div>
            <div class="tip-title">${U.escapeHtml(t.title)}</div>
            <div class="tip-text">${U.escapeHtml(t.text)}</div>
          </div>
        </div>
      `).join('');
    }

    const mBadge = document.getElementById('dashMethodBadge');
    const bRem = document.getElementById('dashBudgetRemainingText');
    const bBar = document.getElementById('dashBudgetProgressBar');
    const bCap = document.getElementById('dashBudgetProgressCaption');

    if (mBadge) mBadge.textContent = U.getMethodLabel(fin.budget.method);
    if (bRem) {
      bRem.textContent = U.formatRupiah(fin.remainingExpenseBudget);
      bRem.style.color = fin.remainingExpenseBudget < 0 ? 'var(--danger)' : 'var(--success)';
    }
    if (bBar) {
      bBar.style.width = `${Math.min(100, fin.budgetUsedPct)}%`;
      bBar.className = `progress-fill ${fin.budgetUsedPct > 100 ? 'red' : (fin.budgetUsedPct >= 80 ? 'amber' : 'green')}`;
    }
    if (bCap) {
      bCap.textContent = `Terpakai ${U.formatRupiah(fin.monthlyExpenses)} (${fin.budgetUsedPct}%) dari ${U.formatRupiah(fin.plannedExpensesBudget)}`;
    }

    const savListEl = document.getElementById('dashSavingsSummaryList');
    if (savListEl) {
      if (fin.goals.length === 0) {
        savListEl.innerHTML = `
          <div class="empty-state" style="padding:1.15rem 0.85rem;">
            <p class="empty-state-desc" style="margin-bottom:0.65rem;font-size:0.8rem;">Belum ada target tabungan impian. Yuk mulai menabung!</p>
            <button type="button" class="btn btn-soft btn-sm" data-action="open-create-goal">Buat Target Tabungan</button>
          </div>
        `;
      } else {
        savListEl.innerHTML = fin.goals.slice(0, 3).map(g => {
          const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
          return `
            <div class="progress-row">
              <div class="progress-labels">
                <strong>${U.escapeHtml(g.name)}</strong>
                <span>${U.formatRupiah(g.currentAmount)} (${pct}%)</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill ${pct >= 100 ? 'green' : 'purple'}" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    const recentEl = document.getElementById('dashRecentTxContainer');
    if (recentEl) {
      const allTxs = S.getTransactions().sort((a, b) => (a.date < b.date ? 1 : -1));
      if (allTxs.length === 0) {
        recentEl.innerHTML = `
          <div class="empty-state" style="padding:1.6rem 1rem;">
            <p class="empty-state-desc" style="margin-bottom:0.8rem;">Belum ada transaksi. Yuk, catat pemasukan atau pengeluaran pertamamu!</p>
            <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;">
              <button type="button" class="btn btn-success btn-sm" data-action="open-income-modal">+ Pemasukan</button>
              <button type="button" class="btn btn-secondary btn-sm" data-action="open-expense-modal">- Pengeluaran</button>
            </div>
          </div>
        `;
      } else {
        recentEl.innerHTML = allTxs
          .slice(0, 5)
          .map(tx => window.SakuRapi.transactions.renderTransactionRowHTML(tx, false))
          .join('');
      }
    }

    if (currentTab === 'dashboard') {
      renderDashboardCharts(fin);
    }
    U.refreshIcons();
  }

  function refreshAllViews() {
    renderDashboard();
    window.SakuRapi.transactions.renderTransactionsPage();
    if (currentTab === 'budget') {
      window.SakuRapi.budget.renderBudgetPage();
    }
    window.SakuRapi.savings.renderSavingsPage();
  }

  function checkOnboarding() {
    const user = S.getUser();
    const overlay = document.getElementById('onboardingOverlay');
    if (!overlay) return;
    if (!user.onboardingCompleted) {
      U.restoreFormDraft('onboardingForm');
      overlay.classList.remove('hidden');
    } else {
      overlay.classList.add('hidden');
    }
  }

  function completeOnboarding() {
    const nameInp = document.getElementById('onbNameInput');
    const incInp = document.getElementById('onbIncomeInput');
    const methodRadio = document.querySelector('input[name="onbBudgetMethod"]:checked');

    const name = (nameInp && nameInp.value.trim()) || 'Teman Hemat';
    const monthlyIncome = U.parseRupiahInput(incInp ? incInp.value : '');
    const preferredBudgetMethod = methodRadio ? methodRadio.value : '50-30-20';

    S.saveUser({
      name,
      monthlyIncome,
      preferredBudgetMethod,
      onboardingCompleted: true
    });
    U.clearFormDraft('onboardingForm');

    const cur = U.getCurrentMonthYear();
    S.updateMonthlyBudget(cur.month, cur.year, function (b) {
      b.method = preferredBudgetMethod;
      b.categories = S.createDefaultZeroBasedCategories(monthlyIncome);
      return b;
    });

    const overlay = document.getElementById('onboardingOverlay');
    if (overlay) overlay.classList.add('hidden');

    showToast(`Selamat datang di SakuRapi, ${name}!`, 'success');
    switchTab('dashboard');
  }

  function openSettingsModal() {
    const modal = document.getElementById('settingsModal');
    const user = S.getUser();
    const nameInp = document.getElementById('setProfileNameInput');
    const incInp = document.getElementById('setMonthlyIncomeInput');
    const methodSel = document.getElementById('setPreferredMethodSelect');

    if (!modal) return;
    if (nameInp) nameInp.value = user.name || '';
    if (incInp) incInp.value = user.monthlyIncome > 0 ? U.formatThousandDots(user.monthlyIncome) : '';
    if (methodSel) methodSel.value = user.preferredBudgetMethod || '50-30-20';
    applyTheme(user.theme);

    modal.classList.remove('hidden');
  }

  function closeSettingsModal() {
    const modal = document.getElementById('settingsModal');
    if (modal) modal.classList.add('hidden');
  }

  function saveSettingsFromForm() {
    const nameInp = document.getElementById('setProfileNameInput');
    const incInp = document.getElementById('setMonthlyIncomeInput');
    const methodSel = document.getElementById('setPreferredMethodSelect');
    const statusEl = document.getElementById('settingsSaveStatus');

    const name = (nameInp ? nameInp.value : '').trim();
    const monthlyIncome = U.parseRupiahInput(incInp ? incInp.value : '');
    const preferredBudgetMethod = methodSel ? methodSel.value : '50-30-20';

    S.saveUser({
      name,
      monthlyIncome,
      preferredBudgetMethod
    });

    const cur = U.getCurrentMonthYear();
    S.updateMonthlyBudget(cur.month, cur.year, function (budget) {
      budget.method = preferredBudgetMethod;
      if (budget.customMonthlyIncome !== null) {
        budget.customMonthlyIncome = monthlyIncome;
      }
      return budget;
    });

    if (statusEl) statusEl.textContent = 'Semua perubahan tersimpan otomatis.';
    refreshAllViews();
  }

  const autosaveSettings = U.debounce(saveSettingsFromForm, 350);

  function handleResetAllData() {
    openConfirmDialog({
      title: 'Reset Seluruh Data Aplikasi?',
      message: 'Seluruh profil, riwayat transaksi, rencana anggaran, dan target tabungan akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.',
      confirmText: 'Ya, Hapus Semua Data',
      danger: true,
      onConfirm: function () {
        S.resetAllData();
        applyTheme('light');
        closeSettingsModal();
        checkOnboarding();
        switchTab('dashboard');
        showToast('Seluruh data aplikasi telah direset.', 'info');
      }
    });
  }

  function jumpToBudgetWithMethod(method) {
    const cur = U.getCurrentMonthYear();
    S.updateMonthlyBudget(cur.month, cur.year, { method });
    S.saveUser({ preferredBudgetMethod: method });
    switchTab('budget');
    window.SakuRapi.budget.renderBudgetPage();
    showToast(`Membuka ${U.getMethodLabel(method)}.`, 'info');
  }

  function bindGlobalDelegation() {
    document.addEventListener('click', function (e) {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;

      const action = actionBtn.dataset.action;
      const id = actionBtn.dataset.id || '';

      switch (action) {
        case 'open-income-modal':
          window.SakuRapi.transactions.openTransactionModal('income');
          break;
        case 'open-expense-modal':
          window.SakuRapi.transactions.openTransactionModal('expense');
          break;
        case 'quick-expense-food':
          window.SakuRapi.transactions.openTransactionModal('expense', null, 'Makanan');
          break;
        case 'quick-allowance':
          window.SakuRapi.transactions.quickRecordMonthlyAllowance();
          break;
        case 'quick-method-50':
          jumpToBudgetWithMethod('50-30-20');
          break;
        case 'quick-method-80':
          jumpToBudgetWithMethod('80-20');
          break;
        case 'quick-method-zb':
          jumpToBudgetWithMethod('zero-based');
          break;
        case 'quick-filter-needs':
          window.SakuRapi.transactions.applyQuickFilter({ type: 'needs', search: '' });
          switchTab('transactions');
          break;
        case 'open-settings':
          openSettingsModal();
          break;
        case 'edit-tx':
          window.SakuRapi.transactions.openTransactionModal(null, id);
          break;
        case 'delete-tx':
          window.SakuRapi.transactions.confirmDeleteTransaction(id);
          break;
        case 'reset-tx-filters':
          window.SakuRapi.transactions.resetFilters();
          break;
        case 'goto-transactions':
          switchTab('transactions');
          break;
        case 'goto-budget':
          switchTab('budget');
          break;
        case 'goto-savings':
          switchTab('savings');
          break;
        case 'edit-zb-cat':
          window.SakuRapi.budget.openZbCategoryModal(id);
          break;
        case 'delete-zb-cat':
          window.SakuRapi.budget.confirmDeleteZbCategory(id);
          break;
        case 'open-create-goal':
          window.SakuRapi.savings.openGoalModal(null);
          break;
        case 'edit-goal':
          window.SakuRapi.savings.openGoalModal(id);
          break;
        case 'delete-goal':
          window.SakuRapi.savings.confirmDeleteGoal(id);
          break;
        case 'goal-add-fund':
          window.SakuRapi.savings.openFundModal('goal', id, 'add');
          break;
        case 'goal-withdraw-fund':
          window.SakuRapi.savings.openFundModal('goal', id, 'withdraw');
          break;
        case 'acc-add-fund':
          window.SakuRapi.savings.openFundModal('account', id, 'add');
          break;
        case 'acc-withdraw-fund':
          window.SakuRapi.savings.openFundModal('account', id, 'withdraw');
          break;
        default:
          break;
      }
    });

    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) {
          backdrop.classList.add('hidden');
        }
      });
    });
  }

  function init() {
    const user = S.getUser();
    applyTheme(user.theme);

    document.querySelectorAll('.nav-btn[data-nav]').forEach(btn => {
      btn.addEventListener('click', function () {
        switchTab(this.dataset.nav);
      });
    });

    const heroSearchForm = document.getElementById('heroSearchForm');
    const heroSearchInput = document.getElementById('heroSearchInput');
    if (heroSearchForm && heroSearchInput) {
      heroSearchForm.addEventListener('submit', function (e) {
        e.preventDefault();
        const q = heroSearchInput.value.trim();
        window.SakuRapi.transactions.applyQuickFilter({ search: q, type: 'all' });
        switchTab('transactions');
      });
    }

    const themeBtn = document.getElementById('themeToggleBtn');
    const settingsBtn = document.getElementById('openSettingsBtn');
    if (themeBtn) themeBtn.addEventListener('click', toggleTheme);
    if (settingsBtn) settingsBtn.addEventListener('click', openSettingsModal);

    const onbInc = document.getElementById('onbIncomeInput');
    U.attachCurrencyFormatter(onbInc);

    document.querySelectorAll('[data-income-preset]').forEach(chip => {
      chip.addEventListener('click', function () {
        if (onbInc) {
          onbInc.value = U.formatThousandDots(Number(this.dataset.incomePreset));
          U.saveFormDraft('onboardingForm');
        }
      });
    });

    const onbForm = document.getElementById('onboardingForm');
    if (onbForm) {
      onbForm.addEventListener('input', function () {
        U.saveFormDraft('onboardingForm');
      });
      onbForm.addEventListener('submit', function (e) {
        e.preventDefault();
        completeOnboarding();
      });
    }

    const skipBtn = document.getElementById('skipOnboardingBtn');
    if (skipBtn) {
      skipBtn.addEventListener('click', function () {
        completeOnboarding();
      });
    }

    const setInc = document.getElementById('setMonthlyIncomeInput');
    U.attachCurrencyFormatter(setInc);

    const setForm = document.getElementById('settingsForm');
    if (setForm) {
      setForm.addEventListener('input', function () {
        const statusEl = document.getElementById('settingsSaveStatus');
        if (statusEl) statusEl.textContent = 'Menyimpan...';
        autosaveSettings();
      });
      setForm.addEventListener('submit', function (e) {
        e.preventDefault();
        saveSettingsFromForm();
      });
    }

    const closeSet = document.getElementById('closeSettingsModalBtn');
    const cancelSet = document.getElementById('cancelSettingsModalBtn');
    if (closeSet) closeSet.addEventListener('click', closeSettingsModal);
    if (cancelSet) cancelSet.addEventListener('click', closeSettingsModal);

    const setLight = document.getElementById('setLightThemeBtn');
    const setDark = document.getElementById('setDarkThemeBtn');
    if (setLight) {
      setLight.addEventListener('click', function () {
        S.saveUser({ theme: 'light' });
        applyTheme('light');
        refreshAllViews();
      });
    }
    if (setDark) {
      setDark.addEventListener('click', function () {
        S.saveUser({ theme: 'dark' });
        applyTheme('dark');
        refreshAllViews();
      });
    }

    const resetBtn = document.getElementById('resetAllDataBtn');
    if (resetBtn) resetBtn.addEventListener('click', handleResetAllData);

    const confOk = document.getElementById('confirmDialogOkBtn');
    const confCancel = document.getElementById('confirmDialogCancelBtn');
    if (confOk) {
      confOk.addEventListener('click', function () {
        const cb = pendingConfirmCallback;
        closeConfirmDialog();
        if (cb) cb();
      });
    }
    if (confCancel) confCancel.addEventListener('click', closeConfirmDialog);

    window.SakuRapi.transactions.bindTransactionEvents();
    window.SakuRapi.budget.bindBudgetEvents();
    window.SakuRapi.savings.bindSavingsEvents();
    bindGlobalDelegation();

    checkOnboarding();

    const savedTab = S.getUiState().tab;
    if (savedTab && savedTab !== 'dashboard' && pageMeta[savedTab]) {
      switchTab(savedTab);
    } else {
      refreshAllViews();
    }
  }

  window.SakuRapi.app = {
    showToast,
    openConfirmDialog,
    closeConfirmDialog,
    switchTab,
    refreshAllViews,
    init
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
