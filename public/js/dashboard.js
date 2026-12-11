// Account area, request lists and the staff console.
import { api } from './api.js';
import { loadItems } from './catalog.js';
import { ITEM_ART, REQUEST_FILTERS, STATUS_LABELS } from './config.js';
import { openAuthModal } from './forms.js';
import { state } from './state.js';
import { showToast } from './ui.js';
import { emptyState, escapeHtml, formatDate } from './utils.js';

const main = document.querySelector('#main-content');

const homeMarkup = main.innerHTML;

export function updateAccount() {
  const account = document.querySelector('#account-area');
  const requestsLink = document.querySelector('#my-requests-link');
  const staffLink = document.querySelector('#staff-link');
  requestsLink.hidden = !state.user || state.user.role !== 'student';
  staffLink.hidden = !state.user || state.user.role !== 'staff';
  if (!state.user) {
    account.innerHTML = `
      <button class="button button-outline button-small" data-action="open-auth">Sign in</button>
      <button class="button button-primary button-small" data-action="open-auth" data-auth-mode="register">Create account</button>`;
  } else {
    const initial = escapeHtml(state.user.name.trim().charAt(0).toUpperCase());
    account.innerHTML = `
      <div class="user-chip"><span class="user-avatar">${initial}</span>
        <span class="user-detail">${escapeHtml(state.user.name)}<small>${escapeHtml(state.user.role)}</small></span>
      </div>
      <button class="button button-outline button-small" data-action="logout">Sign out</button>`;
  }
}

export function renderRequests(requests, staff = false) {
  if (!requests.length) {
    return emptyState(staff ? 'Nothing to review yet' : 'No requests yet', staff
      ? 'New student requests will appear here.'
      : 'Your borrowing requests and their latest updates will appear here.', '↗');
  }
  return `<div class="request-list">${requests.map((request) => {
    const [emoji] = ITEM_ART[request.category] || ['✦'];
    const dates = `${formatDate(request.pickupDate)} – ${formatDate(request.returnDate)}`;
    const transitionButtons = staff ? staffActions(request) : '';
    return `
      <article class="request-card">
        <div class="request-primary"><span class="request-icon" aria-hidden="true">${emoji}</span><div>
          <strong>${escapeHtml(request.itemName)} <span class="request-id">#${request.id}</span></strong>
          <small>${staff ? `Requested by ${escapeHtml(request.studentName)}` : escapeHtml(request.location)}</small>
          ${staff ? `<small class="student-meta">${escapeHtml(request.studentEmail)}</small>` : ''}
          ${staff && request.contact ? `<small class="student-meta">Contact: ${escapeHtml(request.contact)}</small>` : ''}
        </div></div>
        <div class="request-dates"><strong>${dates}</strong><small>Pickup – return</small></div>
        <div><span class="status-pill status-${request.status}">${STATUS_LABELS[request.status] || escapeHtml(request.status)}</span>
          ${request.staffNote ? `<div class="student-meta" title="${escapeHtml(request.staffNote)}">Staff note: ${escapeHtml(request.staffNote)}</div>` : ''}
        </div>
        <div class="request-action">${transitionButtons}</div>
      </article>`;
  }).join('')}</div>`;
}

export function renderStatusFilter() {
  return `<div class="status-filter"><label for="status-filter">Show</label>
    <select id="status-filter">${REQUEST_FILTERS.map(([value, label]) => `
      <option value="${value}" ${value === state.staffStatus ? 'selected' : ''}>${label}</option>`).join('')}
    </select></div>`;
}

export function staffActions(request) {
  if (request.status === 'pending') {
    return `<button class="button button-primary" data-action="set-status" data-status="approved" data-request-id="${request.id}">Approve</button>
      <button class="button button-danger" data-action="set-status" data-status="rejected" data-request-id="${request.id}">Decline</button>`;
  }
  if (request.status === 'approved') {
    return `<button class="button button-outline" data-action="set-status" data-status="picked_up" data-request-id="${request.id}">Mark picked up</button>`;
  }
  if (request.status === 'picked_up') {
    return `<button class="button button-outline" data-action="set-status" data-status="returned" data-request-id="${request.id}">Mark returned</button>`;
  }
  return '';
}

export function renderStaffItems(items) {
  if (!items.length) return emptyState('No inventory yet', 'Add the first item to your campus collection.', '＋');
  return `<div class="inventory-list">${items.map((item) => `
    <article class="inventory-row ${item.active ? '' : 'inactive-item'}">
      <div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.category)} · ${escapeHtml(item.condition)}</small></div>
      <div><small>${escapeHtml(item.description)}</small></div>
      <div><small>⌖ &nbsp;${escapeHtml(item.location)}</small></div>
      <button class="button button-outline button-small" data-action="toggle-item" data-item-id="${item.id}" data-active="${!item.active}">
        ${item.active ? 'Deactivate' : 'Reactivate'}
      </button>
    </article>`).join('')}</div>`;
}

export async function showView(view) {
  if (view === 'requests' && state.user?.role !== 'student') {
    openAuthModal('login');
    return;
  }
  if (view === 'staff' && state.user?.role !== 'staff') {
    showToast('Staff access is required.', 'error');
    return;
  }
  state.view = view;
  document.querySelectorAll('.nav-link').forEach((link) => link.classList.toggle('is-active', link.dataset.view === view));
  if (view === 'browse') {
    main.innerHTML = homeMarkup;
    await loadItems();
    return;
  }
  main.innerHTML = `
    <section class="page-section">
      <div class="page-heading"><div><div class="eyebrow muted-eyebrow">${view === 'staff' ? 'BORROWBOX STAFF' : 'YOUR BORROWBOX'}</div>
        <h1>${view === 'staff' ? 'Staff console' : 'My requests'}</h1>
        <p>${view === 'staff' ? 'Keep the campus collection moving.' : 'Track your requests from review to return.'}</p>
      </div>${view === 'staff' && state.staffTab === 'inventory' ? '<button class="button button-primary" data-action="add-item">＋ Add an item</button>' : ''}</div>
      ${view === 'staff' ? `<div class="dashboard-tabs"><button class="dashboard-tab ${state.staffTab === 'requests' ? 'is-active' : ''}" data-action="staff-tab" data-tab="requests">Borrowing requests</button>
        <button class="dashboard-tab ${state.staffTab === 'inventory' ? 'is-active' : ''}" data-action="staff-tab" data-tab="inventory">Inventory</button></div>` : ''}
      <div id="dashboard-content"><div class="empty-state"><span class="empty-illustration">…</span><p>Loading your BorrowBox activity…</p></div></div>
    </section>`;
  try {
    if (view === 'requests') {
      const { requests } = await api('/api/requests');
      renderDashboardContent(renderRequests(requests));
    } else if (state.staffTab === 'requests') {
      const query = state.staffStatus ? `?status=${encodeURIComponent(state.staffStatus)}` : '';
      const { requests } = await api(`/api/requests${query}`);
      renderDashboardContent(renderStatusFilter() + renderRequests(requests, true));
    } else {
      const { items } = await api('/api/staff/items');
      renderDashboardContent(renderStaffItems(items));
    }
  } catch (error) {
    renderDashboardContent(emptyState('Could not load this page', escapeHtml(error.message), '↻'));
  }
}

export function renderDashboardContent(markup) {
  const target = document.querySelector('#dashboard-content');
  if (target) target.innerHTML = markup;
}
