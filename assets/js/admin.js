/* ==========================================================================
   Administrace VTZ SERVIS — jádro
   Data jsou uložena v tomto prohlížeči (localStorage). Záloha = export JSON.
   ========================================================================== */
(function (V) {
  'use strict';

  /* ------------------------------- konstanty ------------------------------ */

  V.DB_KEY = 'vtz.admin.v1';
  V.SESSION_KEY = 'vtz.admin.session';
  V.SNAPSHOT_KEY = 'vtz.admin.snapshot.v1';
  V.IDLE_MS = 20 * 60 * 1000;
  V.ITER = 210000;

  V.TYPES = [
    {
      id: 'tlak',
      label: 'Tlaková zařízení',
      short: 'Tlak',
      templates: [
        { id: 'kotel', label: 'Kotel', interval: 12, fields: ['Tlak [bar]', 'Výkon [kW]', 'Palivo'] },
        { id: 'nadoba', label: 'Tlaková nádoba', interval: 24, fields: ['Objem [l]', 'Tlak [bar]', 'Médium'] },
        { id: 'parovod', label: 'Parovod / horkovod', interval: 12, fields: ['Tlak [bar]', 'Teplota [°C]', 'Médium'] },
        { id: 'kompresor', label: 'Kompresor', interval: 12, fields: ['Tlak [bar]', 'Výkon [kW]'] },
        { id: 'chlazeni', label: 'Chladicí zařízení', interval: 12, fields: ['Chladivo', 'Objem [l]', 'Tlak [bar]'] }
      ]
    },
    {
      id: 'plyn',
      label: 'Plynová zařízení',
      short: 'Plyn',
      templates: [
        { id: 'plynovod', label: 'Domovní plynovod', interval: 12, fields: ['Médium', 'Tlak [kPa]'] },
        { id: 'plynokotel', label: 'Plynový kotel', interval: 12, fields: ['Výkon [kW]', 'Odvod spalin'] },
        { id: 'spotrebic', label: 'Plynový spotřebič', interval: 12, fields: ['Typ', 'Odvod spalin'] },
        { id: 'rs', label: 'Regulační stanice', interval: 12, fields: ['Vstupní tlak', 'Výstupní tlak'] },
        { id: 'zasobnik', label: 'Zásobník plynu', interval: 24, fields: ['Objem [m³]', 'Médium'] }
      ]
    },
    {
      id: 'elektro',
      label: 'Elektrická zařízení',
      short: 'Elektro',
      templates: [
        { id: 'rozvadec', label: 'Rozváděč', interval: 12, fields: ['Napětí', 'Proud [A]', 'Umístění'] },
        { id: 'rozvod', label: 'Elektrický rozvod', interval: 12, fields: ['Napětí', 'Jištění'] },
        { id: 'hromosvod', label: 'Hromosvod', interval: 24, fields: ['Třída ochrany', 'Odpor [Ω]'] },
        { id: 'stroj', label: 'Strojní zařízení', interval: 12, fields: ['Příkon [kW]', 'Napětí'] },
        { id: 'naradi', label: 'Přenosné nářadí', interval: 12, fields: ['Typ', 'Napětí'] }
      ]
    },
    {
      id: 'zdvih',
      label: 'Zdvihací zařízení',
      short: 'Zdvih',
      templates: [
        { id: 'vytah', label: 'Výtah', interval: 12, fields: ['Nosnost [kg]', 'Počet stanic', 'Servisní firma'] },
        { id: 'jerab', label: 'Jeřáb', interval: 12, fields: ['Nosnost [kg]', 'Rozpětí [m]'] },
        { id: 'plosina', label: 'Zdvihací plošina', interval: 12, fields: ['Nosnost [kg]', 'Výška [m]'] },
        { id: 'kladkostroj', label: 'Kladkostroj', interval: 12, fields: ['Nosnost [kg]', 'Druh pohonu'] },
        { id: 'vazaci', label: 'Vázací prostředek', interval: 6, fields: ['Nosnost [kg]', 'Druh'] }
      ]
    }
  ];

  V.INQUIRY_STATUS = {
    nova: 'Nová',
    resim: 'Řeším',
    nabidnuto: 'Nabídnuto',
    vyhrano: 'Vyhráno',
    prohrano: 'Prohráno'
  };

  V.INSPECTION_KINDS = {
    revize: 'Revize',
    zkouska: 'Zkouška',
    prohlidka: 'Odborná prohlídka',
    kontrola: 'Kontrola',
    skoleni: 'Školení obsluhy'
  };

  V.INSPECTION_RESULTS = {
    ok: 'Vyhovuje',
    vyhrady: 'S výhradami',
    nevyhovuje: 'Nevyhovuje'
  };

  V.INVOICE_STATUS = {
    draft: 'Koncept',
    issued: 'Vystaveno',
    paid: 'Uhrazeno',
    cancelled: 'Storno'
  };

  V.STATUS_CLASS = {
    nova: 'pill-accent',
    resim: 'pill-warn',
    nabidnuto: 'pill',
    vyhrano: 'pill-ok',
    prohrano: 'pill-muted',
    ok: 'pill-ok',
    vyhrady: 'pill-warn',
    nevyhovuje: 'pill-bad',
    draft: 'pill-muted',
    issued: 'pill-warn',
    paid: 'pill-ok',
    cancelled: 'pill-muted'
  };

  /* -------------------------------- pomocné ------------------------------- */

  const pad2 = (n) => String(n).padStart(2, '0');

  const H = (V.h = {});

  H.pad2 = pad2;

  H.todayISO = function () {
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  };

  H.parseISO = function (iso) {
    if (!iso) return null;
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  };

  H.addDays = function (iso, days) {
    const d = H.parseISO(iso);
    if (!d) return '';
    d.setDate(d.getDate() + Number(days || 0));
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  };

  H.addMonths = function (iso, months) {
    const d = H.parseISO(iso);
    if (!d) return '';
    const day = d.getDate();
    const target = new Date(d.getFullYear(), d.getMonth() + Number(months || 0), 1);
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(day, last));
    return target.getFullYear() + '-' + pad2(target.getMonth() + 1) + '-' + pad2(target.getDate());
  };

  H.diffDays = function (fromISO, toISO) {
    const a = H.parseISO(fromISO);
    const b = H.parseISO(toISO);
    if (!a || !b) return null;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  };

  H.fmtDate = function (iso) {
    const d = H.parseISO(iso);
    if (!d) return '—';
    return d.getDate() + '. ' + (d.getMonth() + 1) + '. ' + d.getFullYear();
  };

  H.fmtDateShort = function (iso) {
    const d = H.parseISO(iso);
    if (!d) return '—';
    return d.getDate() + '. ' + (d.getMonth() + 1) + '.';
  };

  H.num = function (value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
    const s = String(value == null ? '' : value).replace(/\s|\u00a0/g, '').replace(',', '.');
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
  };

  H.round2 = function (n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  };

  H.money = function (n, currency) {
    const v = Number(n) || 0;
    const text = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);
    return currency === false ? text : text + ' Kč';
  };

  H.esc = function (value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  H.uid = function (prefix) {
    return (prefix || 'x') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  };

  H.slug = function (text) {
    return String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
  };

  /* ------------------------------ datový model ---------------------------- */

  H.defaultSettings = function () {
    return {
      supplierName: 'Medový klid holding s.r.o.',
      supplierIco: '24506478',
      supplierDic: '',
      vatPayer: false,
      supplierStreet: 'Radimovická 1773/15',
      supplierCity: '149 00 Praha 4 – Chodov',
      supplierReg: 'C 442402, Městský soud v Praze',
      supplierPhone: '+420 774 726 995',
      supplierEmail: 'vztservis@seznam.cz',
      supplierWeb: 'https://vtz-servis.netlify.app',
      technician: 'Petr Peřina',
      account: '',
      iban: '',
      swift: '',
      invoicePrefix: 'VTZ',
      invoiceNext: 1,
      invoiceDueDays: 14,
      offerNext: 1,
      invoiceNote: 'Děkujeme za spolupráci.',
      paymentNote: 'Fakturu uhraďte prosím převodem na uvedený účet. Jako variabilní symbol použijte číslo faktury.'
    };
  };

  H.blankDB = function () {
    return {
      version: 1,
      auth: null,
      settings: H.defaultSettings(),
      clients: [],
      devices: [],
      inspections: [],
      invoices: [],
      inquiries: [],
      tasks: [],
      log: [],
      lastBackupAt: ''
    };
  };

  V.loadDB = function () {
    let raw = null;
    try { raw = localStorage.getItem(V.DB_KEY); } catch (e) { raw = null; }
    if (!raw) return H.blankDB();
    try {
      return V.loadDBFrom(JSON.parse(raw));
    } catch (e) {
      return H.blankDB();
    }
  };

  V.loadDBFrom = function (parsed) {
    if (!parsed || typeof parsed !== 'object') return H.blankDB();
    const db = H.blankDB();
    Object.keys(parsed).forEach(function (k) { db[k] = parsed[k]; });
    db.settings = Object.assign(H.defaultSettings(), parsed.settings || {});
    ['clients', 'devices', 'inspections', 'invoices', 'inquiries', 'tasks', 'log'].forEach(function (k) {
      if (!Array.isArray(db[k])) db[k] = [];
    });
    return db;
  };

  V.saveDB = function () {
    try {
      const raw = JSON.stringify(V.db);
      localStorage.setItem(V.DB_KEY, raw);
      // Denní bod obnovení: pojistka pro případ přepsání dat.
      // Selhání této vedlejší zálohy nesmí zablokovat uložení hlavních dat.
      try { V.autoSnapshot(raw); } catch (e) { /* ignore */ }
      return true;
    } catch (e) {
      V.toast('Data se nepodařilo uložit — prohlížeč nemá volné místo. Exportujte zálohu.', true);
      return false;
    }
  };

  // Uchová jednu automatickou kopii za den (nejde o náhradu exportu JSON).
  V.autoSnapshot = function (raw) {
    const existing = localStorage.getItem(V.SNAPSHOT_KEY);
    if (existing) {
      let at = '';
      try { at = String(JSON.parse(existing).at || ''); } catch (e) { at = ''; }
      if (at.slice(0, 10) === H.todayISO()) return;
    }
    const data = raw || JSON.stringify(V.db);
    localStorage.setItem(V.SNAPSHOT_KEY, JSON.stringify({
      at: new Date().toISOString(),
      data: JSON.parse(data)
    }));
  };

  V.snapshotInfo = function () {
    try {
      const parsed = JSON.parse(localStorage.getItem(V.SNAPSHOT_KEY) || 'null');
      return parsed && parsed.at ? { at: parsed.at, data: parsed.data } : null;
    } catch (e) { return null; }
  };

  V.log = function (text) {
    V.db.log.unshift({ at: new Date().toISOString(), text: String(text) });
    if (V.db.log.length > 250) V.db.log.length = 250;
  };

  V.clientById = function (id) {
    return V.db.clients.find(function (c) { return c.id === id; }) || null;
  };

  V.deviceById = function (id) {
    return V.db.devices.find(function (d) { return d.id === id; }) || null;
  };

  V.invoiceById = function (id) {
    return V.db.invoices.find(function (i) { return i.id === id; }) || null;
  };

  V.clientName = function (id) {
    const c = V.clientById(id);
    return c ? c.name : 'Bez klienta';
  };

  V.typeOf = function (typeId) {
    return V.TYPES.find(function (t) { return t.id === typeId; }) || null;
  };

  V.typeLabel = function (typeId) {
    const t = V.typeOf(typeId);
    return t ? t.short : '—';
  };

  V.templateOf = function (typeId, templateId) {
    const t = V.typeOf(typeId);
    if (!t) return null;
    return t.templates.find(function (x) { return x.id === templateId; }) || null;
  };

  V.deviceDue = function (device) {
    if (!device) return '';
    if (device.nextDue) return device.nextDue;
    if (device.lastInspection && device.interval) return H.addMonths(device.lastInspection, device.interval);
    return '';
  };

  V.deviceStatus = function (device) {
    const due = V.deviceDue(device);
    if (!due) return { key: 'none', label: 'Bez termínu', cls: 'pill-muted', days: null };
    const days = H.diffDays(H.todayISO(), due);
    if (days < 0) return { key: 'over', label: 'Po termínu', cls: 'pill-bad', days: days };
    if (days <= 30) return { key: 'soon', label: 'Do 30 dnů', cls: 'pill-warn', days: days };
    return { key: 'ok', label: 'V termínu', cls: 'pill-ok', days: days };
  };

  V.invoiceTotals = function (invoice) {
    const items = (invoice && invoice.items) || [];
    const payer = !!(invoice && invoice.vatPayer != null ? invoice.vatPayer : V.db.settings.vatPayer);
    const groups = {};
    let base = 0;
    let vat = 0;
    items.forEach(function (it) {
      const line = H.round2(H.num(it.qty) * H.num(it.price));
      const rate = payer ? H.num(it.vat) : 0;
      const lineVat = H.round2(line * rate / 100);
      if (!groups[rate]) groups[rate] = { base: 0, vat: 0 };
      groups[rate].base = H.round2(groups[rate].base + line);
      groups[rate].vat = H.round2(groups[rate].vat + lineVat);
      base = H.round2(base + line);
      vat = H.round2(vat + lineVat);
    });
    return { base: base, vat: vat, total: H.round2(base + vat), groups: groups, payer: payer };
  };

  V.nextInvoiceNumber = function () {
    const s = V.db.settings;
    const year = new Date().getFullYear();
    const n = Math.max(1, Number(s.invoiceNext) || 1);
    return (s.invoicePrefix ? s.invoicePrefix + '-' : '') + year + '-' + String(n).padStart(3, '0');
  };

  V.logActivity = function (text) {
    V.log(text);
    V.saveDB();
  };

  /* ------------------------------- UI jádro ------------------------------- */

  V.el = function (tag, attrs, kids) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        const value = attrs[key];
        if (value == null || value === false) return;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'html') node.innerHTML = value;
        else if (key === 'dataset') Object.keys(value).forEach(function (k) { node.dataset[k] = value[k]; });
        else if (key.slice(0, 2) === 'on' && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
        else node.setAttribute(key, value === true ? '' : String(value));
      });
    }
    if (kids != null) {
      [].concat(kids).forEach(function (kid) {
        if (kid == null || kid === false) return;
        node.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
      });
    }
    return node;
  };

  const ICONS = {
    grid: '<rect x="3.5" y="3.5" width="7" height="7"/><rect x="13.5" y="3.5" width="7" height="7"/><rect x="3.5" y="13.5" width="7" height="7"/><rect x="13.5" y="13.5" width="7" height="7"/>',
    inbox: '<path d="M3.5 13.5 6 4.5h12l2.5 9"/><path d="M3.5 13.5v6h17v-6"/><path d="M3.5 13.5h5l1 2h5l1-2h5"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><path d="M16 5.6a3.2 3.2 0 0 1 0 6"/><path d="M17.5 14.5A5.5 5.5 0 0 1 21 20"/>',
    gauge: '<path d="M4 17a8.5 8.5 0 1 1 16 0"/><path d="m12 17 4-5"/><circle cx="12" cy="17" r="1.3"/>',
    check: '<path d="m4 12.5 5 5L20 6.5"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="1.5"/><path d="M3.5 9.5h17M8 3.5v3M16 3.5v3"/><path d="M8 13h3M8 16.5h6"/>',
    doc: '<path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8Z"/><path d="M14 3.5V8h4.5"/><path d="M8.6 12.5h6.8M8.6 16h4.6"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M4.5 12H2M22 12h-2.5M6 6l1.8 1.8M16.2 16.2 18 18M18 6l-1.8 1.8M7.8 16.2 6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="1.5"/><path d="M8 10.5V7.8a4 4 0 0 1 8 0v2.7"/>',
    print: '<path d="M7 9V3h10v6"/><path d="M7 17H4V9h16v8h-3"/><path d="M7 13h10v8H7z"/>',
    download: '<path d="M12 3.5v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M4.5 20h15"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
    back: '<path d="M20 12H5"/><path d="m11 6-6 6 6 6"/>',
    edit: '<path d="M4 20h4L20 8l-4-4L4 16z"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>',
    copy: '<rect x="8" y="8" width="12" height="12"/><path d="M16 8V4H4v12h4"/>',
    euro: '<path d="M18 6.5A7 7 0 0 0 7 12a7 7 0 0 0 11 5.5"/><path d="M4 10.5h8M4 14h8"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.5 3 7.8 7 9.5 4-1.7 7-5 7-9.5V6Z"/><path d="m9 12 2 2 4-4"/>',
    task: '<rect x="4.5" y="3.5" width="15" height="17" rx="1.5"/><path d="M8 3.5v3M16 3.5v3M4.5 8.5h15"/><path d="m8.5 12.5 2 2 4.5-4.5"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="m3.5 6 8.5 6.5L20.5 6"/>',
    x: '<path d="m6 6 12 12M18 6 6 18"/>'
  };

  V.icon = function (name, cls) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.6');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    if (cls) svg.setAttribute('class', cls);
    svg.innerHTML = ICONS[name] || ICONS.doc;
    return svg;
  };

  V.toast = function (message, bad) {
    const node = document.getElementById('toast');
    if (!node) return;
    node.textContent = message;
    node.className = bad ? 'show bad' : 'show';
    clearTimeout(V._toastTimer);
    V._toastTimer = setTimeout(function () { node.className = ''; }, 3200);
  };

  V.field = function (label, control, opts) {
    const o = opts || {};
    const lab = V.el('span', { class: 'fld-label' }, [
      label,
      o.req ? V.el('span', { class: 'req', text: ' *' }) : null
    ]);
    return V.el('label', { class: 'fld' + (o.span2 ? ' span-2' : '') }, [
      lab,
      control,
      o.hint ? V.el('span', { class: 'hintline', text: o.hint }) : null
    ]);
  };

  V.input = function (name, value, opts) {
    const o = opts || {};
    return V.el('input', {
      class: 'inp',
      type: o.type || 'text',
      name: name,
      value: value == null ? '' : String(value),
      placeholder: o.ph || '',
      required: !!o.req,
      inputmode: o.mode || null,
      min: o.min != null ? o.min : null,
      max: o.max != null ? o.max : null,
      step: o.step != null ? o.step : null,
      autocomplete: o.autocomplete || 'off'
    });
  };

  V.select = function (name, options, value, opts) {
    const o = opts || {};
    const sel = V.el('select', { class: 'sel', name: name, required: !!o.req });
    options.forEach(function (opt) {
      const item = Array.isArray(opt) ? { value: opt[0], label: opt[1] } : opt;
      const node = V.el('option', { value: item.value }, item.label);
      if (String(item.value) === String(value == null ? '' : value)) node.selected = true;
      sel.appendChild(node);
    });
    return sel;
  };

  V.textarea = function (name, value, opts) {
    const o = opts || {};
    return V.el('textarea', {
      class: 'ta',
      name: name,
      placeholder: o.ph || '',
      required: !!o.req,
      rows: o.rows || null
    }, value == null ? '' : String(value));
  };

  V.card = function (title, body, actions, opts) {
    const o = opts || {};
    return V.el('section', { class: 'acard' }, [
      title ? V.el('div', { class: 'acard-head' }, [
        V.el('div', {}, [
          V.el('p', { class: 'mono-xs', text: title }),
          o.sub ? V.el('p', { class: 'hintline', text: o.sub }) : null
        ]),
        actions ? V.el('div', { class: 'abtn-row' }, actions) : null
      ]) : null,
      V.el('div', { class: 'acard-body' }, body)
    ]);
  };

  V.pill = function (text, cls) {
    return V.el('span', { class: 'pill ' + (cls || ''), text: text });
  };

  V.pageHead = function (title, sub, actions) {
    return V.el('div', { class: 'row-between', style: 'margin-bottom:20px' }, [
      V.el('div', {}, [
        V.el('h1', { class: 'a-title', text: title }),
        sub ? V.el('p', { class: 'a-sub', text: sub }) : null
      ]),
      actions ? V.el('div', { class: 'abtn-row' }, actions) : null
    ]);
  };

  V.empty = function (title, text, action) {
    return V.el('div', { class: 'empty' }, [
      V.el('p', {}, [V.el('strong', { text: title })]),
      text ? V.el('p', { style: 'margin-top:6px', text: text }) : null,
      action ? V.el('div', { class: 'abtn-row', style: 'justify-content:center;margin-top:14px' }, action) : null
    ]);
  };

  V.btn = function (label, act, data, opts) {
    const o = opts || {};
    const attrs = {
      type: 'button',
      class: 'abtn ' + (o.class || '') + (o.small ? ' abtn-sm' : ''),
      'data-act': act,
      title: o.title || null
    };
    if (data) Object.keys(data).forEach(function (k) { attrs['data-' + k] = data[k]; });
    const kids = [];
    if (o.icon) kids.push(V.icon(o.icon));
    if (label) kids.push(V.el('span', { text: label }));
    return V.el('button', attrs, kids);
  };

  V.rec = function (opts) {
    return V.el('div', { class: 'rec' }, [
      V.el('div', {}, [
        V.el('p', { class: 'rec-title', text: opts.title }),
        opts.sub ? V.el('p', { class: 'rec-sub', text: opts.sub }) : null
      ]),
      V.el('div', { class: 'rec-meta' }, opts.meta || []),
      V.el('div', { class: 'rec-act' }, opts.actions || [])
    ]);
  };

  /* --------------------------------- modal -------------------------------- */

  V.openModal = function (opts) {
    const dlg = document.getElementById('modal');
    if (!dlg) return;
    dlg.className = 'modal' + (opts.wide ? ' wide' : '');

    const form = V.el('form', { id: 'mform', novalidate: true });
    const err = V.el('p', { class: 'm-err', id: 'm-err' });

    form.appendChild(V.el('div', { class: 'm-head' }, [
      V.el('div', {}, [
        V.el('p', { class: 'm-title', text: opts.title }),
        opts.subtitle ? V.el('p', { class: 'hintline', text: opts.subtitle }) : null
      ]),
      V.el('button', {
        type: 'button',
        class: 'abtn abtn-ghost abtn-sm',
        'aria-label': 'Zavřít',
        onclick: function () { dlg.close(); }
      }, V.icon('x'))
    ]));

    form.appendChild(V.el('div', { class: 'm-body' }, opts.body));

    form.appendChild(V.el('div', { class: 'm-foot' }, [
      err,
      V.el('button', { type: 'button', class: 'abtn', onclick: function () { dlg.close(); } }, opts.cancel || 'Zrušit'),
      V.el('button', { type: 'submit', class: 'abtn abtn-accent' }, opts.submit || 'Uložit')
    ]));

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      err.textContent = '';
      Promise.resolve()
        .then(function () { return opts.onSave(form); })
        .then(function (keep) {
          if (keep === false) return;
          dlg.close();
          V.render();
        })
        .catch(function (e) {
          err.textContent = (e && e.message) ? e.message : 'Něco se nepovedlo. Zkuste to znovu.';
        });
    });

    dlg.replaceChildren(form);
    dlg.showModal();

    if (typeof opts.onReady === 'function') opts.onReady(form, dlg);

    const first = form.querySelector('input:not([type=hidden]):not([type=checkbox]), select, textarea');
    if (first) setTimeout(function () { first.focus(); }, 40);
  };

  V.confirmAction = function (title, text, label, fn) {
    V.openModal({
      title: title,
      submit: label || 'Potvrdit',
      cancel: 'Zpět',
      body: [V.el('p', { class: 'a-sub', style: 'margin:0', text: text })],
      onSave: function () { fn(); }
    });
  };

  /* ------------------------------- soubory -------------------------------- */

  V.download = function (filename, text, mime) {
    const blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = V.el('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  };

  V.csvCell = function (value) {
    let s = value == null ? '' : String(value);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    if (/[;"\n\r]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  };

  V.toCsv = function (headers, rows) {
    const lines = [headers.map(V.csvCell).join(';')];
    rows.forEach(function (row) { lines.push(row.map(V.csvCell).join(';')); });
    return '\ufeff' + lines.join('\r\n');
  };

  V.parseCsv = function (text) {
    const s = String(text || '').replace(/^\ufeff/, '');
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (quoted) {
        if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') quoted = false;
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ';' || ch === ',' || ch === '\t') { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch === '\r') { /* přeskočit */ }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  };

  /* ------------------------------- navigace ------------------------------- */

  V.NAV = [
    { key: 'prehled', label: 'Přehled', icon: 'grid' },
    { key: 'poptavky', label: 'Poptávky', icon: 'inbox', count: function () { return V.db.inquiries.filter(function (i) { return i.status === 'nova'; }).length; } },
    { key: 'klienti', label: 'Klienti', icon: 'users', count: function () { return V.db.clients.length; } },
    { key: 'zarizeni', label: 'Zařízení', icon: 'gauge', count: function () { return V.db.devices.length; } },
    { key: 'revize', label: 'Revize', icon: 'check', count: function () { return V.db.inspections.length; } },
    { key: 'kalendar', label: 'Kalendář', icon: 'calendar' },
    { key: 'pripomenuti', label: 'Připomenutí', icon: 'mail', count: function () { return V.db.devices.filter(function (d) { return V.deviceStatus(d).key === 'over'; }).length; } },
    { key: 'ukoly', label: 'Úkoly', icon: 'task', count: function () { return (V.db.tasks || []).filter(function (t) { return !t.done; }).length; } },
    { key: 'kontrola', label: 'Kontrola', icon: 'shield', count: function () { return V.kontrolaIssues ? V.kontrolaIssues().length : 0; } },
    { key: 'faktury', label: 'Faktury', icon: 'doc', count: function () { return V.db.invoices.length; } },
    { key: 'nastaveni', label: 'Nastavení', icon: 'gear' }
  ];

  V.route = function () {
    const hash = String(location.hash || '').replace(/^#\/?/, '');
    const parts = hash.split('/');
    return { key: parts[0] || 'prehled', id: parts[1] || '' };
  };

  V.go = function (hash) {
    if (location.hash === '#' + hash) V.render();
    else location.hash = hash;
  };

  /* -------------------------------- přihlášení ----------------------------- */

  function b64(buffer) {
    const bytes = new Uint8Array(buffer);
    let out = '';
    for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
    return btoa(out);
  }

  function unb64(text) {
    const raw = atob(text);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function derive(password, salt, iterations) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2',
      salt: salt,
      iterations: iterations,
      hash: 'SHA-256'
    }, key, 256);
    return new Uint8Array(bits);
  }

  async function makeAuth(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await derive(password, salt, V.ITER);
    return { salt: b64(salt), hash: b64(hash), iterations: V.ITER, createdAt: new Date().toISOString() };
  }

  async function checkAuth(password, auth) {
    const hash = await derive(password, unb64(auth.salt), Number(auth.iterations) || V.ITER);
    const stored = unb64(auth.hash);
    if (hash.length !== stored.length) return false;
    let diff = 0;
    for (let i = 0; i < hash.length; i++) diff |= hash[i] ^ stored[i];
    return diff === 0;
  }

  V.makeAuth = makeAuth;
  V.checkPassword = checkAuth;

  V.isUnlocked = function () {
    try { return !!V.db.auth && sessionStorage.getItem(V.SESSION_KEY) === '1'; } catch (e) { return false; }
  };

  V.lock = function () {
    try { sessionStorage.removeItem(V.SESSION_KEY); } catch (e) { /* ignore */ }
    clearTimeout(V._idle);
    V.render();
  };

  function unlock() {
    try { sessionStorage.setItem(V.SESSION_KEY, '1'); } catch (e) { /* ignore */ }
    V.resetIdle();
    V.render();
  }

  V.resetIdle = function () {
    clearTimeout(V._idle);
    if (V.isUnlocked()) V._idle = setTimeout(V.lock, V.IDLE_MS);
  };

  function renderLock() {
    const lock = document.getElementById('lock');
    const app = document.getElementById('app');
    if (!lock || !app) return;
    app.style.display = 'none';
    lock.style.display = 'grid';

    const first = !V.db.auth;
    const err = V.el('p', { class: 'm-err', style: 'margin:0 0 10px', id: 'lock-err' });

    const form = V.el('form', { novalidate: true });
    const pass = V.input('password', '', { type: 'password', req: true, ph: first ? 'Alespoň 10 znaků' : 'Vaše heslo', autocomplete: first ? 'new-password' : 'current-password' });
    const pass2 = first ? V.input('password2', '', { type: 'password', req: true, ph: 'Znovu stejné heslo', autocomplete: 'new-password' }) : null;

    form.appendChild(err);
    form.appendChild(V.field('Přístupové heslo', pass, { req: true }));
    if (pass2) form.appendChild(V.el('div', { style: 'margin-top:14px' }, V.field('Heslo znovu', pass2, { req: true })));

    const submit = V.el('button', {
      type: 'submit',
      class: 'abtn abtn-accent',
      style: 'width:100%;margin-top:18px;height:40px'
    }, first ? 'Nastavit heslo a otevřít' : 'Odemknout administraci');

    form.appendChild(submit);

    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      err.textContent = '';
      const pw = pass.value;
      if (!pw) { err.textContent = 'Zadejte heslo.'; return; }
      if (first) {
        if (pw.length < 10) { err.textContent = 'Heslo musí mít alespoň 10 znaků.'; return; }
        if (pw !== pass2.value) { err.textContent = 'Hesla se neshodují.'; return; }
        submit.disabled = true;
        try {
          V.db.auth = await makeAuth(pw);
          V.log('Vytvořeno přístupové heslo do administrace.');
          V.saveDB();
          unlock();
        } catch (e) {
          err.textContent = 'Heslo se nepodařilo uložit: ' + e.message;
          submit.disabled = false;
        }
        return;
      }
      submit.disabled = true;
      try {
        const ok = await checkAuth(pw, V.db.auth);
        if (!ok) {
          err.textContent = 'Heslo není správné.';
          submit.disabled = false;
          pass.select();
          return;
        }
        unlock();
      } catch (e) {
        err.textContent = 'Přihlášení selhalo: ' + e.message;
        submit.disabled = false;
      }
    });

    const card = V.el('div', { class: 'lock-card' }, [
      V.el('div', { class: 'lock-head' }, [
        V.el('div', { style: 'display:flex;align-items:center;gap:12px' }, [
          V.el('span', { class: 'logo-mark', 'aria-hidden': 'true' }, [V.el('span', { text: 'VTZ' })]),
          V.el('div', {}, [
            V.el('p', { style: 'font-family:var(--display,Georgia,serif);font-size:17px;font-weight:600;letter-spacing:-.01em', text: 'VTZ SERVIS' }),
            V.el('p', { class: 'mono-xs', style: 'margin-top:5px', text: 'administrace' })
          ])
        ]),
        V.el('p', {
          style: 'margin-top:18px;font-size:12.5px;line-height:1.6;color:var(--muted)',
          text: first
            ? 'První spuštění. Zvolte si heslo, kterým se bude administrace v tomto prohlížeči odemykat.'
            : 'Zadejte heslo pro přístup k zakázkám, zařízením a fakturám.'
        })
      ]),
      V.el('div', { class: 'lock-body' }, form),
      V.el('div', { class: 'lock-foot' }, [
        V.el('p', { text: 'Data jsou uložená jen v tomto prohlížeči. Heslo chrání přístup k nim, nikoli data na serveru.' }),
        V.el('p', { style: 'margin-top:6px' }, [
          V.el('a', { href: 'index.html', style: 'color:var(--ink);text-decoration:underline;text-underline-offset:2px', text: 'Zpět na web' })
        ])
      ])
    ]);

    if (!window.crypto || !window.crypto.subtle) {
      card.appendChild(V.el('div', { class: 'alert alert-bad', style: 'margin:0 20px 20px' }, 'Tento prohlížeč nepodporuje šifrování potřebné pro přihlášení. Otevřete administraci přes HTTPS.'));
    }

    lock.replaceChildren(card);
    setTimeout(function () { pass.focus(); }, 60);
  }

  /* --------------------------------- render -------------------------------- */

  V.render = function () {
    // Ochrana proti časovému oknu: jiné moduly (views/forms) se načítají
    // až po tomto souboru. Když přijde událost dřív, počkejte na další tick.
    if (!V.views) { setTimeout(V.render, 0); return; }

    const lock = document.getElementById('lock');
    const app = document.getElementById('app');
    if (!lock || !app) return;

    if (!V.isUnlocked()) {
      renderLock();
      return;
    }

    lock.style.display = 'none';
    app.style.display = '';

    const route = V.route();
    const navKey = route.key === 'klient' ? 'klienti' : route.key;

    const nav = document.getElementById('nav');
    if (nav) {
      nav.replaceChildren(V.el('ul', {}, V.NAV.map(function (item) {
        const count = item.count ? item.count() : null;
        return V.el('li', {}, [
          V.el('a', {
            href: '#/' + item.key,
            class: item.key === navKey ? 'active' : '',
            'aria-current': item.key === navKey ? 'page' : null
          }, [
            V.el('span', { style: 'display:flex;align-items:center;gap:8px' }, [V.icon(item.icon), V.el('span', { text: item.label })]),
            count ? V.el('span', { class: 'count', text: String(count) }) : null
          ])
        ]);
      })));
    }

    const view = document.getElementById('view');
    if (!view) return;

    let node;
    try {
      const fn = V.views[route.key] || V.views.prehled;
      node = fn(route.id);
    } catch (e) {
      node = V.el('div', { class: 'alert alert-bad' }, 'Chyba při vykreslení: ' + e.message);
      console.error(e);
    }
    view.replaceChildren.apply(view, [].concat(node));

    const titles = {
      prehled: 'Přehled', poptavky: 'Poptávky', klienti: 'Klienti', klient: 'Klient',
      zarizeni: 'Zařízení', revize: 'Revize', kalendar: 'Kalendář', pripomenuti: 'Připomenutí', ukoly: 'Úkoly', kontrola: 'Kontrola', faktury: 'Faktury', nastaveni: 'Nastavení'
    };
    document.title = (titles[route.key] || 'Administrace') + ' | VTZ SERVIS';
  };

  /* -------------------------------- akce ----------------------------------- */

  V.actions = {};

  document.addEventListener('click', function (ev) {
    const target = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!target) return;
    const fn = V.actions[target.dataset.act];
    if (!fn) return;
    ev.preventDefault();
    fn(target.dataset, target, ev);
  });

  window.addEventListener('hashchange', V.render);

  window.addEventListener('storage', function (ev) {
    if (ev.key !== V.DB_KEY) return;
    V.db = V.loadDB();
    V.render();
  });

  ['pointerdown', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, V.resetIdle, { passive: true });
  });

  /* --------------------------------- start --------------------------------- */

  V.db = V.loadDB();
  setTimeout(V.render, 0);

})(window.VTZ = window.VTZ || {});
