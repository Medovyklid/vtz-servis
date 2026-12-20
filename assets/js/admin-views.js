/* ==========================================================================
   Administrace VTZ SERVIS — přehledy a seznamy (část 1)
   ========================================================================== */
(function (V) {
  'use strict';

  const H = V.h;
  const el = V.el;

  V.views = V.views || {};
  const views = V.views;
  V.rows = {};
  V.filters = {
    poptavky: { q: '', status: '' },
    klienti: { q: '' },
    zarizeni: { q: '', type: '', client: '', status: '' },
    revize: { q: '' },
    faktury: { q: '', status: '' },
    ukoly: { q: '', show: 'open' },
    pripomenuti: { days: 30, onlyLate: false }
  };

  H.fold = function (value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  };

  function matches(query, values) {
    if (!query) return true;
    const q = H.fold(query);
    return values.some(function (v) { return H.fold(v).indexOf(q) >= 0; });
  }

  function smallBtn(label, act, data, opts) {
    const payload = (data && typeof data === 'object') ? data : (data != null ? { id: data } : null);
    return V.btn(label, act, payload, Object.assign({ small: true }, opts || {}));
  }

  function tile(label, value, note, bad) {
    return el('div', { class: 'tile' }, [
      el('p', { class: 'tile-label', text: label }),
      el('p', { class: 'tile-value' + (bad ? ' is-bad' : ''), text: String(value) }),
      note ? el('p', { class: 'tile-note', text: note }) : null
    ]);
  }

  /* --------------------------------- řádky --------------------------------- */

  V.rows.inquiry = function (i) {
    const meta = [
      V.pill(V.INQUIRY_STATUS[i.status] || i.status, V.STATUS_CLASS[i.status]),
      el('span', { text: H.fmtDate(i.received) })
    ];
    if (i.objectType) meta.push(el('span', { class: 'mono-xs', text: V.typeLabel(i.objectType) }));

    const actions = [smallBtn('Upravit', 'edit-inquiry', i.id, { icon: 'edit' })];
    actions.push(smallBtn(i.offerNumber ? 'Nabídka ' + i.offerNumber : 'Nabídka', 'new-offer', i.id,
      { icon: 'doc', title: 'Vytvořit a vytisknout nabídku z této poptávky', class: i.offerNumber ? 'abtn-accent' : '' }));
    if (!i.convertedClientId) {
      actions.push(smallBtn('Na klienta', 'convert-inquiry', i.id, { class: 'abtn-dark', title: 'Založit klienta z této poptávky' }));
    } else {
      actions.push(smallBtn('Klient', 'open-client', i.convertedClientId, { title: 'Otevřít karty klienta' }));
    }
    actions.push(smallBtn('Smazat', 'del-inquiry', i.id, { class: 'abtn-danger', title: 'Smazat poptávku' }));

    return V.rec({
      title: (i.company ? i.company + ' — ' : '') + i.name,
      sub: (i.message || 'Bez zprávy').slice(0, 150) + ((i.message || '').length > 150 ? '…' : ''),
      meta: meta,
      actions: actions
    });
  };

  V.rows.client = function (c, opts) {
    const o = opts || {};
    const devices = V.db.devices.filter(function (d) { return d.clientId === c.id; });
    const invoices = V.db.invoices.filter(function (i) { return i.clientId === c.id; });
    const meta = [];
    if (c.ico) meta.push(el('span', { class: 'mono-xs', text: 'IČO ' + c.ico }));
    meta.push(el('span', { class: 'mono-xs', text: devices.length + ' zařízení' }));
    meta.push(el('span', { class: 'mono-xs', text: invoices.length + ' faktur' }));

    const actions = [smallBtn('Otevřít', 'open-client', c.id, { class: 'abtn-dark' })];
    if (!o.compact) {
      actions.push(smallBtn('Upravit', 'edit-client', c.id, { icon: 'edit' }));
      actions.push(smallBtn('Smazat', 'del-client', c.id, { class: 'abtn-danger' }));
    }

    return V.rec({
      title: c.name,
      sub: [c.contact, c.phone, c.email, c.city].filter(Boolean).join(' · '),
      meta: meta,
      actions: actions
    });
  };

  V.rows.device = function (d, opts) {
    const o = opts || {};
    const due = V.deviceDue(d);
    const status = V.deviceStatus(d);
    const meta = [
      V.pill(V.typeLabel(d.type), 'pill-muted'),
      V.pill(status.label, status.cls)
    ];
    if (due) meta.push(el('span', { text: H.fmtDate(due) }));

    const actions = [
      smallBtn('Otevřít', 'open-device', d.id, { class: 'abtn-dark', icon: 'doc', title: 'Otevřít kartu zařízení' }),
      smallBtn('Revize', 'new-inspection', { device: d.id }, { title: 'Zapsat novou revizi', icon: 'check' }),
      smallBtn('Štítek', 'preview-label', d.id, { title: 'Tisknutelný štítek s QR kódem zařízení', icon: 'print' })
    ];
    if (!o.compact) {
      actions.push(smallBtn('Upravit', 'edit-device', d.id, { icon: 'edit' }));
      actions.push(smallBtn('Smazat', 'del-device', d.id, { class: 'abtn-danger' }));
    }

    return V.rec({
      title: d.name,
      sub: [V.clientName(d.clientId), d.serial ? 'č. ' + d.serial : '', d.location].filter(Boolean).join(' · '),
      meta: meta,
      actions: actions
    });
  };

  V.rows.inspection = function (i, opts) {
    const o = opts || {};
    const device = V.deviceById(i.deviceId);
    const meta = [
      V.pill(V.INSPECTION_KINDS[i.kind] || i.kind, 'pill'),
      V.pill(V.INSPECTION_RESULTS[i.result] || i.result, V.STATUS_CLASS[i.result])
    ];
    if (i.reportNo) meta.push(el('span', { class: 'mono-xs', text: i.reportNo }));
    if (i.technician) meta.push(el('span', { class: 'mono-xs', text: i.technician }));

    const actions = [
      smallBtn('Protokol', 'preview-inspection', i.id, { icon: 'doc', title: 'Tisknutelný záznam o činnosti' }),
      smallBtn('Faktura', 'invoice-from-inspection', i.id, { icon: 'euro', title: 'Vystavit fakturu za tuto činnost' })
    ];
    if (!o.compact) {
      actions.push(smallBtn('Upravit', 'edit-inspection', i.id, { icon: 'edit' }));
      actions.push(smallBtn('Smazat', 'del-inspection', i.id, { class: 'abtn-danger' }));
    }

    return V.rec({
      title: device ? device.name : 'Neznámé zařízení',
      sub: [device ? V.clientName(device.clientId) : '', i.note].filter(Boolean).join(' · '),
      meta: [el('span', { text: H.fmtDate(i.date) })].concat(meta),
      actions: actions
    });
  };

  V.rows.invoice = function (i, opts) {
    const o = opts || {};
    const t = V.invoiceTotals(i);
    const meta = [
      V.pill(V.INVOICE_STATUS[i.status] || i.status, V.STATUS_CLASS[i.status]),
      el('span', { class: 'mono-xs', text: 'splatnost ' + H.fmtDateShort(i.dueDate) }),
      el('strong', { style: 'font-size:12.5px', text: H.money(t.total) })
    ];

    const actions = [
      smallBtn('Náhled', 'preview-invoice', i.id, { icon: 'doc' }),
      smallBtn('Upravit', 'edit-invoice', i.id, { icon: 'edit' })
    ];
    if (!o.compact && i.status !== 'paid') {
      actions.push(smallBtn('Uhrazeno', 'paid-invoice', i.id, { title: 'Označit fakturu jako uhrazenou' }));
    }
    if (!o.compact) {
      actions.push(smallBtn('Kopie', 'copy-invoice', i.id, { title: 'Vytvořit koncept podle této faktury' }));
      actions.push(smallBtn('Smazat', 'del-invoice', i.id, { class: 'abtn-danger' }));
    }

    return V.rec({
      title: i.number + ' · ' + V.clientName(i.clientId),
      sub: 'vystaveno ' + H.fmtDate(i.issueDate) + ' · VS ' + (i.vs || '—') + ' · ' + (i.items || []).length + ' položek',
      meta: meta,
      actions: actions
    });
  };

  V.rows.task = function (t, opts) {
    const o = opts || {};
    const overdue = !t.done && t.due && H.diffDays(H.todayISO(), t.due) < 0;
    const meta = [];
    if (t.due) meta.push(el('span', { class: overdue ? 'task-due is-late' : 'task-due', text: H.fmtDateShort(t.due) }));
    meta.push(V.pill(V.TASK_PRIORITY[t.priority] || t.priority || 'Normální',
      t.priority === 'high' ? 'pill-bad' : (t.priority === 'low' ? 'pill-muted' : 'pill')));
    if (t.clientId) meta.push(el('span', { class: 'mono-xs', text: V.clientName(t.clientId) }));
    const device = t.deviceId ? V.deviceById(t.deviceId) : null;
    if (device) meta.push(el('span', { class: 'mono-xs', text: device.name }));

    const toggle = smallBtn(t.done ? 'Obnovit' : 'Hotovo', 'toggle-task', t.id,
      { class: t.done ? 'abtn-ghost' : 'abtn-accent' });
    const actions = [];
    if (!t.done) actions.push(toggle);
    if (!o.compact) {
      actions.push(smallBtn('Upravit', 'edit-task', t.id, { icon: 'edit' }));
      actions.push(smallBtn('Smazat', 'del-task', t.id, { class: 'abtn-danger' }));
    } else {
      actions.push(toggle);
    }
    const row = V.rec({
      title: t.title,
      sub: t.note || '',
      meta: [V.pill(t.done ? 'Hotovo' : 'Otevřeno', t.done ? 'pill-ok' : 'pill-warn')].concat(meta),
      actions: actions
    });
    if (t.done) row.classList.add('is-done');
    return row;
  };

  /* -------------------------------- ÚKOLY --------------------------------- */

  views.ukoly = function () {
    const f = V.filters.ukoly;
    const list = el('div');
    const count = el('span', { class: 'mono-xs' });

    function draw() {
      let rows = (V.db.tasks || []).filter(function (t) {
        if (f.show === 'open' && t.done) return false;
        if (f.show === 'done' && !t.done) return false;
        const device = t.deviceId ? V.deviceById(t.deviceId) : null;
        return matches(f.q, [t.title, t.note, V.clientName(t.clientId), device ? device.name : '']);
      }).sort(function (a, b) {
        if (a.done !== b.done) return a.done ? 1 : -1;
        return String(a.due || '9999').localeCompare(String(b.due || '9999'));
      });
      count.textContent = rows.length + ' / ' + (V.db.tasks || []).length;
      list.replaceChildren.apply(list, rows.length ? rows.map(function (t) { return V.rows.task(t); }) : [
        V.empty('Žádné úkoly', f.q || f.show !== 'open'
          ? 'Zkuste změnit filtr nebo hledání.'
          : 'Přidejte první úkol — termín lze nechat prázdný.')
      ]);
    }

    const q = V.input('q', f.q, { ph: 'Hledat úkol, poznámku, klienta nebo zařízení…' });
    q.addEventListener('input', function () { f.q = q.value; draw(); });

    const show = V.select('show', [['open', 'Otevřené'], ['done', 'Hotové'], ['all', 'Vše']], f.show);
    show.addEventListener('change', function () { f.show = show.value; draw(); });

    draw();

    return [
      V.pageHead('Úkoly', 'Připomenutí práce, která čekuje na provedení. S termínem se úkol zobrazí i v kalendáři.', [
        count,
        smallBtn('Export CSV', 'export-tasks', null, { icon: 'download' }),
        smallBtn('Nový úkol', 'new-task', null, { class: 'abtn-accent', icon: 'plus' })
      ]),
      el('div', { class: 'acard' }, [
        el('div', { class: 'filters' }, [q, show]),
        list
      ])
    ];
  };

  /* ----------------------------- PŘIPOMENUTÍ ------------------------------- */

  views.pripomenuti = function () {
    const f = V.filters.pripomenuti;

    const days = V.select('days', [
      [14, 'Do 14 dnů'], [30, 'Do 30 dnů'], [60, 'Do 60 dnů'], [90, 'Do 90 dnů']
    ], f.days);
    days.addEventListener('change', function () { f.days = Number(days.value) || 30; draw(); });

    const late = V.el('label', { class: 'chk-inline' }, [
      V.el('input', { type: 'checkbox', name: 'onlyLate', checked: f.onlyLate ? true : null }),
      V.el('span', { text: 'Jen po termínu' })
    ]);
    const lateBox = late.querySelector('input');
    lateBox.addEventListener('change', function () { f.onlyLate = lateBox.checked; draw(); });

    const list = el('div');
    const count = el('span', { class: 'mono-xs' });

    function draw() {
      const groups = V.forms.reminderGroups();
      const total = groups.reduce(function (n, g) { return n + g.rows.length; }, 0);
      count.textContent = total + ' zařízení · ' + groups.length + ' klientů';
      if (!groups.length) {
        list.replaceChildren(V.empty('Nic k připomenutí',
          'Žádné zařízení nemá termín v zvoleném období. Zkuste delší horizont nebo vypněte filtr „jen po termínu".'));
        return;
      }
      list.replaceChildren.apply(list, groups.map(function (g) {
        const name = g.client ? g.client.name : 'Bez přiřazeného klienta';
        const sub = g.client
          ? [g.client.contact, g.client.email, g.client.phone].filter(Boolean).join(' · ')
          : 'Zařízení bez klienta';
        const head = el('div', { class: 'rem-head' }, [
          el('div', {}, [
            el('p', { class: 'rec-title', text: name }),
            sub ? el('p', { class: 'rec-sub', text: sub }) : null
          ]),
          el('div', { class: 'rec-act' }, [
            g.client && g.client.email
              ? smallBtn('Napsat e-mail', 'reminder-mail', { clientId: g.client.id }, { icon: 'mail', class: 'abtn-accent' })
              : null,
            smallBtn('Kopírovat text', 'reminder-copy', { clientId: g.client ? g.client.id : '' }, { icon: 'copy' })
          ].filter(Boolean))
        ]);
        const rows = g.rows.map(function (r) {
          const overdue = r.status.key === 'over';
          return el('div', { class: 'rem-row' }, [
            el('span', { class: 'rem-name', text: r.device.name }),
            el('span', { class: 'mono-xs', text: H.fmtDate(r.due) }),
            V.pill(overdue ? 'Po termínu' : (r.status.days + ' dnů'), overdue ? 'pill-bad' : 'pill-warn')
          ]);
        });
        return el('section', { class: 'rem-group' }, [head, el('div', { class: 'rem-rows' }, rows)]);
      }));
    }

    draw();

    return [
      V.pageHead('Připomenutí termínů',
        'Přehled zařízení, kterým se blíží nebo už uplynula kontrola. Text zprávy připravíte jedním kliknutím.', [
          count,
          smallBtn('Kopírovat souhrn', 'reminder-all', null, { icon: 'copy' })
        ]),
      el('div', { class: 'acard' }, [
        el('div', { class: 'filters' }, [days, late]),
        list
      ])
    ];
  };

  /* ------------------------------ KONTROLA -------------------------------- */

  /* Vrátí seznam kontrol stavu evidence. Každá položka:
     { label, ok, count, detail, route, bad } */
  V.kontrolaChecks = function () {
    const today = H.todayISO();
    const db = V.db;
    const checks = [];

    function push(label, count, okText, badText, route, bad) {
      checks.push({
        label: label,
        count: count,
        ok: count === 0,
        detail: count === 0 ? okText : badText.replace('{n}', count),
        route: route,
        bad: bad !== false
      });
    }

    push('Zařízení bez záznamu o činnosti',
      db.devices.filter(function (d) { return !db.inspections.some(function (i) { return i.deviceId === d.id; }); }).length,
      'Všechna zařízení mají alespoň jeden záznam.',
      '{n} zařízení zatím nemá evidovanou revizi.', '#/zarizeni', true);

    push('Zařízení po termínu',
      db.devices.filter(function (d) { const due = V.deviceDue(d); return due && H.diffDays(today, due) < 0; }).length,
      'Všechny termíny jsou v budoucnu.',
      '{n} zařízení má termín v minulosti.', '#/zarizeni', true);

    push('Záznamy bez čísla zprávy',
      db.inspections.filter(function (i) { return !i.reportNo; }).length,
      'U všech záznamů je číslo zprávy vyplněno.',
      '{n} záznamů nemá číslo zprávy.', '#/revize', false);

    push('Faktury po splatnosti',
      db.invoices.filter(function (i) { return i.status === 'issued' && i.dueDate && H.diffDays(today, i.dueDate) < 0; }).length,
      'Žádná vystavená faktura není po splatnosti.',
      '{n} faktur je po datu splatnosti.', '#/faktury', true);

    push('Úkoly po termínu',
      (db.tasks || []).filter(function (t) { return !t.done && t.due && H.diffDays(today, t.due) < 0; }).length,
      'Žádný otevřený úkol není po termínu.',
      '{n} úkolů je po termínu.', '#/ukoly', true);

    push('Klienti bez kontaktu',
      db.clients.filter(function (c) { return !c.phone && !c.email; }).length,
      'U všech klientů je vyplněn telefon nebo e-mail.',
      '{n} klientů nemá telefon ani e-mail.', '#/klienti', false);

    push('Zařízení bez výrobního čísla',
      db.devices.filter(function (d) { return !d.serial; }).length,
      'Všechna zařízení mají výrobní číslo.',
      '{n} zařízení nemá výrobní číslo.', '#/zarizeni', false);

    const seen = {}; const dups = {};
    db.invoices.forEach(function (i) {
      if (!i.number) return;
      const k = String(i.number).trim().toLowerCase();
      if (seen[k]) dups[k] = true; else seen[k] = true;
    });
    push('Duplicitní čísla faktur', Object.keys(dups).length,
      'Čísla faktur jsou jedinečná.',
      '{n} čísel faktur se opakuje.', '#/faktury', true);

    const serials = {}; const dupSerials = {};
    db.devices.forEach(function (d) {
      if (!d.serial) return;
      const k = String(d.serial).trim().toLowerCase();
      if (serials[k]) dupSerials[k] = true; else serials[k] = true;
    });
    push('Duplicitní výrobní čísla', Object.keys(dupSerials).length,
      'Výrobní čísla zařízení jsou jedinečná.',
      '{n} výrobních čísel se opakuje.', '#/zarizeni', false);

    checks.push({
      label: 'IBAN pro QR Platbu',
      count: db.settings.iban ? 0 : 1,
      ok: !!db.settings.iban,
      detail: db.settings.iban ? 'IBAN je nastaven, QR kód se na fakturách zobrazí.' : 'Bez IBANu se na fakturách nezobrazí QR Platba.',
      route: '#/nastaveni', bad: false
    });

    return checks;
  };

  V.kontrolaIssues = function () {
    return V.kontrolaChecks().filter(function (c) { return !c.ok; });
  };

  views.kontrola = function () {
    const checks = V.kontrolaChecks();
    const issues = checks.filter(function (c) { return !c.ok; });
    const bad = issues.filter(function (c) { return c.bad; }).length;

    const rows = checks.map(function (c) {
      const go = smallBtn('Otevřít', 'noop', null, { class: 'abtn-ghost' });
      go.addEventListener('click', function () { V.go(c.route); });
      return V.rec({
        title: c.label,
        sub: c.detail,
        meta: [V.pill(c.ok ? 'OK' : (c.count + (c.count === 1 ? ' položka' : ' položek')), c.ok ? 'pill-ok' : (c.bad ? 'pill-bad' : 'pill-warn'))],
        actions: [go]
      });
    });

    const back = smallBtn('Zpět na přehled', 'noop', null, { icon: 'back' });
    back.addEventListener('click', function () { V.go('#/prehled'); });

    const summary = bad
      ? 'Kontrola našla ' + issues.length + (issues.length === 1 ? ' oblast k pozornosti' : ' oblasti k pozornosti') + ', z toho ' + bad + ' závažných.'
      : (issues.length
          ? 'Kontrola našla ' + issues.length + ' drobnosti k doplnění. Nic z toho není naléhavé.'
          : 'Všechny kontroly prošly. Evidence je v pořádku.');

    return [
      V.pageHead('Kontrola evidence', 'Pravidelná kontrola odhalí chybějící údaje a termíny, které už uplynuly. Nic nemění — jen ukazuje, kde je třeba doplnit informace.', [back]),
      el('div', { class: 'alert ' + (bad ? 'alert-bad' : (issues.length ? 'alert-warn' : 'alert-ok')), style: 'margin-bottom:18px' }, [
        el('span', { text: summary })
      ]),
      V.card('Výsledek kontroly', el('div', { class: 'stack' }, rows), null, {
        sub: 'Zkontrolováno ' + checks.length + ' oblastí · ' + (checks.length - issues.length) + ' v pořádku'
      })
    ];
  };

  /* ---------------------------- grafy na přehledu -------------------------- */

  function buildCharts() {
    const devices = V.db.devices;
    const counts = { ok: 0, soon: 0, over: 0, none: 0 };
    devices.forEach(function (d) { counts[V.deviceStatus(d).key]++; });
    const maxDev = Math.max(1, counts.ok, counts.soon, counts.over, counts.none);

    const statusRows = [
      ['ok', 'V termínu', counts.ok],
      ['warn', 'Do 30 dnů', counts.soon],
      ['bad', 'Po termínu', counts.over],
      ['', 'Bez termínu', counts.none]
    ].map(function (r) {
      return el('div', { class: 'chart-brow' }, [
        el('span', { text: r[1] }),
        el('div', { class: 'chart-track' }, [
          el('div', { class: 'chart-fill ' + r[0], style: 'width:' + Math.round(r[2] / maxDev * 100) + '%' })
        ]),
        el('b', { text: String(r[2]) })
      ]);
    });

    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'),
        label: d.toLocaleDateString('cs-CZ', { month: 'short' })
      });
    }
    const inspBy = {}; const invBy = {};
    months.forEach(function (m) { inspBy[m.key] = 0; invBy[m.key] = 0; });
    V.db.inspections.forEach(function (i) { const k = String(i.date || '').slice(0, 7); if (k in inspBy) inspBy[k]++; });
    V.db.invoices.forEach(function (i) { const k = String(i.issueDate || '').slice(0, 7); if (k in invBy) invBy[k] += V.invoiceTotals(i).total; });

    const maxInsp = Math.max.apply(null, [1].concat(months.map(function (m) { return inspBy[m.key]; })));
    const maxInv = Math.max.apply(null, [1].concat(months.map(function (m) { return invBy[m.key]; })));

    const monthCols = months.map(function (m) {
      const ic = inspBy[m.key]; const iv = invBy[m.key];
      return el('div', { class: 'chart-month' }, [
        el('div', { class: 'bar', style: 'height:' + Math.max(3, Math.round(ic / maxInsp * 58)) + 'px', title: ic + ' záznamů' }),
        el('div', { class: 'bar alt', style: 'height:' + Math.max(3, Math.round(iv / maxInv * 58)) + 'px', title: H.money(iv) }),
        el('small', { text: m.label })
      ]);
    });

    return V.card('Evidence v číslech', el('div', { class: 'chart' }, [
      el('div', { class: 'chart-block' }, [
        el('p', { class: 'chart-h', text: 'Stav zařízení (' + devices.length + ')' }),
        el('div', {}, statusRows)
      ]),
      el('div', { class: 'chart-block' }, [
        el('p', { class: 'chart-h', text: 'Činnost za 6 měsíců' }),
        el('div', { class: 'chart-months' }, monthCols),
        el('div', { class: 'chart-legend' }, [
          el('span', {}, [el('i', { style: 'background:var(--accent)' }), ' Revize']),
          el('span', {}, [el('i', { style: 'background:#25313d' }), ' Fakturace'])
        ])
      ])
    ]), null, { sub: 'Sloupce: počet záznamů o činnosti a součet vystavených faktur v měsíci.' });
  }

  /* -------------------------------- PŘEHLED -------------------------------- */

  views.prehled = function () {
    const today = H.todayISO();

    const hasData = !!(V.db.clients.length || V.db.devices.length || V.db.invoices.length || V.db.inquiries.length);
    const backupAge = V.db.lastBackupAt ? H.diffDays(String(V.db.lastBackupAt).slice(0, 10), today) : null;
    const backupWarn = hasData && (backupAge == null || backupAge > 7)
      ? el('div', { class: 'alert alert-warn', style: 'margin-bottom:18px' }, [
          el('span', { text: backupAge == null ? 'Zatím jste si nestáhli zálohu dat. ' : 'Poslední záloha je stará ' + backupAge + ' dní. ' }),
          smallBtn('Stáhnout zálohu', 'export-json', null, { class: 'abtn-ghost' })
        ])
      : null;

    const overdue = V.db.devices.filter(function (d) {
      const due = V.deviceDue(d);
      return due && H.diffDays(today, due) < 0;
    });

    const soon = V.db.devices.filter(function (d) {
      const due = V.deviceDue(d);
      if (!due) return false;
      const n = H.diffDays(today, due);
      return n >= 0 && n <= 30;
    });

    const unpaid = V.db.invoices.filter(function (i) { return i.status === 'issued'; });
    const unpaidSum = unpaid.reduce(function (s, i) { return s + V.invoiceTotals(i).total; }, 0);
    const newInquiries = V.db.inquiries.filter(function (i) { return i.status === 'nova'; });
    const openTasks = (V.db.tasks || []).filter(function (t) { return !t.done; })
      .sort(function (a, b) { return String(a.due || '9999').localeCompare(String(b.due || '9999')); });
    const kontrolaIssues = V.kontrolaIssues();
    const kontrolaBad = kontrolaIssues.filter(function (c) { return c.bad; }).length;

    const deadlines = V.db.devices
      .filter(function (d) {
        const due = V.deviceDue(d);
        if (!due) return false;
        const n = H.diffDays(today, due);
        return n <= 90;
      })
      .sort(function (a, b) { return V.deviceDue(a).localeCompare(V.deviceDue(b)); })
      .slice(0, 7);

    const tiles = el('div', { class: 'tiles' }, [
      tile('Klienti', V.db.clients.length, V.db.devices.length + ' zařízení v evidenci'),
      tile('Termíny do 30 dnů', soon.length, soon.length ? 'je třeba naplánovat' : 'nic naléhavého'),
      tile('Po termínu', overdue.length, overdue.length ? 'vyžaduje pozornost' : 'vše v termínu', overdue.length > 0),
      tile('Nezaplacené faktury', H.money(unpaidSum), unpaid.length + ' dokladů', unpaid.length > 0)
    ]);

    const dlBtn = smallBtn('Všechna zařízení', 'noop', null, { icon: 'grid' });
    dlBtn.addEventListener('click', function () { V.go('#/zarizeni'); });

    const remBtn = smallBtn('Připomenout', 'noop', null, { icon: 'mail', class: 'abtn-accent' });
    remBtn.addEventListener('click', function () { V.go('#/pripomenuti'); });

    const deadlineCard = V.card(
      'Nejbližší termíny',
      deadlines.length ? deadlines.map(function (d) { return V.rows.device(d, { compact: true }); }) : V.empty('Žádné termíny', 'Jakmile přidáte zařízení s datem revize, termíny se objeví tady.'),
      [dlBtn, remBtn],
      { sub: 'Seřazeno podle data příští revize · zobrazeno ' + deadlines.length + ' z ' + V.db.devices.length }
    );

    const ivBtn = smallBtn('Všechny faktury', 'noop', null, { icon: 'doc' });
    ivBtn.addEventListener('click', function () { V.go('#/faktury'); });

    const unpaidCard = V.card(
      'Faktury k úhradě',
      unpaid.length ? unpaid.slice(0, 5).map(function (i) { return V.rows.invoice(i, { compact: true }); }) : V.empty('Vše zaplaceno', 'Žádné vystavené faktury nečekají na úhradu.'),
      [ivBtn],
      { sub: unpaid.length + ' dokladů celkem ' + H.money(unpaidSum) }
    );

    const inqBtn = smallBtn('Všechny poptávky', 'noop', null, { icon: 'inbox' });
    inqBtn.addEventListener('click', function () { V.go('#/poptavky'); });

    const inquiryCard = V.card(
      'Nové poptávky',
      newInquiries.length ? newInquiries.slice(0, 5).map(function (i) { return V.rows.inquiry(i); }) : V.empty('Žádné nové poptávky', 'Poptávky z webu se objeví tady, jakmile je přenesete nebo přidáte.'),
      [inqBtn],
      { sub: newInquiries.length + ' čeká na odpověď' }
    );

    const taskBtn = smallBtn('Všechny úkoly', 'noop', null, { icon: 'task' });
    taskBtn.addEventListener('click', function () { V.go('#/ukoly'); });

    const taskCard = V.card(
      'Otevřené úkoly',
      openTasks.length ? openTasks.slice(0, 5).map(function (t) { return V.rows.task(t, { compact: true }); }) : V.empty('Žádné úkoly', 'Nový úkol přidáte na záložce Úkoly.'),
      [taskBtn],
      { sub: openTasks.length + ' úkolů celkem' }
    );

    const logCard = V.card(
      'Poslední aktivita',
      V.db.log.length ? V.db.log.slice(0, 10).map(function (item) {
        return V.rec({
          title: item.text,
          sub: new Date(item.at).toLocaleString('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' })
        });
      }) : V.empty('Zatím nic', 'Záznamy o práci s evidencí se budou ukládat sem.')
    );

    const checkBtn = smallBtn('Spustit kontrolu', 'noop', null, { icon: 'shield' });
    checkBtn.addEventListener('click', function () { V.go('#/kontrola'); });

    const checkWarn = hasData && kontrolaIssues.length
      ? el('div', { class: 'alert ' + (kontrolaBad ? 'alert-warn' : 'alert-ok'), style: 'margin-bottom:18px' }, [
          el('span', { text: 'Kontrola evidence: ' + kontrolaIssues.length + (kontrolaIssues.length === 1 ? ' oblast k pozornosti' : ' oblasti k pozornosti') + '. ' }),
          checkBtn
        ])
      : null;

    return [
      V.pageHead('Přehled', 'Rychlý pohled na termíny, peníze a nové poptávky. Vše se ukládá do tohoto prohlížeče.', [
        smallBtn('Nová poptávka', 'new-inquiry', null, { class: 'abtn-accent', icon: 'plus' }),
        smallBtn('Nová faktura', 'new-invoice', null, { icon: 'doc' }),
        smallBtn('Ukázková data', 'demo-data', null, { class: 'abtn-ghost' })
      ]),
      backupWarn,
      checkWarn,
      tiles,
      el('div', { class: 'stack', style: 'margin-top:18px' }, [
        buildCharts(),
        el('div', { class: 'grid-2', style: 'align-items:start' }, [deadlineCard, unpaidCard]),
        el('div', { class: 'grid-2', style: 'align-items:start' }, [inquiryCard, taskCard]),
        logCard
      ])
    ];
  };

  /* ------------------------------- POP TÁVKY ------------------------------- */

  views.poptavky = function () {
    const f = V.filters.poptavky;
    const list = el('div');

    function draw() {
      const rows = V.db.inquiries
        .filter(function (i) {
          return (!f.status || i.status === f.status) &&
            matches(f.q, [i.name, i.company, i.email, i.phone, i.message, V.typeLabel(i.objectType)]);
        })
        .sort(function (a, b) { return String(b.received).localeCompare(String(a.received)); });
      list.replaceChildren.apply(list, rows.length ? rows.map(function (i) { return V.rows.inquiry(i); }) : [
        V.empty('Žádné poptávky', f.q || f.status ? 'Zkuste změnit hledání nebo filtr.' : 'Přidejte první poptávku nebo přeneste CSV z Netlify Forms.')
      ]);
    }

    const q = V.input('q', f.q, { ph: 'Hledat jméno, firmu, e-mail nebo text…' });
    q.addEventListener('input', function () { f.q = q.value; draw(); });

    const status = V.select('status', [['', 'Všechny stavy']].concat(Object.keys(V.INQUIRY_STATUS).map(function (k) {
      return [k, V.INQUIRY_STATUS[k]];
    })), f.status);
    status.addEventListener('change', function () { f.status = status.value; draw(); });

    draw();

    return [
      V.pageHead('Poptávky', 'Každou poptávku lze převést na klienta — přejde i kontakt a text zprávy.', [
        smallBtn('Přenést z CSV', 'import-inquiries', null, { icon: 'download' }),
        smallBtn('Export CSV', 'export-inquiries', null, { icon: 'download' }),
        smallBtn('Nová poptávka', 'new-inquiry', null, { class: 'abtn-accent', icon: 'plus' })
      ]),
      el('div', { class: 'acard' }, [
        el('div', { class: 'filters' }, [q, status]),
        list
      ])
    ];
  };

  /* -------------------------------- KLIENTI -------------------------------- */

  views.klienti = function () {
    const f = V.filters.klienti;
    const list = el('div');

    function draw() {
      const rows = V.db.clients.filter(function (c) {
        return matches(f.q, [c.name, c.ico, c.contact, c.email, c.phone, c.city]);
      }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'cs'); });
      list.replaceChildren.apply(list, rows.length ? rows.map(function (c) { return V.rows.client(c); }) : [
        V.empty('Žádní klienti', f.q ? 'Zkuste jiné hledání.' : 'Založte prvního klienta — pak k němu budete přidávat zařízení a faktury.')
      ]);
    }

    const q = V.input('q', f.q, { ph: 'Hledat název, IČO, kontakt…' });
    q.addEventListener('input', function () { f.q = q.value; draw(); });
    draw();

    return [
      V.pageHead('Klienti', 'Objekty, SVJ a firmy, pro které vedeme evidenci VTZ.', [
        smallBtn('Export CSV', 'export-clients', null, { icon: 'download' }),
        smallBtn('Nový klient', 'new-client', null, { class: 'abtn-accent', icon: 'plus' })
      ]),
      el('div', { class: 'acard' }, [
        el('div', { class: 'filters' }, [q]),
        list
      ])
    ];
  };

  /* ------------------------------ KARTA KLIENTA ----------------------------- */

  views.klient = function (id) {
    const c = V.clientById(id);
    if (!c) {
      const backMissing = smallBtn('Zpět na klienty', 'noop');
      backMissing.addEventListener('click', function () { V.go('#/klienti'); });
      return [V.pageHead('Klient nenalezen', 'Záznam mohl být smazán.'), V.empty('Nic k zobrazení', null, [backMissing])];
    }

    const devices = V.db.devices.filter(function (d) { return d.clientId === id; });
    const inspections = V.db.inspections.filter(function (i) {
      return devices.some(function (d) { return d.id === i.deviceId; });
    }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    const invoices = V.db.invoices.filter(function (i) { return i.clientId === id; });

    const info = el('dl', { class: 'kv' }, [
      el('dt', { text: 'IČO / DIČ' }), el('dd', { text: [c.ico, c.dic].filter(Boolean).join(' / ') || '—' }),
      el('dt', { text: 'Sídlo objektu' }), el('dd', { text: [c.street, c.city].filter(Boolean).join(', ') || '—' }),
      el('dt', { text: 'Kontakt' }), el('dd', { text: c.contact || '—' }),
      el('dt', { text: 'Telefon' }), el('dd', { text: c.phone || '—' }),
      el('dt', { text: 'E-mail' }), el('dd', { text: c.email || '—' }),
      el('dt', { text: 'Poznámka' }), el('dd', { text: c.note || '—' })
    ]);

    const back = smallBtn('Zpět na klienty', 'noop', null, { icon: 'back' });
    back.addEventListener('click', function () { V.go('#/klienti'); });

    return [
      V.pageHead(c.name, 'Karta klienta — zařízení, revize a faktury na jednom místě.', [
        back,
        smallBtn('Pasport', 'preview-passport', c.id, { icon: 'doc', title: 'Tisknutelný pasport všech zařízení klienta' }),
        smallBtn('Upravit', 'edit-client', c.id, { icon: 'edit' }),
        smallBtn('Smazat', 'del-client', c.id, { class: 'abtn-danger' })
      ]),
      V.card('Identifikační údaje', info),
      el('div', { class: 'stack', style: 'margin-top:18px' }, [
        V.card('Zařízení (' + devices.length + ')',
          devices.length ? devices.map(function (d) { return V.rows.device(d); }) : V.empty('Žádné zařízení', 'Přidejte první zařízení tohoto klienta.'),
          [smallBtn('Přidat zařízení', 'new-device', { client: c.id }, { class: 'abtn-accent', icon: 'plus' })]),
        V.card('Revize (' + inspections.length + ')',
          inspections.length ? inspections.slice(0, 12).map(function (i) { return V.rows.inspection(i, { compact: true }); }) : V.empty('Žádné revize', 'Záznamy o revizích se přidávají u zařízení.'),
          [smallBtn('Nová revize', 'new-inspection', null, { icon: 'plus' })]),
        V.card('Faktury (' + invoices.length + ')',
          invoices.length ? invoices.map(function (i) { return V.rows.invoice(i); }) : V.empty('Žádné faktury', 'Pro tohoto klienta ještě nebyla vystavena faktura.'),
          [smallBtn('Nová faktura', 'new-invoice', null, { icon: 'plus' })])
      ])
    ];
  };

  /* ------------------------------ KARTA ZAŘÍZENÍ ----------------------------- */

  views.zarizeniCard = function (id) {
    const d = V.deviceById(id);
    if (!d) {
      const backMissing = smallBtn('Zpět na zařízení', 'noop');
      backMissing.addEventListener('click', function () { V.go('#/zarizeni'); });
      return [V.pageHead('Zařízení nenalezeno', 'Záznam mohl být smazán.'), V.empty('Nic k zobrazení', null, [backMissing])];
    }

    const client = V.clientById(d.clientId);
    const status = V.deviceStatus(d);
    const due = V.deviceDue(d);
    const type = V.typeOf(d.type);
    const inspections = V.db.inspections.filter(function (i) { return i.deviceId === id; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    const openTasks = (V.db.tasks || []).filter(function (t) { return !t.done && t.deviceId === id; })
      .sort(function (a, b) { return String(a.due || '9999').localeCompare(String(b.due || '9999')); });
    const attrs = d.attrs || {};

    const back = smallBtn('Zpět na zařízení', 'noop', null, { icon: 'back' });
    back.addEventListener('click', function () { V.go('#/zarizeni'); });

    const kv = [
      el('dt', { text: 'Klient' }), el('dd', {}, client ? [
        el('a', { href: '#/klient/' + client.id, text: client.name }),
        el('span', { class: 'a-sub', text: [client.contact, client.phone, client.email].filter(Boolean).join(' · ') })
      ] : el('span', { text: 'Bez klienta' })),
      el('dt', { text: 'Druh VTZ' }), el('dd', { text: type ? type.label : (d.type || '—') }),
      el('dt', { text: 'Šablona' }), el('dd', { text: (V.templateOf(d.type, d.template) || {}).label || '—' }),
      el('dt', { text: 'Výrobce / model' }), el('dd', { text: [d.manufacturer, d.model].filter(Boolean).join(' ') || '—' }),
      el('dt', { text: 'Výrobní číslo' }), el('dd', { class: 'mono-xs', text: d.serial || '—' }),
      el('dt', { text: 'Rok výroby' }), el('dd', { text: d.year || '—' }),
      el('dt', { text: 'Umístění' }), el('dd', { text: d.location || '—' }),
      el('dt', { text: 'Uvedení do provozu' }), el('dd', { text: d.commissioned ? H.fmtDate(d.commissioned) : '—' }),
      el('dt', { text: 'Poslední činnost' }), el('dd', { text: d.lastInspection ? H.fmtDate(d.lastInspection) : '—' }),
      el('dt', { text: 'Interval' }), el('dd', { text: d.interval ? d.interval + ' měsíců' : '—' }),
      el('dt', { text: 'Příští termín' }), el('dd', {}, [
        due ? el('span', { text: H.fmtDate(due) }) : el('span', { text: '—' }),
        el('span', { class: 'pill ' + status.cls, text: status.label })
      ])
    ];
    Object.keys(attrs).forEach(function (key) {
      if (attrs[key]) kv.push(el('dt', { text: key }), el('dd', { text: attrs[key] }));
    });

    const head = el('div', { class: 'dev-hero' }, [
      el('div', {}, [
        el('p', { class: 'mono-xs', text: 'Karta zařízení' }),
        el('h2', { class: 'dev-name', text: d.name }),
        el('p', { class: 'a-sub', text: [client ? client.name : 'Bez klienta', d.location].filter(Boolean).join(' · ') })
      ]),
      el('div', { class: 'dev-status' }, [
        V.pill(status.label, status.cls),
        el('p', { class: 'dev-due', text: due ? 'Termín: ' + H.fmtDate(due) : 'Termín není stanoven' }),
        el('p', { class: 'hintline', text: status.days == null ? 'Doplňte datum poslední revize a interval.' :
          (status.days < 0 ? 'Po termínu o ' + Math.abs(status.days) + ' dní.' : 'Zbývá ' + status.days + ' dní.') })
      ])
    ]);

    return [
      V.pageHead(d.name, 'Karta zařízení — parametr, termíny a celá historie na jednom místě.', [
        back,
        smallBtn('Nová revize', 'new-inspection', { device: id }, { icon: 'check' }),
        smallBtn('Nový úkol', 'new-task-for-device', id, { icon: 'task' }),
        smallBtn('Faktura', 'invoice-for-device', id, { icon: 'euro' }),
        smallBtn('Štítek', 'preview-label', id, { icon: 'print' }),
        smallBtn('Pasport stroje', 'preview-device-passport', id, { icon: 'doc' }),
        client ? smallBtn('Pasport klienta', 'preview-passport', client.id, { icon: 'doc' }) : null,
        smallBtn('Duplikovat', 'duplicate-device', id, { icon: 'plus' }),
        smallBtn('Upravit', 'edit-device', id, { icon: 'edit' }),
        smallBtn('Smazat', 'del-device', id, { class: 'abtn-danger' })
      ]),
      head,
      V.card('Identifikace a parametry', el('dl', { class: 'kv' }, kv), null, {
        sub: 'Údaje z evidence. Intervaly jsou orientační — vždy je potvrďte pro konkrétní zařízení.'
      }),
      el('div', { class: 'stack', style: 'margin-top:18px' }, [
        V.card('Historie činností (' + inspections.length + ')',
          inspections.length ? inspections.map(function (i) { return V.rows.inspection(i, { compact: true }); })
            : V.empty('Zatím žádné záznamy', 'Zapište první revizi, zkoušku nebo prohlídku.'),
          [smallBtn('Přidat záznam', 'new-inspection', { device: id }, { class: 'abtn-accent', icon: 'plus' })]),
        V.card('Otevřené úkoly (' + openTasks.length + ')',
          openTasks.length ? openTasks.map(function (t) { return V.rows.task(t, { compact: true }); })
            : V.empty('Žádné úkoly', 'Úkol navázaný na tento stroj se ukáže tady.'),
          [smallBtn('Nový úkol', 'new-task-for-device', id, { class: 'abtn-accent', icon: 'plus' })]),
        d.note ? V.card('Poznámka', el('p', { class: 'a-sub', text: d.note })) : null
      ])
    ];
  };

  /* ------------------------------- ZAŘÍZENÍ -------------------------------- */

  views.zarizeni = function (id) {
    if (id) return views.zarizeniCard(id);
    const f = V.filters.zarizeni;
    const list = el('div');
    const count = el('span', { class: 'mono-xs' });

    function draw() {
      const rows = V.db.devices.filter(function (d) {
        if (f.type && d.type !== f.type) return false;
        if (f.client && d.clientId !== f.client) return false;
        if (f.status && V.deviceStatus(d).key !== f.status) return false;
        return matches(f.q, [d.name, d.serial, d.location, d.model, V.clientName(d.clientId)]);
      }).sort(function (a, b) {
        const da = V.deviceDue(a) || '9999';
        const db = V.deviceDue(b) || '9999';
        return da.localeCompare(db);
      });
      count.textContent = rows.length + ' / ' + V.db.devices.length;
      list.replaceChildren.apply(list, rows.length ? rows.map(function (d) { return V.rows.device(d); }) : [
        V.empty('Žádné zařízení', f.q || f.type || f.client ? 'Zkuste změnit filtry.' : 'Přidejte první zařízení — vyberete klienta a šablonu podle druhu VTZ.')
      ]);
    }

    const q = V.input('q', f.q, { ph: 'Hledat název, výrobní číslo, umístění…' });
    q.addEventListener('input', function () { f.q = q.value; draw(); });

    const type = V.select('type', [['', 'Všechny druhy']].concat(V.TYPES.map(function (t) { return [t.id, t.label]; })), f.type);
    type.addEventListener('change', function () { f.type = type.value; draw(); });

    const client = V.select('client', [['', 'Všichni klienti']].concat(V.db.clients.map(function (c) { return [c.id, c.name]; })), f.client);
    client.addEventListener('change', function () { f.client = client.value; draw(); });

    const status = V.select('status', [
      ['', 'Všechny termíny'],
      ['over', 'Po termínu'],
      ['soon', 'Do 30 dnů'],
      ['ok', 'V termínu'],
      ['none', 'Bez termínu']
    ], f.status || '');
    status.addEventListener('change', function () { f.status = status.value; draw(); });

    draw();

    return [
      V.pageHead('Zařízení', 'Kliknutím na zařízení otevřete jeho kartu. Intervaly jsou orientační a jdou upravit podle konkrétního provozu.', [
        count,
        smallBtn('Export CSV', 'export-devices', null, { icon: 'download' }),
        smallBtn('Nové zařízení', 'new-device', null, { class: 'abtn-accent', icon: 'plus' })
      ]),
      el('div', { class: 'acard' }, [
        el('div', { class: 'filters' }, [q, type, client, status]),
        list
      ])
    ];
  };

  /* -------------------------------- REVIZE --------------------------------- */

  views.revize = function () {
    const f = V.filters.revize;
    const list = el('div');
    const count = el('span', { class: 'mono-xs' });

    function draw() {
      const rows = V.db.inspections.filter(function (i) {
        const device = V.deviceById(i.deviceId);
        return matches(f.q, [
          device ? device.name : '',
          device ? V.clientName(device.clientId) : '',
          i.reportNo, i.technician, i.note,
          V.INSPECTION_KINDS[i.kind] || i.kind
        ]);
      }).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
      count.textContent = rows.length + ' / ' + V.db.inspections.length;
      list.replaceChildren.apply(list, rows.length ? rows.map(function (i) { return V.rows.inspection(i); }) : [
        V.empty('Žádné revize', f.q ? 'Zkuste jiné hledání.' : 'Záznamy o revizích, zkouškách a prohlídkách se přidávají u jednotlivých zařízení.')
      ]);
    }

    const q = V.input('q', f.q, { ph: 'Hledat zařízení, klienta, číslo zprávy…' });
    q.addEventListener('input', function () { f.q = q.value; draw(); });
    draw();

    return [
      V.pageHead('Revize a prohlídky', 'Historie úkonů napříč všemi zařízeními. Nový záznam aktualizuje i datum příští revize u zařízení.', [
        count,
        smallBtn('Export CSV', 'export-inspections', null, { icon: 'download' }),
        smallBtn('Nová revize', 'new-inspection', null, { class: 'abtn-accent', icon: 'plus' })
      ]),
      el('div', { class: 'acard' }, [
        el('div', { class: 'filters' }, [q]),
        list
      ])
    ];
  };

  /* ------------------------------- KALENDÁŘ -------------------------------- */

  let calMonth = '';

  views.kalendar = function () {
    const today = H.todayISO();
    if (!calMonth) calMonth = today.slice(0, 7);
    const parts = calMonth.split('-');
    const year = Number(parts[0]);
    const month = Number(parts[1]);
    const first = new Date(year, month - 1, 1);
    const daysInMonth = new Date(year, month, 0).getDate();
    const shift = (first.getDay() + 6) % 7; // pondělí je první den
    const monthLabel = first.toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' });

    const events = {};
    function add(date, type, label, sub) {
      if (!date) return;
      if (!events[date]) events[date] = [];
      events[date].push({ type: type, label: label, sub: sub });
    }
    V.db.devices.forEach(function (d) {
      const due = V.deviceDue(d);
      if (due) add(due, 'due', 'Termín: ' + d.name, V.clientName(d.clientId) + (d.location ? ' · ' + d.location : ''));
    });
    V.db.inspections.forEach(function (i) {
      const device = V.deviceById(i.deviceId);
      add(i.date, 'done', (V.INSPECTION_KINDS[i.kind] || 'Revize') + ': ' + (device ? device.name : 'Zařízení'), i.technician || '');
    });
    V.db.invoices.forEach(function (i) {
      if (i.status === 'paid' || i.status === 'cancelled') return;
      add(i.dueDate, 'pay', 'Splatnost: ' + i.number, V.clientName(i.clientId) + ' · ' + H.money(V.invoiceTotals(i).total));
    });
    (V.db.tasks || []).forEach(function (t) {
      if (t.done || !t.due) return;
      add(t.due, 'task', 'Úkol: ' + t.title, V.TASK_PRIORITY[t.priority] || t.priority || '');
    });
    Object.keys(events).forEach(function (key) {
      events[key].sort(function (a, b) { return a.label.localeCompare(b.label); });
    });

    const grid = el('div', { class: 'cal-grid' });
    ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne'].forEach(function (day) {
      grid.appendChild(el('div', { class: 'cal-dow', text: day }));
    });
    for (let blank = 0; blank < shift; blank++) grid.appendChild(el('div', { class: 'cal-cell is-out' }));
    for (let day = 1; day <= daysInMonth; day++) {
      const iso = year + '-' + H.pad2(month) + '-' + H.pad2(day);
      const list = events[iso] || [];
      const cell = el('div', { class: 'cal-cell' + (iso === today ? ' is-today' : '') }, [
        el('span', { class: 'cal-day', text: String(day) })
      ]);
      list.slice(0, 3).forEach(function (ev) {
        cell.appendChild(el('span', { class: 'cal-ev cal-' + ev.type, text: ev.label, title: ev.sub || ev.label }));
      });
      if (list.length > 3) cell.appendChild(el('span', { class: 'cal-more', text: '+' + (list.length - 3) + ' dalších' }));
      grid.appendChild(cell);
    }

    function move(delta) {
      const d = new Date(year, month - 1 + delta, 1);
      calMonth = d.getFullYear() + '-' + H.pad2(d.getMonth() + 1);
      V.render();
    }

    const controls = el('div', { class: 'abtn-row' }, [
      el('button', { type: 'button', class: 'abtn abtn-sm', title: 'Předchozí měsíc', onclick: function () { move(-1); } }, '←'),
      el('button', { type: 'button', class: 'abtn abtn-sm', title: 'Aktuální měsíc', onclick: function () { calMonth = today.slice(0, 7); V.render(); } }, 'Dnes'),
      el('button', { type: 'button', class: 'abtn abtn-sm', title: 'Následující měsíc', onclick: function () { move(1); } }, '→')
    ]);

    const legend = el('div', { class: 'cal-legend' }, [
      el('span', { class: 'cal-ev cal-due', text: 'Termín revize' }),
      el('span', { class: 'cal-ev cal-done', text: 'Provedený úkon' }),
      el('span', { class: 'cal-ev cal-pay', text: 'Splatnost faktury' }),
      el('span', { class: 'cal-ev cal-task', text: 'Úkol' })
    ]);

    const monthCount = Object.keys(events).filter(function (key) { return key.slice(0, 7) === calMonth; })
      .reduce(function (sum, key) { return sum + events[key].length; }, 0);

    return [
      V.pageHead('Kalendář termínů', 'Přehled revizí, zkoušek a splatností. Soubor .ics se otevře v Outlooku, Google Kalendáři i v telefonu a připomenutí (2 dny a 1 den předem) se přidají automaticky.', [
        el('span', { class: 'mono-xs', text: monthCount + ' událostí v měsíci' }),
        smallBtn('Stáhnout .ics', 'export-calendar', null, { icon: 'download' })
      ]),
      el('div', { class: 'acard' }, [
        el('div', { class: 'acard-head' }, [
          el('div', {}, [
            el('p', { class: 'mono-xs', text: monthLabel }),
            el('p', { class: 'hintline', text: 'Kliknutím na šipky přecházíte mezi měsíci. Události se odvozují z evidence automaticky.' })
          ]),
          controls
        ]),
        el('div', { class: 'acard-body' }, [
          legend,
          grid
        ])
      ])
    ];
  };

  /* -------------------------------- FAKTURY -------------------------------- */

  views.faktury = function () {
    const f = V.filters.faktury;
    const list = el('div');
    const count = el('span', { class: 'mono-xs' });
    const sum = el('span', { class: 'mono-xs' });

    function draw() {
      const rows = V.db.invoices.filter(function (i) {
        return (!f.status || i.status === f.status) &&
          matches(f.q, [i.number, i.vs, V.clientName(i.clientId), i.note]);
      }).sort(function (a, b) { return String(b.issueDate).localeCompare(String(a.issueDate)); });
      const total = rows.reduce(function (s, i) { return s + V.invoiceTotals(i).total; }, 0);
      count.textContent = rows.length + ' / ' + V.db.invoices.length;
      sum.textContent = 'celkem ' + H.money(total);
      list.replaceChildren.apply(list, rows.length ? rows.map(function (i) { return V.rows.invoice(i); }) : [
        V.empty('Žádné faktury', f.q || f.status ? 'Zkuste změnit hledání nebo filtr.' : 'Vystavte první fakturu — vyberete klienta a přidáte položky.')
      ]);
    }

    const q = V.input('q', f.q, { ph: 'Hledat číslo, klienta, variabilní symbol…' });
    q.addEventListener('input', function () { f.q = q.value; draw(); });

    const status = V.select('status', [['', 'Všechny stavy']].concat(Object.keys(V.INVOICE_STATUS).map(function (k) {
      return [k, V.INVOICE_STATUS[k]];
    })), f.status);
    status.addEventListener('change', function () { f.status = status.value; draw(); });

    draw();

    return [
      V.pageHead('Faktury', 'Doklady se vystavují bez DPH (nejsme plátci). Náhled lze vytisknout nebo uložit jako PDF.', [
        count,
        sum,
        smallBtn('Export CSV', 'export-invoices', null, { icon: 'download' }),
        smallBtn('Pro účetní', 'export-accounting', null, { icon: 'download', title: 'Podrobný CSV export s IČO, DPH a datem úhrady' }),
        smallBtn('Nová faktura', 'new-invoice', null, { class: 'abtn-accent', icon: 'plus' })
      ]),
      el('div', { class: 'acard' }, [
        el('div', { class: 'filters' }, [q, status]),
        list
      ])
    ];
  };

  /* ------------------------------- NASTAVENÍ ------------------------------- */

  views.nastaveni = function () {
    const s = V.db.settings;
    const lastBackup = V.db.lastBackupAt ? new Date(V.db.lastBackupAt).toLocaleString('cs-CZ') : 'nikdy';
    const snap = V.snapshotInfo();

    function saveSettings(form) {
      const fd = new FormData(form);
      const get = function (name) {
        const v = fd.get(name);
        return v == null ? '' : String(v).trim();
      };
      Object.assign(s, {
        supplierName: get('supplierName'),
        supplierIco: get('supplierIco'),
        supplierDic: get('supplierDic'),
        vatPayer: fd.get('vatPayer') === 'on',
        supplierStreet: get('supplierStreet'),
        supplierCity: get('supplierCity'),
        supplierReg: get('supplierReg'),
        supplierPhone: get('supplierPhone'),
        supplierEmail: get('supplierEmail'),
        supplierWeb: get('supplierWeb'),
        technician: get('technician'),
        account: get('account'),
        iban: get('iban'),
        swift: get('swift'),
        invoicePrefix: get('invoicePrefix'),
        invoiceNext: Number(get('invoiceNext')) || 1,
        invoiceDueDays: Number(get('invoiceDueDays')) || 14,
        offerNext: Number(get('offerNext')) || 1,
        invoiceNote: get('invoiceNote'),
        paymentNote: get('paymentNote')
      });
      V.log('Upraveno nastavení fakturace.');
      if (!V.saveDB()) throw new Error('Data se nepodařilo uložit.');
      V.toast('Nastavení uloženo.');
    }

    const settingsForm = el('form', { id: 'settings-form', novalidate: true }, [
      el('div', { class: 'stack' }, [
        el('div', {}, [
          el('p', { class: 'mono-xs', style: 'margin-bottom:10px', text: 'Fakturační subjekt' }),
          el('div', { class: 'grid-2' }, [
            V.field('Název', V.input('supplierName', s.supplierName, { req: true }), { req: true }),
            V.field('IČO', V.input('supplierIco', s.supplierIco)),
            V.field('DIČ', V.input('supplierDic', s.supplierDic, { ph: 'pouze pokud jste plátce' })),
            V.field('Ulice a číslo', V.input('supplierStreet', s.supplierStreet)),
            V.field('Město a PSČ', V.input('supplierCity', s.supplierCity)),
            V.field('Zápis ve rejstříku', V.input('supplierReg', s.supplierReg)),
            V.field('Telefon', V.input('supplierPhone', s.supplierPhone)),
            V.field('E-mail', V.input('supplierEmail', s.supplierEmail, { type: 'email' })),
            V.field('Web', V.input('supplierWeb', s.supplierWeb))
          ]),
          el('label', { class: 'checkline', style: 'margin-top:12px' }, [
            el('input', { type: 'checkbox', name: 'vatPayer', checked: !!s.vatPayer }),
            el('span', { text: 'Jsem plátce DPH (ve fakturách se pak uplatní sazba u položek)' })
          ])
        ]),
        el('div', { style: 'border-top:1px solid var(--line);padding-top:16px' }, [
          el('p', { class: 'mono-xs', style: 'margin-bottom:10px', text: 'Platební údaje a QR Platba' }),
          el('div', { class: 'grid-2' }, [
            V.field('Číslo účtu', V.input('account', s.account, { ph: '123456789/0100' })),
            V.field('IBAN', V.input('iban', s.iban, { ph: 'CZ65 0800 0000 1920 0014 5399' }), { hint: 'Použije se pro QR Platbu na faktuře.' }),
            V.field('SWIFT / BIC', V.input('swift', s.swift)),
            V.field('Revizní technik', V.input('technician', s.technician))
          ])
        ]),
        el('div', { style: 'border-top:1px solid var(--line);padding-top:16px' }, [
          el('p', { class: 'mono-xs', style: 'margin-bottom:10px', text: 'Číslování faktur' }),
          el('div', { class: 'grid-3' }, [
            V.field('Předpona faktur', V.input('invoicePrefix', s.invoicePrefix)),
            V.field('Další číslo faktury', V.input('invoiceNext', s.invoiceNext, { type: 'number', min: 1 })),
            V.field('Splatnost [dny]', V.input('invoiceDueDays', s.invoiceDueDays, { type: 'number', min: 1 })),
            V.field('Další číslo nabídky', V.input('offerNext', s.offerNext, { type: 'number', min: 1 }))
          ]),
          el('p', { class: 'hintline', text: 'Další vystavená faktura dostane číslo ' + V.nextInvoiceNumber() + ' (rok se doplní automaticky).' })
        ]),
        el('div', { style: 'border-top:1px solid var(--line);padding-top:16px' }, [
          el('div', { class: 'grid-2' }, [
            V.field('Poznámka na faktuře', V.textarea('invoiceNote', s.invoiceNote, { rows: 3 })),
            V.field('Text o platbě', V.textarea('paymentNote', s.paymentNote, { rows: 3 }))
          ])
        ]),
        el('div', { style: 'border-top:1px solid var(--line);padding-top:16px' }, [
          el('button', { type: 'submit', class: 'abtn abtn-accent' }, 'Uložit nastavení')
        ])
      ])
    ]);
    settingsForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      try { saveSettings(settingsForm); } catch (e) { V.toast(e.message, true); }
    });

    const pwForm = el('form', { id: 'pw-form', novalidate: true }, [
      el('div', { class: 'grid-2' }, [
        V.field('Současné heslo', V.input('current', '', { type: 'password', req: true, autocomplete: 'current-password' }), { req: true }),
        el('div'),
        V.field('Nové heslo', V.input('next', '', { type: 'password', req: true, autocomplete: 'new-password' }), { hint: 'Alespoň 10 znaků.' }),
        V.field('Nové heslo znovu', V.input('again', '', { type: 'password', req: true, autocomplete: 'new-password' }))
      ]),
      el('div', { style: 'margin-top:14px' }, [
        el('button', { type: 'submit', class: 'abtn' }, 'Změnit heslo')
      ])
    ]);
    pwForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      V.forms.changePassword(pwForm).catch(function (e) { V.toast(e.message, true); });
    });

    const storageCard = V.card(
      'Data a zálohy',
      el('div', { class: 'stack-sm' }, [
        el('p', { class: 'a-sub', style: 'margin:0', text: 'Vše se ukládá výhradně do tohoto prohlížeče (localStorage) — nic se neodesílá na server. Pravidelně si stahujte zálohu do souboru. Záloha obsahuje i zašifrovaný otisk hesla, nikoli heslo samotné.' }),
        el('p', { class: 'hintline', style: 'margin:0', text: 'Poslední stažená záloha: ' + lastBackup + '. Automatická denní kopie v tomto prohlížeči: ' + (snap ? new Date(snap.at).toLocaleString('cs-CZ') : 'žádná') + '.' }),
        el('div', { class: 'abtn-row' }, [
          smallBtn('Stáhnout zálohu (JSON)', 'export-json', null, { icon: 'download' }),
          smallBtn('Nahrát zálohu', 'import-json', null, { icon: 'plus' }),
          smallBtn('Obnovit denní kopii', 'restore-snapshot', null, { class: 'abtn-ghost', title: snap ? 'Obnovit data z automatické kopie' : 'Automatická kopie zatím neexistuje' }),
          smallBtn('Vložit ukázková data', 'demo-data', null, { class: 'abtn-ghost' }),
          smallBtn('Smazat všechna data', 'wipe-data', null, { class: 'abtn-danger' })
        ])
      ]),
      null,
      { sub: 'Doporučení: jednou týdně stáhněte JSON zálohu do souboru. Automatická kopie je jen pojistka proti přepsání dat.' }
    );

    const lockCard = V.card(
      'Přístup',
      el('div', { class: 'stack-sm' }, [
        pwForm,
        el('p', { class: 'hintline', text: 'Heslo chrání přístup k evidenci v tomto prohlížeči (nešifrovaná data v localStorage). Při ztrátě heslo nelze obnovit jinak než smazáním dat a novým založením.' }),
        el('div', { class: 'abtn-row' }, [
          smallBtn('Odhlásit se', 'lock', null, { icon: 'lock' })
        ])
      ])
    );

    return [
      V.pageHead('Nastavení', 'Fakturační údaje, platební údaje pro QR Platbu, číslování dokladů a přístup do administrace.'),
      el('div', { class: 'stack' }, [
        V.card('Údaje na faktuře', settingsForm, null, { sub: 'Výchozí hodnoty jsou doplněné podle obchodního rejstříku — zkontrolujte je.' }),
        lockCard,
        storageCard
      ])
    ];
  };

})(window.VTZ = window.VTZ || {});
