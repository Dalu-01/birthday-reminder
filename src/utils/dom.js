// src/utils/dom.js
// Secure DOM manipulation utilities to prevent XSS.

/**
 * Escape HTML special characters to prevent injection.
 * Use this whenever user content is inserted into HTML strings.
 */
export function escapeHtml(str) {
  if (str == null) return "";
  const map = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#039;"
  };
  return String(str).replace(/[&<>"']/g, char => map[char]);
}

/**
 * Safely set text content, escaping automatically.
 */
export function setTextContent(el, text) {
  if (!el) return;
  el.textContent = text == null ? "" : String(text);
}

/**
 * Create a DOM element with attributes and children.
 * Supports data attributes, aria labels, and safe child insertion.
 */
export function createElement(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null) continue;
    if (key === "style" && typeof value === "object") {
      Object.assign(el.style, value);
    } else if (key.startsWith("data") || key === "aria-label" || key === "title") {
      el.setAttribute(key, String(value));
    } else {
      el[key] = value;
    }
  }
  for (const child of children) {
    if (typeof child === "string") {
      el.appendChild(document.createTextNode(child));
    } else if (child && child.nodeType) {
      el.appendChild(child);
    }
  }
  return el;
}
