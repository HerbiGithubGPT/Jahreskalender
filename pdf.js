// ============================================================================
// pdf.js – Vektor-PDF des Jahreskalenders (wie Blatt "Jahreskalender" der Excel-Mappe)
// Alles wird als Vektor gezeichnet (Text mit eingebetteter Schrift, Flächen, Linien, Kreise).
// Dadurch ist das PDF auf jeder Papiergröße von A4 bis A0 gestochen scharf.
// Layout wird auf A4-Basis berechnet und für A3…A0 einfach hochskaliert (Faktor √2 je Stufe).
// ============================================================================
(function () {
  'use strict';
  const C = window.Calc;
  const SIZES = { a4: 1, a3: Math.SQRT2, a2: 2, a1: 2 * Math.SQRT2, a0: 4 };
  const FERIEN_SHORT = { Winterferien: 'Winter', Osterferien: 'Ostern', Pfingstferien: 'Pfingsten', Sommerferien: 'Sommer', Herbstferien: 'Herbst', Weihnachtsferien: 'Weihnachten' };

  function hexToRgb(h) { h = (h || '#ffffff').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }

  // PDF-Text als UTF-16BE (damit Umlaute und Sonderzeichen in Kommentaren stimmen)
  function pdfString(str) {
    let h = '<FEFF';
    for (const ch of str) {
      const c = ch.codePointAt(0);
      if (c > 0xFFFF) { const v = c - 0x10000; h += (0xD800 + (v >> 10)).toString(16).padStart(4, '0') + (0xDC00 + (v & 0x3FF)).toString(16).padStart(4, '0'); }
      else h += c.toString(16).padStart(4, '0');
    }
    return h.toUpperCase() + '>';
  }
  // Unsichtbare Formularfelder mit Tooltip (/TU) über den Urlaubsbalken:
  // Maus darüber -> der Text erscheint wie ein Excel-Kommentar. Wird nicht gedruckt, verdeckt nichts.
  function installTips(doc, tips) {
    const f = n => (Math.round(n * 100) / 100).toString();
    const fields = [];
    let empty = null, nr = 0;
    doc.internal.events.subscribe('putPage', function (pd) {
      const list = tips[pd.pageNumber]; if (!list || !list.length) return;
      const H = doc.internal.pageSize.getHeight();
      if (!empty) { empty = doc.internal.newAdditionalObject(); empty.content = '<</Type /XObject /Subtype /Form /BBox [0 0 10 10] /Resources <<>> /Length 0>>\nstream\n\nendstream'; }
      const refs = list.map(t => {
        const o = doc.internal.newAdditionalObject();
        // Schaltfläche OHNE Schreibschutz – so zeigt der Adobe Reader den Tooltip an (getestet: Variante 1)
        o.content = '<</Type /Annot /Subtype /Widget /FT /Btn /Ff 65536 /T (Kommentar' + (++nr) + ') /TU ' + pdfString(t.text) +
          ' /Rect [' + [t.x, H - t.y - t.h, t.x + t.w, H - t.y].map(f).join(' ') + '] /F 4 /P ' + pd.objId + ' 0 R' +
          ' /MK <<>> /DA (/Helv 0 Tf 0 g) /AP <</N ' + empty.objId + ' 0 R>>>>';
        fields.push(o.objId + ' 0 R');
        return o.objId + ' 0 R';
      });
      doc.internal.write('/Annots [' + refs.join(' ') + ']');
    });
    doc.internal.events.subscribe('putCatalog', function () {
      if (fields.length) doc.internal.write('/AcroForm <</Fields [' + fields.join(' ') + '] /NeedAppearances false /DA (/Helv 0 Tf 0 g)' +
        ' /DR <</Font <</Helv <</Type /Font /Subtype /Type1 /BaseFont /Helvetica>>>>>>>>');
    });
  }

  // Texte eines Tages in der Reihenfolge oben / Mitte / unten (wie im Excel-Kalender)
  function dayLines(d) {
    const t = it => (it.type === 'feiertag' && it.free ? '*' : '') + it.text;
    return [].concat(d.top.map(t), d.mid.map(t), d.bot.map(t));
  }

  /**
   * opts: { size:'a4'..'a0', layout:'year' (1 Seite quer) | 'half' (2 Seiten hoch, je 6 Monate) }
   */
  function createPDF(Y, prof, opts) {
    const k = SIZES[opts.size] || 1;
    const half = opts.layout === 'half';
    const orientation = half ? 'portrait' : 'landscape';
    const doc = new window.jspdf.jsPDF({ orientation, unit: 'pt', format: opts.size, compress: true });
    doc.addFileToVFS('N-R.ttf', window.PDF_FONTS.Regular); doc.addFont('N-R.ttf', 'Narrow', 'normal');
    doc.addFileToVFS('N-B.ttf', window.PDF_FONTS.Bold); doc.addFont('N-B.ttf', 'Narrow', 'bold');
    const title = (prof.title || 'Jahreskalender') + ' ' + Y.year;
    doc.setProperties({ title, subject: 'Jahreskalender ' + Y.year, creator: 'Jahreskalender Web' });

    const colors = Object.assign({ sat: '#d6e4f5', sun: '#8eb4e3', holiday: '#e6b8b7', ferien: '#92d899', line: '#9a9a9a' }, prof.colors || {});
    // Grundmaße in A4-Punkten (werden mit k skaliert)
    const W = half ? 595.28 : 841.89, H = half ? 841.89 : 595.28;
    const M = 8, TITLE_H = 14, HEAD_H = 12, FOOT_H = 40;   // Rand 8 pt ≈ 2,8 mm

    // kleine Helfer, die alles mit k multiplizieren
    const fill = c => doc.setFillColor(...hexToRgb(c));
    const stroke = c => doc.setDrawColor(...hexToRgb(c));
    const rect = (x, y, w, h, mode) => doc.rect(x * k, y * k, w * k, h * k, mode);
    const line = (x1, y1, x2, y2) => doc.line(x1 * k, y1 * k, x2 * k, y2 * k);
    const font = (style, size) => { doc.setFont('Narrow', style); doc.setFontSize(size * k); };
    const tw = s => doc.getTextWidth(s) / k;
    const text = (s, x, y, o) => doc.text(s, x * k, y * k, Object.assign({ baseline: 'middle' }, o || {}));
    const lw = w => doc.setLineWidth(w * k);

    function fitText(s, maxW, size, minSize, style) {
      font(style || 'normal', size);
      let w = tw(s);
      if (w <= maxW) return { s, size };
      // etwas Reserve (0,97), sonst scheitert der Vergleich an Rundungsfehlern und der Text wird unnötig mit „…“ gekürzt
      const ns = Math.max(minSize, size * maxW / w * 0.97);
      font(style || 'normal', ns);
      if (tw(s) <= maxW + 0.01) return { s, size: ns };
      while (s.length > 1 && tw(s + '…') > maxW) s = s.slice(0, -1);
      return { s: s + '…', size: ns };
    }

    const pages = half ? [[0, 6], [6, 12]] : [[0, 12]];
    const tips = {};     // Seitennummer -> Kommentare (Tooltips wie Excel-Kommentare)
    if (opts.comments !== false) installTips(doc, tips);
    pages.forEach(([m0, m1], pi) => {
      if (pi > 0) doc.addPage(opts.size, orientation);
      const nCols = m1 - m0;
      const colW = (W - 2 * M) / nCols;
      const gridTop = M + TITLE_H + HEAD_H;
      const rowH = (H - gridTop - M - FOOT_H) / 31;
      const fsDate = Math.min(rowH * 0.33, 7);
      const fsText = Math.min(rowH * 0.33, half ? 7.2 : 6);
      // Datumsfeld nur so breit wie nötig (breitestes „30 Mi“ + Rand), damit mehr Platz für die Einträge bleibt
      font('bold', fsDate);
      const dateNeed = Math.max(...C.WD.map(w => tw('30 ' + w))) + 2.2;
      const dateW = Math.min(colW * 0.26, dateNeed);
      const SUN_SCALE = 0.82;   // Sonnenzeiten schmaler laufend (horizontal gestaucht)
      const activeP = Y.stats.map((st, i) => st.entries.some(e => e.inYear) ? i : -1).filter(i => i >= 0);
      const ferW = Math.max(3.5, colW * 0.07);   // Breite Ferienstreifen (inkl. 0,3 pt Abstand zur Monatslinie)

      // Titel
      font('bold', 9.5); doc.setTextColor(0, 0, 0);
      text(title + (half ? (pi === 0 ? '  (Januar – Juni)' : '  (Juli – Dezember)') : ''), M, M + TITLE_H / 2);

      for (let c = 0; c < nCols; c++) {
        const m = m0 + c + 1, x0 = M + c * colW;
        // Monatskopf
        font('bold', 9); doc.setTextColor(0, 0, 0);
        text(C.MONTHS[m - 1], x0 + colW / 2, M + TITLE_H + HEAD_H / 2, { align: 'center' });
        const dim = C.daysInMonth(Y.year, m);
        for (let dd = 1; dd <= 31; dd++) {
          const y0 = gridTop + (dd - 1) * rowH;
          if (dd > dim) { fill('#f2f2f2'); rect(x0, y0, colW, rowH, 'F'); continue; }
          const s = C.iso(Y.year, m, dd), d = Y.days[s], wd = C.dow(s);
          // Farbe des Datumsfelds
          let bg = null;
          if (d.holidayFree) bg = colors.holiday;
          else if (wd === 6) bg = colors.sun;
          else if (wd === 5 || !prof.weekdays[wd]) bg = colors.sat;
          if (bg) { fill(bg); rect(x0, y0, dateW, rowH, 'F'); }
          // Ferienstreifen rechts
          // (Ferienstreifen wird nach den Texten halbtransparent gezeichnet, siehe unten)
          // Abwesenheiten als schmale Balken links vom Ferienstreifen
          // Abwesenheiten: durchgehende Balken (oben/unten bis an die Nachbartage), feste Spur je Person
          const absW = Math.max(2.2, colW * 0.04), absGap = 0.6;
          let slots = 0;
          // (gezeichnet werden die Balken erst nach allen Tagen des Monats, siehe unten)
          if (C.absBar(d, prof.show)) d.abs.forEach(a => { slots = Math.max(slots, activeP.indexOf(a.pi) + 1); });
          const absSpace = slots ? slots * (absW + absGap) + 0.6 : 0;
          // Datum "01 Fr"
          doc.setTextColor(0, 0, 0);
          font('bold', fsDate);
          text(String(dd).padStart(2, '0') + ' ' + C.WD[wd], x0 + 1.2, y0 + (d.kw ? rowH * 0.34 : d.sun ? rowH * 0.3 : rowH * 0.5));
          if (d.kw) { font('normal', fsText * 0.85); text(d.kw + '.KW', x0 + 1.2, y0 + rowH * 0.78); }
          else if (d.sun) {
            // Sonnenauf- und -untergang untereinander unter dem Datum (die KW hat Vorrang), schmal gestaucht
            let fs = Math.min(fsText * 0.8, rowH * 0.26);
            const rows = ['↑' + d.sun.rise.replace(/^0/, ''), '↓' + d.sun.set.replace(/^0/, '')];
            font('normal', fs);
            const wMax = Math.max(...rows.map(tw)) * SUN_SCALE;
            if (wMax > dateW - 1.8) { fs *= (dateW - 1.8) / wMax; font('normal', fs); }
            doc.setTextColor(105, 105, 105);
            text(rows[0], x0 + 1.2, y0 + rowH * 0.6, { horizontalScale: SUN_SCALE });
            text(rows[1], x0 + 1.2, y0 + rowH * 0.84, { horizontalScale: SUN_SCALE });
            doc.setTextColor(0, 0, 0);
          }
          // Mondphase: wird ganz rechts am Zellenrand gezeichnet (nach den Streifen, siehe unten)
          const moonR = Math.min(rowH * 0.11, 1.9);
          // Texte
          // Text läuft bis zum Zellenrand (unter Ferienstreifen und Urlaubsbalken hindurch); nur das Mondsymbol bekommt Platz
          const moonRight = d.moon ? 2 * moonR + 1.6 : 0;
          const tx = x0 + dateW + 1.3, maxW = colW - dateW - 1.8 - moonRight;
          let lines = dayLines(d);
          if (lines.length > 3) lines = [lines[0], lines[1], lines.slice(2).join(', ')];   // zu viele Einträge: zusammenfassen
          if (lines.length) {
            const lh = Math.min(rowH / Math.max(lines.length, 1), fsText * 1.18);
            const startY = y0 + rowH / 2 - (lines.length - 1) * lh / 2;
            // Streifen (Ferien, Urlaub) an diesem Tag: Text möglichst davor enden lassen. Nur wenn er dafür
            // deutlich kleiner werden müsste, läuft er wie bisher bis zum Rand unter den halbtransparenten Streifen.
            const cover = (slots ? ferW + absSpace : (C.ferBar(d, prof.show) ? ferW + 0.4 : 0));
            const shortW = colW - dateW - 1.8 - Math.max(moonRight, cover);
            lines.forEach((ln, i) => {
              let f = cover > moonRight ? fitText(ln, shortW, fsText, fsText * 0.55, 'normal') : null;
              if (!f || f.size < fsText * 0.85 || f.s !== ln) f = fitText(ln, maxW, fsText, fsText * 0.55, 'normal');
              doc.setTextColor(20, 20, 20);
              text(f.s, tx, startY + i * lh);
            });
          }
          // Zeilenlinie
          lw(0.12); stroke(colors.line); line(x0, y0 + rowH, x0 + colW, y0 + rowH);   // dünne Zeilenlinie
        }
        // Abwesenheitsbalken: je Person und zusammenhängendem Zeitraum EIN halbtransparenter Balken,
        // damit Texte und Mondsymbole darunter sichtbar bleiben (über den Zeilenlinien gezeichnet)
        {
          const absW = Math.max(2.2, colW * 0.04), absGap = 0.6;
          doc.saveGraphicsState();
          doc.setGState(new doc.GState({ opacity: 0.55 }));
          // Ferienstreifen (halbtransparent, über dem Text)
          if (prof.show.ferien !== false) {
            let fStart = 0;
            for (let dd = 1; dd <= dim + 1; dd++) {
              const isF = dd <= dim && C.ferBar(Y.days[C.iso(Y.year, m, dd)], prof.show);
              if (isF && !fStart) fStart = dd;
              if (!isF && fStart) { fill(colors.ferien); rect(x0 + colW - ferW, gridTop + (fStart - 1) * rowH, ferW - 0.3, (dd - fStart) * rowH, 'F'); fStart = 0; }
            }
          }
          activeP.forEach((si, slot) => {
            let start = 0, color = null;
            for (let dd = 1; dd <= dim + 1; dd++) {
              const dy = dd <= dim ? Y.days[C.iso(Y.year, m, dd)] : null;
              const a = dy && C.absBar(dy, prof.show) ? dy.abs.find(x => x.pi === si) : null;
              if (a && !start) { start = dd; color = a.color; }
              if (!a && start) {
                fill(color || '#888888');
                rect(x0 + colW - ferW - (slot + 1) * (absW + absGap), gridTop + (start - 1) * rowH, absW, (dd - start) * rowH, 'F');
                start = 0;
              }
            }
          });
          doc.restoreGraphicsState();
        }
        // Mondphasen ganz rechts am Zellenrand, über den Streifen
        if (prof.show.mond !== false) {
          const r = Math.min(rowH * 0.11, 1.9);
          lw(0.35); stroke('#000000'); fill('#000000');
          for (let dd = 1; dd <= dim; dd++) {
            const mo = Y.days[C.iso(Y.year, m, dd)].moon; if (!mo) continue;
            const cx = x0 + colW - r - 0.9, cy = gridTop + (dd - 1) * rowH + rowH / 2;
            if (mo.full) { fill('#ffffff'); doc.circle(cx * k, cy * k, r * k, 'FD'); fill('#000000'); }
            else doc.circle(cx * k, cy * k, r * k, 'F');
          }
        }
        // Linie Datumsfeld
        lw(0.12); stroke('#c8c8c8'); line(x0 + dateW, gridTop, x0 + dateW, gridTop + 31 * rowH);
      }
      // Rahmen und Monatsgrenzen
      stroke('#000000'); lw(0.35);   // Rahmen und Monatsgrenzen dünn wie in der Excel-Vorlage
      rect(M, M + TITLE_H, W - 2 * M, HEAD_H + 31 * rowH, 'S');
      line(M, gridTop, W - M, gridTop);
      for (let c = 1; c < nCols; c++) line(M + c * colW, M + TITLE_H, M + c * colW, gridTop + 31 * rowH);

      // Kommentare (Tooltips) über den Urlaubsbalken, je Monat ein Abschnitt
      if (opts.comments !== false && prof.show.abwesenheit !== false) {
        const absW = Math.max(2.2, colW * 0.04), absGap = 0.6;
        Y.stats.forEach((st, si) => {
          const slot = activeP.indexOf(si); if (slot < 0) return;
          st.entries.forEach(e => {
            if (!e.inYear) return;
            const to = e.to || e.from;
            const text = C.absenceTip(st.person.name, e, prof);
            for (let m = m0 + 1; m <= m1; m++) {
              const ms = C.iso(Y.year, m, 1), me = C.iso(Y.year, m, C.daysInMonth(Y.year, m));
              if (e.from > me || to < ms) continue;
              const a = e.from < ms ? ms : e.from, z = to > me ? me : to;
              const x = M + (m - 1 - m0) * colW + colW - ferW - (slot + 1) * (absW + absGap) - 1.2;
              const y = gridTop + (+a.slice(8, 10) - 1) * rowH;
              const h = (+z.slice(8, 10) - +a.slice(8, 10) + 1) * rowH;
              (tips[pi + 1] = tips[pi + 1] || []).push({ x: x * k, y: y * k, w: (absW + 2.4) * k, h: h * k, text });
            }
          });
        });
      }

      // Tooltips über dem Ferienstreifen (je Monat ein Abschnitt)
      if (opts.comments !== false && prof.show.ferien !== false) {
        const bl = C.BUNDESLAENDER[prof.bundesland] || prof.bundesland || '';
        Y.ferien.forEach(r => {
          const nDays = C.diffDays(r.from, r.to) + 1;
          const text = r.type + ' ' + bl + '\n' + C.fmt.deShort(r.from) + r.from.slice(0, 4) + ' - ' + C.fmt.deShort(r.to) + r.to.slice(0, 4) +
            '\n' + nDays + (nDays === 1 ? ' Tag' : ' Tage');
          for (let m = m0 + 1; m <= m1; m++) {
            const ms = C.iso(Y.year, m, 1), me = C.iso(Y.year, m, C.daysInMonth(Y.year, m));
            if (r.from > me || r.to < ms) continue;
            const a = r.from < ms ? ms : r.from, z = r.to > me ? me : r.to;
            const x = M + (m - m0) * colW - ferW - 0.8;
            const y = gridTop + (+a.slice(8, 10) - 1) * rowH;
            const h = (+z.slice(8, 10) - +a.slice(8, 10) + 1) * rowH;
            (tips[pi + 1] = tips[pi + 1] || []).push({ x: x * k, y: y * k, w: (ferW + 0.8) * k, h: h * k, text });
          }
        });
      }

      // ---------------- Fußbereich ----------------
      const fy = gridTop + 31 * rowH + 6;
      doc.setTextColor(0, 0, 0);
      if (prof.show.ferien !== false) {
        const blName = C.BUNDESLAENDER[prof.bundesland] || prof.bundesland || '';
        font('bold', 7.5); text('Schulferien ' + blName + ' ' + Y.year, M, fy + 3);
        const tW = Math.min(W * 0.5, 380), cW = tW / 6, ty = fy + 8;
        lw(0.4); stroke('#000000');
        C.FERIEN_TYPES.forEach((t, i) => {
          const r = Y.ferien.filter(f => f.type === t && f.year === Y.year);
          const val = r.length ? r.map(f => C.fmt.deShort(f.from) + '-' + C.fmt.deShort(f.to)).join(', ') : '-';
          fill('#ffffff'); rect(M + i * cW, ty, cW, 9, 'FD');
          fill(colors.ferien); rect(M + i * cW, ty + 9, cW, 9, 'FD');
          font('bold', 6.2); text(FERIEN_SHORT[t], M + i * cW + cW / 2, ty + 4.5, { align: 'center' });
          const f = fitText(val, cW - 2, 6.2, 4, 'normal'); text(f.s, M + i * cW + cW / 2, ty + 13.5, { align: 'center' });
        });
      }
      // Legende (Mitte) und Personen
      let lx = M + Math.min(W * 0.5, 380) + 14, ly = fy + 3;
      const legend = (prof.legend || []).filter(Boolean);
      font('normal', 6.5);
      legend.forEach((l, i) => { const f = fitText(l, W - 2 * M - (lx - M) - 120, 6.5, 4.5); text(f.s, lx, ly + i * 8); });
      if (prof.show.abwesenheit !== false && Y.stats.some(st => st.entries.some(e => e.inYear))) {
        let px = lx; const py = ly + legend.length * 8 + 2;
        Y.stats.forEach(st => {
          if (!st.entries.some(e => e.inYear)) return;
          fill(st.person.color || '#888888'); rect(px, py - 2.5, 5, 5, 'F');
          const lbl = st.person.name + ' ' + st.urlaub + (st.person.days ? '/' + st.person.days : '');   // genommene / Urlaubstage im Jahr
          font('normal', 6.2); text(lbl, px + 7, py); px += 7 + tw(lbl) + 8;
        });
      }
      // rechts: erstellt am, Arbeitstage, Mond
      const rx = W - M;
      font('normal', 6);
      const today = new Date();
      text('erstellt am: ' + String(today.getDate()).padStart(2, '0') + '.' + String(today.getMonth() + 1).padStart(2, '0') + '.' + today.getFullYear(), rx - 95, fy + 1, { align: 'right' });
      text('Arbeitstage: ' + Y.workdays + ' / Arbeitsfreie Tage: ' + Y.freedays, rx, fy + 1, { align: 'right' });
      if (prof.show.mond !== false) {
        lw(0.35); stroke('#000000'); fill('#000000');
        doc.circle((rx - 34) * k, (fy + 14) * k, 1.7 * k, 'F'); text('Neumond', rx - 30, fy + 14);
        doc.circle((rx - 34) * k, (fy + 22) * k, 1.7 * k, 'S'); text('Vollmond', rx - 30, fy + 22);
      }
      font('normal', 5.5); doc.setTextColor(90, 90, 90);
      text('* = arbeitsfreier Feiertag', rx - 95, fy + 9, { align: 'right' });
      if (prof.show.sonne !== false) text('↑ Sonnenaufgang  ↓ Sonnenuntergang (' + C.sunPlace(prof).name + ')', rx - 95, fy + 17, { align: 'right' });
      // kostenlose Variante: kleine Fußzeile unten rechts
      if (opts.free) { font('normal', 5); text('Erstellt mit Jahreskalender – kostenlose Variante · herbigithubgpt.github.io/Jahreskalender', rx, H - M - 1.5, { align: 'right' }); }
    });
    return doc;
  }

  window.KalenderPDF = { createPDF, SIZES };
})();
