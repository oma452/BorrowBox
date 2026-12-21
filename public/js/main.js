// Entry point: boot and event wiring.
import { api, refreshCsrf } from './api.js';
import { loadItems, openItemDetails } from './catalog.js';
import { STATUS_LABELS } from './config.js';
import { showView, updateAccount } from './dashboard.js';
import { openAddItemModal, openAuthModal, openBorrowModal, updateDateBounds } from './forms.js';
import { state } from './state.js';
import { closeModal, showFormError, showToast } from './ui.js';

async function boot() {
  try {
    await refreshCsrf();
    const data = await api('/api/auth/me');
    state.user = data.user;
    updateAccount();
    await loadItems();
  } catch (error) {
    showToast(error.message, 'error');
  }
}

document.addEventListener('click', async (event) => {
  const nav = event.target.closest('[data-view]');
  if (nav) {
    event.preventDefault();
    await showView(nav.dataset.view);
    return;
  }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  const type = action.dataset.action;
  if (type === 'open-auth') openAuthModal(action.dataset.authMode || 'login');
  if (type === 'close-modal') closeModal();
  if (type === 'auth-mode') openAuthModal(action.dataset.mode);
  if (type === 'borrow') {
    const itemId = Number(action.dataset.itemId);
    const item = state.items.find((candidate) => candidate.id === itemId)
      || (state.modalItem?.id === itemId ? state.modalItem : null);
    if (item) openBorrowModal(item);
  }
  if (type === 'item-details') await openItemDetails(Number(action.dataset.itemId));
  if (type === 'staff-tab') {
    state.staffTab = action.dataset.tab;
    await showView('staff');
  }
  if (type === 'add-item') openAddItemModal();
  if (type === 'logout') {
    try {
      await api('/api/auth/logout', { method: 'POST' });
      state.user = null;
      state.csrfToken = null;
      updateAccount();
      showToast('You have signed out.', 'success');
      await showView('browse');
    } catch (error) {
      showToast(error.message, 'error');
    }
  }
  if (type === 'set-status') {
    action.disabled = true;
    try {
      await api(`/api/requests/${action.dataset.requestId}`, {
        method: 'PATCH',
        body: { status: action.dataset.status }
      });
      showToast(`Request ${STATUS_LABELS[action.dataset.status].toLowerCase()}.`, 'success');
      await showView('staff');
    } catch (error) {
      action.disabled = false;
      showToast(error.message, 'error');
    }
  }
  if (type === 'toggle-item') {
    action.disabled = true;
    try {
      await api(`/api/items/${action.dataset.itemId}`, {
        method: 'PATCH',
        body: { active: action.dataset.active === 'true' }
      });
      showToast('Inventory updated.', 'success');
      await showView('staff');
    } catch (error) {
      action.disabled = false;
      showToast(error.message, 'error');
    }
  }
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'search-input') {
    window.clearTimeout(state.searchTimer);
    state.searchTimer = window.setTimeout(loadItems, 180);
  }
});

document.addEventListener('change', (event) => {
  if (event.target.name === 'category' || event.target.id === 'available-only') loadItems();
  if (event.target.id === 'pickup-date') updateDateBounds();
  if (event.target.id === 'status-filter') {
    state.staffStatus = event.target.value;
    showView('staff');
  }
});

document.addEventListener('click', (event) => {
  if (event.target.id === 'clear-filters') {
    const search = document.querySelector('#search-input');
    const available = document.querySelector('#available-only');
    if (search) search.value = '';
    if (available) available.checked = false;
    document.querySelectorAll('input[name="category"]').forEach((input) => { input.checked = false; });
    state.filters = { search: '', category: '', availableOnly: false };
    loadItems();
  }
  if (event.target.id === 'modal-backdrop') closeModal();
});

document.addEventListener('submit', async (event) => {
  const form = event.target;
  if (form.id === 'auth-form') {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const mode = state.authMode;
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const response = await api(`/api/auth/${mode}`, { method: 'POST', body: values });
      const pendingItem = state.pendingBorrowItem;
      state.pendingBorrowItem = null;
      state.user = response.user;
      closeModal();
      updateAccount();
      showToast(mode === 'register' ? 'Your student account is ready.' : 'Welcome back.', 'success');
      if (pendingItem && state.user.role === 'student') {
        openBorrowModal(pendingItem);
      }
      if (state.view !== 'browse' && state.user.role === 'staff') await showView('staff');
    } catch (error) {
      showFormError(error.message);
      submit.disabled = false;
    }
  }
  if (form.id === 'borrow-form') {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const response = await api('/api/requests', {
        method: 'POST',
        body: { itemId: state.modalItem.id, ...values }
      });
      closeModal();
      showToast(`Request #${response.request.id} for ${response.request.itemName} is pending staff review.`, 'success');
      if (state.view === 'requests') await showView('requests');
    } catch (error) {
      showFormError(error.message);
      submit.disabled = false;
    }
  }
  if (form.id === 'item-form') {
    event.preventDefault();
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await api('/api/items', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      closeModal();
      showToast('Item added to the collection.', 'success');
      await showView('staff');
    } catch (error) {
      showFormError(error.message);
      submit.disabled = false;
    }
  }
});

document.addEventListener('keydown', (event) => {
  const backdrop = document.querySelector('#modal-backdrop');
  if (backdrop.hidden) return;
  if (event.key === 'Escape') closeModal();
  if (event.key === 'Tab') {
    const focusable = [...backdrop.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )].filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
});

boot();
