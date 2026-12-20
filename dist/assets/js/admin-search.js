/* ==========================================================================
   Administrace VTZ SERVIS — rychlé vyhledávání (Ctrl+K nebo klávesa /)
   ========================================================================== */
(function (V) {
  'use strict';

  const el = V.el;

  function fold(value) {
    return String(value == null ? '' : value)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function buildIndex() {
    const out = [];
    V.db.clients.forEach(function (c) {
      out.push({
        type: 'Klient',
        title: c.name,
        sub: [c.ico, c.contact, c.phone, c.email, c.city].filter(Boolean).join(' · '),
        hash: '#/klient/' + c.id
      });
    });
    V.db.devices.forEach(function (d) {
      const client = V.clientById(d.clientId);
      out.push({
        type: 'Zařízení',
        title: d.name,
        sub: [client ? client.name : '', V.typeLabel(d.type), d.serial, d.location].filter(Boolean).join(' · '),
        hash: '#/zarizeni/' + d.id
      });
    });
    V.db.inspections.forEach(function (i) {
      const d = V.deviceById(i.deviceId);
      const client = d ? V.clientById(d.clientId) : null;
      out.push({
        type: 'Revize',
        title: (V.INSPECTION_KINDS[i.kind] || 'Revize') + ': ' + (d ? d.name : 'Zařízení'),
        sub: [i.date, client ? client.name : '', i.reportNo, i.technician].filter(Boolean).join(' · '),
        hash: d ? '#/zarizeni/' + d.id : '#/revize'
      });
    });
    V.db.invoices.forEach(function (i) {
      out.push({
        type: 'Faktura',
        title: i.number + ' · ' + V.clientName(i.clientId),
        sub: [i.issueDate, V.INVOICE_STATUS[i.status] || i.status, V.h.money(V.invoiceTotals(i).total)].filter(Boolean).join(' · '),
        hash: '#/faktury',
        filter: { key: 'faktury', q: i.number }
      });
    });
    V.db.inquiries.forEach(function (i) {
      out.push({
        type: 'Poptávka',
        title: (i.company ? i.company + ' — ' : '') + i.name,
        sub: [i.received, i.email, i.phone].filter(Boolean).join(' · '),
        hash: '#/poptavky',
        filter: { key: 'poptavky', q: i.name }
      });
    });
    (V.db.tasks || []).forEach(function (t) {
      out.push({
        type: 'Úkol',
        title: t.title,
        sub: [t.done ? 'hotovo' : 'otevřeno', t.due, V.clientName(t.clientId),
          t.deviceId && V.deviceById(t.deviceId) ? V.deviceById(t.deviceId).name : '', t.note].filter(Boolean).join(' · '),
        hash: t.deviceId && V.deviceById(t.deviceId) ? '#/zarizeni/' + t.deviceId : '#/ukoly',
        filter: { key: 'ukoly', q: t.title }
      });
    });
    return out;
  }

  function isTyping(node) {
    if (!node) return false;
    return node.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName || '');
  }

  let dialog = null;

  function open() {
    if (!V.isUnlocked()) return;
    if (!dialog) {
      dialog = el('dialog', { id: 'quick-search', class: 'modal qs', 'aria-label': 'Rychlé vyhledávání' });
      document.body.appendChild(dialog);
    }
    dialog.className = 'modal qs';

    const input = el('input', { class: 'inp', type: 'search', placeholder: 'Hledat klienta, zařízení, fakturu, poptávku…', autocomplete: 'off', 'aria-label': 'Hledaný výraz' });
    const results = el('div', { class: 'qs-results', role: 'listbox', 'aria-label': 'Výsledky hledání' });
    const hint = el('p', { class: 'hintline', text: 'Tip: klávesa / otevře toto hledání, Esc zavře.' });

    const form = el('form', { novalidate: true }, [
      el('div', { class: 'm-head' }, [
        el('div', {}, [
          el('p', { class: 'm-title', text: 'Rychlé vyhledávání' }),
          el('p', { class: 'hintline', text: 'Prochází celou evidenci v tomto prohlížeči.' })
        ]),
        el('button', { type: 'button', class: 'abtn abtn-ghost abtn-sm', 'aria-label': 'Zavřít', onclick: function () { dialog.close(); } }, V.icon('x'))
      ]),
      el('div', { class: 'm-body' }, [input, results, hint])
    ]);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      const first = results.querySelector('button');
      if (first) first.click();
    });

    input.addEventListener('input', function () { draw(input.value, results); });
    input.addEventListener('keydown', function (ev) {
      if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
      const items = Array.prototype.slice.call(results.querySelectorAll('button'));
      if (!items.length) return;
      ev.preventDefault();
      const at = items.indexOf(document.activeElement);
      const next = ev.key === 'ArrowDown' ? (at + 1) % items.length : (at - 1 + items.length) % items.length;
      items[next].focus();
    });

    dialog.replaceChildren(form);
    dialog.showModal();
    draw('', results);
    setTimeout(function () { input.focus(); }, 40);
  }

  function draw(query, results) {
    const q = fold(query).trim();
    const all = buildIndex();
    const found = (q ? all.filter(function (item) {
      return fold(item.type + ' ' + item.title + ' ' + item.sub).indexOf(q) >= 0;
    }) : all.filter(function (item) { return item.type === 'Klient' || item.type === 'Zařízení'; })).slice(0, 40);

    if (!found.length) {
      results.replaceChildren(el('p', { class: 'a-sub', style: 'margin:0', text: 'Nic nenalezeno. Zkuste jiný výraz.' }));
      return;
    }

    results.replaceChildren.apply(results, found.map(function (item) {
      return el('button', { type: 'button', class: 'qs-item', role: 'option', onclick: function () {
        if (item.filter && V.filters && V.filters[item.filter.key]) V.filters[item.filter.key].q = item.filter.q;
        dialog.close();
        V.go(item.hash);
      } }, [
        el('span', { class: 'qs-type', text: item.type }),
        el('span', { class: 'qs-title', text: item.title }),
        el('span', { class: 'qs-sub', text: item.sub || '' })
      ]);
    }));
  }

  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && String(ev.key).toLowerCase() === 'k') {
      ev.preventDefault();
      open();
      return;
    }
    if (ev.key === '/' && !isTyping(ev.target) && !(dialog && dialog.open)) {
      ev.preventDefault();
      open();
    }
  });

  V.quickSearch = open;
  V.actions = V.actions || {};
  V.actions['quick-search'] = function () { open(); };

})(window.VTZ = window.VTZ || {});
