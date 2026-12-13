/* Optional, production-only analytics. Never load Google Analytics before opt-in. */
(function () {
  'use strict';
  const id = 'G-NHQC90HBT6';
  const key = 'slt_analytics_preference_v1';
  const production = location.protocol === 'https:' && location.hostname === 'www.srilankatravelers.com';
  let enabled = false;
  let preference = null;
  try { preference = localStorage.getItem(key); } catch (_) {}
  window['ga-disable-' + id] = true;
  window.gtag = function () {
    if (enabled) {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(arguments);
    }
  };
  function start() {
    if (enabled || !production) return;
    enabled = true;
    window['ga-disable-' + id] = false;
    window.gtag('js', new Date());
    window.gtag('config', id, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: location.origin + location.pathname
    });
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(tag);
  }
  function save(value) {
    preference = value;
    try { localStorage.setItem(key, value); } catch (_) {}
    if (value === 'allow') start();
    else if (enabled) {
      window['ga-disable-' + id] = true;
      enabled = false;
      // Stop future collection and remove existing first-party GA cookies where accessible.
      for (const cookie of document.cookie.split(';')) {
        const name = cookie.trim().split('=')[0];
        if (/^_ga(?:_|$)/.test(name)) {
          document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
          document.cookie = name + '=; Max-Age=0; Path=/; Domain=srilankatravelers.com; Secure; SameSite=Lax';
        }
      }
    }
  }
  if (preference === 'allow') start();
  function render() {
    const footer = document.querySelector('.footer-base nav') || document.querySelector('footer') || document.body;
    const settings = document.createElement('button');
    settings.type = 'button';
    settings.textContent = 'Analytics preferences';
    settings.style.cssText = 'font:inherit;color:inherit;background:transparent;border:0;text-decoration:underline;cursor:pointer;padding:.25rem;';
    footer.append(settings);
    const panel = document.createElement('section');
    panel.setAttribute('aria-label', 'Optional analytics');
    panel.style.cssText = 'position:fixed;left:1rem;right:1rem;bottom:1rem;max-width:32rem;margin:auto;z-index:9999;background:#fff;color:#142b29;border:1px solid #cbd5d1;border-radius:12px;padding:1rem;box-shadow:0 4px 24px #0003;font:14px/1.5 system-ui;';
    const title = document.createElement('strong');
    title.textContent = 'Optional website analytics';
    const message = document.createElement('p');
    message.textContent = 'Help us understand which travel guides are useful. You can allow or decline Google Analytics and change your choice at any time.';
    const link = document.createElement('a');
    link.href = '/privacy.html';
    link.textContent = 'Privacy policy';
    message.append(' ', link);
    panel.append(title, message);
    for (const [value, label] of [['allow', 'Allow analytics'], ['decline', 'Decline analytics']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.style.cssText = 'font:inherit;color:#142b29;background:#fff;border:1px solid #52645f;border-radius:6px;padding:.5rem .7rem;margin-right:.5rem;cursor:pointer;';
      button.addEventListener('click', () => { save(value); panel.hidden = true; settings.focus(); });
      panel.append(button);
    }
    panel.hidden = preference === 'allow' || preference === 'decline';
    settings.addEventListener('click', () => { panel.hidden = !panel.hidden; if (!panel.hidden) panel.querySelector('button').focus(); });
    document.body.append(panel);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render, { once: true });
  else render();
})();
