(function () {
  'use strict';

  window.SakuRapi = window.SakuRapi || {};

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const monthNamesShort = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'
  ];

  function formatRupiah(value) {
    const num = Math.round(Number(value) || 0);
    const absNum = Math.abs(num);
    const formatted = absNum.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (num < 0 ? '-Rp' : 'Rp') + formatted;
  }

  function formatThousandDots(value) {
    const num = Math.round(Math.abs(Number(value) || 0));
    if (num === 0) return '';
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function parseRupiahInput(raw) {
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? Math.max(0, Math.round(raw)) : 0;
    }
    if (!raw) return 0;
    const digits = String(raw).replace(/[^\d]/g, '');
    if (!digits) return 0;
    const parsed = parseInt(digits, 10);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  }

  function attachCurrencyFormatter(inputEl) {
    if (!inputEl || inputEl.dataset.currencyBound === '1') return;
    inputEl.dataset.currencyBound = '1';
    inputEl.addEventListener('input', function () {
      const digits = this.value.replace(/[^\d]/g, '');
      if (!digits) {
        this.value = '';
        return;
      }
      const intVal = parseInt(digits, 10);
      this.value = Number.isFinite(intVal)
        ? intVal.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
        : '';
    });
  }

  function generateId(prefix) {
    const p = prefix || 'id';
    return p + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 8);
  }

  function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getCurrentMonthYear() {
    const now = new Date();
    return {
      month: now.getMonth() + 1,
      year: now.getFullYear()
    };
  }

  function parseYearMonthFromDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const parts = dateStr.split('-');
    if (parts.length < 2) return null;
    const year = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10);
    if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
      return null;
    }
    return { month, year };
  }

  function formatDateIndo(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return '-';
    const parts = dateStr.split('-');
    if (parts.length !== 3) return dateStr;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    const d = parseInt(parts[2], 10);
    if (!y || !m || !d || m < 1 || m > 12) return dateStr;
    return `${d} ${monthNamesShort[m - 1]} ${y}`;
  }

  function formatMonthYearIndo(month, year) {
    const mIdx = Math.max(0, Math.min(11, (Number(month) || 1) - 1));
    return `${monthNames[mIdx]} ${year}`;
  }

  function formatMonthShortIndo(month, year) {
    const mIdx = Math.max(0, Math.min(11, (Number(month) || 1) - 1));
    return `${monthNamesShort[mIdx]} ${String(year).slice(-2)}`;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getMethodLabel(method) {
    switch (method) {
      case '50-30-20':
        return 'Metode 50/30/20';
      case '80-20':
        return 'Metode 80/20';
      case 'zero-based':
        return 'Zero-Based Budgeting';
      default:
        return 'Metode 50/30/20';
    }
  }

  function refreshIcons() {
    try {
      if (window.lucide && typeof window.lucide.createIcons === 'function') {
        window.lucide.createIcons();
      }
    } catch {}
  }

  function debounce(fn, delay) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function getDraftFields(form) {
    return Array.from(form.querySelectorAll('input[id], select[id]'));
  }

  function saveFormDraft(formId, extra) {
    const form = document.getElementById(formId);
    if (!form) return;
    const draft = Object.assign({}, extra || {});
    getDraftFields(form).forEach(el => {
      draft[el.id] = el.type === 'radio' ? el.checked : el.value;
    });
    window.SakuRapi.storage.saveDraft(formId, draft);
  }

  function restoreFormDraft(formId) {
    const form = document.getElementById(formId);
    const draft = window.SakuRapi.storage.getDraft(formId);
    if (!form || !draft) return null;
    getDraftFields(form).forEach(el => {
      if (!(el.id in draft)) return;
      if (el.type === 'radio') {
        el.checked = Boolean(draft[el.id]);
      } else {
        el.value = draft[el.id];
      }
    });
    return draft;
  }

  function clearFormDraft(formId) {
    window.SakuRapi.storage.clearDraft(formId);
  }

  window.SakuRapi.utils = {
    monthNames,
    monthNamesShort,
    formatRupiah,
    formatThousandDots,
    parseRupiahInput,
    attachCurrencyFormatter,
    generateId,
    getTodayISO,
    getCurrentMonthYear,
    parseYearMonthFromDate,
    formatDateIndo,
    formatMonthYearIndo,
    formatMonthShortIndo,
    escapeHtml,
    getMethodLabel,
    refreshIcons,
    debounce,
    cssVar,
    saveFormDraft,
    restoreFormDraft,
    clearFormDraft
  };
})();
