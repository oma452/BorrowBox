// Modal, toast and form-error helpers.
import { state } from './state.js';

let lastFocused = null;

export function showModal(markup) {
  lastFocused = document.activeElement;
  document.querySelector('#modal-content').innerHTML = markup;
  document.querySelector('#modal-backdrop').hidden = false;
  document.body.style.overflow = 'hidden';
  document.querySelector('#modal .modal-close')?.focus();
}

export function closeModal() {
  document.querySelector('#modal-backdrop').hidden = true;
  document.body.style.overflow = '';
  lastFocused?.focus?.();
  lastFocused = null;
  state.modalItem = null;
  state.pendingBorrowItem = null;
}

export function showToast(message, type = '') {
  const region = document.querySelector('#toast-region');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  region.append(toast);
  window.setTimeout(() => toast.remove(), 3800);
}

export function showFormError(error) {
  const target = document.querySelector('#form-error');
  if (!target) return;
  target.textContent = error;
  target.classList.add('is-visible');
}
