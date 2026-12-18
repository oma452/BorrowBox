// J1: catalogue search, filters and item details.
import { api } from './api.js';
import { ITEM_ART } from './config.js';
import { state } from './state.js';
import { showModal, showToast } from './ui.js';
import { emptyState, escapeHtml, formatDate, itemEmoji } from './utils.js';

export async function loadItems() {
  // Sync the search box and filter selections into state, then query from state.
  state.filters.search = document.querySelector('#search-input')?.value || '';
  state.filters.category = document.querySelector('input[name="category"]:checked')?.value || '';
  state.filters.availableOnly = Boolean(document.querySelector('#available-only')?.checked);
  const params = new URLSearchParams();
  if (state.filters.search.trim()) params.set('q', state.filters.search.trim());
  if (state.filters.category) params.set('category', state.filters.category);
  if (state.filters.availableOnly) params.set('available', 'true');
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

export function renderCatalog() {
  const grid = document.querySelector('#item-grid');
  if (!grid) return;
  const selectedCategory = state.filters.category;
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
          <span class="availability-pill ${isAvailable ? '' : 'unavailable'}">${isAvailable ? '● Available' : '● Borrowed'}</span>
          <span class="item-emoji" aria-hidden="true">${emoji}</span>
        </div>
        <div class="item-card-content">
          <span class="item-category">${escapeHtml(item.category)}</span>
          <h3>${escapeHtml(item.name)}</h3>
          <div class="item-location">⌖ &nbsp;${escapeHtml(item.location)}</div>
          <div class="item-condition">Condition: ${escapeHtml(item.condition)}</div>
          <div class="item-card-bottom"><button class="text-button" data-action="item-details" data-item-id="${item.id}">View details</button>
            <button class="button ${isAvailable ? 'button-primary' : 'button-outline'}" data-action="borrow" data-item-id="${item.id}">
              ${isAvailable ? 'Request item' : 'Request for later'}
            </button>
          </div>
        </div>
      </article>`;
  }).join('');
}

export async function openItemDetails(itemId) {
  try {
    const { item, bookings } = await api(`/api/items/${itemId}`);
    state.modalItem = item;
    const bookingList = bookings.length
      ? `<ul class="booking-list">${bookings.map((booking) => `
          <li>${formatDate(booking.pickupDate)} – ${formatDate(booking.returnDate)}
            <small>${booking.status === 'picked_up' ? 'Borrowed' : 'Booked'}</small></li>`).join('')}</ul>`
      : '<p class="form-help">No upcoming bookings.</p>';
    showModal(`
      <div class="modal-mark">${itemEmoji(item.category)}</div><h2 id="modal-title">${escapeHtml(item.name)}</h2>
      <p class="modal-intro">${escapeHtml(item.description)}</p>
      <dl class="item-facts">
        <div><dt>Category</dt><dd>${escapeHtml(item.category)}</dd></div>
        <div><dt>Condition</dt><dd>${escapeHtml(item.condition)}</dd></div>
        <div><dt>Pick-up location</dt><dd>${escapeHtml(item.location)}</dd></div>
        <div><dt>Status</dt><dd>${item.available ? 'Available' : 'Borrowed'}</dd></div>
      </dl>
      <h3>Upcoming booked dates</h3>
      ${bookingList}
      <button class="button button-primary" data-action="borrow" data-item-id="${item.id}">${item.available ? 'Request item' : 'Request for later'}</button>`);
  } catch (error) {
    showToast(error.message, 'error');
  }
}
