// ============================================================================
// app.js – Oberfläche des Jahreskalenders (Web-App / PWA)
// Daten bleiben nur im Browser (localStorage). Sicherung über "Daten exportieren".
// ============================================================================
(function () {
  'use strict';
  const C = window.Calc;
  const APP_VERSION = '1.0.79';
  const KEY_DATA = 'jk-daten-v1', KEY_FERIEN = 'jk-ferien-v1', KEY_UI = 'jk-ui-v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PERSON_COLORS = ['#e8743b', '#3b7de8', '#2fa36b', '#a855c7', '#d4a017', '#d6457a', '#1fa3a3', '#7a6a58'];
  const FERIEN_KURZ = { Winterferien: 'Winter', Osterferien: 'Ostern', Pfingstferien: 'Pfingsten', Sommerferien: 'Sommer', Herbstferien: 'Herbst', Weihnachtsferien: 'Weihnachten' };
  const DEFAULT_COLORS = { sat: '#d6e4f5', sun: '#8eb4e3', holiday: '#e6b8b7', ferien: '#92d899' };
  const SHOW_LABELS = { feiertage: 'Fest-, Feier- und Gedenktage', ferien: 'Schulferien', geburtstage: 'Geburtstage', jahreszeiten: 'Jahreszeiten, Sommerzeit',
    kw: 'Kalenderwochen', sonne: 'Sonnenauf- und -untergang', mond: 'Mondphasen', termine: 'Termine', extTermine: 'Termine aus dem Google-Kalender (Import)', extAufgaben: 'Aufgaben aus Google (Import)', extSerien: 'Wiederkehrende Aufgaben aus Google (z. B. täglich)', abwesenheit: 'Abwesenheit (Urlaub, krank …)',
    absLuecke: 'Abwesenheitsbalken an freien Tagen unterbrechen', ferLuecke: 'Ferienbalken an freien Tagen unterbrechen' };

  // ---------------------------------------------------------------- Daten
  // Feiertags-Voreinstellung: bundesweite Feiertage plus die gesetzlichen des Bundeslandes
  function defaultHolidays(bl) {
    const base = {}; C.HOLIDAY_KEYS.forEach(k => base[k] = C.HOLIDAY_DEFAULT_FREE.includes(k));
    return C.holidaysForState(bl, base);
  }
  // Alte Versionen haben nur die bundesweiten Feiertage voreingestellt (ohne Bundesland).
  // Steht die Einstellung noch genau auf diesem alten Stand, wird das Bundesland einmalig ergänzt.
  function isOldDefault(h) {
    return C.HOLIDAY_KEYS.every(k => !!h[k] === C.HOLIDAY_DEFAULT_FREE.includes(k));
  }
  function newProfile(name) {
    const hol = defaultHolidays('NW');
    const show = {}; Object.keys(SHOW_LABELS).forEach(k => show[k] = true);
    show.ferLuecke = false;   // Schulferien standardmäßig durchgehend
    return { id: 'p' + Date.now().toString(36), name: name || 'Mein Kalender', bundesland: 'NW', show, holidays: hol,
      weekdays: [true, true, true, true, true, false, false], reasons: ['Urlaub', 'Gleittage', 'Sonderurlaub', 'Krank'],
      title: 'Jahreskalender', legend: ['', ''], colors: Object.assign({}, DEFAULT_COLORS), birthdays: [], termine: [], persons: [] };
  }
  function normalize(d) {
    if (!d || !Array.isArray(d.profiles) || !d.profiles.length) d = { year: new Date().getFullYear(), profiles: [newProfile()] };
    // Unvollständige oder beschädigte Einträge (z. B. aus einer fremden oder bearbeiteten Datei) aussortieren,
    // damit die App nicht beim Anzeigen hängen bleibt
    const isD = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T12:00:00'));
    const str = s => (s == null ? '' : String(s));
    d.profiles = d.profiles.filter(p => p && typeof p === 'object');
    if (!d.profiles.length) d.profiles = [newProfile()];
    d.profiles.forEach((p, i) => {
      p.id = p.id || 'p' + Date.now().toString(36) + i;
      p.name = str(p.name).trim() || 'Profil ' + (i + 1);
      p.birthdays = (Array.isArray(p.birthdays) ? p.birthdays : []).filter(b => b && isD(b.date))
        .map(b => Object.assign(b, { name: str(b.name) || '?', short: str(b.short) }));
      p.termine = (Array.isArray(p.termine) ? p.termine : []).filter(t => t && isD(t.from))
        .map(t => Object.assign(t, { name: str(t.name) || '?', short: str(t.short), to: isD(t.to) && t.to >= t.from ? t.to : t.from,
          repeat: t.repeat === 'jährlich' ? 'jährlich' : 'nie', art: ['Nur Termin', 'freier Tag', 'Arbeitstag'].includes(t.art) ? t.art : 'Nur Termin' }));
      // Importierte Kalender (Google & Co.): nur gültige Einträge behalten
      p.extern = (Array.isArray(p.extern) ? p.extern : []).filter(c => c && typeof c === 'object' && Array.isArray(c.ev)).map(c => ({
        id: str(c.id) || 'x' + Math.random().toString(36).slice(2, 8), name: str(c.name) || 'Importierter Kalender', at: str(c.at), on: c.on !== false, src: c.src === 'sync' ? 'sync' : 'datei',
        ev: c.ev.filter(e => e && isD(e.s)).map(e => Object.assign(e, { n: str(e.n) || '(ohne Titel)', e: isD(e.e) && e.e >= e.s ? e.e : e.s })) }));
      // bekannte Wiederholungen von Aufgaben (Google gibt sie über die Schnittstelle nicht heraus)
      const tr = p.taskRepeat && typeof p.taskRepeat === 'object' ? p.taskRepeat : {}; p.taskRepeat = {};
      Object.keys(tr).forEach(k => { const r = tr[k]; if (r && ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(r.f)) p.taskRepeat[k] = Object.assign({ f: r.f, n: str(r.n) || k }, +r.i > 1 ? { i: +r.i } : {}); });
      const th = p.taskHist && typeof p.taskHist === 'object' ? p.taskHist : {}; p.taskHist = {};
      Object.keys(th).forEach(k => { if (Array.isArray(th[k])) p.taskHist[k] = th[k].filter(isD).slice(-12); });
      p.persons = (Array.isArray(p.persons) ? p.persons : []).filter(pp => pp && typeof pp === 'object').slice(0, 8);
      p.persons.forEach(pp => {
        pp.name = str(pp.name) || '?';
        pp.entries = (Array.isArray(pp.entries) ? pp.entries : []).filter(e => e && isD(e.from))
          .map(e => Object.assign(e, { to: isD(e.to) && e.to >= e.from ? e.to : e.from, reason: str(e.reason) || 'Urlaub', comment: str(e.comment) }));
      });
    });
    d.profiles.forEach(p => {
      const base = newProfile(p.name);
      if (!p.holidays || !Object.keys(p.holidays).length) p.holidays = defaultHolidays(p.bundesland || 'NW');
      Object.keys(base).forEach(k => { if (p[k] == null) p[k] = base[k]; });
      p.colors = Object.assign({}, DEFAULT_COLORS, p.colors);
      p.show = Object.assign({}, base.show, p.show);
      const stDef = defaultHolidays(p.bundesland || 'NW');
      C.HOLIDAY_KEYS.forEach(k => { if (p.holidays[k] == null) p.holidays[k] = stDef[k]; });
      if (!p.holidaysBl) {
        if (isOldDefault(p.holidays)) p.holidays = C.holidaysForState(p.bundesland, p.holidays);
        p.holidaysBl = true;
      }
      p.persons.forEach((pp, i) => { pp.color = pp.color || PERSON_COLORS[i % 8]; pp.entries = pp.entries || []; pp.days = +pp.days || 0; });
    });
    if (!d.profiles.some(p => p.id === d.activeProfile)) d.activeProfile = d.profiles[0].id;
    d.year = Math.round(+d.year); if (!(d.year >= 1900 && d.year <= 2199)) d.year = new Date().getFullYear();
    d.app = 'jahreskalender'; d.version = 1;
    return d;
  }
  const firstStart = !localStorage.getItem(KEY_DATA);
  let data = normalize(load(KEY_DATA));
  let ferienUser = load(KEY_FERIEN) || {};
  // Ältere Versionen haben beim Download mehrere Abschnitte (z. B. Berufsschulen, Inseln) zu einem viel zu langen
  // Zeitraum zusammengefasst. Genau diese falschen Zeiträume einmalig entfernen, dann gelten die korrigierten Daten.
  (window.FERIEN_ALT_FALSCH || []).forEach(([bl, y, t, a, b]) => {
    const r = ((ferienUser[bl] || {})[y] || {})[t];
    if (r && r[0] === a && r[1] === b) { delete ferienUser[bl][y][t]; ferienUser.bereinigt = true; }
  });
  if (ferienUser.bereinigt) { delete ferienUser.bereinigt; store(KEY_FERIEN, ferienUser); }
  // Sicherungs-Erinnerung: wann zuletzt exportiert, wie viele Änderungen seitdem
  const KEY_BACKUP = 'jk-backup-v1';

  // ---------------------------------------------------------------- Kostenlos / Pro
  // Pro schaltet frei: Urlaubsplaner für mehrere Personen, PDF A3–A0 und Halbjahre mit Kommentaren ohne Fußzeile,
  // mehrere Profile, eigene Farben und Legende. Vorhandene Einträge werden in der kostenlosen Variante nie gelöscht oder gesperrt.
  // In der Android-App entscheidet Google Play (AndroidApp.isPro / buyPro). Die Web-Version ist für alle vollständig (Pro).
  // Nur im Testmodus (geheimer Adresszusatz ?test=herbi, beenden mit ?test=aus) gibt es einen Schalter, um die kostenlose Variante anzusehen.
  const KEY_PRO = 'jk-pro-v1', KEY_TEST = 'jk-test-v1', PRO_PREIS = '2,99 €';
  try {
    const t = new URLSearchParams(location.search).get('test');
    if (t === 'herbi') localStorage.setItem(KEY_TEST, '1');
    if (t === 'aus') { localStorage.removeItem(KEY_TEST); localStorage.removeItem(KEY_PRO); }
  } catch (e) { /* ohne Speicher */ }
  const testMode = () => { try { return localStorage.getItem(KEY_TEST) === '1'; } catch (e) { return false; } };
  const inStoreApp = () => !!(window.AndroidApp && typeof window.AndroidApp.isPro === 'function');
  function isPro() {
    try { if (inStoreApp()) return !!window.AndroidApp.isPro(); } catch (e) { /* weiter mit Browser */ }
    if (!testMode()) return true;   // Web-Version: alles frei
    try { return localStorage.getItem(KEY_PRO) !== '0'; } catch (e) { return true; }
  }
  function setPro(on) { try { localStorage.setItem(KEY_PRO, on ? '1' : '0'); } catch (e) { /* ohne Speicher */ } }
  const proTag = ' <span class="proTag">Pro</span>';
  // Hinweisfenster, wenn eine Pro-Funktion angetippt wird
  function proDialog(what) {
    const dlg = $('#dlg'), store = window.AndroidApp && typeof window.AndroidApp.buyPro === 'function';
    returnToDay = null;
    $('#dlgTitle').textContent = '⭐ Jahreskalender Pro';
    $('#dlgBody').innerHTML = `<p>${what ? '<b>' + esc(what) + '</b> gibt es' : 'Noch mehr Möglichkeiten gibt es'} in <b>Jahreskalender Pro</b> – einmalig ${PRO_PREIS}, kein Abo, keine Werbung.</p>
      <ul class="wlist"><li>🏖️ Urlaubsplaner für bis zu 8 Personen</li><li>📄 PDF in A4 bis A0, auch als zwei Halbjahre mit größerer Schrift</li>
      <li>💬 Kommentare im PDF, ohne Fußzeile</li><li>👥 Mehrere Profile, z. B. privat und Verein</li><li>🎨 Eigene Farben und Legende</li></ul>
      <p class="small">Alle deine Einträge bleiben beim Freischalten erhalten.${store ? '' : ' <b>Testmodus:</b> Hier wird Pro nur zum Ausprobieren eingeschaltet – bezahlt wird später in der Android-App über Google Play.'}</p>`;
    $('#dlgFoot').innerHTML = `<button class="btn" id="dlgCancel">Später</button><span class="sp"></span><button class="btn primary" id="dlgOk">Pro freischalten${store ? ' – ' + PRO_PREIS : ' (Test)'}</button>`;
    $('#dlgCancel').onclick = () => dlg.close();
    $('#dlgOk').onclick = () => {
      dlg.close();
      if (store) { window.AndroidApp.buyPro(); return; }
      setPro(true); render(); toast('Pro ist eingeschaltet (Testmodus).');
    };
    dlg.showModal();
  }
  // Freiwillige Unterstützung per PayPal – nur in der Web-Version. In der Android-App (Google Play) ausgeblendet,
  // weil Google dort keine Hinweise auf andere Zahlungswege als Google Play erlaubt.
  const SPENDE_URL = 'https://paypal.me/herbikl';
  const inApp = () => !!window.AndroidApp;
  const spendeBox = (wo) => inApp() ? '' : `<div class="note spende"><b>☕ Gefällt dir der Jahreskalender?</b>
    <p>Er ist ohne Werbung und ohne Anmeldung. Wenn du die Weiterentwicklung unterstützen möchtest, freue ich mich über einen kleinen Beitrag per PayPal – ganz freiwillig.</p>
    <a class="btn primary" href="${SPENDE_URL}" target="_blank" rel="noopener" data-spende="${wo}">Mit PayPal unterstützen</a></div>`;
  // Wird von der Android-App nach erfolgreichem Kauf aufgerufen
  window.proFreigeschaltet = () => { render(); toast('Danke! Jahreskalender Pro ist freigeschaltet.'); };
  const backup = load(KEY_BACKUP) || {};
  const ui = Object.assign({ tab: 'kalender', sub: 'geburtstage', view: window.innerWidth < 800 ? 'monat' : 'jahr', month: new Date().getMonth() + 1, pdfSize: 'a4', pdfLayout: 'half' }, load(KEY_UI) || {});
  if (ui.tab === 'liste') ui.tab = 'kalender';   // Reiter „Liste“ gibt es nicht mehr
  if (ui.tab === 'abwesenheit') { ui.tab = 'eingaben'; ui.sub = 'abwesenheit'; }   // Reiter „Urlaub“ steckt jetzt in Eingaben
  function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast('Speichern im Browser nicht möglich: ' + e.message, true); } }
  const save = () => store(KEY_DATA, data);
  const saveUI = () => store(KEY_UI, ui);
  const prof = () => data.profiles.find(p => p.id === data.activeProfile);
  function ferienAll() {
    const out = JSON.parse(JSON.stringify(window.FERIEN_DEFAULT || {}));
    // je Ferienart überlagern (nicht das ganze Jahr), damit mitgelieferte Termine erhalten bleiben
    Object.keys(ferienUser).forEach(bl => {
      out[bl] = out[bl] || {};
      Object.keys(ferienUser[bl] || {}).forEach(y => { out[bl][y] = Object.assign({}, out[bl][y], ferienUser[bl][y]); });
    });
    return out;
  }
  let Y = null;
  const rebuild = () => { Y = C.buildYear(data.year, prof(), ferienAll()); };

  // ---------------------------------------------------------------- Hilfen
  // Darstellung: hell (Standard), dunkel oder wie am Gerät
  function applyTheme() {
    const t = ui.theme || 'hell';
    const dark = t === 'dunkel' || (t === 'system' && !!window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
  }
  if (window.matchMedia) { const mq = matchMedia('(prefers-color-scheme: dark)'); mq.addEventListener && mq.addEventListener('change', () => { if ((ui.theme || 'hell') === 'system') applyTheme(); }); }

  // „App teilen“: Teilen-Fenster des Geräts, sonst Link in die Zwischenablage
  const APP_URL = 'https://herbigithubgpt.github.io/Jahreskalender/';
  const PLAY_URL = 'https://play.google.com/store/apps/details?id=de.jahreskalender.app';
  async function shareApp() {
    const url = inApp() ? PLAY_URL : APP_URL;
    try { if (navigator.share) { await navigator.share({ title: 'Jahreskalender', text: 'Jahreskalender & Urlaubsplaner – Jahresübersicht mit Feiertagen, Ferien und Urlaubsplanung', url }); return; } }
    catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Der Link zum Kalender ist kopiert. Du kannst ihn jetzt einfügen.'); }
    catch (e) { toast('Bitte kopiere diesen Link: ' + url); }
  }

  function toast(msg, err) {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (err ? ' err' : '');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'toast', err ? 6000 : 3000);
  }
  const lineText = it => (it.type === 'feiertag' && it.free ? '*' : '') + it.text;
  const dateDE = s => C.fmt.de(s);
  function confirmBox(msg) { return window.confirm(msg); }
  // Löschen mit „Rückgängig“: vorher Stand merken, danach 8 Sekunden lang wiederherstellbar
  function commitUndo(msg, before) {
    commit();
    const t = $('#toast');
    t.innerHTML = `<span>${esc(msg)}</span> <button class="undo" type="button">Rückgängig</button>`;
    t.className = 'toast show';
    $('.undo', t).onclick = () => { data = normalize(JSON.parse(before)); clearTimeout(toast.t); t.className = 'toast'; commit('Wiederhergestellt.'); };
    clearTimeout(toast.t); toast.t = setTimeout(() => t.className = 'toast', 8000);
  }

  // Dialog mit Formular. fields: [{key,label,type,options,required,value,help}]
  // Wurde der Eintrag aus dem Tagesfenster geöffnet, danach wieder den Tag anzeigen
  let returnToDay = null;
  function closeForm() {
    $('#dlg').close();
    if (returnToDay && Y.days[returnToDay]) { const s = returnToDay; returnToDay = null; dayDialog(s); } else returnToDay = null;
  }
  $('#dlg').addEventListener('cancel', () => { returnToDay = null; });   // Esc: nicht zurückspringen
  // Enter in einem Eingabefeld: immer „Speichern“ (bzw. „Los geht’s“, „PDF erstellen“) auslösen.
  // Ohne das würde der Browser den ersten Knopf im Dialog drücken – das war „Löschen“ oder „Abbrechen“.
  $('#dlg').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.isComposing || e.target.tagName !== 'INPUT' || /^(button|submit|checkbox|radio|color|file)$/.test(e.target.type)) return;
    e.preventDefault();
    const ok = $('#dlgOk') || $('#wOk');
    if (ok && $('#dlg').contains(ok)) ok.click();
  });
  // Alle Knöpfe im Dialog sind normale Knöpfe, keine Absende-Knöpfe
  new MutationObserver(() => $$('#dlg button:not([type])').forEach(b => b.type = 'button')).observe($('#dlg'), { childList: true, subtree: true });
  function formDialog(title, fields, onSave, extraBtn) {
    const dlg = $('#dlg');
    $('#dlgTitle').textContent = title;
    const body = $('#dlgBody');
    body.innerHTML = fields.map(f => {
      const id = 'f_' + f.key, v = f.value == null ? '' : f.value;
      let inp;
      if (f.type === 'select') inp = `<select id="${id}">${f.options.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
      else if (f.type === 'color') inp = `<input id="${id}" type="color" value="${esc(v || '#888888')}">`;
      else inp = `<input id="${id}" type="${f.type || 'text'}" value="${esc(v)}"${f.max ? ` maxlength="${f.max}"` : ''}${f.type === 'number' ? ' inputmode="numeric" min="0"' : ''}>`;
      return `<label class="fld"><span>${esc(f.label)}${f.required ? ' *' : ''}</span>${inp}${f.help ? `<small>${esc(f.help)}</small>` : ''}</label>`;
    }).join('') + '<p class="dlgErr" id="dlgErr"></p>';
    const foot = $('#dlgFoot');
    foot.innerHTML = (extraBtn ? `<button class="btn danger" id="dlgExtra">${esc(extraBtn.label)}</button>` : '') + '<span class="sp"></span><button class="btn" id="dlgCancel">Abbrechen</button><button class="btn primary" id="dlgOk">Speichern</button>';
    $('#dlgCancel').onclick = closeForm;
    if (extraBtn) $('#dlgExtra').onclick = () => { if (extraBtn.onClick() !== false) closeForm(); };
    $('#dlgOk').onclick = () => {
      const vals = {};
      fields.forEach(f => { const el = $('#f_' + f.key); vals[f.key] = f.type === 'number' ? (el.value === '' ? '' : +el.value) : el.value.trim(); });
      const miss = fields.find(f => f.required && (vals[f.key] === '' || vals[f.key] == null));
      if (miss) { $('#dlgErr').textContent = 'Bitte „' + miss.label + '“ ausfüllen.'; return; }
      const err = onSave(vals);
      if (err) { $('#dlgErr').textContent = err; return; }
      closeForm();
    };
    dlg.showModal();
    const first = body.querySelector('input,select'); if (first && window.matchMedia('(pointer:fine)').matches) first.focus();
  }

  // ---------------------------------------------------------------- Kopf
  function renderHeader() {
    // Jahr als Auswahlliste: 10 Jahre zurück bis 15 Jahre voraus (das angezeigte Jahr ist immer dabei)
    const ys = $('#year'), now = new Date().getFullYear(), lo = Math.min(now - 10, data.year), hi = Math.max(now + 15, data.year);
    if (ys.dataset.range !== lo + '-' + hi) {
      let o = ''; for (let y = lo; y <= hi; y++) o += `<option value="${y}"${y === now ? ' style="font-weight:700"' : ''}>${y}</option>`;
      ys.innerHTML = o; ys.dataset.range = lo + '-' + hi;
    }
    ys.value = String(data.year);
    const br = $('.brand span'); if (br) br.innerHTML = 'Jahreskalender' + (isPro() && (inStoreApp() || testMode()) ? ' <b class="proBadge">Pro</b>' : '');
    $('#profileSel').innerHTML = data.profiles.map(p => `<option value="${p.id}"${p.id === data.activeProfile ? ' selected' : ''}>${esc(p.name)}</option>`).join('');
    $$('.tabs > button').forEach(b => { b.classList.toggle('on', b.dataset.tab === ui.tab); if (b.dataset.tab === ui.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    $('#btnHelp').classList.toggle('on', ui.tab === 'hilfe');
  }

  // ---------------------------------------------------------------- Kalender
  // Sonnenzeiten: „8:34“ statt „08:34“; Text für Tooltip und Tagesfenster
  const hm0 = t => t.replace(/^0/, '');
  const sunTip = d => d.sun ? 'Sonnenaufgang ' + d.sun.rise + ' Uhr, Sonnenuntergang ' + d.sun.set + ' Uhr (Tageslänge ' + C.dayLen(d.sun.len) + ')' : '';
  function dayClass(d) {
    const wd = C.dow(d.date), p = prof();
    if (d.holidayFree) return 'hol';
    if (wd === 6) return 'sun';
    if (wd === 5 || !p.weekdays[wd]) return 'sat';
    return '';
  }
  // Schnellschalter für importierte Termine und Aufgaben (nur sichtbar, wenn etwas importiert wurde)
  function extToggles(p) {
    const ev = [].concat(...(p.extern || []).map(c => c.ev));
    const hasT = ev.some(e => e.k !== 'a'), hasA = ev.some(e => e.k === 'a'), hasS = ev.some(e => e.k === 'a' && e.r);
    if (!hasT && !hasA) return '';
    const b = (key, label, tip) => `<button data-ext="${key}" class="${p.show[key] !== false ? 'on' : ''}" title="${tip}" aria-pressed="${p.show[key] !== false}">${label}</button>`;
    return `<div class="seg extSeg">${hasT ? b('extTermine', '📅 Google', 'Importierte Google-Termine ein- oder ausblenden') : ''}${hasA ? b('extAufgaben', '» Aufgaben', 'Importierte Aufgaben ein- oder ausblenden') : ''}${hasS && p.show.extAufgaben !== false ? b('extSerien', '🔁<span class="lbl"> Wiederkehrend</span>', 'Wiederkehrende Aufgaben (täglich, wöchentlich …) ein- oder ausblenden – die einmaligen bleiben sichtbar') : ''}</div>`;
  }
  function renderKalender() {
    const p = prof(), y = data.year;
    const absMany = Y.stats.filter(st => st.entries.some(e => e.inYear)).length > 4;   // viele Personen: schmalere Balken
    const head = `<div class="kalTools">
      <div class="seg"><button data-view="jahr" class="${ui.view === 'jahr' ? 'on' : ''}">Jahr</button><button data-view="monat" class="${ui.view === 'monat' ? 'on' : ''}">Monat</button>${p.show.sonne !== false ? `<button data-view="sonne" class="${ui.view === 'sonne' ? 'on' : ''}" title="Sonnenauf- und -untergang als Jahresliste">☀ Sonne</button>` : ''}</div>${extToggles(p)}
      <span class="info">${Y.workdays} Arbeitstage · ${Y.freedays} freie Tage</span></div>`;
    let body = '';
    if (ui.view === 'sonne' && p.show.sonne === false) ui.view = 'jahr';
    if (ui.view === 'sonne') {
      // Jahresliste der Sonnenzeiten: Zeilen = Tage, Spalten = Monate
      const pl = C.sunPlace(p), all = Object.values(Y.days).filter(d => d.sun);
      const kurz = all.reduce((a, d) => d.sun.lenS < a.sun.lenS ? d : a, all[0]), lang = all.reduce((a, d) => d.sun.lenS > a.sun.lenS ? d : a, all[0]);
      body = `<div class="sunBox"><h2 class="kalTitle">☀ Sonnenauf- und -untergang ${y} – ${esc(pl.name)}</h2>
        <p class="small">↑ Sonnenaufgang · ↓ Sonnenuntergang · ☀ Tageslänge (Stunden:Minuten) · Uhrzeiten in deutscher Zeit, Sommerzeit berücksichtigt. Kürzester Tag: ${C.fmt.deShort(kurz.date)} (${C.dayLen(kurz.sun.len)}), längster Tag: ${C.fmt.deShort(lang.date)} (${C.dayLen(lang.sun.len)}).
          <a href="#" id="sunOrt">Ort ändern</a> · <a href="#" onclick="window.print();return false">Drucken</a></p>
        <div class="sunWrap"><table class="sunTab"><thead><tr><th></th>${C.MONTHS.map(mn => `<th>${mn.slice(0, 3)}</th>`).join('')}</tr></thead><tbody>`;
      for (let dd = 1; dd <= 31; dd++) {
        body += `<tr><th>${dd}.</th>`;
        for (let m = 1; m <= 12; m++) {
          const s = dd <= C.daysInMonth(y, m) ? C.iso(y, m, dd) : null, d = s && Y.days[s];
          body += !d || !d.sun ? '<td class="x"></td>' : `<td class="${dayClass(d)}${s === todayISO() ? ' today' : ''}" data-d="${s}" title="${esc(C.fmt.deShort(s) + ': ' + sunTip(d))}"><div class="st"><b>↑</b><span>${d.sun.rise}</span><b>↓</b><span>${d.sun.set}</span><b>☀︎</b><span class="len">${String(Math.floor(d.sun.len / 60)).padStart(2, '0')}:${String(d.sun.len % 60).padStart(2, '0')} h</span></div></td>`;
        }
        body += '</tr>';
      }
      body += '</tbody></table></div></div>';
    } else if (ui.view === 'jahr') {
      // Überschrift und Monatsnamen bleiben beim Scrollen oben stehen (eigener Kopf, der waagerecht mitscrollt)
      body = `<div class="yBox"><div class="yStick"><h2 class="kalTitle">${esc((p.title || 'Jahreskalender') + ' ' + y)}</h2>
        <div class="yHeadWrap"><div class="year yHead">${C.MONTHS.map(mn => `<div class="mcol"><div class="mhead">${mn}</div></div>`).join('')}</div></div></div>
        <div class="yearWrap"><div class="year">`;
      for (let m = 1; m <= 12; m++) {
        body += `<div class="mcol">`;
        const dim = C.daysInMonth(y, m);
        for (let dd = 1; dd <= 31; dd++) {
          if (dd > dim) { body += '<div class="day empty"></div>'; continue; }
          const s = C.iso(y, m, dd), d = Y.days[s];
          const lines = [].concat(d.top, d.mid, d.bot).map(lineText);
          const tip = d.items.map(it => it.text).concat(d.sun ? [sunTip(d)] : []).join('\n');
          const ferOn = C.ferBar(d, p.show), absOn = C.absBar(d, p.show);
          body += `<div class="day${d.ferien ? ' fer' : ''}${s === todayISO() ? ' today' : ''}" data-d="${s}" title="${esc(tip)}">
            <div class="dn ${dayClass(d)}"><b>${String(dd).padStart(2, '0')} ${C.WD[C.dow(s)]}</b>${d.kw ? `<i>${d.kw}.KW</i>` : d.sun ? `<i class="sunT"><span>↑</span>${hm0(d.sun.rise)}<br><span>↓</span>${hm0(d.sun.set)}</i>` : ''}</div>
            <div class="tx${d.moon ? ' hm' : ''}">${lines.map(l => `<div>${esc(l)}</div>`).join('')}</div>
            ${d.moon ? `<span class="moon">${d.moon.full ? '○' : '●'}</span>` : ''}
            ${ferOn ? '<i class="fs"></i>' : ''}<div class="abs${absMany ? ' many' : ''}">${absOn ? absSlots(d) : ''}</div></div>`;
        }
        body += '</div>';
      }
      body += '</div></div></div>' + kalFooter();
    } else {
      const m = ui.month, dim = C.daysInMonth(y, m);
      body = `<div class="monthNav"><button class="btn icon" id="mPrev" aria-label="Vormonat">‹</button><h2>${C.MONTHS[m - 1]} ${y}</h2><button class="btn icon" id="mNext" aria-label="Folgemonat">›</button></div><div class="mlist">`;
      for (let dd = 1; dd <= dim; dd++) {
        const s = C.iso(y, m, dd), d = Y.days[s];
        const items = d.items.filter(it => it.type !== 'mond' || true);
        body += `<div class="mrow${C.ferBar(d, p.show) ? ' fer' : ''}${s === todayISO() ? ' today' : ''}" data-d="${s}">
          <div class="dn ${dayClass(d)}"><b>${String(dd).padStart(2, '0')}</b><span>${C.WD[C.dow(s)]}</span>${d.kw ? `<i>KW ${d.kw}</i>` : ''}${d.sun ? `<i class="sunT" title="${esc(sunTip(d))}"><span>↑</span>${hm0(d.sun.rise)} <span>↓</span>${hm0(d.sun.set)}</i>` : ''}</div>
          <div class="mtx">${items.map(it => `<div class="it ${it.type}">${esc(lineText(it))}</div>`).join('')}
          ${d.abs.map(a => `<div class="it absit"><i style="background:${esc(a.color)}"></i>${esc(a.name)}: ${esc(a.reason)}${a.comment ? ' – ' + esc(a.comment) : ''}</div>`).join('')}
          ${d.ferien ? `<div class="it ferit">${esc(d.ferien)}</div>` : ''}</div></div>`;
      }
      body += '</div>';
    }
    // Am PC stehen Jahr/Monat, Arbeitstage und „Heute“ rechts in der Reiterzeile, am Handy über dem Kalender
    const hints = backupHint() + ferienHint();
    if (wideScreen.matches) { $('#tabTools').innerHTML = head; $('#main').innerHTML = hints + body; }
    else $('#main').innerHTML = hints + head + body;
    if ($('#fhLoad')) {
      $('#fhLoad').onclick = () => loadFerien(prof().bundesland, data.year - 1, data.year + 1, true);
      $('#fhEdit').onclick = () => { ui.tab = 'eingaben'; ui.sub = 'ferien'; saveUI(); render(); window.scrollTo(0, 0); };
    }
    if ($('#bkNow')) { $('#bkNow').onclick = exportData; $('#bkLater').onclick = () => { backup.snooze = Date.now() + 7 * 864e5; store(KEY_BACKUP, backup); render(); }; }
    $$('.seg button[data-view]').forEach(b => b.onclick = () => { ui.view = b.dataset.view; saveUI(); render(); });
    $$('[data-ext]').forEach(b => b.onclick = () => { const k = b.dataset.ext; p.show[k] = p.show[k] === false; commit(p.show[k] ? 'Eingeblendet.' : 'Ausgeblendet.'); });
    if ($('#sunOrt')) $('#sunOrt').onclick = e => { e.preventDefault(); ui.tab = 'einstellungen'; ui.open = Object.assign(ui.open || {}, { sunCard: 1 }); saveUI(); render(); setTimeout(() => { const c = $('#sunCard'); if (c) c.scrollIntoView({ block: 'start' }); }, 50); };
    $$('.sunTab td[data-d]').forEach(td => td.onclick = () => dayDialog(td.dataset.d));
    if ($('#mPrev')) {
      $('#mPrev').onclick = () => { if (ui.month === 1) { ui.month = 12; data.year--; save(); rebuild(); } else ui.month--; saveUI(); render(); };
      $('#mNext').onclick = () => { if (ui.month === 12) { ui.month = 1; data.year++; save(); rebuild(); } else ui.month++; saveUI(); render(); };
    }
    $$('[data-d]', $('#main')).forEach(el => {
      el.onclick = () => dayDialog(el.dataset.d);
      // per Tastatur bedienbar: Tab zum Tag, Enter oder Leertaste öffnet die Details
      el.tabIndex = 0; el.setAttribute('role', 'button');
      el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dayDialog(el.dataset.d); } };
    });
    if (jumpToday) { const start = jumpToday === 'start'; jumpToday = false; requestAnimationFrame(() => {
      const el = $('[data-d="' + todayISO() + '"]', $('#main'));
      if (el) { el.scrollIntoView({ block: 'center', inline: 'center', behavior: start ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
    }); }
    if (ui.view === 'sonne') setStickTop();
    if (ui.view === 'jahr') {
      requestAnimationFrame(fitCells);
      setStickTop();
      const yw = $('.yearWrap'), yh = $('.yHeadWrap');
      if (yw && yh) yw.addEventListener('scroll', () => { yh.scrollLeft = yw.scrollLeft; }, { passive: true });
    }
  }
  // Höhe der oben festen Leisten (Kopfzeile, am PC auch die Reiter): darunter bleibt der Kalenderkopf stehen
  function setStickTop() {
    const top = $('.top'), tabs = $('.tabs');
    let h = top ? top.offsetHeight : 0;
    if (tabs && getComputedStyle(tabs).position === 'sticky') h = Math.max(h, (parseFloat(getComputedStyle(tabs).top) || 0) + tabs.offsetHeight);
    document.documentElement.style.setProperty('--stickTop', h + 'px');
    // Am Handy liegt die Reiterleiste fest unten: deren Höhe für Scrollbereiche (Sonnen-Jahresliste) mit abziehen
    document.documentElement.style.setProperty('--stickBottom', (tabs && getComputedStyle(tabs).position === 'fixed' ? tabs.offsetHeight : 0) + 'px');
  }
  // Text in den Tageszellen: bis zum Rand schreiben, bei Platzmangel Schrift verkleinern
  function fitCells() {
    // Jeder Eintrag bleibt eine eigene Zeile (kein Umbruch). Passt etwas nicht, wird die Schrift kleiner.
    $$('.year .tx').forEach(tx => {
      if (!tx.children.length) return;
      // Breite genau messen (Bruchteile von Pixeln): scrollWidth ist gerundet und übersieht knappe Überläufe,
      // die der Browser dann trotzdem mit „…“ abschneidet
      const rg = document.createRange();
      const wide = c => { rg.selectNodeContents(c); return rg.getBoundingClientRect().width > c.getBoundingClientRect().width - 0.5; };
      const over = () => tx.scrollHeight > tx.clientHeight + 1 || Array.from(tx.children).some(wide);
      let fs = 10;
      tx.style.fontSize = '';
      while (over() && fs > 6) { fs -= 0.5; tx.style.fontSize = fs + 'px'; }
    });
  }
  const wideScreen = window.matchMedia('(min-width: 701px)');
  wideScreen.addEventListener('change', () => { if (ui.tab === 'kalender') render(); });
  window.addEventListener('resize', () => { if (ui.tab === 'kalender' && ui.view === 'jahr') { fitCells(); setStickTop(); } });
  // feste Spur je Person, damit die Balken über mehrere Tage durchgehend sind
  function absSlots(d) {
    if (!d.abs.length) return '';
    const act = Y.stats.map((st, i) => st.entries.some(e => e.inYear) ? i : -1).filter(i => i >= 0);
    const max = Math.max(...d.abs.map(a => act.indexOf(a.pi)));
    let h = '';
    for (let k = 0; k <= max; k++) {
      const a = d.abs.find(x => act.indexOf(x.pi) === k);
      h += a ? `<i style="background:${esc(a.color)}" title="${esc(C.absenceTip(a.name, a, prof()))}"></i>` : '<i></i>';
    }
    return h;
  }
  // „Heute“: aktuelles Jahr und (in der Monatsansicht) aktuellen Monat zeigen und zum Tag scrollen
  let jumpToday = false;
  function goToday() {
    const t = new Date(), yNow = t.getFullYear();
    ui.month = t.getMonth() + 1; ui.tab = 'kalender'; saveUI(); jumpToday = true;
    if (data.year !== yNow) { data.year = yNow; viewChange(); } else render();
  }
  function todayISO() { const t = new Date(); return C.iso(t.getFullYear(), t.getMonth() + 1, t.getDate()); }
  function kalFooter() {
    const p = prof();
    const fer = C.FERIEN_TYPES.map(t => {
      const r = Y.ferien.filter(f => f.type === t && f.year === data.year);
      return `<div><b>${FERIEN_KURZ[t] || t}</b><span>${r.length ? r.map(f => C.fmt.deShort(f.from) + ' – ' + C.fmt.deShort(f.to)).join(', ') : '–'}</span></div>`;
    }).join('');
    const pers = Y.stats.filter(s => s.entries.some(e => e.inYear)).map(s => `<span class="pl"><i style="background:${esc(s.person.color)}"></i>${esc(s.person.name)} <b title="${s.person.days ? 'genommene Urlaubstage / Urlaubstage im Jahr' : 'genommene Urlaubstage'}">${s.urlaub}${s.person.days ? '/' + s.person.days : ''}</b></span>`).join('');
    return `<div class="kalFoot">
      ${p.show.ferien !== false ? `<div class="ferTab"><h3>Schulferien ${esc(C.BUNDESLAENDER[p.bundesland] || '')} ${data.year}</h3><div class="ferGrid">${fer}</div></div>` : ''}
      <div class="leg">${(p.legend || []).filter(Boolean).map(l => `<div>${esc(l)}</div>`).join('')}${pers ? `<div>${pers}</div>` : ''}
      <div class="small">${Y.workdays} Arbeitstage · ${Y.freedays} freie Tage · * = arbeitsfreier Feiertag · ● Neumond · ○ Vollmond${p.show.sonne !== false ? ' · ↑ Sonnenaufgang ↓ Sonnenuntergang (' + esc(C.sunPlace(p).name) + ')' : ''} · Tag antippen für Details</div></div></div>`;
  }
  // ---------------------------------------------------------------- Ort für die Sonnenzeiten (Einstellungen)
  // ---------------------------------------------------------------- Import aus dem Google-Kalender (Datei, bleibt auf dem Gerät)
  // Google-Bereich in den Einstellungen: verbunden → nur Status, Knöpfe und Kalenderliste;
  // nicht verbunden → zwei klare Wege (automatisch oder per Datei). Lange Erklärungen nur zum Aufklappen.
  function extCard(p) {
    const on = !!(gsync.url && gsync.key);
    const last = gsync.last ? new Date(gsync.last).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' Uhr' : 'noch nie';
    const list = (p.extern || []).map((c, i) => {
      const nA = c.ev.filter(e => e.k === 'a').length, nB = c.ev.filter(e => e.k === 'b').length, nT = c.ev.length - nA - nB;
      const what = [nT ? nT + (nT === 1 ? ' Termin' : ' Termine') : '', nA ? nA + (nA === 1 ? ' Aufgabe' : ' Aufgaben') : '', nB ? nB + (nB === 1 ? ' Geburtstag' : ' Geburtstage') : ''].filter(Boolean).join(' · ') || 'keine aktuellen Einträge';
      return `<li><label class="chk"><input type="checkbox" data-extOn="${i}"${c.on !== false ? ' checked' : ''}><span><b>${esc(c.name)}</b> <small>${what}${c.src === 'sync' ? '' : c.at ? ' · Datei vom ' + esc(new Date(c.at).toLocaleDateString('de-DE')) : ''}</small></span></label>
        ${c.src === 'sync' ? '' : `<button class="btn sm danger" data-extDel="${i}" aria-label="${esc(c.name)} entfernen">Entfernen</button>`}</li>`;
    }).join('');
    const fileHelp = `<details class="small help"><summary>ⓘ So bekommst du die Datei</summary>
        <p><b>Termine:</b> am Computer <b>calendar.google.com</b> → Zahnrad ⚙ → Einstellungen → „Importieren &amp; Exportieren“ → „Exportieren“. Die ZIP-Datei nicht entpacken.</p>
        <p><b>Aufgaben:</b> <b>takeout.google.com</b> → „Alle Auswahl aufheben“ → nur „Tasks“ anhaken → „Export erstellen“.</p>
        <p>Neu einlesen ersetzt den gleichnamigen Kalender – es entstehen keine doppelten Einträge.</p></details>`;
    const fileInput = `<input type="file" id="extFile" accept=".ics,.zip,.json,text/calendar,application/zip,application/json" multiple hidden>`;
    if (on) return `<div class="subSec" id="gsyncCard"><h4>🔄 Google${isPro() ? '' : proTag}</h4>
      <p class="gsStatus">✔ verbunden · letzter Abgleich: <b>${esc(last)}</b>${gsync.err ? ` · <span class="warnTxt">⚠ ${esc(gsync.err)}</span>` : ''}</p>
      <div class="btnrow"><button class="btn primary" id="gsNow">Jetzt abgleichen</button>
        <select id="gsAuto" aria-label="Automatisch abgleichen" title="Wann automatisch abgleichen?"><option value="tag"${(gsync.auto || 'tag') === 'tag' ? ' selected' : ''}>automatisch beim Start</option><option value="start"${gsync.auto === 'start' ? ' selected' : ''}>bei jedem Start</option><option value="aus"${gsync.auto === 'aus' ? ' selected' : ''}>nur auf Knopfdruck</option></select></div>
      ${list ? `<ul class="extList">${list}</ul>` : ''}
      <details class="small help tipRep"><summary>💡 Tipp: tägliche und andere wiederkehrende Aufgaben</summary>
        <p>Google verrät beim Abgleich nicht, ob eine Aufgabe wiederkehrt. Schreib die Wiederholung deshalb einfach mit in den Namen der Aufgabe bei Google, z. B. <b>„Gabapentin täglich“</b> oder <b>„Müll alle 2 Wochen“</b>. Dann steht sie an jedem fälligen Tag im Kalender – das Stichwort selbst wird nicht angezeigt.</p>
        <p>Erkannt werden: <i>täglich, jeden Tag, alle 2 Tage, wöchentlich, jede Woche, alle 2 Wochen, 14-tägig, monatlich, jeden Monat, alle 3 Monate, vierteljährlich, halbjährlich, jährlich, jedes Jahr</i>. Klammern oder Bindestriche stören nicht.</p>
        <p>Ohne Stichwort lernt der Kalender die Wiederholung nach ein paar Tagen selbst. Ein- und ausblenden kannst du wiederkehrende Aufgaben oben im Kalender mit <b>🔁 Wiederkehrend</b>.</p></details>
      <p class="small gsMore"><button class="linkBtn" id="gsOff">Verbindung trennen</button> · <button class="linkBtn" id="extImp">zusätzlich per Datei einlesen</button> · <a href="google-sync.html" target="_blank" rel="noopener">Anleitung &amp; Skript</a></p>
      ${fileInput}</div>`;
    return `<div class="subSec" id="gsyncCard"><h4>🔄 Google-Kalender, Aufgaben und Geburtstage${isPro() ? '' : proTag}</h4>
      <div class="gsChoice">
        <div class="gsOpt"><b>Automatisch abgleichen</b> <span class="tagRec">empfohlen</span>
          <p class="small">Einmal einrichten, dann holt sich der Kalender alles selbst.</p>
          <p class="small"><a href="google-sync.html" target="_blank" rel="noopener">Anleitung und Skript öffnen</a></p>
          <details class="small"><summary>Adresse und Schlüssel eintragen</summary>
            <label class="fld"><span>Web-App-Adresse</span><input id="gsUrl" type="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
            <label class="fld"><span>Schlüssel</span><input id="gsKey" type="text" placeholder="aus dem Protokoll des Skripts" autocomplete="off" spellcheck="false"></label>
            <button class="btn primary" id="gsOn">Verbinden</button></details></div>
        <div class="gsOpt"><b>Oder per Datei einlesen</b>
          <p class="small">Export aus Google herunterladen und hier einlesen.</p>
          <button class="btn" id="extImp">Datei wählen</button>${fileHelp}</div>
      </div>
      ${list ? `<ul class="extList">${list}</ul>` : ''}
      <details class="small help tipRep"><summary>💡 Tipp: tägliche und andere wiederkehrende Aufgaben</summary>
        <p>Google verrät beim Abgleich nicht, ob eine Aufgabe wiederkehrt. Schreib die Wiederholung deshalb einfach mit in den Namen der Aufgabe bei Google, z. B. <b>„Gabapentin täglich“</b> oder <b>„Müll alle 2 Wochen“</b>. Dann steht sie an jedem fälligen Tag im Kalender – das Stichwort selbst wird nicht angezeigt.</p>
        <p>Erkannt werden: <i>täglich, jeden Tag, alle 2 Tage, wöchentlich, jede Woche, alle 2 Wochen, 14-tägig, monatlich, jeden Monat, alle 3 Monate, vierteljährlich, halbjährlich, jährlich, jedes Jahr</i>. Klammern oder Bindestriche stören nicht.</p>
        <p>Ohne Stichwort lernt der Kalender die Wiederholung nach ein paar Tagen selbst. Ein- und ausblenden kannst du wiederkehrende Aufgaben oben im Kalender mit <b>🔁 Wiederkehrend</b>.</p></details>
      ${fileInput}</div>`;
  }
  function extCardEvents(p) {
    gsyncCardEvents();
    p.taskRepeat = p.taskRepeat || {};
    repeatEvents(p);
    $('#extImp').onclick = () => isPro() ? $('#extFile').click() : proDialog('Der Import aus dem Google-Kalender');
    $('#extFile').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) importExtern(f); };
    $$('[data-extOn]').forEach(c => c.onchange = () => { p.extern[+c.dataset.exton].on = c.checked; commit(c.checked ? 'Kalender eingeblendet.' : 'Kalender ausgeblendet.'); });
    $$('[data-extDel]').forEach(b => b.onclick = () => {
      const i = +b.dataset.extdel, c = p.extern[i];
      if (!confirmBox('„' + c.name + '“ mit ' + c.ev.length + ' Einträgen aus dem Jahreskalender entfernen?\nIm Google-Kalender bleibt alles erhalten.')) return;
      p.extern.splice(i, 1); commit('Kalender entfernt.');
    });
  }
  // ZIP-Datei (Google-Export, Google Takeout) ohne Zusatzprogramm entpacken: liefert [{ name, text }] der .ics- und .json-Dateien
  async function unzipTexts(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder('utf-8');
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 70000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Die ZIP-Datei ist beschädigt.');
    const n = v.getUint16(eocd + 10, true); let p = v.getUint32(eocd + 16, true);
    const out = [];
    for (let k = 0; k < n; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + xl + cl;
      if (!/\.(ics|json)$/i.test(name)) continue;
      const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = u8.subarray(start, start + csize);
      let bytes;
      if (method === 0) bytes = data;
      else if (method === 8) {
        if (typeof DecompressionStream === 'undefined') throw new Error('Dieser Browser kann keine ZIP-Dateien öffnen. Bitte die ZIP-Datei entpacken und die .ics-Dateien einlesen.');
        bytes = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      } else continue;
      out.push({ name: name.split('/').pop(), text: dec.decode(bytes) });
    }
    return out;
  }
  async function importExtern(files) {
    try {
      const texts = [];
      for (const f of files) {
        if (/\.zip$/i.test(f.name) || f.type === 'application/zip') texts.push(...await unzipTexts(await f.arrayBuffer()));
        else texts.push({ name: f.name, text: await f.text() });
      }
      const cals = [];
      texts.forEach(t => {
        const base = t.name.replace(/\.(ics|json)$/i, '').replace(/_[^_]*@.*$/, '').replace(/_/g, ' ').trim();
        // Name aus dem Dateinamen: Google gibt dem Geburtstagskalender denselben inneren Namen wie dem Hauptkalender
        const nice = base === 'Birthdays' ? 'Geburtstage (Google)' : base;
        if (/^\s*BEGIN:VCALENDAR/i.test(t.text)) { const c = C.parseICS(t.text, nice); if (nice) c.name = nice; cals.push(c); }
        else if (/\.json$/i.test(t.name)) { try { const pp = prof(); pp.taskRepeat = pp.taskRepeat || {}; const tl = C.parseTasksJSON(JSON.parse(t.text), base, pp.taskRepeat); learnRepeat(pp, tl.learned); cals.push(...tl); } catch (e) { /* keine Aufgabendatei */ } }
      });
      if (!cals.length) throw new Error('In der Datei wurden keine Kalender oder Aufgaben gefunden.');
      const r = mergeExtern(prof(), cals, 'datei');
      const noTasks = !r.nA && files.some(f => /takeout/i.test(f.name)) ? ' Aufgaben waren nicht in der Takeout-Datei – dort „Tasks“ anhaken.' : '';
      commit(r.names.size + ' Kalender eingelesen: ' + r.nT + ' Termine, ' + r.nA + ' Aufgaben' + (r.nOld ? ' (alte Einträge vor ' + (new Date().getFullYear() - 1) + ' weggelassen)' : '') + '.' + noTasks);
    } catch (e) { toast('Import nicht möglich: ' + e.message, true); }
  }
  // Importierte Kalender übernehmen: gleichnamige ersetzen, alte Einzeltermine und Doppelte weglassen.
  // src 'sync' = automatisch aus dem Google-Konto; dann verschwinden dort gelöschte Kalender auch hier.
  function mergeExtern(p, cals, src) {
    const keep = (new Date().getFullYear() - 1) + '-01-01';   // Speicherplatz: Einzeltermine vor dem Vorjahr weglassen
    p.extern = p.extern || [];
    const own = new Set((p.termine || []).map(t => t.from + '|' + (t.name || '').toLowerCase()));
    const ownB = new Set((p.birthdays || []).map(b => (b.name || '').toLowerCase().trim()));
    let nT = 0, nA = 0, nB = 0, nOld = 0;
    const names = new Set();
    cals.forEach(c => {
      c.ev = c.ev.filter(e => {
        if (e.k === 'b') return !ownB.has(e.n.toLowerCase().trim());   // Geburtstag schon selbst eingetragen
        if ((e.r ? (e.r.u || '9999') : e.e) < keep) { nOld++; return false; }
        return !own.has(e.s + '|' + e.n.toLowerCase());   // schon als eigener Termin eingetragen
      });
      const old = p.extern.findIndex(x => x.name === c.name);
      // leere Listen nicht anzeigen; eine leere Liste aus dem Abgleich löscht aber keine per Datei eingelesene
      if (!c.ev.length) { if (old >= 0 && (src !== 'sync' || p.extern[old].src === 'sync')) p.extern.splice(old, 1); return; }
      names.add(c.name);
      const entry = { id: old >= 0 ? p.extern[old].id : 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: c.name, at: new Date().toISOString(), on: old >= 0 ? p.extern[old].on : true, src, ev: c.ev };
      if (old >= 0) p.extern[old] = entry; else p.extern.push(entry);
    });
    if (src === 'sync') p.extern = p.extern.filter(c => c.src !== 'sync' || names.has(c.name));
    // Gezählt wird, was am Ende da ist (gleichnamige Kalender aus zwei Dateien zählen nur einmal)
    p.extern.filter(c => names.has(c.name)).forEach(c => c.ev.forEach(e => e.k === 'a' ? nA++ : e.k === 'b' ? nB++ : nT++));
    if (nT && src !== 'sync') p.show.extTermine = true;
    if (nA && src !== 'sync') p.show.extAufgaben = true;
    return { nT, nA, nB, nOld, names };
  }

  // ---------------------------------------------------------------- Automatisch mit dem Google-Konto abgleichen
  // Über ein kleines Skript im eigenen Google-Konto (google-sync.gs). Adresse und Schlüssel bleiben nur auf diesem Gerät
  // (nicht in der Datensicherung), denn wer beides kennt, kann die Termine lesen.
  const KEY_GSYNC = 'jk-gsync-v1';
  let gsync = (() => { const g = load(KEY_GSYNC, {}); return g && typeof g === 'object' ? g : {}; })();
  const saveGsync = () => store(KEY_GSYNC, gsync);
  async function syncGoogle(silent) {
    if (!gsync.url || !gsync.key) return false;
    try {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
      const res = await fetch(gsync.url + (gsync.url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(gsync.key), { redirect: 'follow', cache: 'no-store', signal: ctl.signal });
      clearTimeout(timer);
      const j = await res.json();
      if (j.error) throw new Error(j.error);
      if (j.format !== 'jahreskalender-google') throw new Error('Unter dieser Adresse antwortet nicht das Jahreskalender-Skript.');
      const cals = (j.calendars || []).map(c => ({ name: C.cleanTitle(c.name) || 'Google-Kalender', ev: (c.ev || []).filter(e => e && e.s).map(e => ({ s: e.s, e: e.e || e.s, n: C.cleanTitle(e.n) || '(ohne Titel)', t: e.t || '' })) }));
      const p0 = prof(); p0.taskRepeat = p0.taskRepeat || {};
      rememberTasks(p0, j.tasks);
      const tl = C.parseTasksJSON(j.tasks || {}, 'Aufgaben', p0.taskRepeat);
      learnRepeat(p0, tl.learned, j.tasks);
      cals.push(...tl);
      gsync.titles = [...new Set([].concat(...((j.tasks || {}).items || []).map(l => (l.items || []).map(t => C.cleanTitle(t.title)))))].filter(Boolean).sort((x, y) => x.localeCompare(y, 'de')).slice(0, 400);
      const bd = (j.birthdays || []).filter(b => b && /^(\d{4}|----)-\d{2}-\d{2}$/.test(b.d)).map(b => {
        const ny = b.d.startsWith('----');
        return Object.assign({ s: (ny ? '2000' : b.d.slice(0, 4)) + b.d.slice(4), e: '', n: C.cleanTitle(b.n), t: '', k: 'b' }, ny ? { ny: 1 } : {});
      }).filter(b => b.n);
      cals.push({ name: 'Geburtstage (Google Kontakte)', ev: bd.map(b => Object.assign(b, { e: b.s })) });
      const p = prof(), r = mergeExtern(p, cals, 'sync');
      gsync.last = Date.now(); gsync.err = ''; saveGsync();
      save(); rebuild(); render();   // kein „Änderung“ für die Sicherungs-Erinnerung: die Daten liegen ja bei Google
      if (!silent) toast('Mit Google abgeglichen: ' + r.nT + ' Termine, ' + r.nA + ' Aufgaben, ' + r.nB + (r.nB === 1 ? ' Geburtstag.' : ' Geburtstage.'));
      return true;
    } catch (e) {
      gsync.err = e.name === 'AbortError' ? 'Google hat nicht geantwortet.' : String(e.message || e); saveGsync();
      if (!silent) toast('Abgleich mit Google nicht möglich: ' + gsync.err, true);
      if (ui.tab === 'einstellungen') render();
      return false;
    }
  }
  function gsyncDue() {
    if (!gsync.url || !gsync.key || gsync.auto === 'aus' || navigator.onLine === false) return false;
    if (gsync.auto === 'start') return true;
    return !gsync.last || new Date(gsync.last).toDateString() !== new Date().toDateString() || Date.now() - gsync.last > 6 * 36e5;
  }
  // Google verrät über die Schnittstelle nicht, ob eine Aufgabe wiederkehrt, und schickt nur das aktuelle Vorkommen.
  // Deshalb merkt sich der Kalender bei jedem Abgleich, an welchen Tagen eine Aufgabe fällig war. Sobald eine Aufgabe
  // an drei Tagen (oder an zwei Tagen direkt hintereinander) vorkam, werden diese Tage mitgeschickt – die Wiederholung (täglich, wöchentlich …)
  // erkennt der Kalender dann selbst. Ganz ohne Zutun, nach zwei bis drei Tagen Nutzung.
  function rememberTasks(p, tasks) {
    const hist = p.taskHist = p.taskHist && typeof p.taskHist === 'object' ? p.taskHist : {};
    const lists = (tasks && tasks.items) || [];
    const day = t => typeof t.due === 'string' ? t.due.slice(0, 10) : '';
    lists.forEach(l => (l.items || []).forEach(t => {
      const d = day(t), k = C.taskKey(C.cleanTitle(t.title)); if (!d || !k) return;
      const h = hist[k] = Array.isArray(hist[k]) ? hist[k] : [];
      if (!h.includes(d)) { h.push(d); h.sort(); }
    }));
    const old = C.addDays(todayISO(), -120);
    Object.keys(hist).forEach(k => { hist[k] = hist[k].filter(d => d >= old).slice(-12); if (!hist[k].length) delete hist[k]; });
    // gemerkte Tage als erledigte Vorkommen ergänzen
    lists.forEach(l => {
      const items = l.items || [], extra = [];
      const have = new Set(items.map(t => C.taskKey(C.cleanTitle(t.title)) + '|' + day(t)));
      items.forEach(t => {
        const k = C.taskKey(C.cleanTitle(t.title)), h = hist[k];
        if (!h || !(h.length >= 3 || (h.length === 2 && C.diffDays(h[0], h[1]) === 1))) return;   // drei Tage – oder zwei Tage direkt hintereinander
        t.task_recurrence_id = t.task_recurrence_id || 'verlauf:' + k;
        h.forEach(d => { if (!have.has(k + '|' + d)) { have.add(k + '|' + d); extra.push({ title: t.title, due: d + 'T00:00:00.000Z', status: 'completed', task_recurrence_id: t.task_recurrence_id }); } });
      });
      items.push(...extra);
    });
  }
  // Aus dem Verlauf erkannte Wiederholungen merken (bestehende, ggf. selbst gewählte bleiben)
  function learnRepeat(p, learned) {
    Object.keys(learned || {}).forEach(k => { if (!p.taskRepeat[k]) p.taskRepeat[k] = Object.assign({ n: k }, learned[k]); });
  }
  const REP_OPTS = [['', '– keine Wiederholung –'], ['DAILY', 'täglich'], ['DAILY:2', 'alle 2 Tage'], ['WEEKLY', 'wöchentlich'], ['WEEKLY:2', 'alle 2 Wochen'], ['MONTHLY', 'monatlich'], ['MONTHLY:3', 'vierteljährlich'], ['YEARLY', 'jährlich']];
  const repVal = r => r ? r.f + (r.i > 1 ? ':' + r.i : '') : '';
  function repeatBox(p) {
    const tr = p.taskRepeat || {}, keys = Object.keys(tr).sort((x, y) => tr[x].n.localeCompare(tr[y].n, 'de'));
    const sel = (id, v) => `<select data-rep="${esc(id)}">${REP_OPTS.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    return `<details class="repBox" id="repBox"${ui.repOpen ? ' open' : ''}><summary><b>🔁 Wiederkehrende Aufgaben</b> <small class="muted">(${keys.length})</small></summary>
      <p class="small">Wiederkehrende Aufgaben erkennt der Kalender selbst: Er merkt sich bei jedem Abgleich, wann eine Aufgabe fällig war. Tägliche Aufgaben stehen so schon ab dem zweiten Tag an jedem Tag, wöchentliche nach drei Wochen. Hier siehst du, was erkannt wurde – ändern musst du nichts, kannst es aber, z. B. um eine Aufgabe sofort als „täglich“ festzulegen.</p>
      ${keys.length ? `<ul class="repList">${keys.map(k => `<li><span>${esc(tr[k].n)}</span>${sel(k, repVal(tr[k]))}</li>`).join('')}</ul>` : ''}
      <div class="repAdd"><input id="repName" list="repTitles" placeholder="Aufgabe, z. B. Gabapentin" autocomplete="off"><datalist id="repTitles">${(gsync.titles || []).map(t => `<option value="${esc(t)}">`).join('')}</datalist>
        ${sel('__neu', 'DAILY').replace('data-rep="__neu"', 'id="repNew"')}<button class="btn" id="repAddBtn">Hinzufügen</button></div></details>`;
  }
  function repeatChanged(msg) {
    if (gsync.url && gsync.key) { toast(msg + ' Gleiche mit Google ab …'); save(); syncGoogle(false); }
    else commit(msg + ' Wirkt beim nächsten Einlesen der Aufgaben.');
  }
  function repeatEvents(p) {
    if ($('#repBox')) $('#repBox').ontoggle = e => { ui.repOpen = e.target.open; saveUI(); };
    const parse = v => { if (!v) return null; const [f, i] = v.split(':'); return Object.assign({ f }, +i > 1 ? { i: +i } : {}); };
    $$('[data-rep]').forEach(s => s.onchange = () => {
      const k = s.dataset.rep, r = parse(s.value);
      if (r) p.taskRepeat[k] = Object.assign({ n: p.taskRepeat[k].n }, r); else delete p.taskRepeat[k];
      repeatChanged(r ? 'Gespeichert.' : 'Wiederholung entfernt.');
    });
    if ($('#repAddBtn')) $('#repAddBtn').onclick = () => {
      const n = C.cleanTitle($('#repName').value), r = parse($('#repNew').value);
      if (!n) { toast('Bitte den Namen der Aufgabe eintragen – genau wie bei Google.', true); return; }
      p.taskRepeat = p.taskRepeat || {};
      if (r) p.taskRepeat[C.taskKey(n)] = Object.assign({ n }, r);
      repeatChanged('„' + n + '“ gespeichert.');
    };
  }
  function gsyncCard() {
    const on = !!(gsync.url && gsync.key);
    const last = gsync.last ? new Date(gsync.last).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' Uhr' : 'noch nie';
    return `<div class="subSec" id="gsyncCard"><h4>🔄 Automatisch mit Google abgleichen${isPro() ? '' : proTag}</h4>
      <p class="small">Statt Dateien einzulesen, holt sich der Kalender deine Google-Termine, Google-Aufgaben und die Geburtstage aus Google Kontakte selbst – beim Start und auf Knopfdruck. Dafür richtest du einmalig ein kleines Skript in deinem eigenen Google-Konto ein. <a href="google-sync.html" target="_blank" rel="noopener">Anleitung und Skript</a></p>
      ${on ? `<p class="small">Verbunden · letzter Abgleich: <b>${esc(last)}</b>${gsync.err ? ` · <span class="warnTxt">⚠ ${esc(gsync.err)}</span>` : ''}</p>
        <div class="btnrow"><button class="btn primary" id="gsNow">Jetzt abgleichen</button>
          <label class="fld inl"><span>Automatisch</span><select id="gsAuto"><option value="tag"${(gsync.auto || 'tag') === 'tag' ? ' selected' : ''}>beim Start (höchstens alle 6 Stunden)</option><option value="start"${gsync.auto === 'start' ? ' selected' : ''}>bei jedem Start</option><option value="aus"${gsync.auto === 'aus' ? ' selected' : ''}>nur auf Knopfdruck</option></select></label>
          <button class="btn danger" id="gsOff">Verbindung trennen</button></div>`
      : `<div class="grid2"><label class="fld"><span>Web-App-Adresse</span><input id="gsUrl" type="url" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off"></label>
          <label class="fld"><span>Schlüssel</span><input id="gsKey" type="text" placeholder="aus dem Protokoll des Skripts" autocomplete="off" spellcheck="false"></label></div>
        <div class="btnrow"><button class="btn primary" id="gsOn">Verbinden</button></div>`}</div>`;
  }
  function gsyncCardEvents() {
    const need = () => { if (isPro()) return true; proDialog('Der Abgleich mit dem Google-Konto'); return false; };
    if ($('#gsOn')) $('#gsOn').onclick = async () => {
      if (!need()) return;
      const url = $('#gsUrl').value.trim(), key = $('#gsKey').value.trim();
      if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(url)) { toast('Bitte die Web-App-Adresse des Skripts eintragen (beginnt mit https://script.google.com/…).', true); return; }
      if (key.length < 10) { toast('Bitte den Schlüssel aus dem Protokoll des Skripts eintragen.', true); return; }
      gsync = { url: url.replace(/[?&]key=[^&]*/, ''), key, auto: 'tag' };
      toast('Verbinde mit Google …');
      if (await syncGoogle(false)) { saveGsync(); render(); } else { gsync = {}; saveGsync(); render(); }
    };
    if ($('#gsNow')) $('#gsNow').onclick = () => { if (need()) { toast('Gleiche mit Google ab …'); syncGoogle(false); } };
    if ($('#gsAuto')) $('#gsAuto').onchange = e => { gsync.auto = e.target.value; saveGsync(); toast('Gespeichert.'); };
    if ($('#gsOff')) $('#gsOff').onclick = () => {
      if (!confirmBox('Verbindung zum Google-Konto trennen?\nDie abgeglichenen Kalender werden hier entfernt. Bei Google bleibt alles erhalten. Den Zugang ganz beenden kannst du im Skript („Bereitstellungen verwalten“).')) return;
      gsync = {}; saveGsync();
      const p = prof(); p.extern = (p.extern || []).filter(c => c.src !== 'sync'); commit('Verbindung getrennt.');
    };
  }
  function sunCard(p) {
    const pl = C.sunPlace(p), haupt = C.SONNE_HAUPTSTADT[p.bundesland] || 'Düsseldorf';
    const inList = p.sonnenOrt && C.SONNE_ORTE[p.sonnenOrt.name] && +p.sonnenOrt.lat === C.SONNE_ORTE[p.sonnenOrt.name][0] && +p.sonnenOrt.lon === C.SONNE_ORTE[p.sonnenOrt.name][1];
    const sel = !p.sonnenOrt ? '' : inList ? p.sonnenOrt.name : '__eigen';
    const heute = C.sunTimes(todayISO(), pl);
    const names = Object.keys(C.SONNE_ORTE).sort((a, b) => a.localeCompare(b, 'de'));
    return `<section class="card" id="sunCard"><h3>☀ Ort für Sonnenauf- und -untergang</h3>
      <div class="grid2"><label class="fld"><span>Ort</span><select id="sunSel">
        <option value=""${sel === '' ? ' selected' : ''}>Landeshauptstadt: ${esc(haupt)} (Standard)</option>
        ${names.map(n => `<option value="${esc(n)}"${sel === n ? ' selected' : ''}>${esc(n)}</option>`).join('')}
        <option value="__eigen"${sel === '__eigen' ? ' selected' : ''}>Eigener Ort (Koordinaten) …</option></select></label>
        <div class="fld"><span>Oder automatisch</span><button class="btn" id="sunGeo">📍 Meinen Standort verwenden</button></div></div>
      <div class="grid4" id="sunOwn"${sel === '__eigen' ? '' : ' hidden'}>
        <label class="fld"><span>Name</span><input id="sunName" value="${esc(sel === '__eigen' ? p.sonnenOrt.name : '')}" placeholder="z. B. Mein Wohnort"></label>
        <label class="fld"><span>Breite (z. B. 51,50)</span><input id="sunLat" inputmode="decimal" value="${sel === '__eigen' ? String(p.sonnenOrt.lat).replace('.', ',') : ''}"></label>
        <label class="fld"><span>Länge (z. B. 7,63)</span><input id="sunLon" inputmode="decimal" value="${sel === '__eigen' ? String(p.sonnenOrt.lon).replace('.', ',') : ''}"></label>
        <div class="fld"><span>&nbsp;</span><button class="btn primary" id="sunOk">Übernehmen</button></div></div>
      <p class="small">Aktuell: <b>${esc(pl.name)}</b> – heute ↑ ${heute ? hm0(heute.rise) : '–'} · ↓ ${heute ? hm0(heute.set) : '–'} Uhr.
        Innerhalb eines Bundeslands unterscheiden sich die Zeiten um bis zu etwa 10 Minuten, darum lohnt sich ein Ort in deiner Nähe.
        Dein Standort wird nur auf diesem Gerät gespeichert. Ein- und ausblenden kannst du die Sonnenzeiten unter „Was im Kalender erscheint“.</p></section>`;
  }
  function sunCardEvents(p) {
    const setOrt = (o, msg) => { if (o) p.sonnenOrt = o; else delete p.sonnenOrt; commit(msg); };
    $('#sunSel').onchange = e => {
      const v = e.target.value;
      if (v === '__eigen') { $('#sunOwn').hidden = false; $('#sunName').focus(); return; }
      if (!v) return setOrt(null, 'Sonnenzeiten für ' + (C.SONNE_HAUPTSTADT[p.bundesland] || 'Düsseldorf') + '.');
      setOrt({ name: v, lat: C.SONNE_ORTE[v][0], lon: C.SONNE_ORTE[v][1] }, 'Sonnenzeiten für ' + v + '.');
    };
    $('#sunOk').onclick = () => {
      const num = id => parseFloat(String($(id).value).replace(',', '.').trim());
      const lat = num('#sunLat'), lon = num('#sunLon');
      if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 66 || Math.abs(lon) > 180) return toast('Bitte Breite und Länge als Zahlen eingeben, z. B. 51,50 und 7,63.', true);
      setOrt({ name: $('#sunName').value.trim() || 'Eigener Ort', lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 }, 'Eigener Ort übernommen.');
    };
    $('#sunGeo').onclick = () => {
      if (!navigator.geolocation) return toast('Der Standort ist hier nicht verfügbar – bitte einen Ort aus der Liste wählen.', true);
      toast('Standort wird ermittelt …');
      navigator.geolocation.getCurrentPosition(
        pos => setOrt({ name: 'Mein Standort', lat: Math.round(pos.coords.latitude * 1000) / 1000, lon: Math.round(pos.coords.longitude * 1000) / 1000 }, 'Sonnenzeiten für deinen Standort.'),
        () => toast('Standort nicht verfügbar (keine Freigabe?). Bitte einen Ort aus der Liste wählen.', true),
        { timeout: 15000, maximumAge: 864e5 });
    };
  }
  function dayDialog(s) {
    const d = Y.days[s];
    const dlg = $('#dlg');
    $('#dlgTitle').textContent = C.fmt.deLong(s);
    // Eigene Einträge (Geburtstag, Termin, Abwesenheit) und Ferien bekommen einen „Ändern“-Knopf
    const edBtn = (key, label) => `<button class="btn sm edBtn" data-ed="${key}" aria-label="${esc(label)} ändern">✏️ Ändern</button>`;
    const li = (cls, html, key, label) => `<li class="${cls}${key ? ' ed' : ''}"><span class="dl">${html}</span>${key ? edBtn(key, label) : ''}</li>`;
    const rows = d.items.map(it => {
      const html = esc(lineText(it)) + (it.type === 'geburtstag' && it.age > 0 ? ` <small>(* ${dateDE(it.born)})</small>` : '') + (it.type === 'termin' && it.from !== it.to ? ` <small>${dateDE(it.from)} – ${dateDE(it.to)}</small>` : '')
        + (it.type === 'extern' || it.type === 'aufgabe' ? ` <small>${it.time ? it.time + ' Uhr · ' : ''}${it.from !== it.to ? dateDE(it.from) + ' – ' + dateDE(it.to) + ' · ' : ''}${it.type === 'aufgabe' ? 'Aufgabe · ' : ''}${esc(it.cal)}</small>` : '');
      const key = it.type === 'geburtstag' && it.bi != null ? 'g' + it.bi : it.type === 'termin' && it.ti != null ? 't' + it.ti : '';
      return li(it.type, html, key, it.name || it.text);
    })
      .concat(d.abs.map(a => {
        // Wie lange insgesamt weg, wie viele Arbeits- bzw. Urlaubstage, beim Urlaub auch der Resturlaub des Jahres
        const n = C.absenceDays(a, prof()), st = Y.stats[a.pi];
        const urlaub = a.reason === prof().reasons[0];
        const info = n.total + (n.total === 1 ? ' Tag' : ' Tage') + ' weg · davon ' + C.workLabel(n.work, a.reason, prof())
          + (urlaub && st && +st.person.days ? ' · Resturlaub ' + data.year + ': ' + st.rest + ' von ' + st.person.days : '');
        return li('absit', `<i style="background:${esc(a.color)}"></i><span>${esc(a.name)}: ${esc(a.reason)}${a.comment ? ' – ' + esc(a.comment) : ''} <small>${dateDE(a.from)} – ${dateDE(a.to)}</small><small class="absDays">${esc(info)}</small></span>`, 'a' + a.pi + '_' + a.ei, a.name + ' ' + a.reason);
      }))
      .concat(d.ferien ? [li('ferit', esc(d.ferien), 'f', d.ferien)] : []);
    $('#dlgBody').innerHTML = `<p class="dayInfo">${d.work ? 'Arbeitstag' : 'arbeitsfreier Tag'}${d.kw || C.isoWeek(s) ? ' · KW ' + C.isoWeek(s) : ''}</p>
      ${d.sun ? `<p class="dayInfo sunInfo"><span>↑</span> Sonnenaufgang ${hm0(d.sun.rise)} · <span>↓</span> Sonnenuntergang ${hm0(d.sun.set)} · Tageslänge ${C.dayLen(d.sun.len)} <small>(${esc(C.sunPlace(prof()).name)})</small></p>` : ''}
      ${rows.length ? `<ul class="dayList">${rows.join('')}</ul>` : '<p class="muted">Keine Einträge.</p>'}`;
    $('#dlgFoot').innerHTML = `<button class="btn" data-add="termin">+ Termin</button><button class="btn" data-add="geb">+ Geburtstag</button><button class="btn" data-add="abw">+ Abwesenheit</button><span class="sp"></span><button class="btn primary" id="dlgCancel">Schließen</button>`;
    $('#dlgCancel').onclick = () => dlg.close();
    $$('[data-ed]', $('#dlgBody')).forEach(b => b.onclick = () => {
      const k = b.dataset.ed;
      dlg.close();
      if (k === 'f') { ui.tab = 'eingaben'; ui.sub = 'ferien'; saveUI(); render(); window.scrollTo(0, 0); return; }
      returnToDay = s;   // nach Speichern/Abbrechen wieder zu diesem Tag
      if (k[0] === 'g') editGeburtstag(+k.slice(1));
      else if (k[0] === 't') editTermin(+k.slice(1));
      else { const [pi, ei] = k.slice(1).split('_').map(Number); editAbwesenheit(pi, ei); }
    });
    $$('[data-add]', $('#dlgFoot')).forEach(b => b.onclick = () => {
      dlg.close();
      if (b.dataset.add === 'termin') editTermin(-1, { from: s, to: s });
      else if (b.dataset.add === 'geb') editGeburtstag(-1, { date: s });
      else editAbwesenheit(null, -1, { from: s, to: s });
    });
    dlg.showModal();
  }

  // ---------------------------------------------------------------- Tagesübersicht beim Start (Erinnerung)
  // Zeigt beim Öffnen, was heute und morgen ansteht, dazu Geburtstage der nächsten 7 Tage.
  // ui.remind: 'tag' = einmal am Tag (Standard), 'start' = bei jedem Start, 'aus' = nie
  const REMIND_ICON = { geburtstag: '🎂', termin: '📌', extern: '📅', aufgabe: '☑️', feiertag: '🎉', gedenktag: '🕯️', jahreszeit: '🌱', ferien: '🏖️' };
  function dayEntries(s) {
    const d = Y.days[s]; if (!d) return [];
    const rank = t => ['feiertag', 'gedenktag', 'geburtstag', 'termin', 'extern', 'aufgabe', 'jahreszeit', 'ferien'].indexOf(t);
    const it = d.items.filter(x => x.type !== 'mond').slice().sort((x, y) => (rank(x.type) - rank(y.type)) || String(x.time || '').localeCompare(String(y.time || '')))
      .map(x => `<li class="${esc(x.type)}"><span class="ri">${REMIND_ICON[x.type] || '•'}</span><span>${x.time && (x.type === 'extern' || x.type === 'aufgabe') ? '<b>' + esc(x.time) + '</b> ' : ''}${esc(lineText(x).replace(/^» /, ''))}</span></li>`);
    const ab = d.abs.map(x => `<li class="absit"><span class="ri"><i style="background:${esc(x.color)}"></i></span><span>${esc(x.name)}: ${esc(x.reason)}${x.from !== x.to ? ' <small>bis ' + dateDE(x.to) + '</small>' : ''}</span></li>`);
    return it.concat(ab);
  }
  function reminderDialog(force) {
    const t = new Date(), today = C.iso(t.getFullYear(), t.getMonth() + 1, t.getDate());
    if (!Y || !Y.days[today]) return;
    const tomorrow = C.addDays(today, 1);
    const eT = dayEntries(today), eM = dayEntries(tomorrow);
    const soon = [];
    for (let i = 2; i <= 7; i++) {
      const s = C.addDays(today, i), d = Y.days[s]; if (!d) break;
      d.items.filter(x => x.type === 'geburtstag').forEach(x => soon.push(`<li class="geburtstag"><span class="ri">🎂</span><span>${esc(lineText(x))} <small>${C.WD[C.dow(s)]} ${dateDE(s).slice(0, 6)}</small></span></li>`));
    }
    if (!force && !eT.length && !eM.length && !soon.length) return;   // nichts los: nicht stören
    const dlg = $('#dlg');
    $('#dlgTitle').textContent = 'Heute, ' + C.fmt.deLong(today);
    const sec = (title, list, empty) => `<h4 class="remH">${title}</h4>${list.length ? `<ul class="dayList remList">${list.join('')}</ul>` : `<p class="muted">${empty}</p>`}`;
    $('#dlgBody').innerHTML = sec('Heute', eT, 'Heute stehen keine Einträge an.') + sec('Morgen <small>' + C.WD[C.dow(tomorrow)] + ' ' + dateDE(tomorrow).slice(0, 6) + '</small>', eM, 'Morgen stehen keine Einträge an.')
      + (soon.length ? sec('Geburtstage in den nächsten Tagen', soon, '') : '');
    $('#dlgFoot').innerHTML = `<label class="chk remChk"><input type="checkbox" id="remOff"${ui.remind === 'aus' ? ' checked' : ''}><span>Beim Start nicht mehr zeigen</span></label><span class="sp"></span><button class="btn" id="remDay">Tag öffnen</button><button class="btn primary" id="dlgCancel">OK</button>`;
    $('#remOff').onchange = e => { ui.remind = e.target.checked ? 'aus' : 'tag'; saveUI(); toast(e.target.checked ? 'Die Tagesübersicht erscheint nicht mehr beim Start. Einschalten unter Einstellungen.' : 'Die Tagesübersicht erscheint wieder beim Start.'); };
    $('#dlgCancel').onclick = () => dlg.close();
    $('#remDay').onclick = () => { dlg.close(); dayDialog(today); };
    ui.remindDay = today; saveUI();
    dlg.showModal(); $('#dlgCancel').focus();
    // danach wieder auf den heutigen Tag im Kalender
    dlg.addEventListener('close', () => { const c = document.querySelector(`#main [data-d="${today}"]`); if (c && ui.tab === 'kalender' && !dlg.open) c.focus({ preventScroll: true }); }, { once: true });
  }
  function startReminder() {
    const mode = ui.remind || 'tag';
    if (mode === 'aus' || $('#dlg').open) return;
    const t = new Date(), today = C.iso(t.getFullYear(), t.getMonth() + 1, t.getDate());
    if (mode === 'tag' && ui.remindDay === today) return;
    reminderDialog(false);
  }

  // ---------------------------------------------------------------- Abwesenheitsliste
  // ---------------------------------------------------------------- Eingaben
  function renderEingaben() {
    const subs = { geburtstage: 'Geburtstage', termine: 'Termine', abwesenheit: 'Abwesenheit', ferien: 'Schulferien' };
    let h = `<div class="subtabs">${Object.entries(subs).map(([k, v]) => `<button data-sub="${k}" class="${ui.sub === k ? 'on' : ''}">${v}</button>`).join('')}</div><div id="subMain"></div>`;
    $('#main').innerHTML = h;
    $$('.subtabs button').forEach(b => b.onclick = () => { if (ui.sub !== b.dataset.sub) ui.q2 = ''; ui.sub = b.dataset.sub; saveUI(); renderEingaben(); });
    ({ geburtstage: subGeburtstage, termine: subTermine, abwesenheit: subAbwesenheit, ferien: subFerien })[ui.sub]();
  }
  function listTools(label, addFn) {
    return `<div class="listHead"><input type="search" id="q2" placeholder="Suchen …" value="${esc(ui.q2 || '')}">
      <select id="sort"><option value="date"${ui.sort !== 'name' && ui.sort !== 'day' ? ' selected' : ''}>nach Datum (Jahr, Monat, Tag)</option><option value="day"${ui.sort === 'day' ? ' selected' : ''}>nach Tag im Jahr</option><option value="name"${ui.sort === 'name' ? ' selected' : ''}>nach Name</option></select>
      <button class="btn primary" id="btnAdd">+ ${label}</button></div>`;
  }
  function bindListTools(rerender, addFn) {
    const q = $('#q2'); q.oninput = () => { ui.q2 = q.value; rerender(true); };   // nur Treffer erneuern
    $('#sort').onchange = e => { ui.sort = e.target.value; saveUI(); rerender(); };
    $('#btnAdd').onclick = addFn;
  }
  // „12 Einträge.“ bzw. bei aktiver Suche „3 von 12 Einträgen.“
  const countText = (n, all) => ui.q2 ? n + ' von ' + all + (all === 1 ? ' Eintrag.' : ' Einträgen.') : all + (all === 1 ? ' Eintrag.' : ' Einträge.');
  const matches = (o, keys) => !ui.q2 || keys.some(k => String(o[k] || '').toLowerCase().includes(ui.q2.toLowerCase()));

  function subGeburtstage(onlyRes) {
    const p = prof();
    const L = p.birthdays.map((b, i) => ({ b, i })).filter(x => matches(x.b, ['name', 'short']));
    L.sort((a, b) => ui.sort === 'name' ? a.b.name.localeCompare(b.b.name, 'de') : ui.sort === 'day' ? a.b.date.slice(5).localeCompare(b.b.date.slice(5)) : a.b.date.localeCompare(b.b.date) || a.b.name.localeCompare(b.b.name, 'de'));
    const res = `<table class="tbl click"><thead><tr><th>Name</th><th>Datum</th><th>im Kalender</th><th class="r">${data.year}</th></tr></thead><tbody>
      ${L.map(({ b, i }) => `<tr data-i="${i}"><td>${esc(b.name)}</td><td class="nw">${dateDE(b.date)}</td><td>${esc(b.short || '')}</td><td class="r">${data.year - C.yearOf(b.date)}</td></tr>`).join('')}</tbody></table>`;
    if (!(onlyRes && $('#subRes'))) {
      $('#subMain').innerHTML = listTools('Geburtstag') + `<p class="small"><span id="cnt"></span> Für Jahres- und Todestage das Ursprungsjahr eintragen, dann wird die Zahl der Jahre berechnet.</p><div id="subRes"></div>`;
      bindListTools(subGeburtstage, () => editGeburtstag(-1));
    }
    $('#subRes').innerHTML = res;
    $('#cnt').textContent = countText(L.length, p.birthdays.length);
    $$('tr[data-i]').forEach(tr => tr.onclick = () => editGeburtstag(+tr.dataset.i));
  }
  function editGeburtstag(i, preset) {
    const p = prof(), b = i >= 0 ? p.birthdays[i] : Object.assign({ name: '', date: '', short: '' }, preset);
    formDialog(i >= 0 ? 'Geburtstag bearbeiten' : 'Neuer Geburtstag / Jahrestag', [
      { key: 'name', label: 'Name / Bezeichnung', required: true, value: b.name },
      { key: 'date', label: 'Datum (mit Jahr)', type: 'date', required: true, value: b.date },
      { key: 'short', label: 'Kurzname für den Kalender', value: b.short, help: 'Leer = wie der Name' }
    ], v => { const o = { name: v.name, date: v.date, short: v.short }; if (i >= 0) p.birthdays[i] = o; else p.birthdays.push(o); commit('Gespeichert.'); },
    i >= 0 ? { label: 'Löschen', onClick: () => { const bf = JSON.stringify(data); p.birthdays.splice(i, 1); commitUndo('„' + b.name + '“ gelöscht.', bf); } } : null);
  }

  function subTermine(onlyRes) {
    const p = prof();
    const L = p.termine.map((t, i) => ({ t, i })).filter(x => matches(x.t, ['name', 'short']));
    L.sort((a, b) => ui.sort === 'name' ? a.t.name.localeCompare(b.t.name, 'de') : ui.sort === 'day' ? a.t.from.slice(5).localeCompare(b.t.from.slice(5)) : a.t.from.localeCompare(b.t.from) || a.t.name.localeCompare(b.t.name, 'de'));
    const res = `<table class="tbl click"><thead><tr><th>Bezeichnung</th><th>von</th><th>bis</th><th>Wdh.</th><th>Art</th></tr></thead><tbody>
      ${L.map(({ t, i }) => `<tr data-i="${i}"><td>${esc(t.name)}${t.short && t.short !== t.name ? `<br><small>${esc(t.short)}</small>` : ''}</td><td class="nw">${dateDE(t.from)}</td><td class="nw">${t.to !== t.from ? dateDE(t.to) : ''}</td><td>${esc(t.repeat)}</td><td>${esc(t.art)}</td></tr>`).join('')}</tbody></table>`;
    if (!(onlyRes && $('#subRes'))) {
      $('#subMain').innerHTML = listTools('Termin') + `<p class="small"><span id="cnt"></span></p><div id="subRes"></div>`;
      bindListTools(subTermine, () => editTermin(-1));
    }
    $('#subRes').innerHTML = res;
    $('#cnt').textContent = countText(L.length, p.termine.length);
    $$('tr[data-i]').forEach(tr => tr.onclick = () => editTermin(+tr.dataset.i));
  }
  function editTermin(i, preset) {
    const p = prof(), t = i >= 0 ? p.termine[i] : Object.assign({ name: '', from: '', to: '', short: '', repeat: 'nie', art: 'Nur Termin' }, preset);
    formDialog(i >= 0 ? 'Termin bearbeiten' : 'Neuer Termin', [
      { key: 'name', label: 'Bezeichnung', required: true, value: t.name },
      { key: 'from', label: 'von Datum', type: 'date', required: true, value: t.from },
      { key: 'to', label: 'bis Datum', type: 'date', value: t.to !== t.from ? t.to : '', help: 'Leer = nur ein Tag' },
      { key: 'short', label: 'Kurzbezeichnung für den Kalender', value: t.short, help: 'Leer = wie die Bezeichnung' },
      { key: 'repeat', label: 'Wiederholung', type: 'select', options: ['nie', 'jährlich'], value: t.repeat },
      { key: 'art', label: 'Art des Tages', type: 'select', options: ['Nur Termin', 'freier Tag', 'Arbeitstag'], value: t.art, help: '„freier Tag“ z. B. für Brückentage oder Betriebsferien' }
    ], v => {
      const to = v.to || v.from;
      if (to < v.from) return 'Das Enddatum liegt vor dem Anfangsdatum.';
      if (C.diffDays(v.from, to) > 366) return 'Ein Termin darf höchstens ein Jahr dauern.';
      if (v.repeat === 'jährlich' && to >= v.from.replace(/^\d{4}/, y => +y + 1))
        return 'Ein jährlicher Termin muss vor dem gleichen Tag im Folgejahr enden, sonst überschneiden sich die Wiederholungen.';
      // Kurzbezeichnung: war sie bisher gleich der Bezeichnung und wurde nur die Bezeichnung geändert,
      // folgt sie der neuen Bezeichnung (sonst bliebe im Kalender der alte Text stehen)
      let short = (v.short || '').trim();
      if (short && (short === v.name.trim() || (short === (t.name || '').trim() && v.name.trim() !== short))) short = '';
      const o = { name: v.name, from: v.from, to, short, repeat: v.repeat, art: v.art };
      if (i >= 0) p.termine[i] = o; else p.termine.push(o); commit('Gespeichert.');
    }, i >= 0 ? { label: 'Löschen', onClick: () => { const bf = JSON.stringify(data); p.termine.splice(i, 1); commitUndo('„' + t.name + '“ gelöscht.', bf); } } : null);
    // Gleiche Kurzbezeichnung beim Tippen mitändern
    const fn = $('#f_name'), fs = $('#f_short');
    if (fn && fs && fs.value.trim() && fs.value.trim() === fn.value.trim()) {
      let linked = true;
      fs.addEventListener('input', () => linked = false);
      fn.addEventListener('input', () => { if (linked) fs.value = fn.value; });
    }
  }

  function subAbwesenheit() {
    const p = prof();
    // Übersicht (Anspruch, genommen, Rest) und Eingabe in einem: früher eigener Reiter „Urlaub“
    let h = `<h2 class="printOnly">Urlaubsübersicht ${data.year} – ${esc(p.name)}</h2><div class="listHead"><span class="small">${isPro() ? 'Bis zu 8 Personen.' : 'Kostenlose Variante: 1 Person, mit Pro bis zu 8.'} Gezählt werden nur Arbeitstage, Wochenenden und freie Feiertage nicht. Zahlen für ${data.year}.</span>
      <button class="btn" onclick="window.print()">Drucken</button><button class="btn primary" id="btnPers"${p.persons.length >= 8 ? ' disabled' : ''}>+ Person${!isPro() && p.persons.length >= 1 ? proTag : ''}</button></div>`;
    p.persons.forEach((pp, pi) => {
      const st = Y.stats[pi] || { urlaub: 0, rest: pp.days, total: 0, byReason: {}, entries: [] };
      const ent = pp.entries.map((e, i) => ({ e, i, s: st.entries[i] })).sort((a, b) => a.e.from < b.e.from ? 1 : -1);
      h += `<section class="card"><h3><i class="dot" style="background:${esc(pp.color)}"></i>${esc(pp.name)}
        <span class="sp"></span><button class="btn sm" data-ep="${pi}">Person bearbeiten</button><button class="btn sm primary" data-na="${pi}">+ Abwesenheit</button></h3>
        <div class="kpis">${pp.days ? `<div><b>${pp.days}</b><span>Urlaubsanspruch</span></div>` : ''}<div><b>${st.urlaub}</b><span>${esc(p.reasons[0])} genommen</span></div>
        ${pp.days ? `<div class="${st.rest < 0 ? 'neg' : ''}"><b>${st.rest}</b><span>Resturlaub</span></div>` : ''}<div><b>${st.total}</b><span>Abwesend gesamt</span></div></div>
        <p class="small">${p.reasons.map(r => esc(r) + ': ' + (st.byReason[r] || 0)).join(' · ')}</p>
        ${ent.length ? `<table class="tbl click"><thead><tr><th>Grund</th><th>von</th><th>bis</th><th class="r">Tage</th></tr></thead><tbody>${ent.map(({ e, i, s }) => `<tr data-p="${pi}" data-i="${i}"${s && s.inYear ? '' : ' class="other"'}><td>${esc(e.reason)}${e.comment ? `<br><small>${esc(e.comment)}</small>` : ''}</td><td class="nw">${C.fmt.deShort(e.from)}${e.from.slice(0, 4)}</td><td class="nw">${C.fmt.deShort(e.to)}${e.to.slice(0, 4)}</td><td class="r">${s && s.inYear ? s.days : '–'}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Noch keine Einträge.</p>'}</section>`;
    });
    $('#subMain').innerHTML = h;
    $('#btnPers').onclick = () => (!isPro() && p.persons.length >= 1) ? proDialog('Der Urlaubsplaner für mehrere Personen') : editPerson(-1);
    $$('[data-ep]').forEach(b => b.onclick = () => editPerson(+b.dataset.ep));
    $$('[data-na]').forEach(b => b.onclick = () => editAbwesenheit(+b.dataset.na, -1));
    $$('tr[data-p]').forEach(tr => tr.onclick = () => editAbwesenheit(+tr.dataset.p, +tr.dataset.i));
  }
  function editPerson(pi) {
    const p = prof(), pp = pi >= 0 ? p.persons[pi] : { name: '', days: 30, color: PERSON_COLORS[p.persons.length % 8], entries: [] };
    formDialog(pi >= 0 ? 'Person bearbeiten' : 'Neue Person', [
      { key: 'name', label: 'Name', required: true, value: pp.name, max: 30 },
      { key: 'days', label: 'Urlaubstage im Jahr', type: 'number', value: pp.days, help: '0 = kein fester Anspruch (z. B. Rentner): dann werden nur die genommenen Tage gezählt.' },
      { key: 'color', label: 'Farbe im Kalender', type: 'color', value: pp.color }
    ], v => { pp.name = v.name; pp.days = +v.days || 0; pp.color = v.color; if (pi < 0) p.persons.push(pp); commit('Gespeichert.'); },
    pi >= 0 ? { label: 'Person löschen', onClick: () => { if (!confirmBox('„' + pp.name + '“ mit allen ' + pp.entries.length + ' Abwesenheiten löschen?')) return false; const bf = JSON.stringify(data); p.persons.splice(pi, 1); commitUndo('„' + pp.name + '“ gelöscht.', bf); } } : null);
  }
  function editAbwesenheit(pi, i, preset) {
    const p = prof();
    if (!p.persons.length) { toast('Bitte zuerst unter „Eingaben → Abwesenheit“ eine Person anlegen.', true); ui.tab = 'eingaben'; ui.sub = 'abwesenheit'; saveUI(); render(); return; }
    const choosePerson = pi == null;
    if (choosePerson) pi = 0;
    const e = i >= 0 ? p.persons[pi].entries[i] : Object.assign({ reason: p.reasons[0], from: '', to: '', comment: '' }, preset);
    const fields = [];
    if (choosePerson) fields.push({ key: 'person', label: 'Person', type: 'select', options: p.persons.map(x => x.name), value: p.persons[0].name });
    fields.push({ key: 'reason', label: 'Grund', type: 'select', options: p.reasons.filter(Boolean), value: e.reason },
      { key: 'from', label: 'von Datum', type: 'date', required: true, value: e.from },
      { key: 'to', label: 'bis Datum', type: 'date', value: e.to !== e.from ? e.to : '', help: 'Leer = nur ein Tag' },
      { key: 'comment', label: 'Kommentar', value: e.comment || '', max: 60, help: 'Optional, z. B. „Dubai“. Erscheint beim Drüberfahren mit der Maus über den Balken.' });
    formDialog(i >= 0 ? 'Abwesenheit bearbeiten' : 'Neue Abwesenheit' + (choosePerson ? '' : ' – ' + p.persons[pi].name), fields, v => {
      const ppi = choosePerson ? p.persons.findIndex(x => x.name === v.person) : pi, pp = p.persons[ppi];
      const to = v.to || v.from;
      if (to < v.from) return 'Das Enddatum liegt vor dem Anfangsdatum.';
      const clash = pp.entries.find((x, j) => j !== i && x.from <= to && v.from <= (x.to || x.from));
      if (clash) return 'Überschneidung mit ' + clash.reason + ' vom ' + dateDE(clash.from) + ' bis ' + dateDE(clash.to) + '.';
      const o = { reason: v.reason, from: v.from, to };
      if (v.comment) o.comment = v.comment;
      if (i >= 0) pp.entries[i] = o; else pp.entries.push(o);
      commit('Gespeichert.');
    }, i >= 0 ? { label: 'Löschen', onClick: () => { const bf = JSON.stringify(data); p.persons[pi].entries.splice(i, 1); commitUndo('Abwesenheit gelöscht.', bf); } } : null);
  }

  function subFerien() {
    const p = prof(), fa = ferienAll(), bl = p.bundesland, years = [data.year - 1, data.year, data.year + 1];
    const f = fa[bl] || {};
    let h = `<div class="listHead"><label class="inl">Bundesland <select id="blSel">${Object.entries(C.BUNDESLAENDER).map(([k, v]) => `<option value="${k}"${k === bl ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <button class="btn primary" id="btnLoad">Ferien aus dem Internet laden</button></div>
      <p class="small">Quelle: openholidaysapi.org. Geladen werden ${years[0]} bis ${years[2]}. Einzelne Zeiträume kannst du unten antippen und ändern.</p>
      <table class="tbl click"><thead><tr><th>Ferien</th>${years.map(y => `<th>${y}</th>`).join('')}</tr></thead><tbody>`;
    C.FERIEN_TYPES.forEach(t => {
      h += `<tr><td>${t}</td>${years.map(y => { const r = (f[y] || {})[t]; return `<td class="nw" data-y="${y}" data-t="${t}">${r ? C.fmt.deShort(r[0]) + ' – ' + C.fmt.deShort(r[1]) : '<span class="muted">–</span>'}</td>`; }).join('')}</tr>`;
    });
    h += '</tbody></table>';
    $('#subMain').innerHTML = h;
    $('#blSel').onchange = e => changeBundesland(e.target.value);
    $('#btnLoad').onclick = () => loadFerien(bl, years[0], years[2], true);
    $$('td[data-y]').forEach(td => td.onclick = () => {
      const y = td.dataset.y, t = td.dataset.t, r = (f[y] || {})[t] || ['', ''];
      formDialog(t + ' ' + y, [{ key: 'from', label: 'von', type: 'date', value: r[0] }, { key: 'to', label: 'bis', type: 'date', value: r[1] }], v => {
        if (v.from && v.to && v.to < v.from) return 'Das Enddatum liegt vor dem Anfangsdatum.';
        ferienUser[bl] = ferienUser[bl] || {}; ferienUser[bl][y] = Object.assign({}, (fa[bl] || {})[y], ferienUser[bl][y]);
        if (v.from) ferienUser[bl][y][t] = [v.from, v.to || v.from]; else ferienUser[bl][y][t] = null;
        store(KEY_FERIEN, ferienUser); rebuild(); render(); toast('Gespeichert.');
      });
    });
  }
  function mapFerien(name) {
    const s = (name || '').toLowerCase();
    if (s.includes('weihnacht')) return 'Weihnachtsferien';
    if (s.includes('oster') || s.includes('frühjahr')) return 'Osterferien';
    if (s.includes('pfingst')) return 'Pfingstferien';
    if (s.includes('sommer')) return 'Sommerferien';
    if (s.includes('herbst')) return 'Herbstferien';
    if (s.includes('winter')) return 'Winterferien';
    return null;
  }
  async function loadFerien(bl, y0, y1, verbose) {
    const url = 'https://openholidaysapi.org/SchoolHolidays?countryIsoCode=DE&subdivisionCode=DE-' + bl +
      '&validFrom=' + y0 + '-01-01&validTo=' + y1 + '-12-31&languageIsoCode=DE';
    try {
      if (verbose) toast('Lade Schulferien …');
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error('Server antwortet mit ' + r.status);
      const list = await r.json();
      // Alle Abschnitte je Jahr und Ferienart sammeln. Die Quelle liefert für manche Länder zusätzlich Abschnitte,
      // die nur für einen Teil gelten (z. B. Berufsschulen in MV, Inseln in SH) oder einzelne Brückentage.
      const parts = {};
      list.forEach(h => {
        const nm = ((h.name || []).find(n => n.language === 'DE') || (h.name || [])[0] || {}).text;
        const t = mapFerien(nm); if (!t || !h.startDate) return;
        let yr = +h.startDate.slice(0, 4);
        if (t === 'Weihnachtsferien' && h.startDate.slice(5, 7) === '01') yr--;
        // Abschnitte nur für eine Schulart oder einen Teil des Landes werden nachrangig behandelt
        const part = ((h.groups || []).length ? 2 : 0) + ((h.subdivisions || []).some(x => String(x.code || '').split('-').length > 2) ? 1 : 0);
        (parts[yr + '|' + t] = parts[yr + '|' + t] || []).push({ from: h.startDate, to: h.endDate || h.startDate, part });
      });
      const res = {};
      Object.entries(parts).forEach(([key, arr]) => {
        const [yr, t] = key.split('|');
        const best = Math.min(...arr.map(a => a.part));
        let c = arr.filter(a => a.part === best).sort((a, b) => a.from < b.from ? -1 : 1);
        // Sich überschneidende Abschnitte sind Varianten desselben Zeitraums: den kürzeren nehmen
        // (die abweichenden Regelungen dauern in der Regel länger, z. B. Berufsschulen MV, Inseln SH)
        const v = [];
        c.forEach(a => {
          const o = v.find(x => a.from <= x.to && x.from <= a.to);
          if (!o) v.push(Object.assign({}, a));
          else if (C.diffDays(a.from, a.to) < C.diffDays(o.from, o.to)) Object.assign(o, a);
        });
        // Direkt aneinander grenzende Abschnitte (höchstens ein Wochenende dazwischen) verbinden
        const blocks = [];
        v.sort((a, b) => a.from < b.from ? -1 : 1).forEach(a => {
          const l = blocks[blocks.length - 1];
          if (l && C.diffDays(l.to, a.from) <= 3) { if (a.to > l.to) l.to = a.to; } else blocks.push({ from: a.from, to: a.to });
        });
        // Einzelne Brückentage abseits der Ferien nicht mitzählen: der längste Block ist der Ferienzeitraum
        blocks.sort((a, b) => C.diffDays(b.from, b.to) - C.diffDays(a.from, a.to) || (a.from < b.from ? 1 : -1));
        res[yr] = res[yr] || {};
        res[yr][t] = [blocks[0].from, blocks[0].to];
      });
      // Mitgelieferte (geprüfte) Termine haben Vorrang, geladen wird nur, was dort fehlt
      const def = (window.FERIEN_DEFAULT || {})[bl] || {};
      Object.keys(res).forEach(y => { Object.keys(res[y]).forEach(t => { if ((def[y] || {})[t]) delete res[y][t]; }); if (!Object.keys(res[y]).length) delete res[y]; });
      if (!list.length) throw new Error('keine Ferien gefunden');
      const n = Object.keys(res).length;
      ferienUser[bl] = ferienUser[bl] || {};
      Object.keys(res).forEach(y => { ferienUser[bl][y] = Object.assign({}, ferienUser[bl][y], res[y]); });
      store(KEY_FERIEN, ferienUser); delete ferienFehler[bl]; rebuild(); render();
      if (verbose) toast(n ? 'Schulferien für ' + Object.keys(res).sort().join(', ') + ' ergänzt.' : 'Die Schulferien sind aktuell – es gab nichts Neues.');
      return true;
    } catch (e) {
      if (verbose) toast('Laden nicht möglich (' + e.message + '). Bitte Internetverbindung prüfen oder die Ferien von Hand eintragen.', true);
      ferienFehler[bl] = true; if (!verbose && ui.tab === 'kalender') render();
      return false;
    }
  }

  // ---------------------------------------------------------------- Einstellungen
  // Bundesland wechseln (Einstellungen und Schulferien): Schulferien und gesetzliche Feiertage gemeinsam umstellen
  function changeBundesland(bl) {
    const p = prof(), name = C.BUNDESLAENDER[bl] || bl;
    if (bl === p.bundesland) return;
    // Eigene Auswahl des bisherigen Bundeslands merken; beim Zurückwechseln wird sie wiederhergestellt
    p.holidaysByBl = p.holidaysByBl || {};
    p.holidaysByBl[p.bundesland] = Object.assign({}, p.holidays);
    const saved = p.holidaysByBl[bl];
    const nv = saved ? Object.assign({}, saved) : C.holidaysForState(bl, p.holidays);
    const diff = C.HOLIDAY_KEYS.filter(k => !!nv[k] !== !!p.holidays[k]);
    p.bundesland = bl; p.holidays = nv;
    commit(name + ': Schulferien und ' + (saved ? 'deine frühere Feiertagsauswahl' : 'Feiertage') + ' übernommen' + (diff.length ? ' (' + diff.map(k => (nv[k] ? '+ ' : '– ') + k).join(', ') + ')' : '') + '.');
    autoFerien();
  }
  function renderEinstellungen() {
    const p = prof();
    // Feiertage in der Reihenfolge des angezeigten Jahres (Ostern & Co. wandern), mit Datum
    const hDate = {}; (Y.hols || []).forEach(h => { const k = h.key || h.name; if (!hDate[k]) hDate[k] = h.date; });
    const hol = C.HOLIDAY_KEYS.slice().sort((a, b) => (hDate[a] || '9').localeCompare(hDate[b] || '9'))
      .map(k => `<label class="chk"><input type="checkbox" data-hol="${esc(k)}"${p.holidays[k] ? ' checked' : ''}><span>${esc(k)}${hDate[k] ? ` <small class="hd">${C.WD[C.dow(hDate[k])]} ${hDate[k].slice(8, 10)}.${hDate[k].slice(5, 7)}.</small>` : ''}</span></label>`).join('');
    const show = Object.entries(SHOW_LABELS).map(([k, v]) => `<label class="chk"><input type="checkbox" data-show="${k}"${p.show[k] !== false ? ' checked' : ''}><span>${v}</span></label>`).join('');
    const wd = C.WD_LONG.map((n, i) => `<label class="chk"><input type="checkbox" data-wd="${i}"${p.weekdays[i] ? ' checked' : ''}><span>${n}</span></label>`).join('');
    const pro = isPro(), lock = pro ? '' : ' disabled';
    const proHint = what => pro ? '' : `<p class="small proHint">🔒 ${what} gibt es in Pro. <button class="btn sm" data-pro="${what}">Mehr erfahren</button></p>`;
    const col = [['sat', 'Samstag / freier Wochentag'], ['sun', 'Sonntag'], ['holiday', 'Freier Feiertag'], ['ferien', 'Schulferien']].map(([k, l]) => `<label class="colr"><input type="color" data-col="${k}" value="${esc(p.colors[k])}"${lock}><span>${l}</span></label>`).join('');
    $('#main').innerHTML = `
      ${spendeBox('einstellungen')}
      <section class="card" id="stProfil"><h3>Profil</h3>
        <div class="grid2"><label class="fld"><span>Name des Profils</span><input id="pName" value="${esc(p.name)}"></label>
        <label class="fld"><span>Überschrift des Kalenders</span><input id="pTitle" value="${esc(p.title)}"><small>Die Jahreszahl wird automatisch angehängt.</small></label>
        <label class="fld"><span>Legende Zeile 1${pro ? '' : proTag}</span><input id="pLeg1" value="${esc(p.legend[0] || '')}"${lock}></label>
        <label class="fld"><span>Legende Zeile 2${pro ? '' : proTag}</span><input id="pLeg2" value="${esc(p.legend[1] || '')}"${lock}></label></div>
        ${proHint('Eine eigene Legende und mehrere Profile')}
        <div class="btnrow"><button class="btn" id="pNew">Neues Profil${pro ? '' : proTag}</button><button class="btn" id="pCopy">Profil kopieren${pro ? '' : proTag}</button><button class="btn danger" id="pDel"${data.profiles.length < 2 ? ' disabled' : ''}>Profil löschen</button></div></section>
      <section class="card" id="stShow"><h3>Was im Kalender erscheint</h3><div class="chks">${show}</div>
        <div class="row remRow"><label for="remMode"><b>Tagesübersicht beim Start</b> <small class="muted">– zeigt, was heute und morgen ansteht</small></label>
          <select id="remMode"><option value="tag"${(ui.remind || 'tag') === 'tag' ? ' selected' : ''}>einmal am Tag</option><option value="start"${ui.remind === 'start' ? ' selected' : ''}>bei jedem Start</option><option value="aus"${ui.remind === 'aus' ? ' selected' : ''}>nie</option></select>
          <button class="btn sm" id="remNow">Jetzt zeigen</button></div></section>
      <section class="card" id="stHol"><h3>Feiertage, die arbeitsfrei sind</h3><p class="small">Angehakt = freier Tag (Feld wird eingefärbt, zählt nicht als Arbeitstag). Nicht angehakt = Gedenktag bzw. Arbeitstag. Reihenfolge und Daten für ${data.year}.</p><div class="chks holCols">${hol}</div>
        <div class="btnrow" style="margin-top:12px;align-items:center"><label class="inl" style="margin-right:0">Bundesland
          <select id="blSel2">${Object.entries(C.BUNDESLAENDER).map(([k, v]) => `<option value="${k}"${k === p.bundesland ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
        <p class="small">Beim Wechsel des Bundeslands werden die <b>Schulferien</b> und die <b>gesetzlichen Feiertage</b> automatisch angepasst. Heiligabend, Silvester und Rosenmontag bleiben, wie du sie eingestellt hast. Wechselst du zurück, gilt wieder deine frühere Auswahl für dieses Bundesland.</p></section>
      ${sunCard(p)}
      <section class="card" id="stWd"><h3>Arbeitstage</h3><div class="chks c4">${wd}</div></section>
      <section class="card" id="stCol"><h3>Farben${pro ? '' : proTag}</h3><div class="chks c4">${col}</div>${proHint('Eigene Farben')}</section>
      <section class="card" id="stReason"><h3>Abwesenheitsgründe</h3><p class="small">Der erste Grund wird vom Urlaubsanspruch abgezogen. Umbenennen ändert auch die vorhandenen Einträge.</p>
        <div class="grid4">${p.reasons.map((r, i) => `<input data-reason="${i}" value="${esc(r)}">`).join('')}</div></section>
      ${!inStoreApp() && !testMode() ? '' : `<section class="card" id="stPro"><h3>${pro ? '⭐ Jahreskalender Pro' : 'Jahreskalender – kostenlose Variante'}</h3>
        <p class="small">${pro ? 'Alle Funktionen sind freigeschaltet.' : 'Mit <b>Pro</b> (einmalig ' + PRO_PREIS + ', kein Abo) bekommst du den Urlaubsplaner für bis zu 8 Personen, PDF in A4 bis A0 und als Halbjahre, Kommentare im PDF ohne Fußzeile, mehrere Profile sowie eigene Farben und Legende.'}</p>
        ${inStoreApp() ? (pro ? '' : '<div class="btnrow"><button class="btn primary" data-pro="">Pro freischalten</button></div>')
          : `<div class="btnrow"><button class="btn" id="proTest">${pro ? 'Kostenlose Variante ansehen' : 'Pro wieder einschalten'}</button></div><p class="small muted">🔧 Testmodus (nur in diesem Browser): Andere Besucher sehen diese Karte nicht, für sie ist die Web-Version immer vollständig. Testmodus beenden: Seite mit <b>?test=aus</b> aufrufen.</p>`}</section>`}
      <section class="card" id="stDaten"><h3>💾 Daten sichern, übertragen und Google-Kalender</h3>
        <p class="note sm"><b>💾 Deine Einträge liegen nur in diesem Browser auf diesem Gerät.</b> Auf anderen Geräten (Handy, anderer PC, Android-App) ist der Kalender leer, bis du dort deine Daten importierst. Mit „Daten exportieren“ erhältst du eine Datei, die du auf dem anderen Gerät mit „Daten importieren“ einliest. Sie ist zugleich deine Sicherung – exportiere am besten nach größeren Änderungen.</p>
        <p class="small" id="bkInfo">${backupText()}</p>
        <div class="btnrow"><button class="btn primary" id="dExp">Daten exportieren</button><button class="btn" id="dImp">Daten importieren</button><input type="file" id="dFile" accept=".json,application/json" hidden>
        <button class="btn danger" id="dReset">Alles löschen</button></div>
        ${extCard(p)}</section>
      <section class="card" id="stTeilen"><h3>🎨 Darstellung und Weitersagen</h3>
        <div class="row remRow"><label for="themeSel"><b>Darstellung</b> <small class="muted">– die PDF-Ausgabe bleibt immer hell</small></label>
          <select id="themeSel"><option value="hell"${(ui.theme || 'hell') === 'hell' ? ' selected' : ''}>hell</option><option value="dunkel"${ui.theme === 'dunkel' ? ' selected' : ''}>dunkel</option><option value="system"${ui.theme === 'system' ? ' selected' : ''}>wie am Gerät</option></select></div>
        <p class="small">Du findest den Kalender hilfreich? Dann erzähl es weiter. Die Einführung für neue Nutzer kannst du dir jederzeit noch einmal ansehen.</p>
        <div class="btnrow"><button class="btn" id="tTeilen">App teilen</button>${inApp() ? `<a class="btn" href="${PLAY_URL}" target="_blank" rel="noopener">⭐ Im Play Store bewerten</a>` : ''}<button class="btn" id="tEinf">Einführung erneut ansehen</button></div></section>
      <p class="small muted">Jahreskalender Web ${APP_VERSION} · <a href="datenschutz.html" target="_blank" rel="noopener">Datenschutz</a></p>`;
    const set = (id, fn) => { $(id).onchange = e => { fn(e.target.value.trim()); commit(); }; };
    set('#pName', v => p.name = v || 'Profil'); set('#pTitle', v => p.title = v); set('#pLeg1', v => p.legend[0] = v); set('#pLeg2', v => p.legend[1] = v);
    $$('[data-show]').forEach(c => c.onchange = () => { p.show[c.dataset.show] = c.checked; commit(); });
    $$('[data-hol]').forEach(c => c.onchange = () => { p.holidays[c.dataset.hol] = c.checked; commit(); });
    // Bundesland wählen: Schulferien und gesetzliche Feiertage werden direkt umgestellt
    $('#blSel2').onchange = e => changeBundesland(e.target.value);
    sunCardEvents(p);
    extCardEvents(p);
    $('#remMode').onchange = e => { ui.remind = e.target.value; saveUI(); toast('Gespeichert.'); };
    $('#remNow').onclick = () => { const y = new Date().getFullYear(); if (data.year !== y) { data.year = y; save(); rebuild(); } reminderDialog(true); };
    // Kurze Zusammenfassung in jeder (zugeklappten) Überschrift
    const nShow = Object.keys(SHOW_LABELS).filter(k => p.show[k] !== false).length;
    const wdOn = C.WD.filter((w, i) => p.weekdays[i]);
    const wdTxt = wdOn.join(' ') === 'Mo Di Mi Do Fr' ? 'Mo–Fr' : wdOn.join(' ') === 'Mo Di Mi Do Fr Sa' ? 'Mo–Sa' : wdOn.join(', ') || 'keine';
    const nHol = C.HOLIDAY_KEYS.filter(k => p.holidays[k]).length;
    const nExt = (p.extern || []).length;
    foldCards({
      stProfil: p.name + (p.title ? ' · „' + p.title + '“' : ''),
      stShow: nShow + ' von ' + Object.keys(SHOW_LABELS).length + ' eingeschaltet',
      stHol: (C.BUNDESLAENDER[p.bundesland] || p.bundesland) + ' · ' + nHol + ' Feiertage frei',
      sunCard: (C.sunPlace(p) || {}).name || '',
      stWd: wdTxt,
      stReason: p.reasons.filter(Boolean).join(', '),
      stCol: { html: ['sat', 'sun', 'holiday', 'ferien'].map(k => `<i class="sw" style="background:${esc(p.colors[k])}"></i>`).join('') },
      stDaten: backupShort() + (nExt ? ' · Google: ' + nExt + (nExt === 1 ? ' Kalender' : ' Kalender') : '')
    }, { stDaten: backupDue() });
    $$('[data-wd]').forEach(c => c.onchange = () => { p.weekdays[+c.dataset.wd] = c.checked; commit(); });
    $$('[data-col]').forEach(c => c.onchange = () => { p.colors[c.dataset.col] = c.value; commit(); });
    $$('[data-reason]').forEach(c => c.onchange = () => {
      const i = +c.dataset.reason, old = p.reasons[i], nv = c.value.trim();
      if (!nv && i === 0) { c.value = old; return toast('Der erste Grund darf nicht leer sein.', true); }
      p.reasons[i] = nv; p.persons.forEach(pp => pp.entries.forEach(e => { if (e.reason === old) e.reason = nv || p.reasons[0]; })); commit('Gespeichert.');
    });
    $$('[data-pro]', $('#main')).forEach(b => b.onclick = () => proDialog(b.dataset.pro));
    if ($('#proTest')) $('#proTest').onclick = () => { setPro(!pro); render(); toast(pro ? 'Kostenlose Variante zum Ausprobieren eingeschaltet.' : 'Pro ist wieder eingeschaltet.'); };
    $('#pNew').onclick = () => { if (!isPro()) return proDialog('Mehrere Profile'); const n = prompt('Name des neuen Profils:', 'Neues Profil'); if (!n) return; const np = newProfile(n); np.bundesland = prof().bundesland; np.holidays = defaultHolidays(np.bundesland); np.holidaysBl = true; data.profiles.push(np); data.activeProfile = np.id; commit('Profil angelegt.'); };
    $('#pCopy').onclick = () => { if (!isPro()) return proDialog('Mehrere Profile'); const np = JSON.parse(JSON.stringify(p)); np.id = 'p' + Date.now().toString(36); np.name = p.name + ' (Kopie)'; data.profiles.push(np); data.activeProfile = np.id; commit('Profil kopiert.'); };
    $('#pDel').onclick = () => { if (!confirmBox('Profil „' + p.name + '“ mit allen Einträgen löschen?')) return; const bf = JSON.stringify(data); data.profiles = data.profiles.filter(x => x !== p); data.activeProfile = data.profiles[0].id; commitUndo('Profil gelöscht.', bf); };
    $('#dExp').onclick = exportData;
    $('#tTeilen').onclick = shareApp;
    $('#themeSel').onchange = e => { ui.theme = e.target.value; saveUI(); applyTheme(); };
    $('#tEinf').onclick = welcomeDialog;
    $('#dImp').onclick = () => $('#dFile').click();
    $('#dFile').onchange = e => { importData(e.target.files[0]); e.target.value = ''; };
    $('#dReset').onclick = () => safetyDialog('Alles löschen?', '<b>Alle Profile und Einträge in diesem Browser werden gelöscht.</b> Das lässt sich nicht rückgängig machen.', 'Löschen',
      () => { data = normalize(null); ferienUser = {}; store(KEY_FERIEN, ferienUser); commit('Alles gelöscht.'); });
  }
  // Einstellungen übersichtlich: jede Karte lässt sich über ihre Überschrift auf- und zuklappen; offene Karten werden gemerkt
  function foldCards(sums = {}, warn = {}) {
    ui.open = ui.open && typeof ui.open === 'object' ? ui.open : {};
    if (!ui.foldInit) { ui.open.stShow = 1; ui.foldInit = 1; saveUI(); }   // „Was im Kalender erscheint“ anfangs offen
    $$('#main > section.card[id]').forEach(sec => {
      const h = sec.querySelector(':scope > h3'); if (!h) return;
      const sm = sums[sec.id];
      if (sm) h.insertAdjacentHTML('beforeend', `<small class="sum${warn[sec.id] ? ' warn' : ''}">${warn[sec.id] ? '⚠ ' : ''}${sm.html || esc(sm)}</small>`);
      sec.classList.toggle('due', !!warn[sec.id]);
      const key = sec.id, set = o => { sec.classList.toggle('open', o); h.setAttribute('aria-expanded', String(o)); };
      sec.classList.add('fold'); set(!!ui.open[key]);
      h.setAttribute('role', 'button'); h.tabIndex = 0;
      const tg = () => { const o = !sec.classList.contains('open'); set(o); if (o) ui.open[key] = 1; else delete ui.open[key]; saveUI(); };
      h.onclick = e => { if (!e.target.closest('button,a,input')) tg(); };
      h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tg(); } };
    });
  }
  // Kurzform für die Überschrift und: Ist eine Sicherung fällig? (nie gesichert, über 30 Tage her oder viele Änderungen)
  function backupShort() {
    if (!backup.last) return 'noch nie gesichert';
    const days = Math.floor((Date.now() - backup.last) / 864e5);
    return 'letzte Sicherung: ' + (days === 0 ? 'heute' : days === 1 ? 'gestern' : 'vor ' + days + ' Tagen');
  }
  function backupDue() {
    const changed = backup.changes > 0;
    return changed && (!backup.last || Date.now() - backup.last > 30 * 864e5 || backup.changes >= 25);
  }
  function backupText() {
    if (!backup.last) return 'Letzte Sicherung: in diesem Browser noch keine.';
    const d = new Date(backup.last), days = Math.floor((Date.now() - backup.last) / 864e5);
    return 'Letzte Sicherung: ' + d.toLocaleDateString('de-DE') + ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr'
      + (days > 0 ? ' (vor ' + days + (days === 1 ? ' Tag)' : ' Tagen)') : ' (heute)') + (backup.changes ? ' · seitdem ' + backup.changes + (backup.changes === 1 ? ' Änderung' : ' Änderungen') : ' · seitdem nichts geändert');
  }
  // Vor Import und „Alles löschen“: Sicherung anbieten (eigener Dialog statt Browser-Abfrage)
  function safetyDialog(title, msg, actLabel, act) {
    const dlg = $('#dlg');
    returnToDay = null;
    $('#dlgTitle').textContent = title;
    $('#dlgBody').innerHTML = `<p>${msg}</p><p class="small">${esc(backupText())}</p>`;
    $('#dlgFoot').innerHTML = `<button class="btn" id="dlgCancel">Abbrechen</button><span class="sp"></span><button class="btn danger" id="sfNo">${esc(actLabel)} ohne Sicherung</button><button class="btn primary" id="dlgOk">Erst sichern, dann ${esc(actLabel.toLowerCase())}</button>`;
    $('#dlgCancel').onclick = () => dlg.close();
    $('#sfNo').onclick = () => { dlg.close(); act(); };
    $('#dlgOk').onclick = () => { exportData(); dlg.close(); setTimeout(act, 400); };
    dlg.showModal();
  }
  function download(name, blob) {
    // In der Android-App: Datei über die App-Schnittstelle in Download/Jahreskalender speichern
    if (window.AndroidApp && window.AndroidApp.saveFile) {
      const r = new FileReader();
      r.onload = () => window.AndroidApp.saveFile(name, blob.type || 'application/octet-stream', String(r.result).split(',')[1]);
      r.readAsDataURL(blob);
      return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function exportData() {
    const t = new Date(), stamp = t.getFullYear() + String(t.getMonth() + 1).padStart(2, '0') + String(t.getDate()).padStart(2, '0');
    const out = Object.assign({}, data, { ferienUser, exportiert: t.toISOString() });
    download('Jahreskalender_Sicherung_' + stamp + '.json', new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' }));
    backup.last = Date.now(); backup.changes = 0; backup.snooze = 0; store(KEY_BACKUP, backup);
    if (ui.tab === 'kalender') render();
    if ($('#bkInfo')) $('#bkInfo').textContent = backupText();
  }
  // Hinweis, wenn für das angezeigte Jahr keine Schulferien vorhanden sind
  const ferienFehler = {};
  function ferienHint() {
    const p = prof();
    if (p.show.ferien === false) return '';
    const f = (ferienAll()[p.bundesland] || {})[data.year];
    if (f && Object.values(f).some(Boolean)) return '';
    const bl = C.BUNDESLAENDER[p.bundesland] || p.bundesland;
    return `<div class="note bkHint"><b>🎒 Für ${data.year} sind noch keine Schulferien für ${esc(bl)} vorhanden.</b>
      ${ferienFehler[p.bundesland] ? 'Das automatische Laden aus dem Internet hat nicht geklappt – vielleicht besteht gerade keine Verbindung.' : 'Sie werden aus dem Internet geladen, sobald eine Verbindung besteht. Für weit entfernte Jahre sind sie oft noch nicht veröffentlicht.'}
      <div class="bkBtns"><button class="btn primary sm" id="fhLoad">Jetzt laden</button><button class="btn sm" id="fhEdit">Von Hand eintragen</button></div></div>`;
  }
  function backupHint() {
    const DAY = 864e5, now = Date.now(), p = prof();
    const has = data.profiles.some(x => x.birthdays.length + x.termine.length + x.persons.length > 0);
    if (!has || !backup.changes || (backup.snooze || 0) > now) return '';
    if (backup.last && now - backup.last < 30 * DAY) return '';
    const seit = backup.last ? 'Deine letzte Sicherung ist ' + Math.floor((now - backup.last) / DAY) + ' Tage her.' : 'Für diesen Browser ist noch keine Sicherung vermerkt.';
    return `<div class="note bkHint"><b>💾 ${seit}</b> Deine Einträge liegen nur in diesem Browser. Eine Sicherungsdatei schützt vor Datenverlust und bringt den Kalender auf andere Geräte.
      <div class="bkBtns"><button class="btn primary sm" id="bkNow">Jetzt sichern</button><button class="btn sm" id="bkLater">Später erinnern</button></div></div>`;
  }
  function importData(file) {
    if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const d = JSON.parse(r.result);
        if (!d || !Array.isArray(d.profiles)) throw new Error('keine Kalenderdaten');
        const n = d.profiles.length;
        safetyDialog('Daten importieren?', 'Die Datei „' + esc(file.name) + '“ enthält ' + n + (n === 1 ? ' Profil' : ' Profile') + (d.exportiert ? ' (gesichert am ' + esc(new Date(d.exportiert).toLocaleDateString('de-DE')) + ')' : '') + '. <b>Die aktuellen Daten in diesem Browser werden dadurch ersetzt.</b>', 'Importieren', () => {
          if (d.ferienUser) { ferienUser = d.ferienUser; store(KEY_FERIEN, ferienUser); }
          delete d.ferienUser; delete d.exportiert;
          data = normalize(d); commit('Daten importiert.');
        });
      } catch (e) { toast('Import nicht möglich: ' + e.message, true); }
    };
    r.readAsText(file, 'utf-8');
  }

  // ---------------------------------------------------------------- PDF
  function openPdfDialog() {
    const dlg = $('#dlg');
    $('#dlgTitle').textContent = 'PDF erstellen';
    const sizes = [['a4', 'DIN A4'], ['a3', 'DIN A3'], ['a2', 'DIN A2'], ['a1', 'DIN A1'], ['a0', 'DIN A0']];
    // Kostenlose Variante: nur A4, ganzes Jahr, ohne Kommentare (mit kleiner Fußzeile)
    const pro = isPro(), size = pro ? ui.pdfSize : 'a4', layout = pro ? ui.pdfLayout : 'year';
    $('#dlgBody').innerHTML = `
      <label class="fld"><span>Papiergröße</span><select id="pdfSize">${sizes.map(([k, v]) => `<option value="${k}"${size === k ? ' selected' : ''}${!pro && k !== 'a4' ? ' disabled' : ''}>${v}${!pro && k !== 'a4' ? ' (Pro)' : ''}</option>`).join('')}</select></label>
      <label class="fld"><span>Aufteilung</span><select id="pdfLayout">
        <option value="year"${layout === 'year' ? ' selected' : ''}>Ganzes Jahr auf 1 Seite (quer)</option>
        <option value="half"${layout === 'half' ? ' selected' : ''}${pro ? '' : ' disabled'}>2 Seiten, je ein Halbjahr (hoch) – größere Schrift${pro ? '' : ' (Pro)'}</option></select></label>
      <label class="chk"><input type="checkbox" id="pdfNotes"${pro && ui.pdfComments !== false ? ' checked' : ''}${pro ? '' : ' disabled'}><span>Kommentare an Abwesenheits- und Ferienbalken (Maus darüber, im Adobe Reader; nicht im Druck)${pro ? '' : proTag}</span></label>
      ${pro ? '' : '<p class="small proHint">🔒 Größere Formate bis A0, Halbjahre mit größerer Schrift und Kommentare gibt es in Pro. Die kostenlose Variante druckt unten eine kleine Fußzeile. <button class="btn sm" data-pro="PDF in A3 bis A0 und als Halbjahre">Mehr erfahren</button></p>'}
      <p class="small" id="pdfHint"></p>`;
    $$('[data-pro]', $('#dlgBody')).forEach(b => b.onclick = () => proDialog(b.dataset.pro));
    const hint = () => {
      const s = $('#pdfSize').value, l = $('#pdfLayout').value;
      $('#pdfHint').textContent = pro && s === 'a4' && l === 'year' ? 'Hinweis: Auf A4 wird die Schrift beim ganzen Jahr sehr klein. Für A4 ist „2 Seiten, je ein Halbjahr“ besser lesbar.'
        : 'Das PDF besteht aus Vektorgrafik und ist in jeder Größe gestochen scharf. Beim Drucken „Tatsächliche Größe“ bzw. „100 %“ wählen.';
    };
    $('#pdfSize').onchange = hint; $('#pdfLayout').onchange = hint; hint();
    $('#dlgFoot').innerHTML = '<span class="sp"></span><button class="btn" id="dlgCancel">Abbrechen</button><button class="btn primary" id="dlgOk">PDF erstellen</button>';
    $('#dlgCancel').onclick = () => dlg.close();
    $('#dlgOk').onclick = () => {
      if (pro) { ui.pdfSize = $('#pdfSize').value; ui.pdfLayout = $('#pdfLayout').value; ui.pdfComments = $('#pdfNotes').checked; saveUI(); }
      const o = pro ? { size: ui.pdfSize, layout: ui.pdfLayout, comments: ui.pdfComments !== false } : { size: 'a4', layout: 'year', comments: false, free: true };
      try {
        const doc = window.KalenderPDF.createPDF(Y, prof(), o);
        const name = 'Jahreskalender_' + data.year + '_' + prof().name.replace(/[^\wäöüÄÖÜß-]+/g, '_') + '_' + o.size.toUpperCase() + '.pdf';
        download(name, doc.output('blob'));
        dlg.close(); toast('PDF erstellt: ' + name);
      } catch (e) { console.error(e); toast('PDF konnte nicht erstellt werden: ' + e.message, true); }
    };
    dlg.showModal();
  }

  // ---------------------------------------------------------------- Ablauf
  // ---------------------------------------------------------------- Hilfe / Handbuch
  const FEATURES = [
    ['📄', 'PDF von A4 bis A0', 'Gestochen scharf in jeder Größe – ganzes Jahr auf einer Seite oder zwei Halbjahre mit größerer Schrift.'],
    ['🏖️', 'Urlaubsplaner', 'Bis zu 8 Personen mit farbigen Balken. Urlaubstage werden nur an Arbeitstagen gezählt, Rest wird angezeigt.'],
    ['🎒', 'Schulferien automatisch', 'Für alle 16 Bundesländer mitgeliefert und geprüft; fehlende Jahre werden aus dem Internet nachgeladen.'],
    ['🎉', 'Feiertage je Bundesland', 'Gesetzliche Feiertage werden passend zum Bundesland als frei markiert, dazu Fest- und Gedenktage.'],
    ['🎂', 'Geburtstage mit Alter', 'Das Alter wird jedes Jahr automatisch ausgerechnet und hinter den Namen geschrieben.'],
    ['💬', 'Kommentare im PDF', 'Maus über einen Abwesenheits- oder Ferienbalken: Name, Anlass, Anzahl Tage, Urlaubstage und Zeitraum erscheinen.'],
    ['🌙', 'Mond, Jahreszeiten, KW', 'Mondphasen, Jahreszeitenbeginn mit Uhrzeit, Sommerzeit und Kalenderwochen – alles berechnet.'],
    ['☀️', 'Sonnenauf- und -untergang', 'Für jeden Tag an deinem Ort, im Kalender, im PDF und als Jahresliste.'],
    ['📅', 'Google-Kalender einlesen', 'Termine und Aufgaben aus Google übernehmen und mit einem Klick ein- und ausblenden.'],
    ['👥', 'Mehrere Profile', 'Z. B. ein privater und ein öffentlicher Kalender mit eigenen Einträgen und Einstellungen.'],
    ['📴', 'Funktioniert offline', 'Einmal geöffnet, läuft die App auch ohne Internet. Deine Daten bleiben auf deinem Gerät.']
  ];
  function renderHilfe() {
    const go = (tab, label, sub) => `<button class="btn sm" data-go="${tab}"${sub ? ` data-sub="${sub}"` : ''}>${label} →</button>`;
    $('#main').innerHTML = `
      <section class="card hero"><h2>Willkommen im Jahreskalender</h2>
        <p>Dein Jahr auf einen Blick: Feiertage, Schulferien, Geburtstage, Termine und Urlaub – am Bildschirm und als PDF zum Aufhängen.</p></section>
      <div class="note"><b>💾 Wichtig: Deine Daten liegen nur auf diesem Gerät.</b>
        <p>Was du einträgst, wird nur in diesem Browser gespeichert – nicht im Internet. Auf dem Handy, einem anderen PC oder in einem anderen Browser ist der Kalender deshalb zunächst leer.
        Um deine Daten dort zu nutzen, musst du sie hier <b>exportieren</b> und auf dem anderen Gerät <b>importieren</b>. Die Export-Datei ist gleichzeitig deine Sicherung, falls die Browserdaten einmal gelöscht werden.</p>
        ${go('einstellungen', 'Jetzt exportieren')}</div>
      <h3 class="hTitle">Das kann dein Jahreskalender</h3>
      <div class="feat">${FEATURES.map(([i, t, s]) => `<div class="fcard"><span class="fi">${i}</span><b>${t}</b><p>${s}</p></div>`).join('')}</div>

      <h3 class="hTitle">In 5 Schritten zum fertigen Kalender</h3>
      <ol class="steps">
        <li><b>Bundesland wählen.</b> Schulferien und gesetzliche Feiertage stellen sich dann von selbst ein. ${go('einstellungen', 'Einstellungen')}</li>
        <li><b>Geburtstage und Termine eintragen.</b> Unter „Eingaben“ oder einfach im Kalender auf einen Tag tippen. ${go('eingaben', 'Geburtstage', 'geburtstage')}</li>
        <li><b>Urlaub planen.</b> Personen mit Urlaubsanspruch anlegen und Abwesenheiten eintragen. ${go('eingaben', 'Abwesenheit', 'abwesenheit')}</li>
        <li><b>PDF erstellen.</b> Oben auf den gelben Knopf „PDF“ – Größe und Aufteilung wählen, fertig. <button class="btn sm" id="hPdf">PDF →</button></li>
        <li><b>Daten sichern.</b> Unter Einstellungen → „Daten exportieren“. Mit dieser Datei holst du deinen Kalender auch auf andere Geräte (dort „Daten importieren“). ${go('einstellungen', 'Einstellungen')}</li>
      </ol>

      <h3 class="hTitle">Die Bereiche der App</h3>
      <div class="hsec">
        <details open><summary>📅 Kalender</summary>
          <p>Zeigt das ganze Jahr (12 Spalten) oder einen Monat – am Handy ist die Monatsansicht praktischer. <b>Beim Start</b> öffnet die App immer den Kalender im aktuellen Jahr und Monat und markiert den heutigen Tag; Jahres- oder Monatsansicht bleibt, wie du sie zuletzt gewählt hast.</p>
          <p>Mit ‹ und › oben wechselst du das Jahr, ein Klick auf die Jahreszahl öffnet eine Liste zum direkten Springen, „📍 Heute“ springt zum heutigen Tag. Am PC findest du rechts in der Reiterzeile die Umschaltung Jahr/Monat und die Zahl der Arbeits- und freien Tage. Der geöffnete Bereich (Kalender, Eingaben, Einstellungen) ist blau hinterlegt.</p>
          <p>In der Jahresansicht bleiben <b>Überschrift und Monatsnamen beim Scrollen oben stehen</b>. Ist das Fenster schmal, kannst du den Kalender seitlich schieben – die Monatsnamen wandern mit.</p>
          <p><b>Auf einen Tag tippen</b> zeigt alle Einträge des Tages. Dort kannst du direkt einen Termin, Geburtstag oder eine Abwesenheit für diesen Tag anlegen. Bei Abwesenheiten steht dort auch, wie viele Tage jemand insgesamt weg ist, wie viele Urlaubs- bzw. Arbeitstage das sind und beim Urlaub der Resturlaub.</p>
          <p>Farben: <span class="sw" style="background:var(--sat)"></span> Samstag/freier Wochentag, <span class="sw" style="background:var(--sun)"></span> Sonntag, <span class="sw" style="background:var(--hol)"></span> freier Feiertag, <span class="sw" style="background:var(--fer)"></span> grüner Ferienbalken am rechten Rand = Schulferien, farbige Abwesenheitsbalken = Urlaub, Krankheit usw.. Ein * vor dem Feiertag bedeutet arbeitsfrei.</p>
          <p>Die <b>Abwesenheitsbalken setzen an arbeitsfreien Tagen aus</b> (Wochenende, freier Feiertag) – so siehst du genau die Tage, die vom Urlaub abgehen. Die Ferienbalken laufen durch. Beides lässt sich unter Einstellungen → „Was im Kalender erscheint“ umstellen.</p>
          <p><b>Sonnenauf- und -untergang:</b> Unter dem Datum steht ↑ für den Sonnenaufgang und ↓ für den Sonnenuntergang (montags hat die Kalenderwoche Vorrang). Im PDF stehen beide Zeiten in schmaler Schrift untereinander. Im Tagesfenster steht zusätzlich die Tageslänge. Mit „☀ Sonne“ neben Jahr/Monat bekommst du alle Zeiten des Jahres mit Tageslänge als Liste zum Ansehen und Drucken. Berechnet wird für die Landeshauptstadt deines Bundeslands – unter Einstellungen kannst du einen Ort in deiner Nähe, eigene Koordinaten oder deinen Standort wählen.</p>
          <p>Fehlen für das angezeigte Jahr die Schulferien, erscheint über dem Kalender ein Hinweis mit „Jetzt laden“ und „Von Hand eintragen“.</p>
          <p>Passt ein Eintrag nicht in die Zelle, wird die Schrift automatisch kleiner.</p></details>
        <details><summary>🏖️ Urlaub</summary>
          <p>Unter <b>Eingaben → Abwesenheit</b> steht je Person die Übersicht: Urlaubsanspruch, genommene Tage, Resturlaub und alle Abwesenheiten mit der Zahl der Tage. Gezählt werden nur Arbeitstage – Wochenenden und freie Feiertage nicht. Mit „Drucken“ bekommst du die Übersicht auf Papier, mit Überschrift (Jahr und Profil).</p>
          <p>Tippst du im Kalender auf einen Urlaubstag, steht dort z. B. „15 Tage weg · davon 10 Urlaubstage · Resturlaub 2027: 5 von 30“. Gezählt wird der ganze Zeitraum, auch über den Jahreswechsel.</p>
          <p>Unten im Kalender steht hinter jedem Namen z. B. „16/30“ = 16 von 30 Urlaubstagen genommen.</p></details>
        <details><summary>✏️ Eingaben</summary>
          <p><b>Geburtstage:</b> Name und Geburtsdatum mit Jahr – das Alter wird jedes Jahr neu berechnet. Mit „Kurzname“ legst du fest, was im Kalender steht.</p>
          <p><b>Termine:</b> einmalig oder jährlich, auch über mehrere Tage (z. B. „Ramadan“ oder eine Messe). Die Art „freier Tag“ macht z. B. Brückentage arbeitsfrei, „Arbeitstag“ das Gegenteil.</p>
          <p><b>Tagesübersicht beim Start:</b> Beim ersten Öffnen am Tag zeigt der Kalender, was heute und morgen ansteht – Feiertage, Termine, Geburtstage, Google-Termine und -Aufgaben mit Uhrzeit, Abwesenheiten – und die Geburtstage der nächsten Tage. Ist nichts los, erscheint sie nicht. Unter Einstellungen → „Was im Kalender erscheint“ wählst du „einmal am Tag“, „bei jedem Start“ oder „nie“; dort kannst du sie auch jederzeit aufrufen.</p>
          <p><b>Automatisch mit Google abgleichen:</b> Mit einem kleinen Skript in deinem eigenen Google-Konto holt sich der Kalender Termine, Aufgaben und die Geburtstage aus Google Kontakte selbst – beim Start und auf Knopfdruck. Die Anleitung mit dem Skript findest du unter Einstellungen → „💾 Daten sichern, übertragen und Google-Kalender“ → „Anleitung und Skript“. Adresse und Schlüssel bleiben nur auf dem jeweiligen Gerät. Weil Google beim Abgleich nicht verrät, ob eine Aufgabe täglich oder wöchentlich wiederkommt, merkt sich der Kalender bei jedem Abgleich die Fälligkeitstage und erkennt tägliche und wöchentliche Aufgaben nach ein paar Tagen selbst.</p>
          <p><b>Wiederkehrende Google-Aufgaben:</b> Schreib die Wiederholung mit in den Namen der Aufgabe bei Google, z. B. „Gabapentin täglich“, „Gelee Zähne wöchentlich“, „Müll alle 2 Wochen“ oder „Zählerstand monatlich“. Dann steht die Aufgabe sofort an jedem fälligen Tag im Kalender und im PDF; das Stichwort wird nicht angezeigt. Erkannt werden täglich, jeden Tag, alle 2 Tage, wöchentlich, jede Woche, alle 2 Wochen, 14-tägig, monatlich, jeden Monat, alle 3 Monate, vierteljährlich, halbjährlich, jährlich und jedes Jahr. Ohne Stichwort lernt der Kalender die Wiederholung nach ein paar Tagen selbst. Mit <b>🔁 Wiederkehrend</b> oben im Kalender blendest du solche Aufgaben aus und wieder ein, die einmaligen bleiben stehen.</p>
          <p><b>Google-Kalender und Aufgaben:</b> Unter Einstellungen → „💾 Daten sichern, übertragen und Google-Kalender“ liest du die Export-Datei aus dem Google-Kalender (ZIP oder .ics) und deine Google-Aufgaben aus Google Takeout ein. Die Termine stehen dann im Kalender und im PDF, Aufgaben mit » davor. Mit den Knöpfen <b>📅 Google</b> und <b>» Aufgaben</b> oben im Kalender blendest du sie mit einem Klick ein und aus; <b>🔁 Wiederkehrend</b> blendet nur die täglichen, wöchentlichen usw. Aufgaben aus, die einmaligen bleiben stehen, in den Einstellungen auch jeden Kalender einzeln. Uhrzeit und Kalendername stehen im Tagesfenster. Neu einlesen ersetzt den gleichnamigen Kalender, so entstehen keine doppelten Einträge.</p>
          <p><b>Abwesenheit:</b> Personen mit Farbe und Urlaubsanspruch anlegen, dann Zeiträume mit Grund (Urlaub, Gleittage, Sonderurlaub, Krank) und optional einem Kommentar wie „Dubai“ eintragen.</p>
          <p><b>Schulferien:</b> sind für alle Bundesländer mitgeliefert und werden für fehlende Jahre automatisch aus dem Internet geladen. Hier kannst du sie prüfen, nachladen oder von Hand ändern.</p>
          <p>Sortieren kannst du nach Datum (Jahr, Monat, Tag), nach Tag im Jahr oder nach Name. Das Suchfeld filtert die Liste („3 von 12 Einträgen“).</p>
          <p>Im Eingabefenster speichert <b>Enter</b> den Eintrag. Gelöschtes lässt sich einige Sekunden lang mit „Rückgängig“ zurückholen.</p></details>
        <details><summary>⚙️ Einstellungen</summary>
          <p>Bundesland, welche Feiertage frei sind, was im Kalender erscheint, Arbeitstage, Farben, Überschrift und Legende. Außerdem Profile anlegen und deine Daten sichern. Die Bereiche sind zugeklappt – ein Tipp auf die Überschrift öffnet oder schließt sie, geöffnete Bereiche bleiben beim nächsten Mal offen. Neben jeder Überschrift steht grau das Wichtigste, z. B. Bundesland oder letzte Sicherung; ist eine Sicherung fällig, ist sie orange markiert. Datensicherung und Google-Import stehen zusammen im letzten Bereich.</p>
          <p><b>Bundesland wechseln:</b> Schulferien und gesetzliche Feiertage passen sich an. Hast du Feiertage von Hand an- oder abgewählt, merkt sich die App das je Bundesland – wechselst du zurück, gilt wieder deine Auswahl.</p>
          <p><b>Ort für Sonnenauf- und -untergang:</b> Standard ist die Landeshauptstadt. Wähle eine Stadt aus der Liste, gib eigene Koordinaten ein oder tippe auf „Meinen Standort verwenden“. Der Standort bleibt auf deinem Gerät.</p>
          <p><b>Was im Kalender erscheint:</b> Hier blendest du u. a. die Sonnenzeiten ein und aus und stellst ein, ob Abwesenheits- und Ferienbalken an freien Tagen unterbrochen werden.</p>
          <p><b>Daten:</b> Unter „Daten exportieren“ siehst du, wann du zuletzt gesichert hast und wie viele Änderungen seitdem dazugekommen sind. Vor „Daten importieren“ und „Alles löschen“ fragt die App, ob sie vorher eine Sicherung speichern soll.</p></details>
        <details><summary>⭐ Kostenlos und Pro</summary>
          ${inStoreApp() ? '' : '<p><b>In dieser Web-Version sind alle Funktionen kostenlos freigeschaltet.</b> Die Unterscheidung gilt für die Android-App aus dem Google Play Store:</p>'}
          <p>Die <b>kostenlose Variante</b> enthält den ganzen Kalender mit Feiertagen, Schulferien, Mondphasen und Kalenderwochen, beliebig viele Geburtstage und Termine, den Urlaubsplaner für <b>eine</b> Person und das PDF in A4 (ganzes Jahr, mit kleiner Fußzeile).</p>
          <p><b>Jahreskalender Pro</b> (einmalig ${PRO_PREIS}, kein Abo) schaltet frei: Urlaubsplaner für bis zu 8 Personen, PDF in A4 bis A0 und als zwei Halbjahre mit größerer Schrift, Kommentare im PDF ohne Fußzeile, mehrere Profile sowie eigene Farben und Legende.</p>
          <p>Funktionen, die es nur in Pro gibt, sind mit <span class="proTag">Pro</span> gekennzeichnet. Deine Einträge werden in der kostenlosen Variante nie gelöscht oder gesperrt, und beim Freischalten bleibt alles erhalten. Datensicherung (Export und Import) ist immer kostenlos.</p></details>
        <details><summary>📄 PDF</summary>
          <p><b>Ganzes Jahr</b> passt auf eine Seite quer, <b>zwei Halbjahre</b> auf zwei Seiten hoch mit größerer Schrift. Das PDF ist eine Vektorgrafik: Es bleibt auch in DIN A0 gestochen scharf und ist in A4 noch lesbar.</p>
          <p><b>Kommentare:</b> Fährst du im Adobe Reader oder in Chrome mit der Maus über einen Abwesenheits- oder Ferienbalken, erscheinen die Details, z. B. „Herbert: Malediven 15 Tage (10 Urlaubstage)“ und der Zeitraum. Beim Ausdruck sind sie unsichtbar.</p></details>
      </div>

      <h3 class="hTitle">Häufige Fragen</h3>
      <div class="hsec">
        <details><summary>Wo sind meine Daten gespeichert?</summary><p>Nur in diesem Browser auf diesem Gerät. Niemand sonst sieht sie – auch nicht, wenn du den Link weitergibst. Andere bekommen einen leeren Kalender.</p></details>
        <details><summary>Wie sichere ich meine Daten?</summary><p>Unter Einstellungen → „Daten exportieren“. Du erhältst eine Datei, die du aufbewahren solltest. Dort steht auch, wann du zuletzt gesichert hast. Liegt die letzte Sicherung über 30 Tage zurück und hast du seitdem etwas geändert, erinnert dich die App über dem Kalender. <b>Wichtig:</b> Wenn du die Browserdaten löschst, sind die Einträge sonst weg. ${go('einstellungen', 'Zur Sicherung')}</p></details>
        <details><summary>Wie bekomme ich meine Daten aufs Handy oder einen anderen PC?</summary><p>Am alten Gerät exportieren, die Datei aufs neue Gerät bringen (z. B. per E-Mail) und dort unter Einstellungen → „Daten importieren“ einlesen.</p></details>
        <details><summary>Die Schulferien fehlen.</summary><p>Mitgeliefert sind die Ferien bis etwa 2030 (je nachdem, wie weit die Länder sie festgelegt haben). Für spätere Jahre lädt die App sie aus dem Internet, sobald du online bist – oft sind sie aber noch gar nicht veröffentlicht. Über dem Kalender erscheint dann ein Hinweis mit „Jetzt laden“ und „Von Hand eintragen“.</p></details>
        <details><summary>Warum hat der Abwesenheitsbalken am Wochenende eine Lücke?</summary><p>Weil dort kein Urlaubstag verbraucht wird. So zeigt der Balken genau die gezählten Tage. Wer lieber durchgehende Balken möchte: Einstellungen → „Was im Kalender erscheint“ → Häkchen bei „Abwesenheitsbalken an freien Tagen unterbrechen“ entfernen.</p></details>
        <details><summary>Kann ich den Kalender dunkel anzeigen?</summary><p>Ja: Einstellungen → „🎨 Darstellung und Weitersagen“ → Darstellung. Zur Wahl stehen hell, dunkel und „wie am Gerät“. Die PDF-Ausgabe bleibt immer hell, damit sie sich gut druckt.</p></details>
        <details><summary>Wie teile ich den Kalender mit anderen?</summary><p>Unter Einstellungen → „📣 Weitersagen und Einführung“ → „App teilen“. Dein Gerät bietet dann die üblichen Wege an. Wo das nicht möglich ist, wird der Link in die Zwischenablage kopiert. Die Einführung von Anfang an siehst du dort über „Einführung erneut ansehen“.</p></details>
        <details><summary>Nach einem Update sieht alles gleich aus.</summary><p>Am PC einmal <b>Strg + F5</b> drücken, am Handy die App schließen und neu öffnen. Die Versionsnummer steht unten in den Einstellungen.</p></details>
        <details><summary>Was kostet Pro und wie schalte ich es frei?</summary><p>Einmalig ${PRO_PREIS}, kein Abo, keine Werbung. Freigeschaltet wird in der Android-App über Google Play. In der Web-Version ist alles kostenlos – wer mag, kann die Entwicklung dort freiwillig per PayPal unterstützen.</p></details>
        <details><summary>Kann ich die App installieren?</summary><p>Ja. In Chrome oder Edge oben in der Adresszeile auf „Installieren“ klicken, am Handy im Menü „Zum Startbildschirm hinzufügen“. Für Android gibt es außerdem die App.</p></details>
      </div>
      ${spendeBox('handbuch')}
      <p class="small muted">Jahreskalender Web ${APP_VERSION} · <a href="datenschutz.html" target="_blank" rel="noopener">Datenschutz</a></p>`;
    $$('[data-go]', $('#main')).forEach(b => b.onclick = () => { ui.tab = b.dataset.go; if (b.dataset.sub) ui.sub = b.dataset.sub; saveUI(); render(); window.scrollTo(0, 0); });
    $('#hPdf').onclick = openPdfDialog;
  }
  // Begrüßung beim allerersten Start: Bundesland gleich hier wählen
  function welcomeDialog() {
    const dlg = $('#dlg'), p = prof();
    $('#dlgTitle').textContent = 'Willkommen im Jahreskalender 👋';
    $('#dlgBody').innerHTML = `<p>Schön, dass du da bist! Zwei Angaben, dann ist dein Kalender fertig eingerichtet:</p>
      <label class="fld"><span>Dein Bundesland</span><select id="wBl">${Object.entries(C.BUNDESLAENDER).map(([k, v]) => `<option value="${k}"${k === p.bundesland ? ' selected' : ''}>${v}</option>`).join('')}</select>
        <small>Schulferien und gesetzliche Feiertage stellen sich danach von selbst ein.</small></label>
      <label class="fld"><span>Überschrift deines Kalenders</span><input id="wTitle" value="${esc(p.title)}"><small>Z. B. „Familie Muster“. Die Jahreszahl kommt automatisch dazu.</small></label>
      <ul class="wlist"><li>📅 Auf einen Tag tippen, um etwas einzutragen</li><li>🏖️ Urlaub für bis zu 8 Personen planen</li><li>📄 Mit „PDF“ den Kalender in A4 bis A0 erzeugen</li><li>❓ Das Handbuch findest du jederzeit oben unter „?“</li></ul>
      <p class="note sm"><b>💾 Gut zu wissen:</b> Deine Einträge werden nur auf diesem Gerät gespeichert. Um sie auf dem Handy oder einem anderen PC zu nutzen oder zu sichern, exportiere sie unter Einstellungen → „Daten exportieren“ und importiere die Datei auf dem anderen Gerät.</p>`;
    $('#dlgFoot').innerHTML = '<button class="btn" id="wHelp">Handbuch ansehen</button><span class="sp"></span><button class="btn primary" id="wOk">Los geht’s</button>';
    const apply = () => {
      const bl = $('#wBl').value;
      p.title = $('#wTitle').value.trim() || 'Jahreskalender';
      if (bl !== p.bundesland) { p.bundesland = bl; p.holidays = C.holidaysForState(bl, p.holidays); }
      ui.welcomed = true; saveUI(); dlg.close(); commit(); autoFerien();
    };
    $('#wOk').onclick = apply;
    $('#wHelp').onclick = () => { apply(); ui.tab = 'hilfe'; saveUI(); render(); };
    dlg.showModal();
  }

  // Nur Ansicht gewechselt (Jahr, Profil): speichern, aber nicht als Änderung für die Sicherungs-Erinnerung zählen
  function viewChange() { save(); rebuild(); render(); autoFerien(); }
  function commit(msg) { backup.changes = (backup.changes || 0) + 1; store(KEY_BACKUP, backup); save(); rebuild(); render(); if (msg) toast(msg); }
  // breite Tabellen am Handy seitlich scrollbar machen statt abzuschneiden (auch bei Teil-Neuaufbau)
  function wrapTables() {
    $$('table.tbl', $('#main')).forEach(t => { if (!t.parentElement.classList.contains('tblWrap')) { const w = document.createElement('div'); w.className = 'tblWrap'; t.before(w); w.append(t); } });
  }
  new MutationObserver(wrapTables).observe($('#main'), { childList: true, subtree: true });
  function render() {
    applyTheme();
    $('#tabTools').innerHTML = '';
    renderHeader();
    document.body.dataset.tab = ui.tab;
    try {
      (({ kalender: renderKalender, eingaben: renderEingaben, einstellungen: renderEinstellungen, hilfe: renderHilfe })[ui.tab] || renderKalender)();
    } catch (e) {
      // Notfall-Anzeige: Daten bleiben erhalten und lassen sich sichern, statt einer leeren Seite
      console.error(e);
      $('#main').innerHTML = `<section class="card note"><b>⚠️ Beim Anzeigen ist ein Fehler aufgetreten.</b>
        <p>Deine Daten sind nicht verloren. Sichere sie bitte zuerst und melde den Fehler mit diesem Text:<br><code>${esc(e.message)}</code></p>
        <button class="btn primary" id="errExp">Daten exportieren</button> <button class="btn" id="errHome">Zum Kalender</button></section>`;
      $('#errExp').onclick = exportData;
      $('#errHome').onclick = () => { ui.tab = 'kalender'; saveUI(); location.reload(); };
    }
  }
  // Android-App: Zurück-Taste und Drucken
  window.__androidBack = function () {
    const dlg = $('#dlg');
    if (dlg.open) { dlg.close(); return true; }
    if (ui.tab !== 'kalender') { ui.tab = 'kalender'; saveUI(); render(); window.scrollTo(0, 0); return true; }
    return false;
  };
  if (window.AndroidApp && window.AndroidApp.print) window.print = () => window.AndroidApp.print(document.title);

  function init() {
    $$('.tabs > button').forEach(b => b.onclick = () => { if (ui.tab !== b.dataset.tab) ui.q2 = ''; ui.tab = b.dataset.tab; saveUI(); render(); window.scrollTo(0, 0); });
    $('#yPrev').onclick = () => { data.year--; viewChange(); };
    $('#yNext').onclick = () => { data.year++; viewChange(); };
    $('#year').onchange = e => { data.year = +e.target.value; viewChange(); e.target.blur(); };
    $('#profileSel').onchange = e => { data.activeProfile = e.target.value; viewChange(); };
    $('#btnPdf').onclick = openPdfDialog;
    $('#btnToday').onclick = goToday;
    $('#btnHelp').onclick = () => { ui.tab = 'hilfe'; saveUI(); render(); window.scrollTo(0, 0); };
    // Beim Start immer den Kalender mit dem heutigen Tag zeigen (Jahres- oder Monatsansicht bleibt wie zuletzt gewählt)
    const t = new Date();
    ui.tab = 'kalender'; ui.month = t.getMonth() + 1; saveUI();
    if (data.year !== t.getFullYear()) { data.year = t.getFullYear(); save(); }
    jumpToday = 'start';
    rebuild(); render(); autoFerien();
    if (firstStart && !ui.welcomed) setTimeout(welcomeDialog, 200);
    else if (!/[?&]aktion=pdf\b/.test(location.search)) {
      if (gsyncDue() && isPro()) Promise.race([syncGoogle(true), new Promise(r => setTimeout(r, 8000))]).then(() => setTimeout(startReminder, 100));
      else setTimeout(startReminder, 400);
    }
    // Schnellzugriff "PDF erstellen" aus dem Startmenü / App-Symbol
    if (/[?&]aktion=pdf\b/.test(location.search)) setTimeout(openPdfDialog, 300);
  }
  // fehlende Ferien (auch Weihnachtsferien des Vorjahres) einmal pro Sitzung still nachladen
  const tried = {};
  function autoFerien() {
    const p = prof(), bl = p.bundesland, fa = (ferienAll()[bl] || {});
    const need = [data.year - 1, data.year].some(y => !fa[y] || !fa[y].Weihnachtsferien);
    const key = bl + data.year;
    if (need && !tried[key] && navigator.onLine !== false && p.show.ferien !== false) { tried[key] = 1; loadFerien(bl, data.year - 1, data.year + 1, false); }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
