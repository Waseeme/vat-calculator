const $ = (id) => document.getElementById(id);
const el = {
  rate: $('rate'), net: $('net'), gross: $('gross'),
  pct: $('pct'),
  addNet: $('addNet'), add: $('add'), final: $('final'),
  sVat: $('sVat'), sNetAfter: $('sNetAfter'), sVatAfter: $('sVatAfter'),
  msg: $('msg'),
};
const moneyFields = ['net', 'gross', 'addNet', 'add', 'final'];
const pctFields = ['pct'];

// Model: original price (before VAT) + a percentage markup. Everything else is derived.
const state = {
  net: null,        // original price before VAT
  gross: null,      // original price incl. VAT
  d: null,          // markup as a fraction (null = none entered); always >= 0
  anchor: 'net',    // which price the user typed last, kept fixed when the VAT rate changes
};

// ---------- helpers ----------
function parse(value) {
  const cleaned = String(value).replace(/[,₪%\s]/g, '');
  if (cleaned === '') return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}
const money = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (n) => String(Math.round(n * 100) / 100);
const shekel = (n) => (n === null ? '—' : money(n) + ' ₪');

function rate() {
  const r = parse(el.rate.value);
  return r === null || Number.isNaN(r) || r < 0 ? 0 : r / 100;
}

function setPriceFromNet(net) {
  state.net = net;
  state.gross = net === null ? null : net * (1 + rate());
}
function setPriceFromGross(gross) {
  state.gross = gross;
  state.net = gross === null ? null : gross / (1 + rate());
}

function showError(text) { el.msg.className = 'msg'; el.msg.textContent = text; }
function showOk(text) { el.msg.className = 'msg ok'; el.msg.textContent = text; }
function clearMsg() { el.msg.textContent = ''; }

function markInvalid(input, bad) { input.classList.toggle('invalid', bad); }

// ---------- render: write derived values into every field except the one being typed in ----------
function render(skip) {
  const { net, gross, d } = state;
  const hasPrice = gross !== null;
  const add = hasPrice && d !== null ? gross * d : null; // markup in ₪, incl. VAT
  const final = hasPrice ? gross + (add ?? 0) : null;

  const values = {
    net: net === null ? '' : money(net),
    gross: gross === null ? '' : money(gross),
    pct: d === null ? '' : pct(d * 100),
    addNet: hasPrice && d !== null ? money(net * d) : '',
    add: add === null ? '' : money(add),
    final: final === null ? '' : money(final),
  };
  for (const [key, v] of Object.entries(values)) {
    if (key !== skip) { el[key].value = v; markInvalid(el[key], false); }
  }

  const netAfter = hasPrice ? net * (1 + (d ?? 0)) : null;
  el.sVat.textContent = hasPrice ? shekel(gross - net) : '—';
  el.sNetAfter.textContent = shekel(netAfter);
  el.sVatAfter.textContent = hasPrice ? shekel(final - netAfter) : '—';

  document.querySelectorAll('.chip').forEach((c) => {
    c.classList.toggle('active', d !== null && Math.abs(Number(c.dataset.pct) - d * 100) < 1e-9);
  });
}

// ---------- input handlers ----------
const handlers = {
  net(v) {
    state.anchor = 'net';
    setPriceFromNet(v);
  },
  gross(v) {
    state.anchor = 'gross';
    setPriceFromGross(v);
  },
  pct(v) { return setPct(v); },

  // Markup in shekels before VAT. If a price exists → derive %; otherwise, if % exists → derive the price.
  addNet(v) {
    if (v === null) { state.d = null; return; }
    if (state.net > 0) {
      state.d = v / state.net;
    } else if (state.d > 0) {
      state.anchor = 'net';
      setPriceFromNet(v / state.d);
    } else {
      return 'הזינו קודם מחיר או אחוז תוספת';
    }
  },

  // Markup in shekels (incl. VAT). If a price exists → derive %; otherwise, if % exists → derive the price.
  add(v) {
    if (v === null) { state.d = null; return; }
    if (state.gross > 0) {
      state.d = v / state.gross;
    } else if (state.d > 0) {
      state.anchor = 'gross';
      setPriceFromGross(v / state.d);
    } else {
      return 'הזינו קודם מחיר או אחוז תוספת';
    }
  },

  // Amount after markup. If a price exists → derive %; otherwise derive the original price from the %.
  final(v) {
    if (v === null) { state.d = null; return; }
    if (state.gross > 0) {
      if (v < state.gross) return 'הסכום לאחר תוספת נמוך מהמחיר המקורי';
      state.d = v / state.gross - 1;
    } else {
      state.anchor = 'gross';
      setPriceFromGross(v / (1 + (state.d ?? 0)));
    }
  },
};

function setPct(v) {
  state.d = v === null ? null : v / 100;
}

for (const key of Object.keys(handlers)) {
  el[key].addEventListener('input', () => {
    const v = parse(el[key].value);
    if (Number.isNaN(v) || (v !== null && v < 0)) {
      markInvalid(el[key], true);
      showError('נא להזין מספר חיובי');
      return;
    }
    const error = handlers[key](v);
    if (error) { markInvalid(el[key], true); showError(error); return; }
    markInvalid(el[key], false);
    clearMsg();
    render(key);
  });
}

el.rate.addEventListener('input', () => {
  if (state.anchor === 'gross') setPriceFromGross(state.gross);
  else setPriceFromNet(state.net);
  try { localStorage.setItem('vatRate', el.rate.value); } catch {}
  render('rate');
});

// ---------- UX niceties ----------
// Remove thousands separators and select all on focus, so a new number can be typed right away.
[...moneyFields, ...pctFields, 'rate'].forEach((key) => {
  const input = el[key];
  input.addEventListener('focus', () => {
    input.value = input.value.replace(/,/g, '');
    requestAnimationFrame(() => input.select());
  });
  // Re-format the field when leaving it.
  input.addEventListener('blur', () => { if (!input.classList.contains('invalid')) render(null); });
  // Enter jumps to the next field.
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const inputs = [...document.querySelectorAll('main input')];
    inputs[(inputs.indexOf(input) + 1) % inputs.length].focus();
  });
});

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const p = Number(chip.dataset.pct);
    state.d = p === 0 ? null : p / 100;
    clearMsg();
    render(null);
  });
});

$('copy').addEventListener('click', async () => {
  const v = el.final.value.replace(/,/g, '');
  if (!v) return;
  try {
    await navigator.clipboard.writeText(v);
    showOk('הסכום הועתק: ' + v + ' ₪');
  } catch {
    el.final.select();
    showError('לא ניתן להעתיק אוטומטית – העתיקו ידנית (Ctrl+C)');
  }
});

$('clear').addEventListener('click', () => {
  state.net = state.gross = state.d = null;
  state.anchor = 'net';
  clearMsg();
  render(null);
  el.net.focus();
});

// ---------- install as an app (PWA) ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// Browsers only open their real install dialog after the user taps something, so we pop up
// our own banner automatically and its "התקן" button opens the browser's dialog.
const banner = $('installBanner');
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const DISMISS_KEY = 'installDismissedAt';
const DISMISS_DAYS = 7;
let installPrompt = null;

function recentlyDismissed() {
  try {
    const t = Number(localStorage.getItem(DISMISS_KEY));
    return t && Date.now() - t < DISMISS_DAYS * 864e5;
  } catch { return false; }
}
function showBanner() {
  if (isStandalone || recentlyDismissed()) return;
  banner.hidden = false;
  document.body.classList.add('has-banner');
}
function hideBanner() {
  banner.hidden = true;
  document.body.classList.remove('has-banner');
}

// Android / desktop Chrome, Edge, Samsung Internet: the browser says the app is installable.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); // use our banner instead of the browser's small, easy-to-miss bar
  installPrompt = e;
  showBanner();
});
$('ibInstall').addEventListener('click', async () => {
  if (!installPrompt) return;
  installPrompt.prompt();
  const { outcome } = await installPrompt.userChoice;
  installPrompt = null;
  hideBanner();
  if (outcome === 'dismissed') { try { localStorage.setItem(DISMISS_KEY, Date.now()); } catch {} }
});
$('ibClose').addEventListener('click', () => {
  hideBanner();
  try { localStorage.setItem(DISMISS_KEY, Date.now()); } catch {}
});
window.addEventListener('appinstalled', hideBanner);

// iPhone / iPad: Safari has no install dialog at all, so the banner explains the two taps instead.
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (isIOS && !isStandalone) {
  $('ibBody').innerHTML = 'לחצו על <b>שיתוף</b> <span aria-hidden="true">⬆️</span> ואז <b>"הוסף למסך הבית"</b>';
  $('ibInstall').hidden = true;
  setTimeout(showBanner, 1500);
}

// Restore the last VAT rate the user set.
try {
  const saved = localStorage.getItem('vatRate');
  if (saved !== null && saved !== '') el.rate.value = saved;
} catch {}
try { localStorage.removeItem('priceMode'); } catch {} // left over from the old discount/markup switch
render(null);
