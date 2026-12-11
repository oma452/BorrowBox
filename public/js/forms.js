// Sign-in, borrow request and inventory forms.
import { ITEM_CONDITIONS } from './config.js';
import { state } from './state.js';
import { showModal, showToast } from './ui.js';
import { escapeHtml, itemEmoji, toLocalDate } from './utils.js';

export function openAuthModal(mode = 'login') {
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

export function openBorrowModal(item) {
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
  showModal(`
    <div class="modal-mark">↗</div><h2 id="modal-title">Request an item</h2>
    <p class="modal-intro">Choose when you need it. Campus staff will review your request.</p>
    <div class="modal-item-summary"><span class="request-icon">${itemEmoji(item.category)}</span><div>
      <strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.location)} · up to 3 days</small>
    </div></div>
    <form class="form-stack" id="borrow-form">
      <div class="form-field"><label for="pickup-date">Pickup date</label><input id="pickup-date" name="pickupDate" type="date" min="${today}" value="${tomorrow}" required></div>
      <div class="form-field"><label for="return-date">Return date</label><input id="return-date" name="returnDate" type="date" min="${tomorrow}" value="${tomorrow}" required><small class="form-help">Return it the same day or up to 3 days after pickup.</small></div>
      <div class="form-field"><label for="contact">Phone or email for staff to reach you</label><input id="contact" name="contact" autocomplete="tel" required maxlength="100" value="${escapeHtml(state.user.email)}"></div>
      <div class="form-error" id="form-error" role="alert"></div>
      <button class="button button-primary" type="submit">Send borrowing request</button>
    </form>`);
  document.querySelector('#pickup-date').addEventListener('change', updateDateBounds);
  updateDateBounds();
  document.querySelector('#pickup-date').focus();
}

export function updateDateBounds() {
  const pickup = document.querySelector('#pickup-date');
  const returned = document.querySelector('#return-date');
  if (!pickup || !returned) return;
  if (!pickup.value) return;
  const date = new Date(`${pickup.value}T12:00:00`);
  const min = pickup.value;
  const max = toLocalDate(new Date(date.getTime() + 3 * 86400000));
  returned.min = min;
  returned.max = max;
  if (!returned.value || returned.value < min) returned.value = min;
  if (returned.value > max) returned.value = max;
}

export function openAddItemModal() {
  showModal(`
    <div class="modal-mark">＋</div><h2 id="modal-title">Add to inventory</h2>
    <p class="modal-intro">Add a useful item for students to discover and request.</p>
    <form class="form-stack" id="item-form">
      <div class="form-field"><label for="item-name">Item name</label><input id="item-name" name="name" required maxlength="80"></div>
      <div class="form-field"><label for="item-category">Category</label><input id="item-category" name="category" list="category-suggestions" required maxlength="60"><datalist id="category-suggestions"><option>Electronics</option><option>Study tools</option><option>Presentation</option><option>Lab equipment</option></datalist></div>
      <div class="form-field"><label for="item-description">Description</label><textarea id="item-description" name="description" required maxlength="500"></textarea></div>
      <div class="form-field"><label for="item-location">Pick-up location</label><input id="item-location" name="location" required maxlength="100"></div>
      <div class="form-field"><label for="item-condition">Condition</label><select id="item-condition" name="condition">${ITEM_CONDITIONS.map((value) => `<option ${value === 'Good' ? 'selected' : ''}>${value}</option>`).join('')}</select></div>
      <div class="form-error" id="form-error" role="alert"></div>
      <button class="button button-primary" type="submit">Add item to collection</button>
    </form>`);
  document.querySelector('#item-name').focus();
}
