const STATUS_LABELS = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
  picked_up: 'Picked up',
  returned: 'Returned'
};
const ITEM_ART = {
  Electronics: ['🔌', 'theme-blue'],
  'Study tools': ['📐', 'theme-lilac'],
  Presentation: ['📽️', 'theme-amber'],
  'Lab equipment': ['🧰', 'theme-green']
};
const main = document.querySelector('#main-content');
const homeMarkup = main.innerHTML;
const state = {
  user: null,
  csrfToken: null,
  items: [],
  categories: [],
  view: 'browse',
  staffTab: 'requests',
  modalItem: null,
  pendingBorrowItem: null
};

async function api(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { ...(options.headers || {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!state.csrfToken) await refreshCsrf();
    headers['X-CSRF-Token'] = state.csrfToken;
  }
  const response = await fetch(url, {
    ...options,
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    credentials: 'same-origin'
  });
  const data = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    if (response.status === 403 && data?.error?.code === 'CSRF_INVALID') {
      state.csrfToken = null;
    }
    throw new Error(data?.error?.message || 'Something went wrong. Please try again.');
  }
  if (data?.csrfToken) state.csrfToken = data.csrfToken;
  return data;
}

async function refreshCsrf() {
  const response = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
  const data = await response.json();
  state.csrfToken = data.token;
}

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

async function loadItems() {
  const q = document.querySelector('#search-input')?.value || '';
  const category = document.querySelector('input[name="category"]:checked')?.value || '';
  const available = document.querySelector('#available-only')?.checked;
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (category) params.set('category', category);
  if (available) params.set('availability', 'available');
  try {
    const data = await api(`/api/items?${params}`);
    state.items = data.items;
    state.categories = data.categories;
    renderCatalog();
  } catch (error) {
    const grid = document.querySelector('#item-grid');
    if (grid) grid.innerHTML = emptyState('Could not load items', escapeHtml(error.message), '↻');
  }
}

function renderCatalog() {
  const grid = document.querySelector('#item-grid');
  if (!grid) return;
  const selectedCategory = document.querySelector('input[name="category"]:checked')?.value || '';
  const categories = document.querySelector('#category-options');
  if (categories) {
    categories.innerHTML = state.categories.map((category) => `
      <label class="category-option">
        <input type="radio" name="category" value="${escapeHtml(category)}" ${category === selectedCategory ? 'checked' : ''}>
        <span class="check-custom"></span><span>${escapeHtml(category)}</span>
      </label>`).join('');
  }
  const count = document.querySelector('#catalog-count');
  if (count) count.textContent = `${state.items.length} ${state.items.length === 1 ? 'item' : 'items'} to explore`;
  if (!state.items.length) {
    grid.innerHTML = emptyState('No items found', 'Try another search or clear some filters.', '⌕');
    return;
  }
  grid.innerHTML = state.items.map((item, index) => {
    const [emoji, theme] = ITEM_ART[item.category] || ['✦', 'theme-blue'];
    const isAvailable = item.available;
    return `
      <article class="item-card">
        <div class="item-visual ${theme}">
          <span class="availability-pill ${isAvailable ? '' : 'unavailable'}">${isAvailable ? '● Available' : '● On loan'}</span>
          <span class="item-emoji" aria-hidden="true">${emoji}</span>
        </div>
        <div class="item-card-content">
          <span class="item-category">${escapeHtml(item.category)}</span>
          <h3>${escapeHtml(item.name)}</h3>
          <div class="item-location">⌖ &nbsp;${escapeHtml(item.location)}</div>
          <div class="item-card-bottom"><span class="item-duration">Up to 3 days</span>
            <button class="button ${isAvailable ? 'button-primary' : 'button-outline'}" data-action="borrow" data-item-id="${item.id}">
              ${isAvailable ? 'Request item' : 'Request for later'}
            </button>
          </div>
        </div>
      </article>`;
  }).join('');
}

function updateAccount() {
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

function renderRequests(requests, staff = false) {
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
          <strong>${escapeHtml(request.itemName)}</strong>
          <small>${staff ? `Requested by ${escapeHtml(request.studentName)}` : escapeHtml(request.location)}</small>
          ${staff ? `<small class="student-meta">${escapeHtml(request.studentEmail)}</small>` : ''}
        </div></div>
        <div class="request-dates"><strong>${dates}</strong><small>Pickup – return</small></div>
        <div><span class="status-pill status-${request.status}">${STATUS_LABELS[request.status] || escapeHtml(request.status)}</span>
          ${request.staffNote ? `<div class="student-meta" title="${escapeHtml(request.staffNote)}">Staff note: ${escapeHtml(request.staffNote)}</div>` : ''}
        </div>
        <div class="request-action">${transitionButtons}</div>
      </article>`;
  }).join('')}</div>`;
}

function staffActions(request) {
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

function renderStaffItems(items) {
  if (!items.length) return emptyState('No inventory yet', 'Add the first item to your campus collection.', '＋');
  return `<div class="inventory-list">${items.map((item) => `
    <article class="inventory-row ${item.active ? '' : 'inactive-item'}">
      <div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.category)}</small></div>
      <div><small>${escapeHtml(item.description)}</small></div>
      <div><small>⌖ &nbsp;${escapeHtml(item.location)}</small></div>
      <button class="button button-outline button-small" data-action="toggle-item" data-item-id="${item.id}" data-active="${!item.active}">
        ${item.active ? 'Deactivate' : 'Reactivate'}
      </button>
    </article>`).join('')}</div>`;
}

async function showView(view) {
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
      const { requests } = await api('/api/requests');
      renderDashboardContent(renderRequests(requests, true));
    } else {
      const { items } = await api('/api/staff/items');
      renderDashboardContent(renderStaffItems(items));
    }
  } catch (error) {
    renderDashboardContent(emptyState('Could not load this page', escapeHtml(error.message), '↻'));
  }
}

function renderDashboardContent(markup) {
  const target = document.querySelector('#dashboard-content');
  if (target) target.innerHTML = markup;
}

function openAuthModal(mode = 'login') {
  state.authMode = mode;
  showModal(`
    <div class="modal-mark">✦</div><h2 id="modal-title">${mode === 'register' ? 'Join BorrowBox' : 'Welcome back'}</h2>
    <p class="modal-intro">${mode === 'register' ? 'Create your student account to request the gear you need.' : 'Sign in to manage your BorrowBox activity.'}</p>
    <div class="modal-switch"><button type="button" class="${mode === 'login' ? 'is-active' : ''}" data-action="auth-mode" data-mode="login">Sign in</button>
      <button type="button" class="${mode === 'register' ? 'is-active' : ''}" data-action="auth-mode" data-mode="register">Create account</button></div>
    <form class="form-stack" id="auth-form">
      ${mode === 'register' ? `<div class="form-field"><label for="auth-name">Your name</label><input id="auth-name" name="name" autocomplete="name" required minlength="2" maxlength="80"></div>` : ''}
      <div class="form-field"><label for="auth-email">Email address</label><input id="auth-email" name="email" type="email" autocomplete="email" required maxlength="254"></div>
      <div class="form-field"><label for="auth-password">Password</label><input id="auth-password" name="password" type="password" autocomplete="${mode === 'register' ? 'new-password' : 'current-password'}" required minlength="${mode === 'register' ? '10' : '1'}" maxlength="72">
        ${mode === 'register' ? '<small class="form-help">Use at least 10 characters.</small>' : ''}</div>
      <div class="form-error" id="form-error" role="alert"></div>
      <button class="button button-primary" type="submit">${mode === 'register' ? 'Create student account' : 'Sign in'}</button>
    </form>`);
  document.querySelector('#auth-email')?.focus();
}

function openBorrowModal(item) {
  if (!state.user) {
    state.pendingBorrowItem = item;
    openAuthModal('login');
    return;
  }
  if (state.user.role !== 'student') {
    showToast('Student accounts can submit borrowing requests.', 'error');
    return;
  }
  state.modalItem = item;
  const today = toLocalDate(new Date());
  const tomorrow = toLocalDate(new Date(Date.now() + 86400000));
  const dayAfterTomorrow = toLocalDate(new Date(Date.now() + 2 * 86400000));
  showModal(`
    <div class="modal-mark">↗</div><h2 id="modal-title">Request an item</h2>
    <p class="modal-intro">Choose when you need it. Campus staff will review your request.</p>
    <div class="modal-item-summary"><span class="request-icon">${itemEmoji(item.category)}</span><div>
      <strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.location)} · up to 3 days</small>
    </div></div>
    <form class="form-stack" id="borrow-form">
      <div class="form-field"><label for="pickup-date">Pickup date</label><input id="pickup-date" name="pickupDate" type="date" min="${today}" value="${tomorrow}" required></div>
      <div class="form-field"><label for="return-date">Return date</label><input id="return-date" name="returnDate" type="date" min="${dayAfterTomorrow}" value="${dayAfterTomorrow}" required><small class="form-help">Return it 1 to 3 days after pickup.</small></div>
      <div class="form-error" id="form-error" role="alert"></div>
      <button class="button button-primary" type="submit">Send borrowing request</button>
    </form>`);
  document.querySelector('#pickup-date').addEventListener('change', updateDateBounds);
  updateDateBounds();
  document.querySelector('#pickup-date').focus();
}

function updateDateBounds() {
  const pickup = document.querySelector('#pickup-date');
  const returned = document.querySelector('#return-date');
  if (!pickup || !returned) return;
  if (!pickup.value) return;
  const date = new Date(`${pickup.value}T12:00:00`);
  const min = toLocalDate(new Date(date.getTime() + 86400000));
  const max = toLocalDate(new Date(date.getTime() + 3 * 86400000));
  returned.min = min;
  returned.max = max;
  if (!returned.value || returned.value < min) returned.value = min;
  if (returned.value > max) returned.value = max;
}

function openAddItemModal() {
  showModal(`
    <div class="modal-mark">＋</div><h2 id="modal-title">Add to inventory</h2>
    <p class="modal-intro">Add a useful item for students to discover and request.</p>
    <form class="form-stack" id="item-form">
      <div class="form-field"><label for="item-name">Item name</label><input id="item-name" name="name" required maxlength="80"></div>
      <div class="form-field"><label for="item-category">Category</label><input id="item-category" name="category" list="category-suggestions" required maxlength="60"><datalist id="category-suggestions"><option>Electronics</option><option>Study tools</option><option>Presentation</option><option>Lab equipment</option></datalist></div>
      <div class="form-field"><label for="item-description">Description</label><textarea id="item-description" name="description" required maxlength="500"></textarea></div>
      <div class="form-field"><label for="item-location">Pick-up location</label><input id="item-location" name="location" required maxlength="100"></div>
      <div class="form-error" id="form-error" role="alert"></div>
      <button class="button button-primary" type="submit">Add item to collection</button>
    </form>`);
  document.querySelector('#item-name').focus();
}

function showModal(markup) {
  document.querySelector('#modal-content').innerHTML = markup;
  document.querySelector('#modal-backdrop').hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  document.querySelector('#modal-backdrop').hidden = true;
  document.body.style.overflow = '';
  state.modalItem = null;
  state.pendingBorrowItem = null;
}

function showToast(message, type = '') {
  const region = document.querySelector('#toast-region');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  region.append(toast);
  window.setTimeout(() => toast.remove(), 3800);
}

function showFormError(error) {
  const target = document.querySelector('#form-error');
  if (!target) return;
  target.textContent = error;
  target.classList.add('is-visible');
}

function emptyState(title, message, icon) {
  return `<div class="empty-state"><span class="empty-illustration">${icon}</span><h3>${title}</h3><p>${message}</p></div>`;
}

function itemEmoji(category) {
  return (ITEM_ART[category] || ['✦'])[0];
}

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function toLocalDate(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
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
    const item = state.items.find((candidate) => candidate.id === Number(action.dataset.itemId));
    if (item) openBorrowModal(item);
  }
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
      await api(`/api/requests/${action.dataset.requestId}/status`, {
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
});

document.addEventListener('click', (event) => {
  if (event.target.id === 'clear-filters') {
    const search = document.querySelector('#search-input');
    const available = document.querySelector('#available-only');
    if (search) search.value = '';
    if (available) available.checked = false;
    document.querySelectorAll('input[name="category"]').forEach((input) => { input.checked = false; });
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
      showToast(`${response.request.itemName} request submitted as pending.`, 'success');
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
  if (event.key === 'Escape' && !document.querySelector('#modal-backdrop').hidden) closeModal();
});

boot();
