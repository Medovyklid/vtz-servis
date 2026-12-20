/* ==========================================================================
   Administrace VTZ SERVIS — formuláře, editory a faktura
   ========================================================================== */
(function (V) {
  'use strict';

  const H = V.h;
  const el = V.el;
  const forms = (V.forms = {});

  function readForm(form) {
    const fd = new FormData(form);
    return function (name) {
      const value = fd.get(name);
      return value == null ? '' : String(value).trim();
    };
  }

  function require_(value, message) {
    if (!value) throw new Error(message);
    return value;
  }

  /* --------------------------------- klient -------------------------------- */

  forms.client = function (id) {
    const existing = id ? V.clientById(id) : null;
    if (id && !existing) return;
    const c = existing || {};

    const body = el('div', { class: 'grid-2' }, [
      V.field('Název klienta', V.input('name', c.name, { req: true, ph: 'SVJ Radimovická 1773 nebo Firma s.r.o.' }), { req: true, span2: true }),
      V.field('IČO', V.input('ico', c.ico, { ph: '12345678' })),
      V.field('DIČ', V.input('dic', c.dic, { ph: 'CZ12345678' })),
      V.field('Ulice a číslo', V.input('street', c.street, { ph: 'Radimovická 1773/15' }), { span2: true }),
      V.field('Město a PSČ', V.input('city', c.city, { ph: '149 00 Praha 4' })),
      V.field('Kontaktní osoba', V.input('contact', c.contact, { ph: 'Jméno a příjmení' })),
      V.field('Telefon', V.input('phone', c.phone, { type: 'tel', ph: '+420 …' })),
      V.field('E-mail', V.input('email', c.email, { type: 'email', ph: 'jmeno@firma.cz' })),
      V.field('Poznámka', V.textarea('note', c.note, { ph: 'Přístup do objektu, zvláštnosti, dohody…' }), { span2: true })
    ]);

    V.openModal({
      title: existing ? 'Upravit klienta' : 'Nový klient',
      wide: true,
      body: body,
      onSave: function (form) {
        const get = readForm(form);
        const name = require_(get('name'), 'Vyplňte název klienta.');
        const data = {
          name: name,
          ico: get('ico'),
          dic: get('dic'),
          street: get('street'),
          city: get('city'),
          contact: get('contact'),
          phone: get('phone'),
          email: get('email'),
          note: get('note')
        };
        if (existing) {
          Object.assign(existing, data);
          V.log('Upraven klient: ' + name);
        } else {
          V.db.clients.push(Object.assign({ id: H.uid('cli'), createdAt: new Date().toISOString() }, data));
          V.log('Nový klient: ' + name);
        }
        if (!V.saveDB()) throw new Error('Data se nepodařilo uložit.');
        V.toast(existing ? 'Klient upraven.' : 'Klient přidán.');
      }
    });
  };

  forms.deleteClient = function (id) {
    const client = V.clientById(id);
    if (!client) return;
    const devices = V.db.devices.filter(function (d) { return d.clientId === id; });
    const invoices = V.db.invoices.filter(function (i) { return i.clientId === id; });
    if (devices.length || invoices.length) {
      V.openModal({
        title: 'Klienta nelze smazat',
        submit: 'Rozumím',
        cancel: 'Zavřít',
        body: [el('p', {
          class: 'a-sub',
          style: 'margin:0',
          text: 'U klienta je ' + devices.length + ' zařízení a ' + invoices.length + ' faktur. Nejdřív je přesuňte k jinému klientovi nebo smažte — jinak by v evidenci zůstaly osiřelé záznamy.'
        })],
        onSave: function () { }
      });
      return;
    }
    V.confirmAction('Smazat klienta?', 'Smaže se „' + client.name + '“. Tuto akci nelze vrátit.', 'Smazat', function () {
      V.db.clients = V.db.clients.filter(function (c) { return c.id !== id; });
      V.log('Smazán klient: ' + client.name);
      V.saveDB();
      V.toast('Klient smazán.');
      V.go('#/klienti');
    });
  };

  /* -------------------------------- zařízení ------------------------------- */

  forms.device = function (id, prefillClientId) {
    const existing = id ? V.deviceById(id) : null;
    if (id && !existing) return;
    if (!V.db.clients.length) {
      V.toast('Nejdřív založte klienta — zařízení se k němu přiřazuje.', true);
      return;
    }

    const d = existing || { type: 'tlak', clientId: prefillClientId || '', attrs: {} };
    let attrs = Object.assign({}, d.attrs || {});

    const clientSel = V.select('clientId', V.db.clients.map(function (c) { return [c.id, c.name]; }), d.clientId, { req: true });
    const typeSel = V.select('type', V.TYPES.map(function (t) { return [t.id, t.label]; }), d.type || 'tlak', { req: true });
    const tplSel = el('select', { class: 'sel', name: 'template' });
    const attrBox = el('div', { class: 'grid-2 span-2' });
    const nameInput = V.input('name', d.name, { req: true, ph: 'Kotel Buderus Logano G125' });
    const intervalInput = V.input('interval', d.interval != null ? d.interval : 12, { type: 'number', min: 1, max: 120 });
    const lastInput = V.input('lastInspection', d.lastInspection, { type: 'date' });
    const nextInput = V.input('nextDue', d.nextDue, { type: 'date' });

    let intervalTouched = false;
    let lastName = d.name || '';

    function fillAttrs(templateId) {
      const tpl = V.templateOf(typeSel.value, templateId);
      attrBox.replaceChildren.apply(attrBox, tpl ? tpl.fields.map(function (fieldName) {
        return V.field(fieldName, el('input', { class: 'inp', 'data-attr': fieldName, value: attrs[fieldName] || '' }));
      }) : []);
    }

    function fillTemplates(typeId, templateId) {
      const type = V.typeOf(typeId) || V.TYPES[0];
      tplSel.replaceChildren.apply(tplSel, type.templates.map(function (tpl) {
        return el('option', { value: tpl.id, selected: tpl.id === templateId }, tpl.label);
      }));
      fillAttrs(tplSel.value);
    }

    function syncFromTemplate() {
      const tpl = V.templateOf(typeSel.value, tplSel.value);
      if (!tpl) return;
      if (!nameInput.value || nameInput.value === lastName) {
        nameInput.value = tpl.label;
        lastName = tpl.label;
      }
      if (!intervalTouched) intervalInput.value = tpl.interval;
    }

    intervalInput.addEventListener('input', function () { intervalTouched = true; });
    tplSel.addEventListener('change', function () { fillAttrs(tplSel.value); syncFromTemplate(); });
    typeSel.addEventListener('change', function () {
      attrs = {};
      intervalTouched = false;
      fillTemplates(typeSel.value, null);
      syncFromTemplate();
    });

    fillTemplates(d.type, d.template);
    if (!existing) syncFromTemplate();

    const body = el('div', { class: 'grid-2' }, [
      V.field('Klient', clientSel, { req: true }),
      V.field('Druh VTZ', typeSel, { req: true }),
      V.field('Šablona zařízení', tplSel, { hint: 'Šablona předvyplní název, interval a typické parametry.' }),
      V.field('Název zařízení', nameInput, { req: true }),
      V.field('Výrobce', V.input('manufacturer', d.manufacturer, { ph: 'Buderus' })),
      V.field('Model / typ', V.input('model', d.model)),
      V.field('Výrobní číslo', V.input('serial', d.serial)),
      V.field('Rok výroby', V.input('year', d.year, { type: 'number', min: 1900, max: 2100 })),
      V.field('Umístění v objektu', V.input('location', d.location, { ph: 'Kotelna, 1. NP' }), { span2: true }),
      attrBox,
      V.field('Datum uvedení do provozu', V.input('commissioned', d.commissioned, { type: 'date' })),
      V.field('Poslední revize', lastInput, { type: 'date' }),
      V.field('Interval [měsíce]', intervalInput, { hint: 'Orientační — upravte podle druhu, kategorie a provozních podmínek.' }),
      V.field('Příští termín', nextInput, { hint: 'Nechte prázdné a doplní se z data revize a intervalu.' }),
      V.field('Poznámka', V.textarea('note', d.note, { ph: 'Zvláštnosti, historie, co je potřeba dořešit…' }), { span2: true })
    ]);

    V.openModal({
      title: existing ? 'Upravit zařízení' : 'Nové zařízení',
      subtitle: 'Jedno zařízení = jedna karta. Karta je základ evidence i podklad pro fakturu.',
      wide: true,
      body: body,
      onSave: function (form) {
        const get = readForm(form);
        const data = {
          clientId: require_(get('clientId'), 'Vyberte klienta.'),
          name: require_(get('name'), 'Vyplňte název zařízení.'),
          type: get('type'),
          template: get('template'),
          manufacturer: get('manufacturer'),
          model: get('model'),
          serial: get('serial'),
          year: get('year'),
          location: get('location'),
          commissioned: get('commissioned'),
          lastInspection: get('lastInspection'),
          interval: Number(get('interval')) || null,
          nextDue: get('nextDue'),
          note: get('note'),
          attrs: {}
        };
        attrBox.querySelectorAll('[data-attr]').forEach(function (input) {
          data.attrs[input.dataset.attr] = input.value.trim();
        });
        if (!data.nextDue && data.lastInspection && data.interval) {
          data.nextDue = H.addMonths(data.lastInspection, data.interval);
        }
        if (existing) {
          Object.assign(existing, data);
          V.log('Upraveno zařízení: ' + data.name);
        } else {
          V.db.devices.push(Object.assign({ id: H.uid('dev'), createdAt: new Date().toISOString() }, data));
          V.log('Nové zařízení: ' + data.name);
        }
        if (!V.saveDB()) throw new Error('Data se nepodařilo uložit.');
        V.toast(existing ? 'Zařízení upraveno.' : 'Zařízení přidáno.');
      }
    });
  };

  forms.duplicateDevice = function (id) {
    const device = V.deviceById(id);
    if (!device) return;
    const copy = Object.assign({}, device, {
      id: H.uid('dev'),
      createdAt: new Date().toISOString(),
      name: device.name + ' (kopie)',
      serial: device.serial ? device.serial + '-K' : ''
    });
    V.db.devices.push(copy);
    V.log('Zduplikováno zařízení: ' + copy.name);
    if (!V.saveDB()) return;
    V.toast('Zařízení zduplikováno — upravte výrobní číslo a název.');
    V.go('#/zarizeni/' + copy.id);
  };

  forms.deleteDevice = function (id) {
    const device = V.deviceById(id);
    if (!device) return;
    const inspections = V.db.inspections.filter(function (i) { return i.deviceId === id; });
    V.confirmAction(
      'Smazat zařízení?',
      'Smaže se „' + device.name + '“' + (inspections.length ? ' a ' + inspections.length + ' navázaných revizí' : '') + '. Tuto akci nelze vrátit.',
      'Smazat',
      function () {
        V.db.devices = V.db.devices.filter(function (d) { return d.id !== id; });
        V.db.inspections = V.db.inspections.filter(function (i) { return i.deviceId !== id; });
        V.log('Smazáno zařízení: ' + device.name);
        V.saveDB();
        V.toast('Zařízení smazáno.');
      }
    );
  };

  /* --------------------------------- revize -------------------------------- */

  forms.inspection = function (id, prefillDeviceId) {
    const existing = id ? V.db.inspections.find(function (i) { return i.id === id; }) : null;
    if (id && !existing) return;
    if (!V.db.devices.length) {
      V.toast('Nejdřív založte zařízení.', true);
      return;
    }

    const rec = existing || {
      date: H.todayISO(),
      kind: 'revize',
      result: 'ok',
      deviceId: prefillDeviceId || V.db.devices[0].id
    };

    const deviceSel = V.select('deviceId', V.db.devices.map(function (d) {
      return [d.id, V.clientName(d.clientId) + ' — ' + d.name];
    }), rec.deviceId, { req: true });

    const dateInput = V.input('date', rec.date, { type: 'date', req: true });
    const nextInput = V.input('nextDate', rec.nextDate, { type: 'date' });
    const techInput = V.input('technician', rec.technician || V.db.settings.technician, { ph: 'Petr Peřina' });

    function suggestNext() {
      const device = V.deviceById(deviceSel.value);
      if (device && device.interval && dateInput.value) {
        nextInput.value = H.addMonths(dateInput.value, device.interval);
      }
    }

    deviceSel.addEventListener('change', suggestNext);
    dateInput.addEventListener('change', suggestNext);

    const body = el('div', { class: 'grid-2' }, [
      V.field('Zařízení', deviceSel, { req: true, span2: true }),
      V.field('Datum', dateInput, { req: true }),
      V.field('Druh úkonu', V.select('kind', Object.keys(V.INSPECTION_KINDS).map(function (k) { return [k, V.INSPECTION_KINDS[k]]; }), rec.kind)),
      V.field('Výsledek', V.select('result', Object.keys(V.INSPECTION_RESULTS).map(function (k) { return [k, V.INSPECTION_RESULTS[k]]; }), rec.result)),
      V.field('Revizní technik', techInput),
      V.field('Číslo zprávy', V.input('reportNo', rec.reportNo, { ph: 'R-2026-018' })),
      V.field('Příští termín', nextInput, { hint: 'Předvyplní se podle intervalu zařízení.' }),
      V.field('Poznámka', V.textarea('note', rec.note, { ph: 'Zjištění, výhrady, co doplnit…' }), { span2: true })
    ]);

    V.openModal({
      title: existing ? 'Upravit revizi' : 'Nová revize / prohlídka',
      wide: true,
      body: body,
      onSave: function (form) {
        const get = readForm(form);
        const data = {
          deviceId: require_(get('deviceId'), 'Vyberte zařízení.'),
          date: require_(get('date'), 'Vyplňte datum.'),
          kind: get('kind'),
          result: get('result'),
          technician: get('technician'),
          reportNo: get('reportNo'),
          nextDate: get('nextDate'),
          note: get('note')
        };
        const device = V.deviceById(data.deviceId);
        if (device) {
          if (!data.nextDate && device.interval) data.nextDate = H.addMonths(data.date, device.interval);
          device.lastInspection = data.date;
          device.nextDue = data.nextDate;
        }
        if (existing) {
          Object.assign(existing, data);
          V.log('Upravena revize: ' + (device ? device.name : '') + ' (' + data.date + ')');
        } else {
          V.db.inspections.push(Object.assign({ id: H.uid('rev'), createdAt: new Date().toISOString() }, data));
          V.log('Nová revize: ' + (device ? device.name : '') + ' (' + data.date + ')');
        }
        if (!V.saveDB()) throw new Error('Data se nepodařilo uložit.');
        V.toast(existing ? 'Revize upravena.' : 'Revize zapsána.');
      }
    });
  };

  forms.deleteInspection = function (id) {
    const rec = V.db.inspections.find(function (i) { return i.id === id; });
    if (!rec) return;
    V.confirmAction('Smazat záznam revize?', 'Záznam z ' + H.fmtDate(rec.date) + ' se odstraní z evidence. Termín zařízení se tím nezmění.', 'Smazat', function () {
      V.db.inspections = V.db.inspections.filter(function (i) { return i.id !== id; });
      V.log('Smazána revize z ' + rec.date);
      V.saveDB();
      V.toast('Revize smazána.');
    });
  };

  /* -------------------------- protokol o revizi ----------------------------- */

  forms.inspectionDoc = function (insp) {
    const s = V.db.settings;
    const device = V.deviceById(insp.deviceId) || {};
    const client = V.clientById(device.clientId) || {};
    const attrs = device.attrs || {};
    const params = Object.keys(attrs).map(function (key) {
      return '<div><span>' + H.esc(key) + '</span><b>' + H.esc(attrs[key]) + '</b></div>';
    }).join('');
    const kind = V.INSPECTION_KINDS[insp.kind] || insp.kind || '—';
    const result = V.INSPECTION_RESULTS[insp.result] || insp.result || '—';
    const template = V.templateOf(device.type, device.template);
    const deviceType = template ? template.label : V.typeLabel(device.type);

    return el('div', { class: 'rep inv', html:
      '<div class="rep-top">' +
        '<div>' +
          '<div class="inv-brand">' + H.esc(s.supplierName) + '<small>Odborná správa vyhrazených technických zařízení</small></div>' +
          '<div class="rep-addr">' + H.esc(s.supplierStreet) + '<br>' + H.esc(s.supplierCity) + '<br>' +
            'IČO: ' + H.esc(s.supplierIco) + (s.supplierDic ? '<br>DIČ: ' + H.esc(s.supplierDic) : '') + '</div>' +
        '</div>' +
        '<div class="inv-doc"><b>ZÁZNAM O ČINNOSTI</b><span>' + H.esc(kind) + '</span>' +
          (insp.reportNo ? '<span style="margin-top:6px">č. zprávy ' + H.esc(insp.reportNo) + '</span>' : '') + '</div>' +
      '</div>' +
      '<h1 class="rep-title">' + H.esc(device.name || 'Zařízení') + '</h1>' +
      '<div class="rep-cols">' +
        '<div><p class="inv-h">Provozovatel / objekt</p><p class="inv-strong">' + H.esc(client.name || '—') + '</p>' +
          '<p>' + H.esc(client.street || '') + (client.street ? '<br>' : '') + H.esc(client.city || '') + '</p>' +
          (client.ico ? '<p>IČO: ' + H.esc(client.ico) + '</p>' : '') + '</div>' +
        '<div><p class="inv-h">Zařízení</p>' +
          '<p>Druh: ' + H.esc(deviceType) + '</p>' +
          '<p>Výrobce: ' + H.esc(device.manufacturer || '—') + ' · model: ' + H.esc(device.model || '—') + '</p>' +
          '<p>Výrobní číslo: ' + H.esc(device.serial || '—') + '</p>' +
          '<p>Umístění: ' + H.esc(device.location || '—') + '</p>' +
          (device.commissioned ? '<p>Uvedeno do provozu: ' + H.esc(device.commissioned) + '</p>' : '') + '</div>' +
      '</div>' +
      (params ? '<div class="rep-params"><p class="inv-h">Technické parametry</p>' + params + '</div>' : '') +
      '<table class="inv-table rep-table"><thead><tr>' +
        '<th>Datum</th><th>Druh úkonu</th><th>Výsledek</th><th>Revizní technik</th><th>Číslo zprávy</th><th>Příští termín</th>' +
        '</tr></thead><tbody><tr>' +
        '<td>' + H.esc(H.fmtDate(insp.date)) + '</td>' +
        '<td>' + H.esc(kind) + '</td>' +
        '<td>' + H.esc(result) + '</td>' +
        '<td>' + H.esc(insp.technician || s.technician || '—') + '</td>' +
        '<td>' + H.esc(insp.reportNo || '—') + '</td>' +
        '<td>' + H.esc(H.fmtDate(insp.nextDate || V.deviceDue(device))) + '</td>' +
        '</tr></tbody></table>' +
      '<div class="rep-find"><p class="inv-h">Zjištění a doporučení</p>' +
        '<div class="rep-box">' + H.esc(insp.note || 'Bez připomínek.') + '</div></div>' +
      '<p class="rep-note">Tento záznam dokládá provedenou činnost a je součástí evidence zařízení. Nenahrazuje dokumentaci ani osvědčení vyžadované právními předpisy.</p>' +
      '<div class="rep-sign">' +
        '<div><span>Zhotovil / revizní technik</span><i></i><small>' + H.esc(insp.technician || s.technician || '') + '</small></div>' +
        '<div><span>Zástupce provozovatele</span><i></i><small>jméno, podpis</small></div>' +
      '</div>' +
      '<div class="inv-foot"><span>' + H.esc(s.supplierName) + ' · IČO ' + H.esc(s.supplierIco) + '</span>' +
        '<span>' + H.esc(s.supplierWeb || '') + '</span></div>'
    });
  };

  forms.printInspection = function (insp) {
    const area = document.getElementById('print-area');
    if (!area) return;
    area.replaceChildren(forms.inspectionDoc(insp));
    setTimeout(function () { window.print(); }, 80);
  };

  forms.previewInspection = function (id) {
    const insp = V.db.inspections.find(function (i) { return i.id === id; });
    if (!insp) return;
    const device = V.deviceById(insp.deviceId);
    V.openModal({
      title: 'Záznam o činnosti',
      subtitle: device ? device.name + ' · ' + H.fmtDate(insp.date) : H.fmtDate(insp.date),
      wide: true,
      submit: 'Vytisknout / PDF',
      body: el('div', { class: 'inv-preview' }, forms.inspectionDoc(insp)),
      onSave: function () {
        forms.printInspection(insp);
        return false;
      }
    });
  };

  /* ---------------------------- pasport zařízení --------------------------- */

  forms.passportDoc = function (clientId) {
    const s = V.db.settings;
    const c = V.clientById(clientId) || {};
    const devices = V.db.devices.filter(function (d) { return d.clientId === clientId; })
      .sort(function (a, b) { return String(V.deviceDue(a) || '9999').localeCompare(String(V.deviceDue(b) || '9999')); });
    const counts = { ok: 0, soon: 0, over: 0, none: 0 };
    devices.forEach(function (d) { counts[V.deviceStatus(d).key]++; });

    const rows = devices.map(function (d) {
      const status = V.deviceStatus(d);
      return '<tr>' +
        '<td>' + H.esc(d.name) + '<small>' + H.esc(V.typeLabel(d.type)) + (d.model ? ' · ' + H.esc(d.model) : '') + '</small></td>' +
        '<td>' + H.esc(d.serial || '—') + '</td>' +
        '<td>' + H.esc(d.location || '—') + '</td>' +
        '<td>' + H.esc(H.fmtDate(d.lastInspection)) + '</td>' +
        '<td>' + H.esc(d.interval ? d.interval + ' měs.' : '—') + '</td>' +
        '<td><b>' + H.esc(H.fmtDate(V.deviceDue(d))) + '</b></td>' +
        '<td>' + H.esc(status.label) + '</td>' +
        '</tr>';
    }).join('');

    return el('div', { class: 'rep inv', html:
      '<div class="rep-top">' +
        '<div>' +
          '<div class="inv-brand">' + H.esc(s.supplierName) + '<small>Odborná správa vyhrazených technických zařízení</small></div>' +
          '<div class="rep-addr">' + H.esc(s.supplierStreet) + '<br>' + H.esc(s.supplierCity) + '<br>' +
            'IČO: ' + H.esc(s.supplierIco) + '</div>' +
        '</div>' +
        '<div class="inv-doc"><b>PASPORT ZAŘÍZENÍ</b><span>stav k ' + H.esc(H.fmtDate(H.todayISO())) + '</span></div>' +
      '</div>' +
      '<h1 class="rep-title">' + H.esc(c.name || 'Klient') + '</h1>' +
      '<div class="rep-cols">' +
        '<div><p class="inv-h">Provozovatel</p>' +
          '<p class="inv-strong">' + H.esc(c.name || '—') + '</p>' +
          '<p>' + H.esc(c.street || '') + (c.street ? '<br>' : '') + H.esc(c.city || '') + '</p>' +
          (c.ico ? '<p>IČO: ' + H.esc(c.ico) + '</p>' : '') + '</div>' +
        '<div><p class="inv-h">Kontakt</p><p>' + H.esc(c.contact || '—') + '</p>' +
          '<p>' + H.esc(c.phone || '') + (c.phone && c.email ? '<br>' : '') + H.esc(c.email || '') + '</p></div>' +
        '<div><p class="inv-h">Souhrn</p>' +
          '<p>Celkem ' + devices.length + ' zařízení</p>' +
          '<p>V termínu ' + counts.ok + ' · do 30 dnů ' + counts.soon + ' · po termínu ' + counts.over + '</p>' +
          '<p>Bez termínu ' + counts.none + '</p></div>' +
      '</div>' +
      (devices.length ?
        '<table class="inv-table rep-table pas-table"><thead><tr>' +
          '<th>Zařízení</th><th>Výrobní číslo</th><th>Umístění</th><th>Poslední</th><th>Interval</th><th>Příští termín</th><th>Stav</th>' +
          '</tr></thead><tbody>' + rows + '</tbody></table>' :
        '<p class="a-sub" style="margin-top:18px">U tohoto klienta zatím nejsou evidovaná žádná zařízení.</p>') +
      '<p class="rep-note">Pasport je přehledem evidence zařízení a plánovaných termínů. Nenahrazuje projektovou dokumentaci ani osvědčení vyžadované právními předpisy.</p>' +
      '<div class="inv-foot"><span>' + H.esc(s.supplierName) + ' · IČO ' + H.esc(s.supplierIco) + '</span>' +
        '<span>' + H.esc(s.supplierWeb || '') + '</span></div>'
    });
  };

  forms.printPassport = function (clientId) {
    const area = document.getElementById('print-area');
    if (!area) return;
    area.replaceChildren(forms.passportDoc(clientId));
    setTimeout(function () { window.print(); }, 80);
  };

  forms.previewPassport = function (clientId) {
    const c = V.clientById(clientId);
    if (!c) return;
    V.openModal({
      title: 'Pasport zařízení',
      subtitle: c.name + ' · tisknutelný přehled všech zařízení',
      wide: true,
      submit: 'Vytisknout / PDF',
      body: el('div', { class: 'inv-preview' }, forms.passportDoc(clientId)),
      onSave: function () {
        forms.printPassport(clientId);
        return false;
      }
    });
  };

  /* -------------------------- pasport jednoho zařízení ---------------------- */

  forms.devicePassportDoc = function (deviceId) {
    const d = V.deviceById(deviceId);
    if (!d) return null;
    const s = V.db.settings;
    const status = V.deviceStatus(d);
    const due = V.deviceDue(d);
    const client = V.clientById(d.clientId) || {};
    const type = V.typeOf(d.type);
    const inspections = V.db.inspections.filter(function (i) { return i.deviceId === deviceId; })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    const attrs = d.attrs || {};
    const attrRows = Object.keys(attrs).filter(function (k) { return attrs[k]; }).map(function (k) {
      return '<tr><th>' + H.esc(k) + '</th><td>' + H.esc(attrs[k]) + '</td></tr>';
    }).join('');

    const history = inspections.length
      ? '<table class="inv-table rep-table"><thead><tr><th>Datum</th><th>Činnost</th><th>Výsledek</th><th>Číslo zprávy</th><th>Technik</th><th>Poznámka</th></tr></thead><tbody>' +
        inspections.map(function (i) {
          return '<tr><td>' + H.esc(H.fmtDate(i.date)) + '</td><td>' + H.esc(V.INSPECTION_KINDS[i.kind] || i.kind || '—') + '</td>' +
            '<td>' + H.esc(V.INSPECTION_RESULTS[i.result] || i.result || '—') + '</td><td>' + H.esc(i.reportNo || '—') + '</td>' +
            '<td>' + H.esc(i.technician || '—') + '</td><td>' + H.esc(i.note || '') + '</td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="a-sub" style="margin-top:10px">U zařízení zatím není evidovaná žádná činnost.</p>';

    return el('div', { class: 'rep inv', html:
      '<div class="rep-top">' +
        '<div><div class="inv-brand">' + H.esc(s.supplierName) + '<small>Odborná správa vyhrazených technických zařízení</small></div>' +
        '<div class="rep-addr">' + H.esc(s.supplierStreet) + '<br>' + H.esc(s.supplierCity) + '<br>IČO: ' + H.esc(s.supplierIco) + '</div></div>' +
        '<div class="inv-doc"><b> PASPORT ZAŘÍZENÍ</b><span>stav k ' + H.esc(H.fmtDate(H.todayISO())) + '</span></div>' +
      '</div>' +
      '<h1 class="rep-title">' + H.esc(d.name) + '</h1>' +
      '<div class="rep-cols">' +
        '<div><p class="inv-h">Provozovatel</p><p class="inv-strong">' + H.esc(client.name || '—') + '</p>' +
          '<p>' + H.esc([client.street, client.city].filter(Boolean).join(', ')) + '</p>' +
          (client.ico ? '<p>IČO: ' + H.esc(client.ico) + '</p>' : '') + '</div>' +
        '<div><p class="inv-h">Termín</p><p><b>' + H.esc(due ? H.fmtDate(due) : 'Nenastaven') + '</b></p>' +
          '<p>' + H.esc(status.label) + '</p>' +
          '<p>Interval: ' + H.esc(d.interval ? d.interval + ' měsíců' : '—') + '</p></div>' +
        '<div><p class="inv-h">Identifikace</p><p>' + H.esc(type ? type.label : (d.type || '—')) + '</p>' +
          '<p>Výrobní číslo: ' + H.esc(d.serial || '—') + '</p>' +
          '<p>Umístění: ' + H.esc(d.location || '—') + '</p></div>' +
      '</div>' +
      (attrRows ? '<h2 class="inv-h" style="margin-top:18px">Technické parametry</h2><table class="inv-table rep-table"><tbody>' + attrRows + '</tbody></table>' : '') +
      '<h2 class="inv-h" style="margin-top:18px">Historie činností (' + inspections.length + ')</h2>' + history +
      (d.note ? '<p class="rep-note">Poznámka: ' + H.esc(d.note) + '</p>' : '') +
      '<p class="rep-note">Pasport je přehledem evidence a plánovaných termínů. Nenahrazuje projektovou dokumentaci ani osvědčení vyžadované právními předpisy.</p>' +
      '<div class="inv-foot"><span>' + H.esc(s.supplierName) + ' · IČO ' + H.esc(s.supplierIco) + '</span>' +
        '<span>' + H.esc(s.technician || '') + '</span></div>'
    });
  };

  forms.printDevicePassport = function (deviceId) {
    const area = document.getElementById('print-area');
    const doc = forms.devicePassportDoc(deviceId);
    if (!area || !doc) return;
    area.replaceChildren(doc);
    setTimeout(function () { window.print(); }, 80);
  };

  forms.previewDevicePassport = function (deviceId) {
    const d = V.deviceById(deviceId);
    if (!d) return;
    V.openModal({
      title: 'Pasport zařízení',
      subtitle: d.name + ' · tisknutelný přehled parametrů a historie',
      wide: true,
      submit: 'Vytisknout / PDF',
      body: el('div', { class: 'inv-preview' }, forms.devicePassportDoc(deviceId)),
      onSave: function () { forms.printDevicePassport(deviceId); return false; }
    });
  };

  /* --------------------------------- úkoly --------------------------------- */

  V.TASK_PRIORITY = { high: 'Vysoká', normal: 'Normální', low: 'Nízká' };

  forms.task = function (id, prefill) {
    const existing = id ? (V.db.tasks || []).find(function (t) { return t.id === id; }) : null;
    if (id && !existing) return;
    const t = existing || Object.assign({ title: '', due: H.todayISO(), priority: 'normal', clientId: '', deviceId: '', note: '', done: false }, prefill || {});

    const title = V.input('title', t.title, { req: true, ph: 'Co je třeba udělat?' });
    const due = V.input('due', t.due || '', { type: 'date' });
    const priority = V.select('priority', Object.keys(V.TASK_PRIORITY).map(function (k) { return [k, V.TASK_PRIORITY[k]]; }), t.priority || 'normal');
    const client = V.select('clientId', [['', 'Bez vazby na klienta']].concat(V.db.clients.map(function (c) { return [c.id, c.name]; })), t.clientId || '');
    const device = el('select', { class: 'sel', name: 'deviceId' });
    const note = V.textarea('note', t.note || '', { rows: 4, ph: 'Detail, kontakt, číslo objednávky…' });

    function fillDevices(clientId, selected) {
      const list = V.db.devices.filter(function (d) { return !clientId || d.clientId === clientId; });
      device.replaceChildren.apply(device, [['', 'Bez vazby na zařízení']].concat(list.map(function (d) {
        return [d.id, d.name + (d.serial ? ' · ' + d.serial : '')];
      })).map(function (pair) {
        return el('option', { value: pair[0], selected: pair[0] === selected }, pair[1]);
      }));
    }
    fillDevices(t.clientId || '', t.deviceId || '');
    client.addEventListener('change', function () { fillDevices(client.value, ''); });

    V.openModal({
      title: existing ? 'Upravit úkol' : 'Nový úkol',
      subtitle: 'Úkol lze navázat na klienta i konkrétní zařízení. S termínem se zobrazí v kalendáři.',
      body: el('div', { class: 'stack' }, [
        V.field('Úkol', title, { req: true }),
        el('div', { class: 'grid-2' }, [
          V.field('Termín', due),
          V.field('Priorita', priority)
        ]),
        el('div', { class: 'grid-2' }, [
          V.field('Klient', client),
          V.field('Zařízení', device, { hint: 'Úkol se pak ukáže i na kartě stroje.' })
        ]),
        V.field('Poznámka', note)
      ]),
      onSave: function () {
        const data = {
          title: title.value.trim(),
          due: due.value || '',
          priority: priority.value,
          clientId: client.value,
          deviceId: device.value,
          note: note.value.trim(),
          done: existing ? existing.done : false
        };
        if (!data.clientId && data.deviceId) {
          const dev = V.deviceById(data.deviceId);
          if (dev) data.clientId = dev.clientId;
        }
        if (!data.title) { V.toast('Vyplňte název úkolu.', true); return false; }
        if (existing) Object.assign(existing, data);
        else (V.db.tasks = V.db.tasks || []).push(Object.assign({ id: H.uid('tsk'), createdAt: new Date().toISOString() }, data));
        V.saveDB();
        V.toast(existing ? 'Úkol upraven.' : 'Úkol přidán.');
        V.render();
        return true;
      }
    });
  };

  forms.deleteTask = function (id) {
    const task = (V.db.tasks || []).find(function (t) { return t.id === id; });
    if (!task) return;
    V.confirmAction('Smazat úkol?', 'Úkol „' + task.title + '“ se odstraní z evidence.', 'Smazat', function () {
      V.db.tasks = (V.db.tasks || []).filter(function (t) { return t.id !== id; });
      V.saveDB();
      V.toast('Úkol smazán.');
      V.render();
    });
  };

  /* ---------------------------- štítek zařízení ---------------------------- */

  forms.deviceLabelDoc = function (deviceId) {
    const d = V.deviceById(deviceId);
    if (!d) return null;
    const s = V.db.settings;
    const due = V.deviceDue(d);
    const payload = [
      'VTZ-SERVIS',
      'ID=' + d.id,
      'NAME=' + H.fold(d.name),
      'SER=' + H.fold(d.serial || '—'),
      'DUE=' + (due || '—')
    ].join(' | ');
    let qr = '';
    try {
      if (typeof window.qrcode === 'function') {
        const q = window.qrcode(0, 'M');
        q.addData(payload);
        q.make();
        qr = q.createSvgTag(2, 0);
      }
    } catch (e) { qr = ''; }

    return el('div', { class: 'devlabel', html:
      '<div class="dl-top"><b>' + H.esc(s.supplierName) + '</b><span>ŠTÍTEK ZAŘÍZENÍ</span></div>' +
      '<div class="dl-main">' +
        '<div class="dl-info">' +
          '<p class="dl-name">' + H.esc(d.name) + '</p>' +
          '<p class="dl-client">' + H.esc(V.clientName(d.clientId)) + '</p>' +
          '<p class="dl-line"><span>Výrobní číslo</span><b>' + H.esc(d.serial || '—') + '</b></p>' +
          '<p class="dl-line"><span>Umístění</span><b>' + H.esc(d.location || '—') + '</b></p>' +
          '<p class="dl-line"><span>Příští termín</span><b>' + H.esc(H.fmtDateShort(due)) + '</b></p>' +
        '</div>' +
        (qr ? '<div class="dl-qr">' + qr + '</div>' : '') +
      '</div>' +
      '<div class="dl-foot">ID ' + H.esc(d.id) + ' · ' + H.esc(V.typeLabel(d.type)) + '</div>'
    });
  };

  forms.printDeviceLabel = function (deviceId) {
    const area = document.getElementById('print-area');
    const doc = forms.deviceLabelDoc(deviceId);
    if (!area || !doc) return;
    area.replaceChildren(doc);
    setTimeout(function () { window.print(); }, 80);
  };

  forms.previewDeviceLabel = function (deviceId) {
    const d = V.deviceById(deviceId);
    if (!d) return;
    V.openModal({
      title: 'Štítek zařízení',
      subtitle: d.name + ' · vytiskněte a nalepte na zařízení',
      submit: 'Vytisknout',
      body: el('div', { class: 'label-preview' }, forms.deviceLabelDoc(deviceId)),
      onSave: function () { forms.printDeviceLabel(deviceId); return false; }
    });
  };

  /* ---------------------------- připomenutí -------------------------------- */

  forms.reminderDays = function () {
    const f = V.filters && V.filters.pripomenuti;
    return f ? Number(f.days) || 30 : 30;
  };

  forms.reminderOnlyLate = function () {
    const f = V.filters && V.filters.pripomenuti;
    return !!(f && f.onlyLate);
  };

  forms.reminderDevices = function (clientId) {
    const days = forms.reminderDays();
    const onlyLate = forms.reminderOnlyLate();
    return V.db.devices.filter(function (d) {
      if (clientId && d.clientId !== clientId) return false;
      const st = V.deviceStatus(d);
      if (st.key === 'over') return true;
      if (onlyLate) return false;
      return st.key === 'soon';
    }).map(function (d) {
      return { device: d, status: V.deviceStatus(d), due: V.deviceDue(d) };
    }).sort(function (a, b) {
      return String(a.due || '9999').localeCompare(String(b.due || '9999'));
    });
  };

  forms.reminderGroups = function () {
    const byClient = {};
    forms.reminderDevices().forEach(function (row) {
      const key = row.device.clientId || '_none';
      if (!byClient[key]) byClient[key] = [];
      byClient[key].push(row);
    });
    return Object.keys(byClient).map(function (id) {
      return { client: id === '_none' ? null : V.clientById(id), rows: byClient[id] };
    }).sort(function (a, b) {
      const an = a.client ? a.client.name : 'Bez klienta';
      const bn = b.client ? b.client.name : 'Bez klienta';
      return an.localeCompare(bn, 'cs');
    });
  };

  forms.reminderText = function (clientId) {
    const rows = forms.reminderDevices(clientId);
    if (!rows.length) return null;
    const client = clientId ? V.clientById(clientId) : null;
    const s = V.db.settings;
    const greeting = client && client.contact ? 'Dobrý den, ' + client.contact + ',' : 'Dobrý den,';
    const lines = rows.map(function (r) {
      const st = r.status;
      const note = st.key === 'over'
        ? 'termín uplynul dne ' + H.fmtDate(r.due)
        : 'termín dne ' + H.fmtDate(r.due) + ' (' + st.days + ' dnů)';
      return '- ' + r.device.name +
        (r.device.serial ? ' (v. č. ' + r.device.serial + ')' : '') +
        (r.device.location ? ' — ' + r.device.location : '') + ': ' + note + '.';
    });
    const body = [
      greeting,
      '',
      've Vaší evidenci zařízení se blíží nebo už uplynul termín odborné prohlídky:',
      '',
      lines.join('\n'),
      '',
      'Rád s Vámi termín prohlídky domluvím. Stačí odpovědět na tento e-mail nebo zavolat.',
      '',
      'S přáním pěkného dne,',
      s.supplierName || 'VTZ SERVIS',
      s.supplierPhone || ''
    ].filter(function (line, i, arr) { return !(line === '' && arr[i - 1] === ''); }).join('\n');
    return {
      subject: 'Připomenutí termínu revize VTZ' + (client ? ' — ' + client.name : ''),
      body: body
    };
  };

  forms.reminderMail = function (clientId) {
    const msg = forms.reminderText(clientId);
    if (!msg) { V.toast('Pro tohoto klienta není co připomínat.', true); return; }
    const client = clientId ? V.clientById(clientId) : null;
    if (!client || !client.email) { V.toast('Klient nemá vyplněný e-mail.', true); return; }
    const url = 'mailto:' + encodeURIComponent(client.email) +
      '?subject=' + encodeURIComponent(msg.subject) +
      '&body=' + encodeURIComponent(msg.body);
    window.location.href = url;
    V.toast('Otevřen e-mailový klient.');
  };

  forms.reminderCopy = function (clientId) {
    const msg = forms.reminderText(clientId);
    if (!msg) { V.toast('Pro tohoto klienta není co připomínat.', true); return; }
    const text = msg.subject + '\n\n' + msg.body;
    const done = function () { V.toast('Text zprávy zkopírován.'); };
    const fail = function () { V.toast('Kopírování selhalo, označte text ručně.', true); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fail);
    } else {
      const ta = V.el('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy') ? done() : fail(); } catch (e) { fail(); }
      ta.remove();
    }
  };

  /* -------------------------- export do kalendáře -------------------------- */

  function icsText(value) {
    return String(value == null ? '' : value)
      .replace(/\\/g, '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/,/g, '\\,')
      .replace(/;/g, '\\;');
  }

  function icsFold(line) {
    // RFC 5545: délka řádku max 75 oktetů (UTF-8); pokračování začíná mezerou.
    const bytes = (typeof TextEncoder !== 'undefined') ? new TextEncoder() : null;
    const out = [];
    let rest = String(line || '');
    let limit = 75;
    while (rest.length > 0) {
      if (!bytes) { out.push(rest.slice(0, limit)); rest = rest.slice(limit); limit = 74; continue; }
      let cut = rest.length;
      while (cut > 0 && bytes.encode(rest.slice(0, cut)).length > limit) cut--;
      if (cut <= 0) cut = 1;
      out.push(rest.slice(0, cut));
      rest = rest.slice(cut);
      limit = 74; // pokračovací řádka má na začátku mezeru = 1 oktet
    }
    return out.join('\r\n ');
  }

  forms.calendarEvents = function () {
    const events = [];
    V.db.devices.forEach(function (d) {
      const date = V.deviceDue(d);
      if (!date) return;
      events.push({
        id: 'dev-' + d.id, date: date,
        title: 'Revize: ' + d.name,
        desc: V.clientName(d.clientId) + (d.location ? ' · ' + d.location : '') + (d.serial ? ' · č. ' + d.serial : '')
      });
    });
    V.db.inspections.forEach(function (i) {
      if (!i.date) return;
      events.push({
        id: 'rev-' + i.id, date: i.date,
        title: (V.INSPECTION_KINDS[i.kind] || 'Revize') + ': ' + (V.deviceById(i.deviceId) ? V.deviceById(i.deviceId).name : 'Zařízení'),
        desc: 'Výsledek: ' + (V.INSPECTION_RESULTS[i.result] || i.result || '—') + (i.reportNo ? ' · zpráva ' + i.reportNo : '')
      });
    });
    V.db.invoices.forEach(function (i) {
      if (!i.dueDate || i.status === 'paid' || i.status === 'cancelled') return;
      events.push({
        id: 'inv-' + i.id, date: i.dueDate,
        title: 'Splatnost faktury ' + i.number,
        desc: V.clientName(i.clientId) + ' · ' + H.money(V.invoiceTotals(i).total)
      });
    });
    (V.db.tasks || []).forEach(function (t) {
      if (t.done || !t.due) return;
      events.push({
        id: 'tsk-' + t.id, date: t.due,
        title: 'Úkol: ' + t.title,
        desc: (V.TASK_PRIORITY[t.priority] || t.priority || '') + (t.clientId ? ' · ' + V.clientName(t.clientId) : '') +
          (t.deviceId && V.deviceById(t.deviceId) ? ' · ' + V.deviceById(t.deviceId).name : '')
      });
    });
    return events.sort(function (a, b) { return a.date.localeCompare(b.date) || a.title.localeCompare(b.title); });
  };

  forms.exportCalendar = function () {
    const events = forms.calendarEvents();
    if (!events.length) { V.toast('Žádné termíny k exportu.', true); return; }
    const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//VTZ SERVIS//Evidence terminu//CS', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:VTZ SERVIS - termíny', 'X-WR-TIMEZONE:Europe/Prague'];
    events.forEach(function (ev) {
      const day = String(ev.date || '').replace(/-/g, '');
      if (!/^\d{8}$/.test(day)) return;
      const next = String(H.addDays(ev.date, 1)).replace(/-/g, '');
      const isReminder = /^dev-|^inv-|^tsk-/.test(ev.id); // termíny/splatnosti/úkoly = má smysl připomenout
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + ev.id + '-' + day + '@vtz-servis');
      lines.push('DTSTAMP:' + stamp);
      lines.push('DTSTART;VALUE=DATE:' + day);
      lines.push('DTEND;VALUE=DATE:' + next);
      lines.push('SUMMARY:' + icsText(ev.title));
      lines.push('DESCRIPTION:' + icsText(ev.desc));
      lines.push('STATUS:CONFIRMED');
      lines.push('TRANSP:TRANSPARENT');
      lines.push('CATEGORIES:' + (/^dev-/.test(ev.id) ? 'REVIZE' : /^inv-/.test(ev.id) ? 'FAKTURA' : /^tsk-/.test(ev.id) ? 'UKOL' : 'ZAZNAM'));
      if (isReminder) {
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('TRIGGER:-P2D');
        lines.push('DESCRIPTION:' + icsText('Připomenutí: ' + ev.title));
        lines.push('END:VALARM');
        lines.push('BEGIN:VALARM');
        lines.push('ACTION:DISPLAY');
        lines.push('TRIGGER:-P1D');
        lines.push('DESCRIPTION:' + icsText('Zítra: ' + ev.title));
        lines.push('END:VALARM');
      }
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    const body = lines.map(icsFold).join('\r\n') + '\r\n';
    V.download('vtz-terminy-' + H.todayISO() + '.ics', body, 'text/calendar;charset=utf-8');
    V.toast('Kalendář stažen (' + events.length + ' událostí, s připomenutím 2 dny a 1 den předem).');
  };

  /* --------------------------------- faktura ------------------------------- */

  function itemRow(item, onChange, vatPayer) {
    const row = el('div', { class: 'item-row' });
    const desc = el('input', { class: 'inp it-desc', value: item.desc || '', placeholder: 'Popis práce' });
    const qty = el('input', { class: 'inp it-qty', value: item.qty == null ? 1 : item.qty, inputmode: 'decimal' });
    const unit = el('input', { class: 'inp it-unit', value: item.unit || 'ks' });
    const price = el('input', { class: 'inp it-price', value: item.price == null ? '' : item.price, inputmode: 'decimal', placeholder: '0' });
    const vat = el('select', { class: 'sel it-vat' }, [
      el('option', { value: '0' }, '0 %'),
      el('option', { value: '12' }, '12 %'),
      el('option', { value: '21' }, '21 %')
    ]);
    vat.value = String(item.vat == null ? (vatPayer ? 21 : 0) : item.vat);
    const del = el('button', { class: 'del', type: 'button', 'aria-label': 'Odebrat položku' }, '×');

    row.append(desc, qty, unit, price, vat, del);
    row.querySelectorAll('input, select').forEach(function (input) {
      input.addEventListener('input', onChange);
    });
    del.addEventListener('click', function () { row.remove(); onChange(); });
    return row;
  }

  forms.invoice = function (id, prefill) {
    const existing = id ? V.invoiceById(id) : null;
    if (id && !existing) return;
    if (!V.db.clients.length) {
      V.toast('Nejdřív založte klienta.', true);
      return;
    }

    const s = V.db.settings;
    const pf = (!id && prefill) ? prefill : null;
    const inv = existing || {
      number: V.nextInvoiceNumber(),
      clientId: pf ? (pf.clientId || '') : '',
      vs: '',
      issueDate: H.todayISO(),
      dueDate: H.addDays(H.todayISO(), Number(s.invoiceDueDays) || 14),
      status: 'issued',
      note: pf ? (pf.note || '') : '',
      items: [{ desc: pf ? (pf.desc || '') : '', qty: 1, unit: 'ks', price: 0, vat: s.vatPayer ? 21 : 0 }]
    };

    const clientSel = V.select('clientId', V.db.clients.map(function (c) { return [c.id, c.name]; }), inv.clientId, { req: true });
    const numberInput = V.input('number', inv.number, { req: true });
    const vsInput = V.input('vs', inv.vs || String(inv.number || '').replace(/\D/g, ''), { ph: 'nechá se doplnit z čísla' });
    const issueInput = V.input('issueDate', inv.issueDate, { type: 'date', req: true });
    const dueInput = V.input('dueDate', inv.dueDate, { type: 'date', req: true });
    const statusSel = V.select('status', Object.keys(V.INVOICE_STATUS).map(function (k) { return [k, V.INVOICE_STATUS[k]]; }), inv.status);

    issueInput.addEventListener('change', function () {
      if (issueInput.value) dueInput.value = H.addDays(issueInput.value, Number(s.invoiceDueDays) || 14);
    });

    const rows = el('div', { class: 'items' });
    const totals = el('div', { class: 'totals' });
    const payer = !!s.vatPayer;

    function readItems() {
      return Array.prototype.map.call(rows.querySelectorAll('.item-row'), function (row) {
        return {
          desc: row.querySelector('.it-desc').value.trim(),
          qty: H.num(row.querySelector('.it-qty').value),
          unit: row.querySelector('.it-unit').value.trim() || 'ks',
          price: H.num(row.querySelector('.it-price').value),
          vat: H.num(row.querySelector('.it-vat').value)
        };
      });
    }

    function recalc() {
      const t = V.invoiceTotals({ items: readItems(), vatPayer: payer });
      const lines = [el('div', {}, [el('span', { text: 'Základ' }), el('span', { text: H.money(t.base) })])];
      Object.keys(t.groups).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (rate) {
        if (!payer) return;
        lines.push(el('div', {}, [
          el('span', { text: 'DPH ' + rate + ' %' }),
          el('span', { text: H.money(t.groups[rate].vat) })
        ]));
      });
      lines.push(el('div', { class: 'sum' }, [
        el('span', { text: 'Celkem' }),
        el('span', { text: H.money(t.total) })
      ]));
      totals.replaceChildren.apply(totals, lines);
    }

    function addItem(item) {
      rows.appendChild(itemRow(item || { desc: '', qty: 1, unit: 'ks', price: 0, vat: payer ? 21 : 0 }, recalc, payer));
      recalc();
    }

    (inv.items && inv.items.length ? inv.items : [{}]).forEach(addItem);

    const addBtn = V.btn('Přidat položku', 'noop', null, { small: true, icon: 'plus' });
    const quick = el('div', { class: 'abtn-row', style: 'margin-top:8px' }, [
      V.btn('Vstupní zmapování', 'noop', null, { small: true, class: 'abtn-ghost' }),
      V.btn('Pasportizace zařízení', 'noop', null, { small: true, class: 'abtn-ghost' }),
      V.btn('Roční správa VTZ', 'noop', null, { small: true, class: 'abtn-ghost' })
    ]);
    const presets = ['Vstupní zmapování objektu', 'Pasportizace zařízení', 'Roční správa VTZ', 'Konzultace a příprava na kontrolu'];
    quick.querySelectorAll('button').forEach(function (btn, index) {
      btn.addEventListener('click', function () {
        addItem({ desc: presets[index], qty: 1, unit: 'ks', price: 0, vat: payer ? 21 : 0 });
      });
    });

    const body = el('div', { class: 'stack' }, [
      el('div', { class: 'grid-3' }, [
        V.field('Klient', clientSel, { req: true }),
        V.field('Číslo faktury', numberInput, { req: true }),
        V.field('Variabilní symbol', vsInput),
        V.field('Datum vystavení', issueInput, { req: true }),
        V.field('Datum splatnosti', dueInput, { req: true }),
        V.field('Stav', statusSel)
      ]),
      el('div', {}, [
        el('div', { class: 'items-head' }, [
          el('span', { text: 'Popis' }),
          el('span', { text: 'Počet' }),
          el('span', { text: 'MJ' }),
          el('span', { text: 'Cena/MJ' }),
          el('span', { text: 'DPH' }),
          el('span', { text: '' })
        ]),
        rows,
        el('div', { class: 'row-between', style: 'margin-top:10px;align-items:flex-start' }, [
          el('div', {}, [
            addBtn,
            quick
          ]),
          totals
        ])
      ]),
      V.field('Poznámka na faktuře', V.textarea('note', inv.note, { ph: 'Rozsah prací, objednávka, dohoda o splatnosti…', rows: 3 }))
    ]);

    addBtn.addEventListener('click', function () { addItem(); });

    V.openModal({
      title: existing ? 'Upravit fakturu' : 'Nová faktura',
      subtitle: payer ? 'Plátce DPH — sazbu DPH lze nastavit u každé položky.' : 'Nejste plátce DPH — doklad se vystaví bez DPH.',
      wide: true,
      body: body,
      submit: existing ? 'Uložit změny' : 'Vystavit fakturu',
      onSave: function (form) {
        const get = readForm(form);
        const items = readItems().filter(function (it) { return it.desc || it.price; });
        if (!items.length) throw new Error('Přidejte alespoň jednu položku.');
        const number = require_(get('number'), 'Vyplňte číslo faktury.');
        const totalsCalc = V.invoiceTotals({ items: items, vatPayer: payer });
        const data = {
          clientId: require_(get('clientId'), 'Vyberte klienta.'),
          number: number,
          vs: get('vs') || number.replace(/\D/g, ''),
          issueDate: require_(get('issueDate'), 'Vyplňte datum vystavení.'),
          dueDate: require_(get('dueDate'), 'Vyplňte datum splatnosti.'),
          status: get('status'),
          note: get('note'),
          items: items,
          vatPayer: payer,
          total: totalsCalc.total
        };
        if (data.status === 'paid' && !data.paidDate) data.paidDate = H.todayISO();
        if (existing) {
          Object.assign(existing, data);
          V.log('Upravena faktura ' + number);
        } else {
          V.db.invoices.push(Object.assign({ id: H.uid('inv'), createdAt: new Date().toISOString() }, data));
          const tail = String(number).match(/(\d+)\s*$/);
          if (tail) {
            V.db.settings.invoiceNext = Math.max(Number(V.db.settings.invoiceNext) || 1, Number(tail[1]) + 1);
          }
          V.log('Vystavena faktura ' + number);
        }
        if (!V.saveDB()) throw new Error('Data se nepodařilo uložit.');
        V.toast(existing ? 'Faktura upravena.' : 'Faktura vystavena.');
      }
    });
  };

  forms.markPaid = function (id) {
    const inv = V.invoiceById(id);
    if (!inv) return;
    inv.status = 'paid';
    inv.paidDate = H.todayISO();
    V.log('Faktura ' + inv.number + ' označena jako uhrazená.');
    V.saveDB();
    V.toast('Faktura označena jako uhrazená.');
  };

  forms.duplicateInvoice = function (id) {
    const inv = V.invoiceById(id);
    if (!inv) return;
    const copy = JSON.parse(JSON.stringify(inv));
    copy.id = H.uid('inv');
    copy.number = V.nextInvoiceNumber();
    copy.status = 'draft';
    copy.paidDate = '';
    copy.issueDate = H.todayISO();
    copy.dueDate = H.addDays(H.todayISO(), Number(V.db.settings.invoiceDueDays) || 14);
    copy.createdAt = new Date().toISOString();
    V.db.invoices.push(copy);
    const tail = String(copy.number).match(/(\d+)\s*$/);
    if (tail) V.db.settings.invoiceNext = Math.max(Number(V.db.settings.invoiceNext) || 1, Number(tail[1]) + 1);
    V.log('Kopie faktury ' + inv.number + ' → ' + copy.number);
    V.saveDB();
    V.toast('Vytvořena kopie jako koncept ' + copy.number + '.');
    V.go('#/faktury');
  };

  forms.deleteInvoice = function (id) {
    const inv = V.invoiceById(id);
    if (!inv) return;
    V.confirmAction('Smazat fakturu?', 'Faktura ' + inv.number + ' se odstraní z evidence. Pokud už byla odeslaná, ponechte si její PDF.', 'Smazat', function () {
      V.db.invoices = V.db.invoices.filter(function (i) { return i.id !== id; });
      V.log('Smazána faktura ' + inv.number);
      V.saveDB();
      V.toast('Faktura smazána.');
    });
  };

  /* ------------------------------- tisk faktury ---------------------------- */

  forms.qrSvg = function (inv, totals) {
    const s = V.db.settings;
    const iban = String(s.iban || '').replace(/\s+/g, '').toUpperCase();
    if (!iban || typeof window.qrcode !== 'function') return '';
    const vs = String(inv.vs || '').replace(/\D/g, '');
    const msg = ('Faktura ' + inv.number).replace(/[^\x20-\x7E]/g, '').slice(0, 60);
    let spd = 'SPD*1.0*ACC:' + iban + '*AM:' + totals.total.toFixed(2) + '*CC:CZK';
    if (vs) spd += '*X-VS:' + vs;
    if (msg) spd += '*MSG:' + msg;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(spd);
      qr.make();
      return qr.createSvgTag(3, 0);
    } catch (e) {
      return '';
    }
  };

  forms.invoiceDoc = function (inv) {
    const s = V.db.settings;
    const c = V.clientById(inv.clientId) || {};
    const t = V.invoiceTotals(inv);
    const qr = forms.qrSvg(inv, t);
    const paid = inv.status === 'paid';

    const rows = (inv.items || []).map(function (it) {
      const line = H.round2(H.num(it.qty) * H.num(it.price));
      const lineTotal = t.payer ? H.round2(line * (1 + H.num(it.vat) / 100)) : line;
      return '<tr>' +
        '<td>' + H.esc(it.desc || '—') + '</td>' +
        '<td class="r">' + H.esc(it.qty) + '</td>' +
        '<td class="r">' + H.esc(it.unit || 'ks') + '</td>' +
        '<td class="r">' + H.money(it.price, false) + '</td>' +
        '<td class="r">' + (t.payer ? H.esc(it.vat) + ' %' : '—') + '</td>' +
        '<td class="r">' + H.money(lineTotal) + '</td>' +
        '</tr>';
    }).join('');

    const vatLines = t.payer ? Object.keys(t.groups).sort(function (a, b) { return Number(a) - Number(b); }).map(function (rate) {
      return '<div><span>DPH ' + H.esc(rate) + ' %</span><span>' + H.money(t.groups[rate].vat) + '</span></div>';
    }).join('') : '';

    return el('div', { class: 'inv', html:
      '<div class="inv-top">' +
        '<div>' +
          '<div class="inv-brand">' + H.esc(s.supplierName) + '<small>Odborná správa vyhrazených technických zařízení</small></div>' +
          '<div style="margin-top:10px;font-size:9pt;line-height:1.55">' +
            H.esc(s.supplierStreet) + '<br>' + H.esc(s.supplierCity) + '<br>' +
            'IČO: ' + H.esc(s.supplierIco) +
            (s.supplierDic ? '<br>DIČ: ' + H.esc(s.supplierDic) : '') +
            (s.supplierReg ? '<br>Zápis: ' + H.esc(s.supplierReg) : '') +
          '</div>' +
        '</div>' +
        '<div class="inv-doc">' +
          '<b>FAKTURA</b>' +
          '<span>č. ' + H.esc(inv.number) + '</span>' +
          '<span style="margin-top:6px">Variabilní symbol: ' + H.esc(inv.vs || '—') + '</span>' +
          (paid ? '<span style="margin-top:8px;color:#256b3d;font-weight:700;letter-spacing:.08em">UHRAZENO</span>' : '') +
        '</div>' +
      '</div>' +
      '<div class="inv-cols">' +
        '<div>' +
          '<p class="inv-h">Odběratel</p>' +
          '<p class="inv-strong">' + H.esc(c.name || '—') + '</p>' +
          '<p>' + H.esc(c.street || '') + (c.street ? '<br>' : '') + H.esc(c.city || '') + '</p>' +
          '<p>' + (c.ico ? 'IČO: ' + H.esc(c.ico) : '') + (c.dic ? '<br>DIČ: ' + H.esc(c.dic) : '') + '</p>' +
        '</div>' +
        '<div>' +
          '<p class="inv-h">Datum vystavení</p><p>' + H.fmtDate(inv.issueDate) + '</p>' +
          '<p class="inv-h" style="margin-top:8px">Datum splatnosti</p><p>' + H.fmtDate(inv.dueDate) + '</p>' +
        '</div>' +
        '<div>' +
          '<p class="inv-h">Platební údaje</p>' +
          '<p>' + (s.account ? 'Účet: ' + H.esc(s.account) : '') +
          (s.iban ? '<br>IBAN: ' + H.esc(s.iban) : '') +
          (s.swift ? '<br>SWIFT: ' + H.esc(s.swift) : '') + '</p>' +
          '<p>' + (t.payer ? 'Plátce DPH' : 'Nejsme plátci DPH') + '</p>' +
        '</div>' +
      '</div>' +
      '<table class="inv-table">' +
        '<thead><tr><th>Popis</th><th class="r">Počet</th><th class="r">MJ</th><th class="r">Cena/MJ</th><th class="r">DPH</th><th class="r">Celkem</th></tr></thead>' +
        '<tbody>' + rows + '</tbody>' +
      '</table>' +
      '<div class="inv-sum">' +
        '<div><span>Základ</span><span>' + H.money(t.base) + '</span></div>' +
        vatLines +
        '<div class="total"><span>Celkem k úhradě</span><span>' + H.money(t.total) + '</span></div>' +
      '</div>' +
      '<div class="inv-pay">' +
        (qr ? '<div class="inv-qr">' + qr + '</div>' : '') +
        '<div>' +
          '<p class="inv-h">Platba' + (qr ? ' — QR Platba' : '') + '</p>' +
          '<p>' + H.esc(s.paymentNote || '') + '</p>' +
          (s.account ? '<p>Číslo účtu: ' + H.esc(s.account) + '</p>' : '') +
        '</div>' +
      '</div>' +
      (inv.note ? '<p class="inv-note">' + H.esc(inv.note) + '</p>' : '') +
      '<div class="inv-foot">' +
        '<span>' + H.esc(s.supplierName) + ' · IČO ' + H.esc(s.supplierIco) + '</span>' +
        '<span>' + H.esc(s.supplierWeb || '') + '</span>' +
      '</div>'
    });
  };

  forms.printInvoice = function (inv) {
    const area = document.getElementById('print-area');
    if (!area) return;
    area.replaceChildren(forms.invoiceDoc(inv));
    setTimeout(function () { window.print(); }, 80);
  };

  forms.previewInvoice = function (id) {
    const inv = V.invoiceById(id);
    if (!inv) return;
    V.openModal({
      title: 'Faktura ' + inv.number,
      subtitle: 'Náhled pro tisk. Tlačítkem Vytisknout otevřete tiskový dialog, ze kterého lze uložit i PDF.',
      wide: true,
      submit: 'Vytisknout / PDF',
      body: el('div', { class: 'inv-preview' }, forms.invoiceDoc(inv)),
      onSave: function () {
        forms.printInvoice(inv);
        return false;
      }
    });
  };

  /* -------------------------------- nabídka -------------------------------- */

  forms.nextOfferNumber = function () {
    const s = V.db.settings;
    const n = Math.max(1, Number(s.offerNext) || 1);
    return 'NB-' + new Date().getFullYear() + '-' + String(n).padStart(3, '0');
  };

  forms.offerDoc = function (data) {
    const s = V.db.settings;
    const client = data.client || {};
    const price = Number(data.price) || 0;
    const priceBlock = price > 0
      ? '<tr><th>Cena za provedení</th><td><strong>' + H.esc(H.money(price)) + '</strong></td></tr>'
      : '<tr><th>Cena za provedení</th><td>Určí se po prohlídce objektu.</td></tr>';
    const vat = s.vatPayer
      ? 'Cena je bez DPH; DPH bude uplatněna podle platných předpisů.'
      : 'Nejsme plátci DPH, cena je konečná.';

    return el('div', { class: 'offer', html:
      '<div class="of-top">' +
        '<div><p class="of-brand">' + H.esc(s.supplierName) + '</p>' +
        '<p class="of-sub">' + H.esc(s.supplierStreet) + ', ' + H.esc(s.supplierCity) + '</p>' +
        '<p class="of-sub">IČO ' + H.esc(s.supplierIco) + (s.supplierDic ? ' · DIČ ' + H.esc(s.supplierDic) : '') + '</p></div>' +
        '<div class="of-meta">' +
          '<p><span>Nabídka č.</span><b>' + H.esc(data.number) + '</b></p>' +
          '<p><span>Vystavena</span><b>' + H.esc(H.fmtDate(data.date)) + '</b></p>' +
          '<p><span>Platná do</span><b>' + H.esc(H.fmtDate(data.validUntil)) + '</b></p>' +
        '</div>' +
      '</div>' +
      '<h1>Nabídka služby VTZ</h1>' +
      '<div class="of-client"><span>Zpracováno pro</span><strong>' + H.esc(client.name || '—') + '</strong>' +
        (client.address ? '<span>' + H.esc(client.address) + '</span>' : '') +
        (client.ico ? '<span>IČO ' + H.esc(client.ico) + '</span>' : '') +
        (client.contact ? '<span>Kontakt: ' + H.esc(client.contact) + (client.phone ? ', ' + H.esc(client.phone) : '') + '</span>' : '') +
      '</div>' +
      '<h2>Rozsah a předmět nabídky</h2>' +
      '<div class="of-scope">' + H.esc(data.scope || '').replace(/\n/g, '<br>') + '</div>' +
      '<table class="of-table">' +
        '<tr><th>Předpokládaný termín</th><td>' + H.esc(data.startDate ? H.fmtDate(data.startDate) : 'dohodou') + '</td></tr>' +
        priceBlock +
        '<tr><th>Platební podmínky</th><td>' + H.esc(vat) + '</td></tr>' +
      '</table>' +
      (data.note ? '<h2>Poznámka</h2><div class="of-scope">' + H.esc(data.note).replace(/\n/g, '<br>') + '</div>' : '') +
      '<p class="of-intro">Tato nabídka je nezávazná. Rozsah prací může být po prohlídce objektu upraven po dohodě s objednatelem.</p>' +
      '<div class="of-sign">' +
        '<div><span>V Praze dne ' + H.esc(H.fmtDate(data.date)) + '</span>' +
        '<span class="of-line">Za ' + H.esc(s.supplierName) + '</span></div>' +
        '<div><span>Objednatel</span><span class="of-line"></span></div>' +
      '</div>' +
      '<div class="of-foot">' + H.esc(s.technician || '') + (s.supplierPhone ? ' · ' + H.esc(s.supplierPhone) : '') +
        (s.supplierEmail ? ' · ' + H.esc(s.supplierEmail) : '') + '</div>'
    });
  };

  forms.offer = function (inquiryId) {
    const q = V.db.inquiries.find(function (x) { return x.id === inquiryId; });
    if (!q) return;
    const s = V.db.settings;
    const client = q.convertedClientId ? V.clientById(q.convertedClientId) : null;
    const number = q.offerNumber || forms.nextOfferNumber();
    const date = H.todayISO();
    const scope = q.message || (q.objectType ? V.typeLabel(q.objectType) : '');

    const numberInput = V.input('number', number, { req: true });
    const dateInput = V.input('date', date, { type: 'date', req: true });
    const validInput = V.input('validDays', '14', { type: 'number', min: 1 });
    const startInput = V.input('startDate', '', { type: 'date' });
    const priceInput = V.input('price', '', { ph: 'nepovinné' });
    const scopeArea = V.textarea('scope', scope, { rows: 8 });
    const noteArea = V.textarea('note', '', { rows: 3, ph: 'Další ujednání, kontakt na objektu…' });

    V.openModal({
      title: 'Nabídka z poptávky',
      subtitle: (q.company ? q.company + ' — ' : '') + q.name + '. Doklad se vytiskne, číslo se uloží u poptávky.',
      wide: true,
      submit: 'Vytvořit a vytisknout',
      body: el('div', { class: 'stack' }, [
        el('div', { class: 'grid-3' }, [
          V.field('Číslo nabídky', numberInput, { req: true }),
          V.field('Datum', dateInput, { req: true }),
          V.field('Platnost [dny]', validInput),
          V.field('Předpokládaný termín', startInput),
          V.field('Cena [Kč]', priceInput)
        ]),
        V.field('Rozsah nabídky', scopeArea, { req: true }),
        V.field('Poznámka', noteArea)
      ]),
      onSave: function (form) {
        const get = readForm(form);
        const dateVal = require_(get('date'), 'Vyplňte datum.');
        const sc = require_(get('scope'), 'Vyplňte rozsah nabídky.');
        const days = Math.max(1, Number(get('validDays')) || 14);
        const clientData = client ? {
          name: client.name, address: [client.street, client.city].filter(Boolean).join(', '), ico: client.ico,
          contact: client.contact, phone: client.phone
        } : {
          name: q.company || q.name, address: '', ico: '', contact: q.name, phone: q.phone
        };
        const data = {
          number: require_(get('number'), 'Vyplňte číslo nabídky.'),
          date: dateVal,
          validUntil: H.addDays(dateVal, days),
          startDate: get('startDate'),
          price: H.num(get('price')),
          scope: sc,
          note: get('note'),
          client: clientData
        };
        const tail = String(data.number).match(/(\d+)\s*$/);
        if (tail) s.offerNext = Math.max(Number(s.offerNext) || 1, Number(tail[1]) + 1);
        q.offerNumber = data.number;
        q.offerDate = data.date;
        V.log('Vytvořena nabídka ' + data.number + ' z poptávky ' + q.name + '.');
        if (!V.saveDB()) throw new Error('Data se nepodařilo uložit.');
        const area = document.getElementById('print-area');
        if (area) area.replaceChildren(forms.offerDoc(data));
        setTimeout(function () { window.print(); }, 80);
        V.toast('Nabídka ' + data.number + ' připravena k tisku.');
      }
    });
  };

  /* -------------------------------- poptávka ------------------------------- */

  forms.inquiry = function (id) {
    const existing = id ? V.db.inquiries.find(function (i) { return i.id === id; }) : null;
    if (id && !existing) return;
    const inq = existing || { received: H.todayISO(), status: 'nova', objectType: '' };

    const body = el('div', { class: 'grid-2' }, [
      V.field('Datum přijetí', V.input('received', inq.received, { type: 'date' })),
      V.field('Stav', V.select('status', Object.keys(V.INQUIRY_STATUS).map(function (k) { return [k, V.INQUIRY_STATUS[k]]; }), inq.status)),
      V.field('Jméno a příjmení', V.input('name', inq.name, { req: true }), { req: true }),
      V.field('Firma / objekt', V.input('company', inq.company, { ph: 'SVJ, škola, firma' })),
      V.field('E-mail', V.input('email', inq.email, { type: 'email' })),
      V.field('Telefon', V.input('phone', inq.phone, { type: 'tel' })),
      V.field('Co se týká', V.select('objectType', [['', '— neuvedeno —']].concat(V.TYPES.map(function (t) { return [t.id, t.label]; })), inq.objectType), { span2: true }),
      V.field('Zpráva z formuláře', V.textarea('message', inq.message, { ph: 'Text poptávky' }), { span2: true }),
      V.field('Interní poznámka', V.textarea('note', inq.note, { ph: 'Co jsme si řekli, co dál…' }), { span2: true })
    ]);

    V.openModal({
      title: existing ? 'Upravit poptávku' : 'Nová poptávka',
      subtitle: 'Poptávky z webu můžete přenést ručně, nebo hromadně přes CSV z Netlify Forms.',
      wide: true,
      body: body,
      onSave: function (form) {
        const get = readForm(form);
        const data = {
          received: get('received') || H.todayISO(),
          status: get('status'),
          name: require_(get('name'), 'Vyplňte jméno.'),
          company: get('company'),
          email: get('email'),
          phone: get('phone'),
          objectType: get('objectType'),
          message: get('message'),
          note: get('note')
        };
        if (existing) {
          Object.assign(existing, data);
          V.log('Upravena poptávka: ' + data.name);
        } else {
          V.db.inquiries.push(Object.assign({ id: H.uid('inq'), createdAt: new Date().toISOString() }, data));
          V.log('Nová poptávka: ' + data.name);
        }
        if (!V.saveDB()) throw new Error('Data se nepodařilo uložit.');
        V.toast(existing ? 'Poptávka upravena.' : 'Poptávka přidána.');
      }
    });
  };

  forms.convertInquiry = function (id) {
    const inq = V.db.inquiries.find(function (i) { return i.id === id; });
    if (!inq) return;
    if (inq.convertedClientId && V.clientById(inq.convertedClientId)) {
      V.go('#/klient/' + inq.convertedClientId);
      return;
    }
    const client = {
      id: H.uid('cli'),
      createdAt: new Date().toISOString(),
      name: inq.company || inq.name,
      ico: '',
      dic: '',
      street: '',
      city: '',
      contact: inq.name,
      phone: inq.phone || '',
      email: inq.email || '',
      note: 'Z poptávky ze ' + H.fmtDate(inq.received) + (inq.message ? '\n\n' + inq.message : '')
    };
    V.db.clients.push(client);
    inq.convertedClientId = client.id;
    if (inq.status === 'nova') inq.status = 'resim';
    V.log('Poptávka ' + inq.name + ' převedena na klienta.');
    V.saveDB();
    V.toast('Klient založen.');
    V.go('#/klient/' + client.id);
  };

  forms.importInquiries = function () {
    const ta = V.textarea('csv', '', {
      ph: 'Vložte CSV z Netlify Forms (Forms → příslušný formulář → Download as CSV).',
      rows: 9
    });

    V.openModal({
      title: 'Přenést poptávky z CSV',
      subtitle: 'Očekávané sloupce: name, email, phone, objectType, message, created_at. Pořadí může být jiné, hlavička se čte.',
      wide: true,
      submit: 'Přenést',
      body: el('div', { class: 'stack-sm' }, [
        V.field('Obsah CSV', ta),
        el('p', { class: 'hintline', text: 'Řádky se stejným e-mailem a datem se přeskočí, aby se poptávky nezdvojily.' })
      ]),
      onSave: function () {
        const rows = V.parseCsv(ta.value);
        if (rows.length < 2) throw new Error('CSV je prázdné nebo nemá hlavičku.');
        const header = rows[0].map(function (h) {
          return String(h).toLowerCase().replace(/[\s_]+/g, '');
        });
        const idx = {
          name: header.indexOf('name'),
          email: header.indexOf('email'),
          phone: header.indexOf('phone'),
          objectType: header.indexOf('objecttype'),
          message: header.indexOf('message'),
          received: header.indexOf('createdat') >= 0 ? header.indexOf('createdat') : header.indexOf('received')
        };
        if (idx.name < 0 && idx.email < 0) throw new Error('V hlavičce chybí sloupec name nebo email.');

        let added = 0;
        let skipped = 0;
        rows.slice(1).forEach(function (row) {
          const get = function (key) {
            const pos = idx[key];
            return pos >= 0 && row[pos] != null ? String(row[pos]).trim() : '';
          };
          const name = get('name');
          const email = get('email');
          const receivedRaw = get('received');
          const received = receivedRaw ? receivedRaw.slice(0, 10) : H.todayISO();
          if (!name && !email) { skipped++; return; }
          const duplicate = V.db.inquiries.some(function (i) {
            return i.received === received && ((email && i.email === email) || (!email && i.name === name));
          });
          if (duplicate) { skipped++; return; }
          V.db.inquiries.push({
            id: H.uid('inq'),
            createdAt: new Date().toISOString(),
            received: received,
            status: 'nova',
            name: name || email,
            company: '',
            email: email,
            phone: get('phone'),
            objectType: get('objectType'),
            message: get('message'),
            note: ''
          });
          added++;
        });

        if (!added) throw new Error('Nepřenesl se žádný nový řádek ( všechno už v evidenci je).');
        V.log('Přeneseno poptávek z CSV: ' + added + (skipped ? ', přeskočeno ' + skipped : ''));
        if (!V.saveDB()) throw new Error('Data se nepodařilo uložit.');
        V.toast('Přeneseno ' + added + ' poptávek.');
      }
    });
  };

  /* ------------------------------- nastavení ------------------------------- */

  forms.changePassword = async function (form) {
    const get = readForm(form);
    const current = get('current');
    const next = get('next');
    const again = get('again');
    if (!next || next.length < 10) throw new Error('Nové heslo musí mít alespoň 10 znaků.');
    if (next !== again) throw new Error('Nová hesla se neshodují.');
    if (!V.db.auth) throw new Error('Heslo ještě není nastavené.');
    const ok = await V.checkPassword(current, V.db.auth);
    if (!ok) throw new Error('Současné heslo není správné.');
    V.db.auth = await V.makeAuth(next);
    V.log('Změněno přístupové heslo.');
    if (!V.saveDB()) throw new Error('Heslo se nepodařilo uložit.');
    form.reset();
    V.toast('Heslo změněno.');
  };

  forms.exportJson = function () {
    const name = 'vtz-admin-zaloha-' + H.todayISO() + '.json';
    V.db.lastBackupAt = new Date().toISOString();
    V.download(name, JSON.stringify(V.db, null, 2), 'application/json');
    V.log('Exportována záloha dat.');
    V.saveDB();
    V.toast('Záloha stažena do počítače.');
  };

  forms.restoreSnapshot = function () {
    const snap = V.snapshotInfo();
    if (!snap || !snap.data) {
      V.toast('Automatická kopie zatím neexistuje.', true);
      return;
    }
    const counts = ['clients', 'devices', 'inspections', 'invoices', 'inquiries'].map(function (k) {
      return k + ': ' + (Array.isArray(snap.data[k]) ? snap.data[k].length : 0);
    }).join(' · ');
    V.confirmAction(
      'Obnovit automatickou kopii?',
      'Současná data se nahradí kopií ze dne ' + new Date(snap.at).toLocaleString('cs-CZ') + ' (' + counts + '). Nejdřív si prosím stáhněte zálohu současného stavu.',
      'Obnovit kopii',
      function () {
        V.db = V.loadDBFrom(snap.data);
        V.log('Data obnovena z automatické denní kopie.');
        V.saveDB();
        V.toast('Automatická kopie obnovena.');
        V.render();
      }
    );
  };

  forms.importJson = function () {
    const input = el('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
    document.body.appendChild(input);
    input.addEventListener('change', function () {
      const file = input.files && input.files[0];
      if (!file) { input.remove(); return; }
      const reader = new FileReader();
      reader.onload = function () {
        let parsed;
        try { parsed = JSON.parse(String(reader.result)); }
        catch (e) { V.toast('Soubor není platný JSON.', true); input.remove(); return; }
        if (!parsed || typeof parsed !== 'object') { V.toast('Soubor neobsahuje data administrace.', true); input.remove(); return; }
        const counts = ['clients', 'devices', 'inspections', 'invoices', 'inquiries'].map(function (k) {
          return k + ': ' + (Array.isArray(parsed[k]) ? parsed[k].length : 0);
        }).join(' · ');
        V.confirmAction(
          'Nahradit data zálohou?',
          'Současná data se nahradí obsahem souboru (' + counts + '). Pokud si nejste jistí, nejdřív si stáhněte zálohu.',
          'Nahrát zálohu',
          function () {
            V.db = V.loadDBFrom(parsed);
            V.saveDB();
            V.log('Data nahrazena ze zálohy.');
            V.toast('Záloha nahrána.');
            V.render();
          }
        );
        input.remove();
      };
      reader.readAsText(file);
    });
    input.click();
  };

  forms.wipe = function () {
    V.confirmAction(
      'Smazat všechna data?',
      'Odstraní se klienti, zařízení, revize, faktury, poptávky, úkoly i nastavené heslo. Data nelze obnovit, pokud si nestáhnete zálohu.',
      'Smazat vše',
      function () {
        V.db = H.blankDB();
        V.saveDB();
        try { sessionStorage.removeItem(V.SESSION_KEY); } catch (e) { /* ignore */ }
        V.render();
      }
    );
  };

  forms.demo = function () {
    if (V.db.clients.length || V.db.devices.length || V.db.invoices.length) {
      V.toast('Ukázková data lze vložit jen do prázdné evidence.', true);
      return;
    }
    V.confirmAction(
      'Vložit ukázková data?',
      'Přidá tři klienty, sedm zařízení, čtyři revize, tři faktury, tři poptávky a čtyři úkoly. Slouží k vyzkoušení administrace — potom je můžete smazat.',
      'Vložit ukázku',
      function () {
        V.db = forms.buildDemo(V.db);
        V.saveDB();
        V.toast('Ukázková data vložena.');
        V.go('#/prehled');
      }
    );
  };

  forms.buildDemo = function (db) {
    const today = H.todayISO();
    const client = function (name, ico, street, city, contact, phone, email) {
      const id = H.uid('cli');
      db.clients.push({ id: id, createdAt: new Date().toISOString(), name: name, ico: ico, dic: '', street: street, city: city, contact: contact, phone: phone, email: email, note: '' });
      return id;
    };

    const c1 = client('SVJ Radimovická 1773', '12345678', 'Radimovická 1773/15', '149 00 Praha 4', 'Jana Dvořáková', '+420 777 123 456', 'vybor@svj-radimovicka.cz');
    const c2 = client('ZŠ Květnová', '87654321', 'Květnová 42', '160 00 Praha 6', 'Martin Holub', '+420 605 987 321', 'hospodar@zskvetnova.cz');
    const c3 = client('Kovoprodukce Novák s.r.o.', '11223344', 'Průmyslová 8', '252 42 Vestec', 'Petr Novák', '+420 731 445 566', 'novak@kovoprodukce.cz');

    const device = function (clientId, name, type, template, interval, last, serial, location, attrs) {
      const id = H.uid('dev');
      db.devices.push({
        id: id, createdAt: new Date().toISOString(), clientId: clientId, name: name, type: type, template: template,
        manufacturer: '', model: '', serial: serial || '', year: '', location: location || '',
        commissioned: '', lastInspection: last || '', interval: interval, nextDue: last ? H.addMonths(last, interval) : '',
        note: '', attrs: attrs || {}
      });
      return id;
    };

    const d1 = device(c1, 'Kotel Viessmann Vitoplex 100', 'tlak', 'kotel', 12, H.addMonths(today, -14), 'VN-448-2019', 'Kotelna, 1. PP', { 'Tlak [bar]': '4', 'Výkon [kW]': '90', 'Palivo': 'zemní plyn' });
    const d2 = device(c1, 'Tlaková nádoba 300 l', 'tlak', 'nadoba', 24, H.addMonths(today, -22), 'TN-300-118', 'Kotelna, 1. PP', { 'Objem [l]': '300', 'Tlak [bar]': '6', 'Médium': 'voda' });
    device(c1, 'Domovní plynovod', 'plyn', 'plynovod', 12, H.addMonths(today, -4), 'DP-2020-07', 'Suterén', { 'Médium': 'zemní plyn', 'Tlak [kPa]': '2,1' });
    const d4 = device(c1, 'Hlavní rozváděč', 'elektro', 'rozvadec', 12, H.addMonths(today, -6), 'RH-118', 'Suterén', { 'Napětí': '3× 400 V', 'Proud [A]': '160', 'Umístění': 'Suterén' });
    const d5 = device(c1, 'Osobní výtah OTIS', 'zdvih', 'vytah', 12, H.addMonths(today, 2), 'VYT-2011-04', 'Výtahová šachta', { 'Nosnost [kg]': '630', 'Počet stanic': '6', 'Servisní firma': 'Otis' });
    device(c2, 'Plynový kotel Junkers', 'plyn', 'plynokotel', 12, H.addMonths(today, -13), 'JK-7781', 'Kotelna', { 'Výkon [kW]': '49', 'Odvod spalin': 'komín' });
    device(c3, 'Mostový jeřáb 5 t', 'zdvih', 'jerab', 12, H.addMonths(today, -8), 'JR-5T-2016', 'Hala', { 'Nosnost [kg]': '5000', 'Rozpětí [m]': '12' });

    const insp = function (deviceId, date, kind, result, tech, report, note) {
      db.inspections.push({ id: H.uid('rev'), createdAt: new Date().toISOString(), deviceId: deviceId, date: date, kind: kind, result: result, technician: tech, reportNo: report, nextDate: H.addMonths(date, 12), note: note || '' });
    };
    insp(d1, H.addMonths(today, -14), 'revize', 'ok', 'Petr Peřina', 'R-2025-118', 'Bez závad.');
    insp(d2, H.addMonths(today, -22), 'zkouska', 'vyhrady', 'Petr Peřina', 'R-2025-092', 'Doplnit označení pojistného ventilu.');
    insp(d4, H.addMonths(today, -6), 'revize', 'ok', 'Petr Peřina', 'R-2026-014', '');
    insp(d5, H.addMonths(today, -10), 'prohlidka', 'ok', 'Petr Peřina', 'R-2025-201', 'Servisní smlouva platná.');

    const invoice = function (clientId, number, issue, due, status, items, note) {
      db.invoices.push({
        id: H.uid('inv'), createdAt: new Date().toISOString(), clientId: clientId, number: number,
        vs: number.replace(/\D/g, ''), issueDate: issue, dueDate: due, status: status, note: note || '',
        items: items, vatPayer: false, total: 0,
        paidDate: status === 'paid' ? due : ''
      });
    };
    invoice(c1, 'VTZ-2026-001', H.addMonths(today, -2), H.addDays(H.addMonths(today, -2), 14), 'paid', [
      { desc: 'Vstupní zmapování objektu', qty: 1, unit: 'ks', price: 6800, vat: 0 },
      { desc: 'Pasportizace 5 zařízení', qty: 5, unit: 'ks', price: 450, vat: 0 }
    ], 'Dle objednávky ze dne ' + H.fmtDate(H.addMonths(today, -2)) + '.');
    invoice(c2, 'VTZ-2026-002', H.addDays(today, -9), H.addDays(today, 5), 'issued', [
      { desc: 'Roční správa VTZ — školní objekt', qty: 1, unit: 'rok', price: 9600, vat: 0 }
    ], '');
    invoice(c3, 'VTZ-2026-003', H.addDays(today, -3), H.addDays(today, 11), 'issued', [
      { desc: 'Příprava na kontrolu Inspektorátu práce', qty: 1, unit: 'ks', price: 5400, vat: 0 },
      { desc: 'Konzultace — 2 hodiny', qty: 2, unit: 'hod', price: 900, vat: 0 }
    ], '');

    db.settings.invoiceNext = 4;

    const inquiry = function (received, name, company, email, phone, objectType, message, status) {
      db.inquiries.push({ id: H.uid('inq'), createdAt: new Date().toISOString(), received: received, name: name, company: company, email: email, phone: phone, objectType: objectType, message: message, note: '', status: status });
    };
    inquiry(H.addDays(today, -1), 'Jana Dvořáková', 'SVJ Radimovická 1773', 'vybor@svj-radimovicka.cz', '+420 777 123 456', 'tlak', 'Máme kotelnu ve starším domě a nikdo neví, jaké revize platí. Prosíme o prohlídku.', 'nova');
    inquiry(H.addDays(today, -3), 'Martin Holub', 'ZŠ Květnová', 'hospodar@zskvetnova.cz', '+420 605 987 321', 'plyn', 'Před kontrolou bychom potřebovali srovnat dokumentaci plynových zařízení.', 'resim');
    inquiry(H.addDays(today, -8), 'Petr Novák', 'Kovoprodukce Novák s.r.o.', 'novak@kovoprodukce.cz', '+420 731 445 566', 'zdvih', 'Jeřáb má prošlou odbornou prohlídku, potřebujeme termín.', 'nabidnuto');

    const task = function (title, due, priority, clientId, note, done, deviceId) {
      db.tasks.push({ id: H.uid('tsk'), createdAt: new Date().toISOString(), title: title, due: due, priority: priority,
        clientId: clientId, note: note || '', done: !!done, deviceId: deviceId || '' });
    };
    task('Objednat nový manometr pro kotelnu', H.addDays(today, 2), 'high', c1, 'Náhrada za poškozený přístroj, dodavatel A.', false, d1);
    task('Zavolat hospodáři ohledně termínu revize', H.addDays(today, 4), 'normal', c2, 'Před kontrolou Inspektorátu práce.', false);
    task('Doplnit označení pojistného ventilu', H.addDays(today, -1), 'normal', c1, 'Závada z revize R-2025-092.', false, d2);
    task('Odeslat cenovou nabídku', H.addDays(today, -4), 'low', c3, '', true);

    return db;
  };

  /* --------------------------------- akce ---------------------------------- */

  Object.assign(V.actions, {
    'noop': function () { },

    'new-client': function () { forms.client(); },
    'edit-client': function (d) { forms.client(d.id); },
    'del-client': function (d) { forms.deleteClient(d.id); },
    'open-client': function (d) { V.go('#/klient/' + d.id); },

    'open-device': function (d) { V.go('#/zarizeni/' + d.id); },
    'new-device': function (d) { forms.device(null, d ? d.client : ''); },
    'duplicate-device': function (d) { forms.duplicateDevice(d.id); },
    'invoice-for-device': function (d) {
      const dev = V.deviceById(d.id);
      if (!dev) return;
      forms.invoice(null, {
        clientId: dev.clientId,
        desc: 'Servisní činnost — ' + dev.name + (dev.serial ? ' (č. ' + dev.serial + ')' : '')
      });
    },
    'edit-device': function (d) { forms.device(d.id); },
    'del-device': function (d) { forms.deleteDevice(d.id); },
    'preview-label': function (d) { forms.previewDeviceLabel(d.id); },
    'preview-device-passport': function (d) { forms.previewDevicePassport(d.id); },

    'new-inspection': function (d) { forms.inspection(null, d ? d.device : ''); },
    'edit-inspection': function (d) { forms.inspection(d.id); },
    'del-inspection': function (d) { forms.deleteInspection(d.id); },
    'preview-inspection': function (d) { forms.previewInspection(d.id); },
    'invoice-from-inspection': function (d) {
      const insp = V.db.inspections.find(function (i) { return i.id === d.id; });
      if (!insp) return;
      const dev = V.deviceById(insp.deviceId) || {};
      const kind = V.INSPECTION_KINDS[insp.kind] || insp.kind || 'Revize';
      forms.invoice(null, {
        clientId: dev.clientId || '',
        desc: kind + ' — ' + (dev.name || 'zařízení') + (insp.reportNo ? ' (zpráva ' + insp.reportNo + ')' : ''),
        note: 'Činnost provedena ' + H.fmtDate(insp.date) + (insp.technician ? ' · ' + insp.technician : '') + '.'
      });
    },
    'preview-passport': function (d) { forms.previewPassport(d.id); },

    'new-task': function () { forms.task(); },
    'new-task-for-device': function (d) {
      const dev = V.deviceById(d.id || d);
      if (!dev) return;
      forms.task(null, { deviceId: dev.id, clientId: dev.clientId, title: 'Úkol — ' + dev.name });
    },
    'edit-task': function (d) { forms.task(d.id); },
    'del-task': function (d) { forms.deleteTask(d.id); },
    'toggle-task': function (d) {
      const t = (V.db.tasks || []).find(function (x) { return x.id === d.id; });
      if (!t) return;
      t.done = !t.done;
      t.doneAt = t.done ? H.todayISO() : '';
      V.saveDB();
      V.render();
    },

    'new-invoice': function () { forms.invoice(); },
    'edit-invoice': function (d) { forms.invoice(d.id); },
    'del-invoice': function (d) { forms.deleteInvoice(d.id); },
    'preview-invoice': function (d) { forms.previewInvoice(d.id); },
    'paid-invoice': function (d) { forms.markPaid(d.id); },
    'copy-invoice': function (d) { forms.duplicateInvoice(d.id); },

    'new-offer': function (d) { forms.offer(d.id); },
    'new-inquiry': function () { forms.inquiry(); },
    'edit-inquiry': function (d) { forms.inquiry(d.id); },
    'convert-inquiry': function (d) { forms.convertInquiry(d.id); },
    'import-inquiries': function () { forms.importInquiries(); },
    'del-inquiry': function (d) {
      const inq = V.db.inquiries.find(function (i) { return i.id === d.id; });
      if (!inq) return;
      V.confirmAction('Smazat poptávku?', 'Poptávka od „' + inq.name + '“ se odstraní z evidence.', 'Smazat', function () {
        V.db.inquiries = V.db.inquiries.filter(function (i) { return i.id !== d.id; });
        V.saveDB();
        V.toast('Poptávka smazána.');
      });
    },

    'export-json': function () { forms.exportJson(); },
    'import-json': function () { forms.importJson(); },
    'demo-data': function () { forms.demo(); },
    'wipe-data': function () { forms.wipe(); },
    'lock': function () { V.lock(); },

    'export-inquiries': function () {
      const rows = V.db.inquiries.map(function (i) {
        return [H.fmtDate(i.received), i.name, i.company, i.email, i.phone, V.INQUIRY_STATUS[i.status] || i.status, V.typeLabel(i.objectType), i.message];
      });
      V.download('poptavky-' + H.todayISO() + '.csv', V.toCsv(['Datum', 'Jméno', 'Firma', 'E-mail', 'Telefon', 'Stav', 'Druh VTZ', 'Zpráva'], rows), 'text/csv');
    },

    'export-clients': function () {
      const rows = V.db.clients.map(function (c) {
        const count = V.db.devices.filter(function (d) { return d.clientId === c.id; }).length;
        return [c.name, c.ico, c.dic, c.street, c.city, c.contact, c.phone, c.email, count];
      });
      V.download('klienti-' + H.todayISO() + '.csv', V.toCsv(['Název', 'IČO', 'DIČ', 'Ulice', 'Město', 'Kontakt', 'Telefon', 'E-mail', 'Zařízení'], rows), 'text/csv');
    },

    'export-devices': function () {
      const rows = V.db.devices.map(function (d) {
        const status = V.deviceStatus(d);
        return [V.clientName(d.clientId), d.name, V.typeLabel(d.type), d.manufacturer, d.model, d.serial, d.year,
          d.location, d.commissioned, d.lastInspection, d.interval, V.deviceDue(d), status.label, d.note];
      });
      V.download('zarizeni-' + H.todayISO() + '.csv', V.toCsv(['Klient', 'Zařízení', 'Druh', 'Výrobce', 'Model',
        'Výrobní číslo', 'Rok výroby', 'Umístění', 'Uvedení do provozu', 'Poslední revize', 'Interval [měsíce]',
        'Příští termín', 'Stav', 'Poznámka'], rows), 'text/csv');
    },

    'export-invoices': function () {
      const rows = V.db.invoices.map(function (i) {
        const t = V.invoiceTotals(i);
        return [i.number, V.clientName(i.clientId), i.issueDate, i.dueDate, V.INVOICE_STATUS[i.status] || i.status, t.total];
      });
      V.download('faktury-' + H.todayISO() + '.csv', V.toCsv(['Číslo', 'Klient', 'Vystaveno', 'Splatnost', 'Stav', 'Celkem'], rows), 'text/csv');
    },

    'export-accounting': function () {
      const money = function (n) { return H.round2(Number(n) || 0).toFixed(2).replace('.', ','); };
      const rows = V.db.invoices.slice().sort(function (a, b) {
        return String(a.issueDate).localeCompare(String(b.issueDate));
      }).map(function (i) {
        const c = V.clientById(i.clientId) || {};
        const t = V.invoiceTotals(i);
        return [
          i.number, i.vs || '', c.name || '', c.ico || '', c.dic || '',
          i.issueDate, i.dueDate, i.paidDate || '',
          V.INVOICE_STATUS[i.status] || i.status,
          money(t.base), money(t.vat), money(t.total), 'CZK',
          i.note || ''
        ];
      });
      const headers = ['Číslo dokladu', 'Variabilní symbol', 'Klient', 'IČO', 'DIČ',
        'Datum vystavení', 'Datum splatnosti', 'Datum úhrady', 'Stav',
        'Základ daně', 'DPH', 'Celkem', 'Měna', 'Poznámka'];
      V.download('ucetni-faktury-' + H.todayISO() + '.csv', V.toCsv(headers, rows), 'text/csv');
      V.log('Exportováno ' + rows.length + ' faktur pro účetní.');
      V.toast('Účetní export stažen (' + rows.length + ' dokladů).');
    },

    'export-inspections': function () {
      const rows = V.db.inspections.map(function (i) {
        const d = V.deviceById(i.deviceId) || {};
        return [H.fmtDate(i.date), V.clientName(d.clientId), d.name, V.INSPECTION_KINDS[i.kind] || i.kind,
          V.INSPECTION_RESULTS[i.result] || i.result, i.technician, i.reportNo, i.nextDate, i.note];
      });
      V.download('revize-' + H.todayISO() + '.csv', V.toCsv(['Datum', 'Klient', 'Zařízení', 'Druh úkonu', 'Výsledek', 'Technik', 'Číslo zprávy', 'Příští termín', 'Poznámka'], rows), 'text/csv');
    },

    'reminder-mail': function (d) { forms.reminderMail(d.clientId || d.id); },
    'reminder-copy': function (d) { forms.reminderCopy(d.clientId || d.id); },
    'reminder-all': function () {
      const msg = forms.reminderText();
      if (!msg) { V.toast('Žádné zařízení k připomenutí.', true); return; }
      const text = msg.subject + '\n\n' + msg.body;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(
          function () { V.toast('Souhrnný text zkopírován.'); },
          function () { V.toast('Kopírování selhalo.', true); }
        );
        return;
      }
      const ta = V.el('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy') ? V.toast('Souhrnný text zkopírován.') : V.toast('Kopírování selhalo.', true);
      } catch (e) { V.toast('Kopírování selhalo.', true); }
      ta.remove();
    },
    'export-calendar': function () { forms.exportCalendar(); },
    'export-tasks': function () {
      const rows = (V.db.tasks || []).map(function (t) {
        const device = t.deviceId ? V.deviceById(t.deviceId) : null;
        return [t.done ? 'hotovo' : 'otevřeno', t.due || '', V.TASK_PRIORITY[t.priority] || t.priority, t.title,
          V.clientName(t.clientId), device ? device.name : '', t.note];
      });
      V.download('ukoly-' + H.todayISO() + '.csv', V.toCsv(['Stav', 'Termín', 'Priorita', 'Úkol', 'Klient', 'Zařízení', 'Poznámka'], rows), 'text/csv');
    },
    'restore-snapshot': function () { forms.restoreSnapshot(); }
  });

})(window.VTZ = window.VTZ || {});
