(function () {
  'use strict';

  const ACTIVE_GROUP_KEY = 'splitmate_active_group_id';
  const EMOJI_OPTIONS = ['🏠', '✈️', '🏕️', '🍕', '🎉', '🚗', '🛒', '☕'];
  const TEMPLATES = [
    { label: 'Roommates', emoji: '🏠', name: 'Rent', people: ['Vamshi', 'Ashish'] },
    { label: 'Group trip', emoji: '✈️', name: 'Travel', people: ['Vamshi', 'Maya', 'Ganesh'] },
    { label: 'Friends hangout', emoji: '🍕', name: 'Food', people: ['Vamshi', 'Priya'] },
  ];

  const state = {
    groups: [],
    currencies: [],
    activeGroupId: null,
    mobileTab: 'expenses',
    searchQuery: '',
    editingParticipantId: null,
    confirmDeleteExpenseId: null,
    participantNotice: null,
    toastTimer: null,
  };

  const rootEl = document.getElementById('app-root');
  const toastRegion = document.getElementById('toast-region');
  const toastIcon = document.getElementById('toast-icon');
  const toastText = document.getElementById('toast-text');
  const toastDismiss = document.getElementById('toast-dismiss');
  const modalBackdrop = document.getElementById('modal-backdrop');
  const modalPanel = document.getElementById('modal-panel');

  const ICONS = {
    check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    checkCircle: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
    plus: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    pencil: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>',
    users: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    receipt: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8"/><path d="M8 11h8"/><path d="M8 15h5"/></svg>',
    scale: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg>',
    download: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',
    settings: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1Z"/></svg>',
    arrowDownLeft: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="17" y1="7" x2="7" y2="17"/><polyline points="17 17 7 17 7 7"/></svg>',
    arrowUpRight: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/></svg>',
    arrowRight: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
    party: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.8 11.3 2 22l10.7-3.79"/><path d="M4 3h.01"/><path d="M22 8h.01"/><path d="M15 2h.01"/><path d="M22 20h.01"/><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10"/><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17"/><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7"/><path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z"/></svg>',
    search: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
    sparkles: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
    copy: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
    x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function renderAvatar(name, colorIndex, small) {
    const idx = Math.abs(Number(colorIndex) || 0) % 8;
    const cls = small ? 'avatar avatar-sm avatar-c' + idx : 'avatar avatar-c' + idx;
    return `<span class="${cls}" aria-hidden="true">${escapeHtml(getInitials(name))}</span>`;
  }

  function showToast(message, tone) {
    if (state.toastTimer) clearTimeout(state.toastTimer);
    toastText.textContent = message;
    if (tone === 'info') {
      toastIcon.innerHTML = ICONS.info;
      toastIcon.style.color = '#fcd34d';
    } else {
      toastIcon.innerHTML = ICONS.checkCircle;
      toastIcon.style.color = '#34d399';
    }
    toastRegion.hidden = false;
    state.toastTimer = setTimeout(() => {
      toastRegion.hidden = true;
    }, 4200);
  }

  toastDismiss.addEventListener('click', () => {
    toastRegion.hidden = true;
  });

  async function apiRequest(url, options) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Something went wrong. Please try again.');
    }
    return data;
  }

  function getActiveGroup() {
    if (!state.groups.length) return null;
    return state.groups.find((g) => g.id === state.activeGroupId) || state.groups[0];
  }

  function setActiveGroupId(groupId) {
    state.activeGroupId = groupId;
    state.searchQuery = '';
    state.editingParticipantId = null;
    state.confirmDeleteExpenseId = null;
    state.participantNotice = null;
    try {
      if (groupId) {
        localStorage.setItem(ACTIVE_GROUP_KEY, groupId);
      } else {
        localStorage.removeItem(ACTIVE_GROUP_KEY);
      }
    } catch (_) {}
  }

  function upsertGroup(updatedGroup) {
    const idx = state.groups.findIndex((g) => g.id === updatedGroup.id);
    if (idx === -1) {
      state.groups.push(updatedGroup);
    } else {
      state.groups[idx] = updatedGroup;
    }
    setActiveGroupId(updatedGroup.id);
  }

  function todayDateInput() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function parseInputToMinor(raw, decimals) {
    const cleaned = String(raw || '').trim().replace(/[\s,]/g, '');
    if (!cleaned || cleaned.startsWith('-') || cleaned.endsWith('.')) return null;
    const normalized = cleaned.startsWith('.') ? '0' + cleaned : cleaned;
    if (decimals === 0) {
      if (!/^\d+$/.test(normalized)) return null;
      const val = Number.parseInt(normalized, 10);
      return Number.isSafeInteger(val) ? val : null;
    }
    const m = normalized.match(/^(\d+)(?:\.(\d+))?$/);
    if (!m || (m[2] && m[2].length > decimals)) return null;
    const intPart = Number.parseInt(m[1], 10);
    const fracPart = Number.parseInt((m[2] || '').padEnd(decimals, '0') || '0', 10);
    const minor = intPart * 10 ** decimals + fracPart;
    return Number.isSafeInteger(minor) ? minor : null;
  }

  function formatMinorClient(minor, currencyInfo) {
    const sign = minor < 0 ? '-' : '';
    const abs = Math.abs(Math.trunc(minor));
    if (currencyInfo.decimals === 0) {
      return `${sign}${currencyInfo.symbol}${abs.toLocaleString('en-US')}`;
    }
    const scale = 10 ** currencyInfo.decimals;
    const major = Math.floor(abs / scale);
    const frac = String(abs % scale).padStart(currencyInfo.decimals, '0');
    return `${sign}${currencyInfo.symbol}${major.toLocaleString('en-US')}.${frac}`;
  }

  function minorToInputClient(minor, decimals) {
    const abs = Math.abs(Math.trunc(minor));
    if (decimals === 0) return String(abs);
    const scale = 10 ** decimals;
    const major = Math.floor(abs / scale);
    const frac = String(abs % scale).padStart(decimals, '0');
    return `${major}.${frac}`;
  }

  function splitEquallyMinor(totalMinor, ids, seed) {
    const count = ids.length;
    if (count === 0) return {};
    const base = Math.floor(totalMinor / count);
    const rem = totalMinor % count;
    const start = ((seed % count) + count) % count;
    const result = {};
    ids.forEach((id) => {
      result[id] = base;
    });
    for (let i = 0; i < rem; i += 1) {
      result[ids[(start + i) % count]] += 1;
    }
    return result;
  }

  /* ---------- Modal management ---------- */
  function openModal(html, opts) {
    modalPanel.className = opts && opts.wide ? 'modal-panel wide' : 'modal-panel';
    modalPanel.innerHTML = html;
    modalBackdrop.hidden = false;
    const firstInput = modalPanel.querySelector('input:not([type="checkbox"]), select');
    if (firstInput) firstInput.focus();
  }

  function closeModal() {
    modalBackdrop.hidden = true;
    modalPanel.innerHTML = '';
  }

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalBackdrop.hidden) {
      closeModal();
    }
  });

  /* ---------- Onboarding ---------- */
  function renderOnboarding() {
    let draftPeople = ['Vamshi', 'Ashish'];
    let selectedEmoji = '🏠';

    const currencyOptionsHtml = state.currencies
      .map(
        (c) =>
          `<option value="${escapeHtml(c.code)}">${escapeHtml(c.code)} (${escapeHtml(
            c.symbol
          )}) — ${escapeHtml(c.name)}</option>`
      )
      .join('');

    rootEl.innerHTML = `
      <main class="onboarding-wrap">
        <div class="onboarding-container">
          <div class="onboarding-hero">
            <span class="hero-badge">SplitMate &middot; Simple expense splitting</span>
            <h1 class="hero-title">Share costs, skip the awkward math</h1>
            <p class="hero-subtitle">
              Keep track of who paid for what on trips, dinners, or apartment bills,
              and see the simplest way to settle up.
            </p>
          </div>

          <section class="card" aria-label="Create your first group">
            <div style="margin-bottom: 1rem;">
              <p style="margin:0 0 0.5rem;font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-500);">
                Quick start ideas
              </p>
              <div class="template-row">
                ${TEMPLATES.map(
                  (t, i) => `
                  <button type="button" class="btn btn-secondary btn-sm" data-template-idx="${i}">
                    <span aria-hidden="true">${t.emoji}</span>
                    <span>${escapeHtml(t.label)}</span>
                  </button>`
                ).join('')}
              </div>
            </div>

            <form id="onboarding-form" class="form-stack">
              <div class="form-grid-3">
                <div>
                  <label for="ob-name" class="field-label">Group name</label>
                  <input id="ob-name" class="input" type="text" value="Tour" placeholder="e.g., International Trip" />
                </div>
                <div>
                  <label for="ob-currency" class="field-label">Currency</label>
                  <select id="ob-currency" class="select">${currencyOptionsHtml}</select>
                </div>
              </div>

              <div>
                <span class="field-label">Group icon</span>
                <div class="emoji-row" id="ob-emoji-row">
                  ${EMOJI_OPTIONS.map(
                    (em) => `
                    <button type="button" class="emoji-btn ${em === selectedEmoji ? 'active' : ''}"
                      data-emoji="${em}" aria-label="Choose ${em} icon" aria-pressed="${em === selectedEmoji}">
                      ${em}
                    </button>`
                  ).join('')}
                </div>
              </div>

              <div>
                <label for="ob-person-input" class="field-label">Who's in this group?</label>
                <div class="inline-add-form" style="margin-bottom:0.65rem;">
                  <input id="ob-person-input" class="input" type="text" placeholder="Add a name (e.g., Ganesh)" />
                  <button type="button" id="ob-add-person-btn" class="btn btn-secondary">${ICONS.plus}<span>Add</span></button>
                </div>
                <ul id="ob-people-chips" class="chip-list"></ul>
              </div>

              <div id="ob-error" class="alert alert-warning" hidden role="alert"></div>

              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:0.75rem;padding-top:0.4rem;">
                <button type="submit" class="btn btn-primary btn-lg">Start group</button>
                <button type="button" id="ob-sample-btn" class="btn btn-outline" hidden>
                  ${ICONS.sparkles}<span>Try a sample trip first</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      </main>
    `;

    const nameInput = document.getElementById('ob-name');
    const currencySelect = document.getElementById('ob-currency');
    const personInput = document.getElementById('ob-person-input');
    const addPersonBtn = document.getElementById('ob-add-person-btn');
    const chipsList = document.getElementById('ob-people-chips');
    const errorBox = document.getElementById('ob-error');

    function showError(msg) {
      errorBox.textContent = msg;
      errorBox.hidden = false;
    }

    function clearError() {
      errorBox.hidden = true;
    }

    function renderChips() {
      if (draftPeople.length === 0) {
        chipsList.innerHTML =
          '<li style="font-size:0.875rem;color:var(--ink-500);">You can add people now or anytime later.</li>';
        return;
      }
      chipsList.innerHTML = draftPeople
        .map(
          (person, idx) => `
          <li class="person-chip">
            ${ICONS.users}
            <span>${escapeHtml(person)}</span>
            <button type="button" class="icon-btn" data-remove-idx="${idx}" aria-label="Remove ${escapeHtml(person)}">${ICONS.x}</button>
          </li>`
        )
        .join('');
    }

    function syncEmojiButtons() {
      rootEl.querySelectorAll('#ob-emoji-row .emoji-btn').forEach((btn) => {
        const active = btn.dataset.emoji === selectedEmoji;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    function addDraftPerson() {
      const val = personInput.value.trim();
      if (!val) return;
      if (draftPeople.some((p) => p.toLowerCase() === val.toLowerCase())) {
        showError(`"${val}" is already in the list.`);
        return;
      }
      draftPeople.push(val);
      personInput.value = '';
      clearError();
      renderChips();
    }

    renderChips();

    rootEl.querySelectorAll('[data-template-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = TEMPLATES[Number(btn.dataset.templateIdx)];
        nameInput.value = t.name;
        selectedEmoji = t.emoji;
        draftPeople = [...t.people];
        clearError();
        syncEmojiButtons();
        renderChips();
      });
    });

    rootEl.querySelectorAll('#ob-emoji-row .emoji-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedEmoji = btn.dataset.emoji;
        syncEmojiButtons();
      });
    });

    addPersonBtn.addEventListener('click', addDraftPerson);
    personInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        addDraftPerson();
      }
    });

    chipsList.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-remove-idx]');
      if (!btn) return;
      draftPeople.splice(Number(btn.dataset.removeIdx), 1);
      clearError();
      renderChips();
    });

    document.getElementById('ob-sample-btn').addEventListener('click', async () => {
      try {
        const res = await apiRequest('/api/groups/sample', { method: 'POST' });
        upsertGroup(res.group);
        render();
        showToast('Loaded the Lakehouse Weekend sample trip.');
      } catch (err) {
        showError(err.message);
      }
    });

    document.getElementById('onboarding-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pending = personInput.value.trim();
      if (pending && !draftPeople.some((p) => p.toLowerCase() === pending.toLowerCase())) {
        draftPeople.push(pending);
      }
      try {
        const res = await apiRequest('/api/groups', {
          method: 'POST',
          body: JSON.stringify({
            name: nameInput.value,
            emoji: selectedEmoji,
            currency: currencySelect.value,
            participant_names: draftPeople,
          }),
        });
        upsertGroup(res.group);
        render();
        showToast(`Created "${res.group.name}"!`);
      } catch (err) {
        showError(err.message);
      }
    });
  }

  /* ---------- Modals ---------- */
  function openGroupModal(mode, group) {
    const isEdit = mode === 'edit' && group;
    let selectedEmoji = isEdit ? group.emoji : '🏠';
    let draftPeople = [];
    let confirmDelete = false;
    const hasTx = isEdit && (group.expenses.length > 0 || group.settlements.length > 0);

    const currencyOptions = state.currencies
      .map(
        (c) =>
          `<option value="${escapeHtml(c.code)}" ${
            (isEdit ? group.currency : 'USD') === c.code ? 'selected' : ''
          }>${escapeHtml(c.code)} (${escapeHtml(c.symbol)}) — ${escapeHtml(c.name)}</option>`
      )
      .join('');

    openModal(`
      <div class="modal-header">
        <h2 id="modal-title" class="modal-title">${isEdit ? 'Group settings' : 'Create a new group'}</h2>
        <button type="button" class="icon-btn" id="gm-close" aria-label="Close dialog">${ICONS.x}</button>
      </div>

      ${
        !isEdit
          ? `<div style="margin-bottom:1rem;">
              <p style="margin:0 0 0.45rem;font-size:0.75rem;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-500);">Quick templates</p>
              <div class="template-row">
                ${TEMPLATES.map(
                  (t, i) => `
                  <button type="button" class="btn btn-secondary btn-sm" data-gm-template="${i}">
                    <span aria-hidden="true">${t.emoji}</span><span>${escapeHtml(t.label)}</span>
                  </button>`
                ).join('')}
              </div>
            </div>`
          : ''
      }

      <form id="group-modal-form" class="form-stack">
        <div>
          <label for="gm-name" class="field-label">Group name</label>
          <input id="gm-name" class="input" type="text" value="${escapeHtml(isEdit ? group.name : '')}" placeholder="e.g., Ski Trip, Housemates" />
        </div>

        <div>
          <span class="field-label">Icon</span>
          <div class="emoji-row" id="gm-emoji-row">
            ${EMOJI_OPTIONS.map(
              (em) => `
              <button type="button" class="emoji-btn ${em === selectedEmoji ? 'active' : ''}"
                data-emoji="${em}" aria-label="Choose ${em} icon" aria-pressed="${em === selectedEmoji}">${em}</button>`
            ).join('')}
          </div>
        </div>

        <div>
          <label for="gm-currency" class="field-label">Currency</label>
          <select id="gm-currency" class="select" ${hasTx ? 'disabled' : ''}>${currencyOptions}</select>
          ${
            hasTx
              ? '<p style="margin:0.35rem 0 0;font-size:0.75rem;color:var(--ink-500);">Currency is locked while expenses exist so recorded amounts stay accurate.</p>'
              : ''
          }
        </div>

        ${
          !isEdit
            ? `<div>
                <label for="gm-person-input" class="field-label">Participants (optional)</label>
                <div class="inline-add-form" style="margin-bottom:0.5rem;">
                  <input id="gm-person-input" class="input" type="text" placeholder="Enter a name" />
                  <button type="button" id="gm-add-person" class="btn btn-secondary">${ICONS.plus}<span>Add</span></button>
                </div>
                <ul id="gm-people-list" class="chip-list"></ul>
              </div>`
            : ''
        }

        <div id="gm-error" class="alert alert-warning" hidden role="alert"></div>

        <div class="modal-footer">
          <div id="gm-delete-area">
            ${
              isEdit
                ? `<button type="button" id="gm-delete-trigger" class="btn btn-danger-ghost btn-sm">${ICONS.trash}<span>Delete group</span></button>`
                : ''
            }
          </div>
          <div class="modal-footer-right">
            <button type="button" id="gm-cancel" class="btn btn-outline">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Save changes' : 'Create group'}</button>
          </div>
        </div>
      </form>
    `);

    const gmName = document.getElementById('gm-name');
    const gmCurrency = document.getElementById('gm-currency');
    const gmError = document.getElementById('gm-error');

    document.getElementById('gm-close').addEventListener('click', closeModal);
    document.getElementById('gm-cancel').addEventListener('click', closeModal);

    function setErr(msg) {
      gmError.textContent = msg;
      gmError.hidden = false;
    }

    function syncEmojis() {
      modalPanel.querySelectorAll('#gm-emoji-row .emoji-btn').forEach((btn) => {
        const active = btn.dataset.emoji === selectedEmoji;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
    }

    modalPanel.querySelectorAll('#gm-emoji-row .emoji-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedEmoji = btn.dataset.emoji;
        syncEmojis();
      });
    });

    if (!isEdit) {
      const personInput = document.getElementById('gm-person-input');
      const peopleList = document.getElementById('gm-people-list');

      function renderDraftPeople() {
        peopleList.innerHTML = draftPeople
          .map(
            (name, idx) => `
            <li class="person-chip">
              <span>${escapeHtml(name)}</span>
              <button type="button" class="icon-btn" data-gm-remove="${idx}" aria-label="Remove ${escapeHtml(name)}">${ICONS.x}</button>
            </li>`
          )
          .join('');
      }

      function pushPerson() {
        const val = personInput.value.trim();
        if (!val) return;
        if (draftPeople.some((p) => p.toLowerCase() === val.toLowerCase())) {
          setErr(`"${val}" is already added.`);
          return;
        }
        draftPeople.push(val);
        personInput.value = '';
        gmError.hidden = true;
        renderDraftPeople();
      }

      modalPanel.querySelectorAll('[data-gm-template]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const t = TEMPLATES[Number(btn.dataset.gmTemplate)];
          gmName.value = t.name;
          selectedEmoji = t.emoji;
          draftPeople = [...t.people];
          gmError.hidden = true;
          syncEmojis();
          renderDraftPeople();
        });
      });

      document.getElementById('gm-add-person').addEventListener('click', pushPerson);
      personInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          pushPerson();
        }
      });

      peopleList.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-gm-remove]');
        if (!btn) return;
        draftPeople.splice(Number(btn.dataset.gmRemove), 1);
        renderDraftPeople();
      });
    } else {
      const deleteArea = document.getElementById('gm-delete-area');
      function renderDeleteArea() {
        if (!confirmDelete) {
          deleteArea.innerHTML = `<button type="button" id="gm-delete-trigger" class="btn btn-danger-ghost btn-sm">${ICONS.trash}<span>Delete group</span></button>`;
          document.getElementById('gm-delete-trigger').addEventListener('click', () => {
            confirmDelete = true;
            renderDeleteArea();
          });
        } else {
          deleteArea.innerHTML = `
            <div class="confirm-delete-pill">
              <span>Delete this group?</span>
              <button type="button" id="gm-delete-confirm" class="btn btn-danger btn-sm">Yes, delete</button>
              <button type="button" id="gm-delete-cancel" class="btn btn-outline btn-sm">Cancel</button>
            </div>`;
          document.getElementById('gm-delete-cancel').addEventListener('click', () => {
            confirmDelete = false;
            renderDeleteArea();
          });
          document.getElementById('gm-delete-confirm').addEventListener('click', async () => {
            try {
              await apiRequest(`/api/groups/${encodeURIComponent(group.id)}`, {
                method: 'DELETE',
              });
              state.groups = state.groups.filter((g) => g.id !== group.id);
              setActiveGroupId(state.groups[0] ? state.groups[0].id : null);
              closeModal();
              render();
              showToast(`Deleted "${group.name}".`, 'info');
            } catch (err) {
              setErr(err.message);
            }
          });
        }
      }
      renderDeleteArea();
    }

    document.getElementById('group-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        if (!isEdit) {
          const personInput = document.getElementById('gm-person-input');
          const pending = personInput.value.trim();
          if (pending && !draftPeople.some((p) => p.toLowerCase() === pending.toLowerCase())) {
            draftPeople.push(pending);
          }
          const res = await apiRequest('/api/groups', {
            method: 'POST',
            body: JSON.stringify({
              name: gmName.value,
              emoji: selectedEmoji,
              currency: gmCurrency.value,
              participant_names: draftPeople,
            }),
          });
          upsertGroup(res.group);
          closeModal();
          render();
          showToast(`Created "${res.group.name}"!`);
        } else {
          const res = await apiRequest(`/api/groups/${encodeURIComponent(group.id)}`, {
            method: 'PUT',
            body: JSON.stringify({
              name: gmName.value,
              emoji: selectedEmoji,
              currency: gmCurrency.value,
            }),
          });
          upsertGroup(res.group);
          closeModal();
          render();
          showToast(`Updated "${res.group.name}".`);
        }
      } catch (err) {
        setErr(err.message);
      }
    });
  }

  function openExpenseModal(group, expense) {
    const isEdit = Boolean(expense);
    const cInfo = group.currency_info;
    let paidById = expense ? expense.paid_by_id : (group.participants[0] && group.participants[0].id) || '';
    let splitMode = expense ? expense.split_mode : 'equal';
    let selectedIds = expense
      ? group.participants
          .filter(
            (p) =>
              Object.prototype.hasOwnProperty.call(expense.shares, p.id) &&
              (Number(expense.shares[p.id]) > 0 || expense.split_mode === 'equal')
          )
          .map((p) => p.id)
      : group.participants.map((p) => p.id);

    if (selectedIds.length === 0) {
      selectedIds = group.participants.map((p) => p.id);
    }

    const customValues = {};
    group.participants.forEach((p) => {
      customValues[p.id] =
        expense && expense.shares[p.id] !== undefined ? expense.shares[p.id] : '';
    });

    openModal(`
      <div class="modal-header">
        <div>
          <h2 id="modal-title" class="modal-title">${isEdit ? 'Edit expense' : 'Add an expense'}</h2>
          <p class="modal-subtitle">${escapeHtml(group.emoji)} ${escapeHtml(group.name)} &middot; ${escapeHtml(
            cInfo.code
          )} (${escapeHtml(cInfo.symbol)})</p>
        </div>
        <button type="button" class="icon-btn" id="em-close" aria-label="Close expense dialog">${ICONS.x}</button>
      </div>

      <form id="expense-modal-form" class="form-stack">
        <div>
          <label for="em-desc" class="field-label">What was it for?</label>
          <input id="em-desc" class="input" type="text" value="${escapeHtml(
            expense ? expense.description : ''
          )}" placeholder="e.g., Groceries, Wi-Fi bill, Dinner" />
        </div>

        <div class="form-grid-2">
          <div>
            <label for="em-amount" class="field-label">Total amount (${escapeHtml(cInfo.code)})</label>
            <div class="input-with-prefix">
              <span class="input-prefix" aria-hidden="true">${escapeHtml(cInfo.symbol)}</span>
              <input id="em-amount" class="input input-prefixed tabular-nums" type="text"
                inputmode="${cInfo.decimals === 0 ? 'numeric' : 'decimal'}"
                value="${escapeHtml(expense ? expense.amount : '')}"
                placeholder="${escapeHtml(cInfo.example)}" />
            </div>
          </div>

          <div>
            <label for="em-date" class="field-label">Date</label>
            <input id="em-date" class="input" type="date" value="${escapeHtml(
              expense ? expense.date : todayDateInput()
            )}" />
          </div>
        </div>

        <div>
          <span class="field-label">Who paid?</span>
          <div class="payer-row" id="em-payers" role="radiogroup" aria-label="Who paid">
            ${group.participants
              .map(
                (p) => `
              <button type="button" role="radio" aria-checked="${p.id === paidById}"
                class="payer-btn ${p.id === paidById ? 'active' : ''}" data-payer-id="${escapeHtml(p.id)}">
                ${renderAvatar(p.name, p.color_index, true)}
                <span>${escapeHtml(p.name)}</span>
                ${p.id === paidById ? ICONS.check : ''}
              </button>`
              )
              .join('')}
          </div>
        </div>

        <div class="split-box">
          <div class="split-header">
            <div>
              <p style="margin:0;font-size:0.875rem;font-weight:800;">How should this be split?</p>
              <p style="margin:0;font-size:0.75rem;color:var(--ink-500);">Pick everyone who shared this expense.</p>
            </div>
            <div class="segmented" role="tablist" aria-label="Split method">
              <button type="button" role="tab" id="em-mode-equal" class="segmented-btn ${
                splitMode === 'equal' ? 'active' : ''
              }" aria-selected="${splitMode === 'equal'}">Split equally</button>
              <button type="button" role="tab" id="em-mode-custom" class="segmented-btn ${
                splitMode === 'custom' ? 'active' : ''
              }" aria-selected="${splitMode === 'custom'}">Custom shares</button>
            </div>
          </div>

          <div id="em-select-all-wrap"></div>
          <ul id="em-split-list" class="split-member-list"></ul>
          <div id="em-split-footer"></div>
        </div>

        <div id="em-error" class="alert alert-warning" hidden role="alert"></div>

        <div class="modal-footer">
          <div class="modal-footer-right">
            <button type="button" id="em-cancel" class="btn btn-outline">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Save changes' : 'Add expense'}</button>
          </div>
        </div>
      </form>
    `);

    const descInput = document.getElementById('em-desc');
    const amountInput = document.getElementById('em-amount');
    const dateInput = document.getElementById('em-date');
    const payersWrap = document.getElementById('em-payers');
    const selectAllWrap = document.getElementById('em-select-all-wrap');
    const splitList = document.getElementById('em-split-list');
    const splitFooter = document.getElementById('em-split-footer');
    const errorBox = document.getElementById('em-error');
    const equalTab = document.getElementById('em-mode-equal');
    const customTab = document.getElementById('em-mode-custom');

    document.getElementById('em-close').addEventListener('click', closeModal);
    document.getElementById('em-cancel').addEventListener('click', closeModal);

    function orderedSelected() {
      return group.participants.filter((p) => selectedIds.includes(p.id)).map((p) => p.id);
    }

    function computeEqualPreview() {
      const totalMinor = parseInputToMinor(amountInput.value, cInfo.decimals);
      const sel = orderedSelected();
      if (!totalMinor || totalMinor <= 0 || sel.length === 0) return {};
      if (
        expense &&
        expense.split_mode === 'equal' &&
        parseInputToMinor(expense.amount, cInfo.decimals) === totalMinor
      ) {
        const oldKeys = Object.keys(expense.shares).sort().join(',');
        const curKeys = [...sel].sort().join(',');
        if (oldKeys === curKeys) {
          const preserved = {};
          sel.forEach((id) => {
            preserved[id] = parseInputToMinor(expense.shares[id], cInfo.decimals) || 0;
          });
          return preserved;
        }
      }
      return splitEquallyMinor(totalMinor, sel, group.expenses.length);
    }

    function renderPayers() {
      payersWrap.innerHTML = group.participants
        .map(
          (p) => `
          <button type="button" role="radio" aria-checked="${p.id === paidById}"
            class="payer-btn ${p.id === paidById ? 'active' : ''}" data-payer-id="${escapeHtml(p.id)}">
            ${renderAvatar(p.name, p.color_index, true)}
            <span>${escapeHtml(p.name)}</span>
            ${p.id === paidById ? ICONS.check : ''}
          </button>`
        )
        .join('');
    }

    function updateSplitPreviewOnly() {
      const sel = orderedSelected();
      const totalMinor = parseInputToMinor(amountInput.value, cInfo.decimals);
      const eq = computeEqualPreview();

      if (splitMode === 'equal') {
        group.participants.forEach((p) => {
          const shareSpan = splitList.querySelector(`[data-equal-share="${p.id}"]`);
          if (shareSpan) {
            shareSpan.textContent =
              totalMinor && totalMinor > 0 && eq[p.id] !== undefined
                ? formatMinorClient(eq[p.id], cInfo)
                : '—';
          }
        });
      }

      if (splitMode === 'equal') {
        const vals = Object.values(eq);
        const hasRounding = vals.length > 1 && Math.max(...vals) !== Math.min(...vals);
        splitFooter.innerHTML = hasRounding
          ? `<div class="alert alert-info">
              <span style="display:inline-flex;align-items:center;gap:0.45rem;">
                <span style="color:var(--teal-700);display:inline-flex;">${ICONS.info}</span>
                <span>This amount doesn't divide evenly, so the extra ${
                  cInfo.decimals === 0 ? 'unit' : 'cent(s)'
                } are spread fairly so shares add up to the exact total.</span>
              </span>
            </div>`
          : '';
      } else if (totalMinor && totalMinor > 0) {
        let assigned = 0;
        let hasInvalid = false;
        sel.forEach((id) => {
          const raw = (customValues[id] || '').trim();
          if (raw === '') return;
          const m = parseInputToMinor(raw, cInfo.decimals);
          if (m === null) {
            hasInvalid = true;
          } else {
            assigned += m;
          }
        });
        const diff = totalMinor - assigned;
        let statusHtml;
        if (sel.length === 0) {
          statusHtml = `<span style="color:var(--amber-800);">Choose at least one person to share this expense.</span>`;
        } else if (hasInvalid) {
          statusHtml = `<span style="color:var(--amber-800);">Enter valid numbers for custom shares.</span>`;
        } else if (diff === 0) {
          statusHtml = `<span style="color:var(--sage-800);display:inline-flex;align-items:center;gap:0.35rem;">${ICONS.checkCircle}<span>All ${formatMinorClient(
            totalMinor,
            cInfo
          )} assigned</span></span>`;
        } else if (diff > 0) {
          statusHtml = `<span style="color:var(--amber-800);">${formatMinorClient(
            diff,
            cInfo
          )} still left to assign</span>`;
        } else {
          statusHtml = `<span style="color:var(--rose-700);">${formatMinorClient(
            Math.abs(diff),
            cInfo
          )} over the expense total</span>`;
        }

        splitFooter.innerHTML = `
          <div class="custom-status-bar">
            <div>${statusHtml}</div>
            ${
              sel.length > 0
                ? '<button type="button" id="em-fill-equal" class="link-btn">Fill equal split</button>'
                : ''
            }
          </div>`;
        const fillBtn = document.getElementById('em-fill-equal');
        if (fillBtn) {
          fillBtn.addEventListener('click', () => {
            const freshEq = splitEquallyMinor(totalMinor, sel, group.expenses.length);
            sel.forEach((id) => {
              customValues[id] = minorToInputClient(freshEq[id] || 0, cInfo.decimals);
            });
            errorBox.hidden = true;
            renderSplitRows();
          });
        }
      } else {
        splitFooter.innerHTML = '';
      }
    }

    function renderSplitRows() {
      const sel = orderedSelected();
      equalTab.classList.toggle('active', splitMode === 'equal');
      equalTab.setAttribute('aria-selected', String(splitMode === 'equal'));
      customTab.classList.toggle('active', splitMode === 'custom');
      customTab.setAttribute('aria-selected', String(splitMode === 'custom'));

      selectAllWrap.innerHTML =
        sel.length < group.participants.length
          ? `<button type="button" id="em-select-all" class="link-btn">Select everyone (${group.participants.length})</button>`
          : '';
      const selectAllBtn = document.getElementById('em-select-all');
      if (selectAllBtn) {
        selectAllBtn.addEventListener('click', () => {
          selectedIds = group.participants.map((p) => p.id);
          renderSplitRows();
        });
      }

      const eq = computeEqualPreview();
      const totalMinor = parseInputToMinor(amountInput.value, cInfo.decimals);

      splitList.innerHTML = group.participants
        .map((p) => {
          const checked = selectedIds.includes(p.id);
          let rightControl = '<span style="font-size:0.78rem;color:var(--ink-500);">Not included</span>';
          if (checked) {
            if (splitMode === 'equal') {
              const display =
                totalMinor && totalMinor > 0 && eq[p.id] !== undefined
                  ? formatMinorClient(eq[p.id], cInfo)
                  : '—';
              rightControl = `<span class="tabular-nums" style="font-size:0.9375rem;font-weight:700;" data-equal-share="${escapeHtml(
                p.id
              )}">${display}</span>`;
            } else {
              rightControl = `
                <div class="custom-share-input-wrap">
                  <span class="input-prefix" aria-hidden="true">${escapeHtml(cInfo.symbol)}</span>
                  <input type="text" class="input tabular-nums"
                    aria-label="Custom share for ${escapeHtml(p.name)}"
                    inputmode="${cInfo.decimals === 0 ? 'numeric' : 'decimal'}"
                    data-custom-share="${escapeHtml(p.id)}"
                    value="${escapeHtml(customValues[p.id] || '')}"
                    placeholder="${cInfo.decimals === 0 ? '0' : '0.00'}" />
                </div>`;
            }
          }

          return `
            <li class="split-member-row ${checked ? '' : 'excluded'}">
              <label class="split-checkbox-label">
                <input type="checkbox" data-toggle-member="${escapeHtml(p.id)}" ${checked ? 'checked' : ''} />
                ${renderAvatar(p.name, p.color_index, true)}
                <span>${escapeHtml(p.name)}</span>
              </label>
              ${rightControl}
            </li>`;
        })
        .join('');

      updateSplitPreviewOnly();
    }

    renderSplitRows();

    payersWrap.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-payer-id]');
      if (!btn) return;
      paidById = btn.dataset.payerId;
      errorBox.hidden = true;
      renderPayers();
    });

    equalTab.addEventListener('click', () => {
      splitMode = 'equal';
      errorBox.hidden = true;
      renderSplitRows();
    });

    customTab.addEventListener('click', () => {
      if (splitMode === 'equal') {
        const eq = computeEqualPreview();
        orderedSelected().forEach((id) => {
          if (eq[id] !== undefined) {
            customValues[id] = minorToInputClient(eq[id], cInfo.decimals);
          }
        });
      }
      splitMode = 'custom';
      errorBox.hidden = true;
      renderSplitRows();
    });

    amountInput.addEventListener('input', () => {
      errorBox.hidden = true;
      updateSplitPreviewOnly();
    });

    splitList.addEventListener('change', (e) => {
      const cb = e.target.closest('[data-toggle-member]');
      if (!cb) return;
      const pid = cb.dataset.toggleMember;
      if (cb.checked) {
        if (!selectedIds.includes(pid)) selectedIds.push(pid);
      } else {
        selectedIds = selectedIds.filter((id) => id !== pid);
      }
      errorBox.hidden = true;
      renderSplitRows();
    });

    splitList.addEventListener('input', (e) => {
      const inp = e.target.closest('[data-custom-share]');
      if (!inp) return;
      customValues[inp.dataset.customShare] = inp.value;
      errorBox.hidden = true;
      updateSplitPreviewOnly();
    });

    document.getElementById('expense-modal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const sel = orderedSelected();
      const customPayload = {};
      sel.forEach((id) => {
        customPayload[id] = customValues[id] || '0';
      });

      const payload = {
        description: descInput.value,
        amount: amountInput.value,
        date: dateInput.value,
        paid_by_id: paidById,
        split_mode: splitMode,
        participant_ids: sel,
        custom_shares: customPayload,
      };

      try {
        let res;
        if (isEdit) {
          res = await apiRequest(
            `/api/groups/${encodeURIComponent(group.id)}/expenses/${encodeURIComponent(
              expense.id
            )}`,
            { method: 'PUT', body: JSON.stringify(payload) }
          );
          showToast(`Updated "${descInput.value.trim()}".`);
        } else {
          res = await apiRequest(`/api/groups/${encodeURIComponent(group.id)}/expenses`, {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          const savedDesc = descInput.value.trim();
          const savedExp = res.group.expenses.find((item) => item.description === savedDesc);
          showToast(
            savedExp
              ? `Added "${savedDesc}" (${savedExp.amount_formatted}).`
              : `Added "${savedDesc}".`
          );
        }
        upsertGroup(res.group);
        closeModal();
        render();
      } catch (err) {
        errorBox.textContent = err.message;
        errorBox.hidden = false;
      }
    });
  }

  function openSummaryModal(group) {
    openModal(
      `
      <div class="modal-header">
        <div>
          <h2 id="modal-title" class="modal-title">Group summary</h2>
          <p class="modal-subtitle">Matches the exact balances and expenses shown in SplitMate.</p>
        </div>
        <button type="button" class="icon-btn" id="sm-close" aria-label="Close summary preview">${ICONS.x}</button>
      </div>
      <pre class="summary-pre">${escapeHtml(group.summary.readable_text)}</pre>
      <div class="modal-footer">
        <div class="modal-footer-right">
          <button type="button" id="sm-copy" class="btn btn-secondary">${ICONS.copy}<span>Copy text</span></button>
          <a href="/api/groups/${encodeURIComponent(
            group.id
          )}/summary/download" download class="btn btn-primary" id="sm-download">${ICONS.download}<span>Download .txt</span></a>
        </div>
      </div>
    `,
      { wide: true }
    );

    document.getElementById('sm-close').addEventListener('click', closeModal);
    document.getElementById('sm-download').addEventListener('click', () => {
      showToast(`Downloaded summary for "${group.name}".`);
    });
    document.getElementById('sm-copy').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(group.summary.readable_text);
        const btn = document.getElementById('sm-copy');
        btn.innerHTML = `${ICONS.check}<span>Copied</span>`;
        showToast('Copied summary to your clipboard.');
      } catch (_) {
        showToast('Could not copy automatically—select and copy the text instead.', 'info');
      }
    });
  }

  /* ---------- Main Workspace Render ---------- */
  function renderWorkspace(group) {
    const cInfo = group.currency_info;
    const summary = group.summary;
    const q = state.searchQuery.trim().toLowerCase();
    const filteredExpenses = q
      ? group.expenses.filter(
          (e) =>
            e.description.toLowerCase().includes(q) ||
            e.paid_by_name.toLowerCase().includes(q)
        )
      : group.expenses;

    const statusSummaryHtml =
      group.expenses.length === 0
        ? ''
        : summary.is_settled
          ? `<span class="status-settled-text">${ICONS.checkCircle}<span>Everyone is settled up</span></span>`
          : `<span class="status-pending-text">${summary.suggested_payments.length} ${
              summary.suggested_payments.length === 1 ? 'payment' : 'payments'
            } to settle up</span>`;

    const participantsHtml =
      group.participants.length === 0
        ? `<p class="alert alert-info" style="margin:0;">No one is in this group yet. Add at least two people above to start recording shared expenses.</p>`
        : `<ul class="chip-list">
            ${group.participants
              .map((p) => {
                if (state.editingParticipantId === p.id) {
                  return `
                    <li class="person-chip-edit">
                      <input type="text" id="rename-person-input" value="${escapeHtml(
                        p.name
                      )}" aria-label="Rename ${escapeHtml(p.name)}" />
                      <button type="button" class="icon-btn save" id="save-rename-btn" aria-label="Save name for ${escapeHtml(
                        p.name
                      )}">${ICONS.check}</button>
                      <button type="button" class="icon-btn" id="cancel-rename-btn" aria-label="Cancel rename">${ICONS.x}</button>
                    </li>`;
                }
                return `
                  <li class="person-chip">
                    ${renderAvatar(p.name, p.color_index, true)}
                    <span>${escapeHtml(p.name)}</span>
                    <button type="button" class="icon-btn" data-rename-person="${escapeHtml(
                      p.id
                    )}" aria-label="Rename ${escapeHtml(p.name)}" title="Rename ${escapeHtml(
                  p.name
                )}">${ICONS.pencil}</button>
                    <button type="button" class="icon-btn danger" data-remove-person="${escapeHtml(
                      p.id
                    )}" aria-label="Remove ${escapeHtml(p.name)}" title="Remove ${escapeHtml(
                  p.name
                )}">${ICONS.trash}</button>
                  </li>`;
              })
              .join('')}
          </ul>`;

    const expensesBodyHtml =
      group.expenses.length === 0
        ? `<div class="empty-box">
            <div class="empty-icon">${ICONS.receipt}</div>
            <h3 class="empty-title">Welcome to ${escapeHtml(group.name)}!</h3>
            <p class="empty-desc">
              There are no expenses here yet. Record your first shared bill, meal, or grocery run—SplitMate will keep track of who paid and how to split it fairly.
            </p>
            ${
              group.participants.length > 0
                ? `<button type="button" id="empty-add-expense-btn" class="btn btn-primary">${ICONS.plus}<span>Add your first expense</span></button>`
                : `<p style="font-size:0.8125rem;font-weight:700;color:var(--amber-800);margin:0;">Add at least one person above to record your first expense.</p>`
            }
          </div>`
        : filteredExpenses.length === 0
          ? `<div class="empty-box" style="padding:1.5rem;">
              <p style="margin:0 0 0.5rem;font-size:0.9375rem;color:var(--ink-700);">No expenses match &ldquo;${escapeHtml(
                state.searchQuery
              )}&rdquo;.</p>
              <button type="button" id="clear-filter-btn" class="link-btn">Show all expenses</button>
            </div>`
          : `<ul class="expense-list">
              ${filteredExpenses
                .map((exp) => {
                  const payer = group.participants.find((p) => p.id === exp.paid_by_id);
                  const isConfirming = state.confirmDeleteExpenseId === exp.id;
                  return `
                    <li class="expense-item">
                      <div class="expense-top">
                        <div class="expense-left">
                          ${renderAvatar(exp.paid_by_name, payer ? payer.color_index : 0, false)}
                          <div style="min-width:0;">
                            <h3 class="expense-title">${escapeHtml(exp.description)}</h3>
                            <p class="expense-meta">${escapeHtml(
                              exp.date_formatted
                            )} &middot; Paid by <strong>${escapeHtml(exp.paid_by_name)}</strong></p>
                          </div>
                        </div>
                        <span class="expense-amount tabular-nums">${escapeHtml(
                          exp.amount_formatted
                        )}</span>
                      </div>
                      <p class="expense-split-desc">${escapeHtml(exp.split_description)}</p>
                      <div class="expense-actions">
                        ${
                          isConfirming
                            ? `<div class="confirm-delete-pill">
                                <span>Delete this expense?</span>
                                <button type="button" class="btn btn-danger btn-sm" data-confirm-del-exp="${escapeHtml(
                                  exp.id
                                )}">Delete</button>
                                <button type="button" class="btn btn-outline btn-sm" data-cancel-del-exp>Keep</button>
                              </div>`
                            : `<button type="button" class="btn btn-outline btn-sm" data-edit-exp="${escapeHtml(
                                exp.id
                              )}">${ICONS.pencil}<span>Edit</span></button>
                              <button type="button" class="btn btn-outline btn-sm" style="color:var(--rose-700);" data-del-exp="${escapeHtml(
                                exp.id
                              )}">${ICONS.trash}<span>Delete</span></button>`
                        }
                      </div>
                    </li>`;
                })
                .join('')}
            </ul>`;

    const settlementsCardHtml =
      group.settlements.length > 0
        ? `<section class="card" aria-labelledby="recorded-payments-heading" style="margin-top:1.25rem;">
            <div class="section-head">
              <div class="section-title-group">
                <span style="color:var(--sage-700);display:inline-flex;">${ICONS.checkCircle}</span>
                <h2 id="recorded-payments-heading" class="section-title">Recorded settle-up payments</h2>
              </div>
            </div>
            <ul class="expense-list">
              ${group.settlements
                .map(
                  (s) => `
                <li class="recorded-item">
                  <div>
                    <p style="margin:0;font-size:0.9375rem;font-weight:700;">${escapeHtml(
                      s.from_name
                    )} paid ${escapeHtml(s.to_name)} <span class="tabular-nums">${escapeHtml(
                      s.amount_formatted
                    )}</span></p>
                    <p style="margin:0.1rem 0 0;font-size:0.75rem;color:var(--ink-500);">Recorded on ${escapeHtml(
                      s.date_formatted
                    )}</p>
                  </div>
                  <button type="button" class="btn btn-outline btn-sm" data-undo-settlement="${escapeHtml(
                    s.id
                  )}">Undo payment</button>
                </li>`
                )
                .join('')}
            </ul>
          </section>`
        : '';

    const settleUpBodyHtml =
      group.participants.length < 2
        ? `<p style="margin:0.5rem 0 0;font-size:0.9375rem;color:var(--ink-700);">Add at least two people to your group to see who owes whom.</p>`
        : group.expenses.length === 0
          ? `<p style="margin:0.5rem 0 0;font-size:0.9375rem;color:var(--ink-700);">Once you record an expense, you'll see the simplest set of payments to get everyone even here.</p>`
          : summary.is_settled
            ? `<div class="settled-banner">
                <span>${ICONS.party}</span>
                <div>
                  <h3>Everyone is all settled up!</h3>
                  <p>All shared costs are balanced out. Nobody owes anything right now.</p>
                </div>
              </div>`
            : `<p style="margin:0.15rem 0 0;font-size:0.875rem;color:var(--ink-500);">
                ${
                  summary.suggested_payments.length === 1
                    ? 'Just 1 payment gets everyone even:'
                    : `${summary.suggested_payments.length} simple payments get everyone even:`
                }
              </p>
              <ul class="settlement-list">
                ${summary.suggested_payments
                  .map(
                    (sp, idx) => `
                  <li class="settlement-card">
                    <div class="settlement-top">
                      <div class="settlement-names">
                        <span>${escapeHtml(sp.from_name)}</span>
                        <span class="settlement-verb">pays ${ICONS.arrowRight}</span>
                        <span>${escapeHtml(sp.to_name)}</span>
                      </div>
                      <span class="tabular-nums" style="font-size:1rem;font-weight:800;">${escapeHtml(
                        sp.amount_formatted
                      )}</span>
                    </div>
                    <div class="settlement-bottom">
                      <span>${escapeHtml(sp.from_name)} sends ${escapeHtml(
                      sp.amount_formatted
                    )} to ${escapeHtml(sp.to_name)}</span>
                      <button type="button" class="btn btn-outline btn-sm" style="color:var(--teal-800);" data-mark-paid="${idx}">
                        ${ICONS.check}<span>Mark as paid</span>
                      </button>
                    </div>
                  </li>`
                  )
                  .join('')}
              </ul>`;

    const balancesListHtml =
      summary.balances.length === 0
        ? `<p style="margin:0;font-size:0.875rem;color:var(--ink-500);">Add people to the group to see each person's balance.</p>`
        : `<ul class="balance-list">
            ${summary.balances
              .map((b) => {
                let badgeHtml;
                if (b.status === 'gets_back') {
                  badgeHtml = `<span class="status-pill gets-back tabular-nums">${ICONS.arrowDownLeft}<span>Gets back ${escapeHtml(
                    b.net_abs_formatted
                  )}</span></span>`;
                } else if (b.status === 'owes') {
                  badgeHtml = `<span class="status-pill owes tabular-nums">${ICONS.arrowUpRight}<span>Owes ${escapeHtml(
                    b.net_abs_formatted
                  )}</span></span>`;
                } else {
                  badgeHtml = `<span class="status-pill settled tabular-nums">${ICONS.checkCircle}<span>All square</span></span>`;
                }

                const extraParts = [];
                if (Number(b.payments_sent) > 0) extraParts.push(`Paid back ${b.payments_sent_formatted}`);
                if (Number(b.payments_received) > 0) extraParts.push(`Received ${b.payments_received_formatted}`);

                return `
                  <li class="balance-row">
                    <div class="balance-person">
                      ${renderAvatar(b.name, b.color_index, false)}
                      <div>
                        <p class="balance-name">${escapeHtml(b.name)}</p>
                        <p class="balance-sub tabular-nums">Paid ${escapeHtml(
                          b.total_paid_formatted
                        )} &middot; Share ${escapeHtml(b.total_share_formatted)}</p>
                        ${
                          extraParts.length > 0
                            ? `<p class="balance-extra tabular-nums">${escapeHtml(
                                extraParts.join(' · ')
                              )}</p>`
                            : ''
                        }
                      </div>
                    </div>
                    ${badgeHtml}
                  </li>`;
              })
              .join('')}
          </ul>`;

    rootEl.innerHTML = `
      <header class="site-header">
        <div class="header-inner">
          <div class="brand">
            <span class="brand-mark" aria-hidden="true">S</span>
            <div>
              <span class="brand-name">SplitMate</span>
              <span class="brand-tagline">Friendly expense splitting</span>
            </div>
          </div>

          <nav class="group-switcher" aria-label="Groups">
            ${state.groups
              .map(
                (g) => `
              <button type="button" class="group-pill ${
                g.id === group.id ? 'active' : ''
              }" data-switch-group="${escapeHtml(g.id)}">
                <span aria-hidden="true">${escapeHtml(g.emoji)}</span>
                <span>${escapeHtml(g.name)}</span>
              </button>`
              )
              .join('')}
            <button type="button" id="new-group-btn" class="btn btn-dashed btn-sm">
              ${ICONS.plus}<span>New group</span>
            </button>
          </nav>
        </div>
      </header>

      <main class="main-content">
        <section class="card" aria-label="Group overview">
          <div class="overview-header">
            <div class="overview-identity">
              <span class="group-icon-box" aria-hidden="true">${escapeHtml(group.emoji)}</span>
              <div>
                <div class="overview-title-row">
                  <h1 class="overview-title">${escapeHtml(group.name)}</h1>
                  <span class="currency-pill">${escapeHtml(cInfo.code)} (${escapeHtml(
      cInfo.symbol
    )})</span>
                </div>
                <div class="overview-meta">
                  <span>Total shared spending: <strong class="tabular-nums">${escapeHtml(
                    summary.total_expenses_formatted
                  )}</strong></span>
                  ${statusSummaryHtml}
                </div>
              </div>
            </div>

            <div class="overview-actions">
              <a href="/api/groups/${encodeURIComponent(
                group.id
              )}/summary/download" download id="download-summary-btn" class="btn btn-secondary">
                ${ICONS.download}<span>Download summary</span>
              </a>
              <button type="button" id="preview-summary-btn" class="btn btn-outline">
                ${ICONS.eye}<span>Preview</span>
              </button>
              <button type="button" id="group-settings-btn" class="btn btn-outline" aria-label="Group settings">
                ${ICONS.settings}<span>Settings</span>
              </button>
              <button type="button" id="top-add-expense-btn" class="btn btn-primary" ${
                group.participants.length === 0 ? 'disabled' : ''
              }>
                ${ICONS.plus}<span>Add expense</span>
              </button>
            </div>
          </div>
        </section>

        <section class="card" aria-labelledby="people-heading">
          <div class="section-head">
            <div class="section-title-group">
              <span style="color:var(--teal-700);display:inline-flex;">${ICONS.users}</span>
              <h2 id="people-heading" class="section-title">People in this group</h2>
              <span class="count-badge tabular-nums">${group.participants.length}</span>
            </div>
          </div>

          <form id="add-participant-form" class="inline-add-form">
            <label for="add-participant-input" class="sr-only">Add person name</label>
            <input id="add-participant-input" class="input" type="text" placeholder="Enter a name..." />
            <button type="submit" class="btn btn-secondary">${ICONS.plus}<span>Add person</span></button>
          </form>

          ${
            state.participantNotice
              ? `<div class="alert alert-warning" role="alert" style="margin-bottom:0.85rem;">
                  <span>${escapeHtml(state.participantNotice)}</span>
                  <button type="button" class="icon-btn" id="dismiss-person-notice" aria-label="Dismiss message">${ICONS.x}</button>
                </div>`
              : ''
          }

          ${participantsHtml}
        </section>

        <div class="mobile-tabs" role="tablist" aria-label="Group sections">
          <button type="button" role="tab" id="tab-expenses" class="mobile-tab-btn ${
            state.mobileTab === 'expenses' ? 'active' : ''
          }" aria-selected="${state.mobileTab === 'expenses'}">
            Expenses (${group.expenses.length})
          </button>
          <button type="button" role="tab" id="tab-balances" class="mobile-tab-btn ${
            state.mobileTab === 'balances' ? 'active' : ''
          }" aria-selected="${state.mobileTab === 'balances'}">
            <span>Balances &amp; Settle up</span>
            ${
              !summary.is_settled && summary.suggested_payments.length > 0
                ? `<span class="tab-count-pill">${summary.suggested_payments.length}</span>`
                : ''
            }
          </button>
        </div>

        <div class="workspace-grid">
          <div class="${state.mobileTab === 'expenses' ? '' : 'panel-hidden-mobile'}">
            <section class="card" aria-labelledby="expenses-heading">
              <div class="section-head">
                <div class="section-title-group">
                  <span style="color:var(--teal-700);display:inline-flex;">${ICONS.receipt}</span>
                  <h2 id="expenses-heading" class="section-title">Expense history</h2>
                  <span class="count-badge tabular-nums">${group.expenses.length}</span>
                </div>
                <button type="button" id="history-add-expense-btn" class="btn btn-primary btn-sm" ${
                  group.participants.length === 0 ? 'disabled' : ''
                }>
                  ${ICONS.plus}<span>Add expense</span>
                </button>
              </div>

              ${
                group.expenses.length >= 4
                  ? `<div class="search-wrap">
                      <span class="search-icon">${ICONS.search}</span>
                      <input type="search" id="expense-search-input" class="input search-input"
                        aria-label="Filter expenses by description or payer"
                        value="${escapeHtml(state.searchQuery)}"
                        placeholder="Search expenses or who paid..." />
                      ${
                        state.searchQuery
                          ? `<button type="button" id="search-clear-btn" class="icon-btn search-clear" aria-label="Clear search">${ICONS.x}</button>`
                          : ''
                      }
                    </div>`
                  : ''
              }

              ${expensesBodyHtml}
            </section>

            ${settlementsCardHtml}
          </div>

          <div class="sticky-sidebar sidebar-stack ${
            state.mobileTab === 'balances' ? '' : 'panel-hidden-mobile'
          }">
            <section class="card" aria-labelledby="settle-heading">
              <div class="section-title-group">
                <span style="color:var(--teal-700);display:inline-flex;">${ICONS.scale}</span>
                <h2 id="settle-heading" class="section-title">How to settle up</h2>
              </div>
              ${settleUpBodyHtml}
            </section>

            <section class="card" aria-labelledby="balances-heading">
              <div class="section-head">
                <h2 id="balances-heading" class="section-title">Everyone's balance</h2>
                <span style="font-size:0.78rem;font-weight:600;color:var(--ink-500);">
                  Total spent: <strong class="tabular-nums" style="color:var(--ink-900);">${escapeHtml(
                    summary.total_expenses_formatted
                  )}</strong>
                </span>
              </div>
              ${balancesListHtml}
            </section>
          </div>
        </div>
      </main>
    `;

    bindWorkspaceEvents(group);
  }

  function bindWorkspaceEvents(group) {
    rootEl.querySelectorAll('[data-switch-group]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setActiveGroupId(btn.dataset.switchGroup);
        state.mobileTab = 'expenses';
        render();
      });
    });

    document.getElementById('new-group-btn').addEventListener('click', () => {
      openGroupModal('create');
    });

    document.getElementById('group-settings-btn').addEventListener('click', () => {
      openGroupModal('edit', group);
    });

    document.getElementById('preview-summary-btn').addEventListener('click', () => {
      openSummaryModal(group);
    });

    document.getElementById('download-summary-btn').addEventListener('click', () => {
      showToast(`Downloaded summary for "${group.name}".`);
    });

    const openAdd = () => openExpenseModal(group);
    document.getElementById('top-add-expense-btn').addEventListener('click', openAdd);
    document.getElementById('history-add-expense-btn').addEventListener('click', openAdd);
    const emptyAddBtn = document.getElementById('empty-add-expense-btn');
    if (emptyAddBtn) emptyAddBtn.addEventListener('click', openAdd);

    document.getElementById('tab-expenses').addEventListener('click', () => {
      state.mobileTab = 'expenses';
      render();
    });
    document.getElementById('tab-balances').addEventListener('click', () => {
      state.mobileTab = 'balances';
      render();
    });

    const dismissNotice = document.getElementById('dismiss-person-notice');
    if (dismissNotice) {
      dismissNotice.addEventListener('click', () => {
        state.participantNotice = null;
        render();
      });
    }

    document
      .getElementById('add-participant-form')
      .addEventListener('submit', async (e) => {
        e.preventDefault();
        const inp = document.getElementById('add-participant-input');
        try {
          const res = await apiRequest(
            `/api/groups/${encodeURIComponent(group.id)}/participants`,
            {
              method: 'POST',
              body: JSON.stringify({ name: inp.value }),
            }
          );
          state.participantNotice = null;
          upsertGroup(res.group);
          render();
          showToast(`Added ${res.participant.name} to the group.`);
        } catch (err) {
          state.participantNotice = err.message;
          render();
        }
      });

    rootEl.querySelectorAll('[data-rename-person]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.editingParticipantId = btn.dataset.renamePerson;
        state.participantNotice = null;
        render();
        const input = document.getElementById('rename-person-input');
        if (input) input.focus();
      });
    });

    const saveRenameBtn = document.getElementById('save-rename-btn');
    const renameInput = document.getElementById('rename-person-input');
    const cancelRenameBtn = document.getElementById('cancel-rename-btn');
    if (saveRenameBtn && renameInput) {
      const submitRename = async () => {
        const pid = state.editingParticipantId;
        try {
          const res = await apiRequest(
            `/api/groups/${encodeURIComponent(group.id)}/participants/${encodeURIComponent(
              pid
            )}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ name: renameInput.value }),
            }
          );
          const renamed = renameInput.value.trim();
          state.editingParticipantId = null;
          state.participantNotice = null;
          upsertGroup(res.group);
          render();
          showToast(`Renamed to ${renamed}.`);
        } catch (err) {
          state.participantNotice = err.message;
          render();
        }
      };

      saveRenameBtn.addEventListener('click', submitRename);
      renameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitRename();
        } else if (e.key === 'Escape') {
          state.editingParticipantId = null;
          render();
        }
      });
    }
    if (cancelRenameBtn) {
      cancelRenameBtn.addEventListener('click', () => {
        state.editingParticipantId = null;
        render();
      });
    }

    rootEl.querySelectorAll('[data-remove-person]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const pid = btn.dataset.removePerson;
        const target = group.participants.find((p) => p.id === pid);
        try {
          const res = await apiRequest(
            `/api/groups/${encodeURIComponent(group.id)}/participants/${encodeURIComponent(
              pid
            )}`,
            { method: 'DELETE' }
          );
          state.participantNotice = null;
          upsertGroup(res.group);
          render();
          if (target) showToast(`Removed ${target.name} from the group.`, 'info');
        } catch (err) {
          state.participantNotice = err.message;
          render();
        }
      });
    });

    const searchInput = document.getElementById('expense-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        const cursor = searchInput.selectionStart;
        state.searchQuery = searchInput.value;
        render();
        const nextSearch = document.getElementById('expense-search-input');
        if (nextSearch) {
          nextSearch.focus();
          if (cursor !== null) nextSearch.setSelectionRange(cursor, cursor);
        }
      });
    }

    const searchClearBtn = document.getElementById('search-clear-btn');
    if (searchClearBtn) {
      searchClearBtn.addEventListener('click', () => {
        state.searchQuery = '';
        render();
      });
    }

    const clearFilterBtn = document.getElementById('clear-filter-btn');
    if (clearFilterBtn) {
      clearFilterBtn.addEventListener('click', () => {
        state.searchQuery = '';
        render();
      });
    }

    rootEl.querySelectorAll('[data-edit-exp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const exp = group.expenses.find((item) => item.id === btn.dataset.editExp);
        if (exp) openExpenseModal(group, exp);
      });
    });

    rootEl.querySelectorAll('[data-del-exp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.confirmDeleteExpenseId = btn.dataset.delExp;
        render();
      });
    });

    rootEl.querySelectorAll('[data-cancel-del-exp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.confirmDeleteExpenseId = null;
        render();
      });
    });

    rootEl.querySelectorAll('[data-confirm-del-exp]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const eid = btn.dataset.confirmDelExp;
        const target = group.expenses.find((item) => item.id === eid);
        try {
          const res = await apiRequest(
            `/api/groups/${encodeURIComponent(group.id)}/expenses/${encodeURIComponent(eid)}`,
            { method: 'DELETE' }
          );
          state.confirmDeleteExpenseId = null;
          upsertGroup(res.group);
          render();
          if (target) showToast(`Deleted "${target.description}".`, 'info');
        } catch (err) {
          showToast(err.message, 'info');
        }
      });
    });

    rootEl.querySelectorAll('[data-mark-paid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const payment = group.summary.suggested_payments[Number(btn.dataset.markPaid)];
        if (!payment) return;
        try {
          const res = await apiRequest(
            `/api/groups/${encodeURIComponent(group.id)}/settlements`,
            {
              method: 'POST',
              body: JSON.stringify({
                from_id: payment.from_id,
                to_id: payment.to_id,
                amount: payment.amount,
                date: todayDateInput(),
              }),
            }
          );
          upsertGroup(res.group);
          render();
          showToast(
            `Recorded: ${payment.from_name} paid ${payment.to_name} ${payment.amount_formatted}.`
          );
        } catch (err) {
          showToast(err.message, 'info');
        }
      });
    });

    rootEl.querySelectorAll('[data-undo-settlement]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sid = btn.dataset.undoSettlement;
        try {
          const res = await apiRequest(
            `/api/groups/${encodeURIComponent(group.id)}/settlements/${encodeURIComponent(
              sid
            )}`,
            { method: 'DELETE' }
          );
          upsertGroup(res.group);
          render();
          showToast('Removed recorded payment and updated balances.', 'info');
        } catch (err) {
          showToast(err.message, 'info');
        }
      });
    });
  }

  function render() {
    const activeGroup = getActiveGroup();
    if (!activeGroup) {
      renderOnboarding();
      return;
    }
    renderWorkspace(activeGroup);
  }

  async function init() {
    try {
      const data = await apiRequest('/api/state', { method: 'GET' });
      state.groups = data.groups || [];
      state.currencies = data.currencies || [];

      let savedId = null;
      try {
        savedId = localStorage.getItem(ACTIVE_GROUP_KEY);
      } catch (_) {}

      if (savedId && state.groups.some((g) => g.id === savedId)) {
        state.activeGroupId = savedId;
      } else if (state.groups.length > 0) {
        state.activeGroupId = state.groups[0].id;
      }

      render();
    } catch (err) {
      rootEl.innerHTML = `
        <main class="onboarding-wrap">
          <div class="card" style="max-width:28rem;text-align:center;">
            <h1 style="margin:0 0 0.5rem;font-size:1.25rem;">Could not load SplitMate</h1>
            <p style="margin:0 0 1rem;color:var(--ink-700);">${escapeHtml(err.message)}</p>
            <button type="button" class="btn btn-primary" onclick="location.reload()">Try again</button>
          </div>
        </main>`;
    }
  }

  init();
})();
