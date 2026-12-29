// Resolve the palette before first paint, including when storage is blocked.
(() => {
  const key = 'tonelens.appearance';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  let preference = 'system';
  function apply(value) {
    preference = ['day', 'night'].includes(value) ? value : 'system';
    const dark = preference === 'system' ? system.matches : preference === 'night';
    root.dataset.theme = dark ? 'night' : 'day';
    const radio = document.querySelector('#appearance input[value="' + preference + '"]');
    if (radio) radio.checked = true;
  }
  try {
    preference = localStorage.getItem(key);
  } catch {}
  apply(preference);
  system.addEventListener('change', () => apply(preference));
  window.addEventListener('storage', (e) => {
    if (e.key === key || e.key === null) apply(e.newValue);
  });
  document.addEventListener('DOMContentLoaded', () => {
    apply(preference);
    document.getElementById('appearance').addEventListener('change', (e) => {
      apply(e.target.value);
      try {
        localStorage.setItem(key, preference);
      } catch {}
    });
  });
})();
