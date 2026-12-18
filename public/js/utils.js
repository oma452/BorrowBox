// Small formatting and escaping helpers.
import { ITEM_ART } from './config.js';

export function emptyState(title, message, icon) {
  return `<div class="empty-state"><span class="empty-illustration">${icon}</span><h3>${title}</h3><p>${message}</p></div>`;
}

export function itemEmoji(category) {
  return (ITEM_ART[category] || ['✦'])[0];
}

export function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function toLocalDate(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}
