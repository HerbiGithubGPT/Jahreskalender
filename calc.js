// ============================================================================
// calc.js – Rechenteil des Jahreskalenders (ohne Oberfläche)
// Feiertage, Jahreszeiten, Mondphasen, Kalenderwochen, Arbeitstage, Abwesenheiten.
// Portiert aus den Excel-Makros (Modul1/Modul2 der Jahreskalender-V6.xlsb).
// Alle Datumswerte sind Texte im Format JJJJ-MM-TT.
// ============================================================================
(function (root) {
  'use strict';
  const DAY = 86400000;
  const pad = n => String(n).padStart(2, '0');
  const iso = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
  const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  const toISO = t => { const d = new Date(t); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
  const addDays = (s, n) => toISO(parseISO(s) + n * DAY);
  const dow = s => (new Date(parseISO(s)).getUTCDay() + 6) % 7;          // 0 = Montag … 6 = Sonntag
  const diffDays = (a, b) => Math.round((parseISO(b) - parseISO(a)) / DAY);
  const yearOf = s => +s.slice(0, 4);
  const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();   // m = 1..12
  const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

  const WD = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const FERIEN_TYPES = ['Winterferien', 'Osterferien', 'Pfingstferien', 'Sommerferien', 'Herbstferien', 'Weihnachtsferien'];
  const BUNDESLAENDER = {
    BW: 'Baden-Württemberg', BY: 'Bayern', BE: 'Berlin', BB: 'Brandenburg', HB: 'Bremen', HH: 'Hamburg', HE: 'Hessen',
    MV: 'Mecklenburg-Vorpommern', NI: 'Niedersachsen', NW: 'Nordrhein-Westfalen', RP: 'Rheinland-Pfalz', SL: 'Saarland',
    SN: 'Sachsen', ST: 'Sachsen-Anhalt', SH: 'Schleswig-Holstein', TH: 'Thüringen'
  };

  // Die 20 Feiertage, die je Profil "freier Tag" oder "Arbeitstag" sein können (wie im Blatt Profile).
  const HOLIDAY_KEYS = ['Neujahr', 'Heilige Drei Könige', 'Rosenmontag', 'Internationaler Frauentag', 'Karfreitag', 'Ostersonntag', 'Ostermontag',
    'Tag der Arbeit, 1. Mai', 'Christi Himmelfahrt', 'Pfingstsonntag', 'Pfingstmontag', 'Fronleichnam', 'Mariä Himmelfahrt',
    'Weltkindertag', 'Tag der Deutschen Einheit', 'Reformationstag', 'Allerheiligen', 'Buß- und Bettag', 'Heiligabend',
    '1. Weihnachtstag', '2. Weihnachtstag', 'Silvester'];
  // Gesetzliche Feiertage je Bundesland (zusätzlich zu den 9 bundesweiten sowie Oster-/Pfingstsonntag).
  // Heiligabend, Silvester und Rosenmontag sind nirgends gesetzlich und werden beim Übernehmen nicht verändert.
  const HOLIDAYS_BY_STATE = {
    BW: ['Heilige Drei Könige', 'Fronleichnam', 'Allerheiligen'],
    BY: ['Heilige Drei Könige', 'Fronleichnam', 'Mariä Himmelfahrt', 'Allerheiligen'],
    BE: ['Internationaler Frauentag'],
    BB: ['Reformationstag'],
    HB: ['Reformationstag'],
    HH: ['Reformationstag'],
    HE: ['Fronleichnam'],
    MV: ['Internationaler Frauentag', 'Reformationstag'],
    NI: ['Reformationstag'],
    NW: ['Fronleichnam', 'Allerheiligen'],
    RP: ['Fronleichnam', 'Allerheiligen'],
    SL: ['Fronleichnam', 'Mariä Himmelfahrt', 'Allerheiligen'],
    SN: ['Reformationstag', 'Buß- und Bettag'],
    ST: ['Heilige Drei Könige', 'Reformationstag'],
    SH: ['Reformationstag'],
    TH: ['Weltkindertag', 'Reformationstag']
  };
  const HOLIDAYS_NOT_LEGAL = ['Heiligabend', 'Silvester', 'Rosenmontag'];
  // Liefert die Feiertags-Einstellung für ein Bundesland; nicht gesetzliche Tage bleiben wie bisher
  function holidaysForState(bl, current) {
    const out = Object.assign({}, current);
    HOLIDAY_KEYS.forEach(k => {
      if (HOLIDAYS_NOT_LEGAL.includes(k)) return;
      out[k] = HOLIDAY_DEFAULT_FREE.includes(k) || (HOLIDAYS_BY_STATE[bl] || []).includes(k);
    });
    return out;
  }

  const HOLIDAY_DEFAULT_FREE = ['Neujahr', 'Karfreitag', 'Ostersonntag', 'Ostermontag', 'Tag der Arbeit, 1. Mai', 'Christi Himmelfahrt',
    'Pfingstsonntag', 'Pfingstmontag', 'Tag der Deutschen Einheit', '1. Weihnachtstag', '2. Weihnachtstag'];

  // Ostersonntag (Gaußsche Osterformel, gregorianisch)
  function easter(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(y, month, day);
  }
  const lastSunday = (y, m) => { const s = iso(y, m, daysInMonth(y, m)); return addDays(s, -((dow(s) + 1) % 7)); };

  // ---- Astronomie: Julianisches Datum -> lokales Datum/Uhrzeit (Europe/Berlin) ----
  const fmtBerlin = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  function jdToLocal(jd) {
    const ms = (jd - 2440587.5) * DAY;
    const p = {}; fmtBerlin.formatToParts(new Date(ms)).forEach(x => p[x.type] = x.value);
    return { date: iso(+p.year, +p.month, +p.day), time: (p.hour === '24' ? '00' : p.hour) + ':' + p.minute };
  }
  const rad = x => x * Math.PI / 180;

  // ---------------------------------------------------------------- Sonnenauf- und -untergang
  // Orte für die Sonnenzeiten: Landeshauptstädte (Standard je Bundesland) und weitere große Städte
  const SONNE_HAUPTSTADT = { BW: 'Stuttgart', BY: 'München', BE: 'Berlin', BB: 'Potsdam', HB: 'Bremen', HH: 'Hamburg', HE: 'Wiesbaden',
    MV: 'Schwerin', NI: 'Hannover', NW: 'Düsseldorf', RP: 'Mainz', SL: 'Saarbrücken', SN: 'Dresden', ST: 'Magdeburg', SH: 'Kiel', TH: 'Erfurt' };
  const SONNE_ORTE = {
    'Aachen': [50.776, 6.084], 'Augsburg': [48.371, 10.898], 'Berlin': [52.520, 13.405], 'Bielefeld': [52.021, 8.535],
    'Bochum': [51.482, 7.216], 'Bonn': [50.737, 7.098], 'Braunschweig': [52.269, 10.521], 'Bremen': [53.079, 8.802],
    'Chemnitz': [50.828, 12.921], 'Cottbus': [51.756, 14.333], 'Darmstadt': [49.873, 8.651], 'Dortmund': [51.514, 7.466],
    'Dresden': [51.050, 13.738], 'Duisburg': [51.435, 6.763], 'Düsseldorf': [51.227, 6.773], 'Erfurt': [50.978, 11.029],
    'Essen': [51.456, 7.012], 'Flensburg': [54.794, 9.437], 'Frankfurt am Main': [50.110, 8.682], 'Freiburg im Breisgau': [47.999, 7.842],
    'Gelsenkirchen': [51.518, 7.086], 'Göttingen': [51.541, 9.916], 'Hagen': [51.367, 7.463], 'Halle (Saale)': [51.483, 11.970],
    'Hamburg': [53.551, 9.994], 'Hamm': [51.681, 7.820], 'Hannover': [52.376, 9.738], 'Heidelberg': [49.399, 8.673],
    'Jena': [50.927, 11.589], 'Karlsruhe': [49.007, 8.404], 'Kassel': [51.312, 9.480], 'Kiel': [54.323, 10.123],
    'Koblenz': [50.356, 7.594], 'Köln': [50.938, 6.960], 'Konstanz': [47.660, 9.176], 'Leipzig': [51.340, 12.375],
    'Lübeck': [53.866, 10.687], 'Magdeburg': [52.121, 11.628], 'Mainz': [49.993, 8.247], 'Mannheim': [49.488, 8.466],
    'München': [48.137, 11.576], 'Münster': [51.961, 7.626], 'Nürnberg': [49.452, 11.077], 'Oldenburg': [53.144, 8.214],
    'Osnabrück': [52.279, 8.047], 'Paderborn': [51.719, 8.754], 'Passau': [48.567, 13.432], 'Potsdam': [52.391, 13.064],
    'Regensburg': [49.013, 12.102], 'Rostock': [54.092, 12.099], 'Saarbrücken': [49.240, 6.997], 'Schwerin': [53.636, 11.401],
    'Siegen': [50.875, 8.024], 'Stralsund': [54.309, 13.082], 'Stuttgart': [48.776, 9.183], 'Trier': [49.750, 6.637],
    'Ulm': [48.401, 9.988], 'Wiesbaden': [50.078, 8.240], 'Wuppertal': [51.256, 7.151], 'Würzburg': [49.791, 9.953]
  };
  // Ort eines Profils: eigener Ort (Name + Koordinaten) oder die Landeshauptstadt des Bundeslands
  function sunPlace(prof) {
    const o = prof && prof.sonnenOrt;
    if (o && isFinite(+o.lat) && isFinite(+o.lon) && Math.abs(+o.lat) <= 66 && Math.abs(+o.lon) <= 180) return { name: o.name || 'Eigener Ort', lat: +o.lat, lon: +o.lon };
    const n = SONNE_HAUPTSTADT[(prof && prof.bundesland) || 'NW'] || 'Düsseldorf';
    return { name: n, lat: SONNE_ORTE[n][0], lon: SONNE_ORTE[n][1], standard: true };
  }
  // Sonnenaufgang und -untergang (Oberrand der Sonne mit Refraktion, Höhe −0,833°) nach den Formeln der NOAA,
  // je zweimal verfeinert. Ergebnis in deutscher Ortszeit (MEZ/MESZ), Genauigkeit etwa eine Minute.
  const deg = x => x * 180 / Math.PI;
  function sunEventUTC(y, m, d, lat, lon, rise) {
    let min = 720 - 4 * lon + (rise ? -360 : 360);   // Startwert: 6 bzw. 18 Uhr Ortszeit (in UTC-Minuten)
    for (let k = 0; k < 3; k++) {
      const jd = Date.UTC(y, m - 1, d, 0, 0) / DAY + 2440587.5 + min / 1440, t = (jd - 2451545) / 36525;
      const L0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360, M = 357.52911 + t * (35999.05029 - 0.0001537 * t);
      const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
      const Cc = Math.sin(rad(M)) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * t) + Math.sin(rad(3 * M)) * 0.000289;
      const om = 125.04 - 1934.136 * t, lam = L0 + Cc - 0.00569 - 0.00478 * Math.sin(rad(om));
      const eps = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(rad(om));
      const dec = Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lam)));
      const yy = Math.tan(rad(eps) / 2) ** 2;
      const eqt = 4 * deg(yy * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * yy * Math.sin(rad(M)) * Math.cos(2 * rad(L0))
        - 0.5 * yy * yy * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
      const c = (Math.cos(rad(90.833)) - Math.sin(rad(lat)) * Math.sin(dec)) / (Math.cos(rad(lat)) * Math.cos(dec));
      if (c > 1 || c < -1) return null;   // Polarnacht bzw. Mitternachtssonne (in Deutschland nicht möglich)
      const ha = deg(Math.acos(c));
      min = 720 - 4 * lon - eqt + (rise ? -4 * ha : 4 * ha);
    }
    return Date.UTC(y, m - 1, d, 0, 0) + min * 60000;
  }
  function sunTimes(date, place) {
    const y = +date.slice(0, 4), m = +date.slice(5, 7), d = +date.slice(8, 10);
    const r = sunEventUTC(y, m, d, place.lat, place.lon, true), s = sunEventUTC(y, m, d, place.lat, place.lon, false);
    if (r == null || s == null) return null;
    const hm = ms => jdToLocal((ms + 30000) / DAY + 2440587.5).time;   // auf volle Minute runden
    return { rise: hm(r), set: hm(s), len: Math.round((s - r) / 60000), lenS: Math.round((s - r) / 1000) };
  }
  const dayLen = min => Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') + ' min';

  // Jahreszeiten (Tagundnachtgleichen, Sonnenwenden) nach Meeus, Kap. 27
  const SEASON_TERMS = [[485, 324.96, 1934.136], [203, 337.23, 32964.467], [199, 342.08, 20.186], [182, 27.85, 445267.112],
    [156, 73.14, 45036.886], [136, 171.52, 22518.443], [77, 222.54, 65928.934], [74, 296.72, 3034.906], [70, 243.58, 9037.513],
    [58, 119.81, 33718.147], [52, 297.17, 150.678], [50, 21.02, 2281.226], [45, 247.54, 29929.562], [44, 325.15, 31555.956],
    [29, 60.93, 4443.417], [18, 155.12, 67555.328], [17, 288.79, 4562.452], [16, 198.04, 62894.029], [14, 199.76, 31436.921],
    [12, 95.39, 14577.848], [12, 287.11, 31931.756], [12, 320.81, 34777.259], [9, 227.73, 1222.114], [8, 15.45, 16859.074]];
  function seasonJD(year, which) {
    const Y = (year - 2000) / 1000;
    const base = [
      2451623.80984 + 365242.37404 * Y + 0.05169 * Y * Y - 0.00411 * Y ** 3 - 0.00057 * Y ** 4,
      2451716.56767 + 365241.62603 * Y + 0.00325 * Y * Y + 0.00888 * Y ** 3 - 0.00030 * Y ** 4,
      2451810.21715 + 365242.01767 * Y - 0.11575 * Y * Y + 0.00337 * Y ** 3 + 0.00078 * Y ** 4,
      2451900.05952 + 365242.74049 * Y - 0.06223 * Y * Y - 0.00823 * Y ** 3 + 0.00032 * Y ** 4][which];
    const T = (base - 2451545) / 36525, W = 35999.373 * T - 2.47;
    const L = 1 + 0.0334 * Math.cos(rad(W)) + 0.0007 * Math.cos(rad(2 * W));
    const S = SEASON_TERMS.reduce((s, [a, b, c]) => s + a * Math.cos(rad(b + c * T)), 0);
    return base + 0.00001 * S / L - 69 / 86400;   // TT -> UT (ca. 69 s)
  }

  // Mondphasen (Neumond k ganzzahlig, Vollmond k + 0,5) – wie MoonPhaseTime im Excel-Code
  function moonPhaseJD(k) {
    const t = k / 1236.85, sin = x => Math.sin(rad(x));
    let m = 359.2242 + 29.10535608 * k - 0.0000333 * t * t - 0.00000347 * t ** 3;
    let m1 = 306.0253 + 385.81691806 * k + 0.0107306 * t * t + 0.00001236 * t ** 3;
    let f = 21.2964 + 390.67050646 * k - 0.0016528 * t * t - 0.00000239 * t ** 3;
    m %= 360; m1 %= 360; f %= 360;
    let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * t * t - 0.000000155 * t ** 3 + 0.00033 * sin(166.56 + 132.87 * t - 0.009173 * t * t);
    jd += (0.1734 - 0.000393 * t) * sin(m) + 0.0021 * sin(2 * m) - 0.4068 * sin(m1) + 0.0161 * sin(2 * m1) - 0.0004 * sin(3 * m1)
      + 0.0104 * sin(2 * f) - 0.0051 * sin(m + m1) - 0.0074 * sin(m - m1) + 0.0004 * sin(2 * f + m) - 0.0004 * sin(2 * f - m)
      - 0.0006 * sin(2 * f + m1) + 0.0010 * sin(2 * f - m1) + 0.0005 * sin(m + 2 * m1);
    return jd;
  }
  function moonPhases(year) {
    const out = [];
    const k0 = Math.floor((year - 1900) * 12.3685) - 2;
    for (let k = k0; k < k0 + 16; k += 0.5) {
      const r = jdToLocal(moonPhaseJD(k));
      if (yearOf(r.date) === year) out.push({ date: r.date, time: r.time, full: k % 1 !== 0 });
    }
    return out;
  }

  // Kalenderwoche nach ISO 8601
  function isoWeek(s) {
    const t = parseISO(s), d = (new Date(t).getUTCDay() + 6) % 7;
    const thu = t + (3 - d) * DAY, y = new Date(thu).getUTCFullYear();
    return 1 + Math.floor((thu - Date.UTC(y, 0, 1)) / DAY / 7);
  }

  // Liste aller Fest-, Feier- und Gedenktage sowie Jahreszeiten eines Jahres.
  // kind: 'feiertag' (einstellbar frei/Arbeitstag), 'gedenktag', 'jahreszeit'
  function holidays(y, freeMap) {
    const E = easter(y), dec25 = iso(y, 12, 25);
    const adv4 = addDays(dec25, -(dow(dec25) + 1));
    const oct1 = iso(y, 10, 1);
    const mayFirstSun = addDays(iso(y, 5, 1), (6 - dow(iso(y, 5, 1)) + 7) % 7);
    const L = [];
    const F = (date, key, label) => L.push({ date, name: label || key, key, kind: 'feiertag' });
    const G = (date, name) => L.push({ date, name, kind: 'gedenktag' });
    const J = (date, name, time) => L.push({ date, name, kind: 'jahreszeit', time });
    F(iso(y, 1, 1), 'Neujahr'); F(iso(y, 1, 6), 'Heilige Drei Könige');
    G(addDays(E, -52), 'Weiberfastnacht'); F(addDays(E, -48), 'Rosenmontag'); G(addDays(E, -47), 'Fastnachtsdienstag');
    G(addDays(E, -46), 'Aschermittwoch'); G(iso(y, 2, 14), 'Valentinstag'); F(iso(y, 3, 8), 'Internationaler Frauentag', 'Frauentag');
    G(addDays(E, -7), 'Palmsonntag'); G(addDays(E, -3), 'Gründonnerstag'); F(addDays(E, -2), 'Karfreitag'); G(addDays(E, -1), 'Karsamstag');
    F(E, 'Ostersonntag'); F(addDays(E, 1), 'Ostermontag');
    G(iso(y, 4, 30), 'Walpurgisnacht'); F(iso(y, 5, 1), 'Tag der Arbeit, 1. Mai', 'Tag der Arbeit');
    G(iso(y, 5, 11), 'Eisheiligen'); G(addDays(mayFirstSun, 7), 'Muttertag');
    F(addDays(E, 39), 'Christi Himmelfahrt'); G(addDays(E, 39), 'Vatertag');
    F(addDays(E, 49), 'Pfingstsonntag'); F(addDays(E, 50), 'Pfingstmontag'); F(addDays(E, 60), 'Fronleichnam');
    J(iso(y, 6, 4), 'Schafskälte'); G(iso(y, 6, 27), 'Siebenschläfer');
    F(iso(y, 8, 15), 'Mariä Himmelfahrt'); F(iso(y, 9, 20), 'Weltkindertag'); F(iso(y, 10, 3), 'Tag der Deutschen Einheit', 'Tag d. Deutsch. Einh.');
    G(addDays(oct1, (6 - dow(oct1) + 7) % 7), 'Erntedankfest');
    F(iso(y, 10, 31), 'Reformationstag'); G(iso(y, 10, 31), 'Halloween');
    F(iso(y, 11, 1), 'Allerheiligen'); G(iso(y, 11, 2), 'Allerseelen'); G(iso(y, 11, 11), 'St. Martin'); G(iso(y, 11, 11), 'Karnevalsbeginn');
    G(addDays(adv4, -35), 'Volkstrauertag'); F(addDays(adv4, -32), 'Buß- und Bettag', 'Buß- u. Bettag'); G(addDays(adv4, -28), 'Totensonntag');
    G(addDays(adv4, -21), '1. Advent'); G(addDays(adv4, -14), '2. Advent'); G(addDays(adv4, -7), '3. Advent'); G(adv4, '4. Advent');
    G(iso(y, 12, 6), 'Nikolaus'); F(iso(y, 12, 24), 'Heiligabend');
    F(dec25, '1. Weihnachtstag', '1.Weihnachtstag'); F(iso(y, 12, 26), '2. Weihnachtstag', '2.Weihnachtstag'); F(iso(y, 12, 31), 'Silvester');
    J(lastSunday(y, 3), 'Beginn Sommerzeit'); J(lastSunday(y, 10), 'Ende Sommerzeit');
    ['Frühlingsanfang', 'Sommeranfang', 'Herbstanfang', 'Winteranfang'].forEach((n, i) => {
      const r = jdToLocal(seasonJD(y, i)); J(r.date, n, r.time);
    });
    L.forEach(h => { if (h.kind === 'feiertag') h.free = freeMap ? !!freeMap[h.key] : HOLIDAY_DEFAULT_FREE.includes(h.key); });
    return L.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  }

  // Termin in einem Jahr: liefert {from,to} (auf das Jahr verschoben bei "jährlich") oder null
  function terminInYear(t, y) {
    const len = Math.max(0, diffDays(t.from, t.to || t.from));
    const res = [];
    if (t.repeat === 'jährlich') {
      // alle Vorkommen prüfen, die das Jahr y berühren (ein Termin kann bis zu 366 Tage dauern,
      // also auch zwei Jahre vorher begonnen haben)
      const y0 = y + '-01-01', y1 = y + '-12-31';
      for (const yy of [y - 2, y - 1, y]) {
        let md = t.from.slice(5);
        if (md === '02-29' && !isLeap(yy)) md = '02-28';
        const from = yy + '-' + md, to = addDays(from, len);
        if (from < t.from) continue;   // jährliche Wiederholung erst ab dem eingetragenen Startdatum
        if (from <= y1 && to >= y0) res.push({ from, to });
      }
      // ältere Einträge, deren Wiederholungen sich überschneiden: zu einem Zeitraum zusammenfassen,
      // damit kein Tag doppelt erscheint
      for (let i = res.length - 1; i > 0; i--)
        if (res[i].from <= res[i - 1].to) { if (res[i].to > res[i - 1].to) res[i - 1].to = res[i].to; res.splice(i, 1); }
    } else if (yearOf(t.from) <= y && yearOf(t.to || t.from) >= y) res.push({ from: t.from, to: t.to || t.from });
    return res;
  }

  function birthdayInYear(b, y) {
    let md = b.date.slice(5);
    if (md === '02-29' && !isLeap(y)) md = '02-28';
    return { date: y + '-' + md, age: y - yearOf(b.date) };
  }

  // Ferienzeiträume, die das Jahr y berühren (inkl. Weihnachtsferien des Vorjahres)
  function ferienRanges(ferienBL, y) {
    const out = [];
    if (!ferienBL) return out;
    [y - 1, y].forEach(yy => {
      const f = ferienBL[String(yy)]; if (!f) return;
      FERIEN_TYPES.forEach(t => {
        const r = f[t]; if (!r || !r[0]) return;
        const from = r[0], to = r[1] || r[0];
        if (yearOf(to) >= y && yearOf(from) <= y) out.push({ type: t, from, to, year: yy });
      });
    });
    return out;
  }


  // ---------------------------------------------------------------- Import aus anderen Kalendern (Google & Co.)
  // Kalenderdatei (.ics, iCalendar) einlesen. Ergebnis: ein Kalender mit Terminen (VEVENT) und Aufgaben (VTODO).
  // Ein Eintrag: { s: Beginn, e: Ende (je JJJJ-MM-TT), n: Titel, t: Uhrzeit 'HH:MM' oder '', r: Wiederholung, x: ausgelassene Tage, k: 'a' = Aufgabe }
  const ICS_DAYS = { MO: 0, TU: 1, WE: 2, TH: 3, FR: 4, SA: 5, SU: 6 };
  const fmtParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  // ICS-Zeitpunkt → { d: 'JJJJ-MM-TT', t: 'HH:MM' | '' }. UTC-Zeiten (…Z) werden in deutsche Zeit umgerechnet.
  function icsTime(v, params) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(v || '');
    if (!m) return null;
    if (!m[4] || (params && /VALUE=DATE(?!-)/i.test(params))) return { d: m[1] + '-' + m[2] + '-' + m[3], t: '' };
    if (m[7]) {
      const o = {}; fmtParts.formatToParts(new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]))).forEach(x => o[x.type] = x.value);
      return { d: o.year + '-' + o.month + '-' + o.day, t: (o.hour === '24' ? '00' : o.hour) + ':' + o.minute };
    }
    return { d: m[1] + '-' + m[2] + '-' + m[3], t: m[4] + ':' + m[5] };
  }
  // Emojis entfernen: die PDF-Schrift kennt sie nicht (statt 😥 stünde dort Zeichensalat)
  const noEmoji = v => String(v || '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{FE0E}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}]/gu, '');
  const icsText = v => noEmoji(String(v || '').replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')).replace(/\s+/g, ' ').trim();
  function parseICS(text, fallbackName) {
    const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n');
    let name = '', cur = null, depth = 0;
    const raw = [];
    lines.forEach(l => {
      const i = l.indexOf(':'); if (i < 0) return;
      const head = l.slice(0, i), val = l.slice(i + 1), sc = head.indexOf(';');
      const key = (sc < 0 ? head : head.slice(0, sc)).toUpperCase(), params = sc < 0 ? '' : head.slice(sc + 1);
      if (key === 'BEGIN') { const v = val.trim().toUpperCase(); if (!cur && (v === 'VEVENT' || v === 'VTODO')) { cur = { kind: v, ex: [] }; depth = 0; } else if (cur) depth++; return; }
      if (key === 'END') { if (cur && depth) depth--; else if (cur) { raw.push(cur); cur = null; } return; }
      if (!cur) { if (key === 'X-WR-CALNAME' && !name) name = icsText(val); return; }
      if (depth) return;   // Erinnerungen (VALARM) usw. überspringen
      if (key === 'EXDATE') val.split(',').forEach(v => { const t = icsTime(v.trim(), params); if (t) cur.ex.push(t.d); });
      else cur[key] = { v: val, p: params };
    });
    const ev = [], master = {};
    raw.forEach(c => {
      const st = (c.STATUS && c.STATUS.v || '').toUpperCase();
      if (st === 'CANCELLED' || st === 'COMPLETED' || (c.COMPLETED && c.kind === 'VTODO')) return;
      const n = icsText(c.SUMMARY && c.SUMMARY.v) || '(ohne Titel)';
      if (c.kind === 'VTODO') {
        const due = c.DUE ? icsTime(c.DUE.v, c.DUE.p) : c.DTSTART ? icsTime(c.DTSTART.v, c.DTSTART.p) : null;
        if (due) ev.push({ s: due.d, e: due.d, n, t: due.t, k: 'a' });
        return;
      }
      const a = c.DTSTART && icsTime(c.DTSTART.v, c.DTSTART.p); if (!a) return;
      let e = a.d;
      if (c.DTEND) {
        const b = icsTime(c.DTEND.v, c.DTEND.p);
        // Ende ist bei ganztägigen Terminen (und bei Terminen bis Mitternacht) der Folgetag
        if (b && b.d > a.d) e = (!b.t || b.t === '00:00') ? addDays(b.d, -1) : b.d;
      }
      if (e < a.d) e = a.d;
      const item = { s: a.d, e, n, t: a.t };
      if (c['RECURRENCE-ID']) {   // geändertes Einzelvorkommen einer Serie: Serie an diesem Tag auslassen
        const r = icsTime(c['RECURRENCE-ID'].v, c['RECURRENCE-ID'].p);
        const uid = c.UID && c.UID.v; if (r && uid) (master[uid] = master[uid] || []).push(r.d);
      }
      if (c.RRULE && !c['RECURRENCE-ID']) {
        const r = {}; c.RRULE.v.split(';').forEach(kv => { const [k, v] = kv.split('='); r[(k || '').toUpperCase()] = v || ''; });
        const f = (r.FREQ || '').toUpperCase();
        if (['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(f)) {
          const rule = { f };
          if (+r.INTERVAL > 1) rule.i = +r.INTERVAL;
          if (+r.COUNT > 0) rule.c = +r.COUNT;
          if (r.UNTIL) { const u = icsTime(r.UNTIL, ''); if (u) rule.u = u.d; }
          if (r.BYDAY) rule.d = r.BYDAY.toUpperCase().split(',').filter(x => /^[+-]?\d{0,2}(MO|TU|WE|TH|FR|SA|SU)$/.test(x));
          if (r.BYMONTHDAY) rule.m = r.BYMONTHDAY.split(',').map(Number).filter(x => x && Math.abs(x) <= 31);
          if (r.BYMONTH) rule.b = r.BYMONTH.split(',').map(Number).filter(x => x >= 1 && x <= 12);
          item.r = rule;
        }
        if (c.ex.length) item.x = c.ex.slice();
        if (c.UID) item.uid = c.UID.v;
      }
      ev.push(item);
    });
    ev.forEach(it => { if (it.uid && master[it.uid]) it.x = (it.x || []).concat(master[it.uid]); delete it.uid; if (it.x && !it.x.length) delete it.x; });
    return { name: name || fallbackName || 'Importierter Kalender', ev };
  }
  // Google Aufgaben aus Google Takeout (Tasks.json): je Aufgabenliste ein Kalender, nur offene Aufgaben mit Datum.
  // Google speichert das Datum als „due“ oder (neuer) als „scheduled_time“ mit Uhrzeit in UTC.
  // Wiederkehrende Aufgaben (z. B. täglich) haben eine gemeinsame task_recurrence_id, aber keine Regel:
  // Der Abstand wird aus den bisherigen Vorkommen ermittelt und ab der nächsten offenen Aufgabe fortgeschrieben.
  function taskWhen(t) {
    let v = typeof t.due === 'string' ? t.due : '';
    if (!v && Array.isArray(t.scheduled_time) && t.scheduled_time.length) {
      const c = t.scheduled_time.find(x => x && x.current) || t.scheduled_time[0];
      v = c && typeof c.start === 'string' ? c.start : '';
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v);
    if (!m) return null;
    if (!m[4] || (/T00:00:00(\.0+)?Z$/.test(v) && t.due)) return { d: m[1] + '-' + m[2] + '-' + m[3], t: '' };   // reines Datum
    return icsTime(m[1] + m[2] + m[3] + 'T' + m[4] + m[5] + '00' + (/Z$/.test(v) ? 'Z' : ''), '');
  }
  function taskRule(dates) {   // dates: sortierte, eindeutige Tage einer Serie
    if (dates.length < 2) return null;
    const cnt = {}; for (let i = 1; i < dates.length; i++) { const g = diffDays(dates[i - 1], dates[i]); cnt[g] = (cnt[g] || 0) + 1; }
    const g = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a] || a - b)[0];
    if (g >= 1 && g <= 6) return g === 1 ? { f: 'DAILY' } : { f: 'DAILY', i: g };
    if (g % 7 === 0 && g <= 28) return g === 7 ? { f: 'WEEKLY' } : { f: 'WEEKLY', i: g / 7 };
    if (g >= 28 && g <= 31) return { f: 'MONTHLY' };
    if (g >= 59 && g <= 62) return { f: 'MONTHLY', i: 2 };
    if (g >= 89 && g <= 92) return { f: 'MONTHLY', i: 3 };
    if (g >= 181 && g <= 184) return { f: 'MONTHLY', i: 6 };
    if (g >= 364 && g <= 366) return { f: 'YEARLY' };
    return null;
  }
  // rules: bekannte Wiederholungen je Titel ({ 'gabapentin': { f: 'DAILY' } }) – nötig, weil Google über die Schnittstelle
  // von einer wiederkehrenden Aufgabe nur das aktuelle Vorkommen herausgibt, ohne Regel und ohne frühere.
  // Ergebnis: Listen; lists.learned enthält die aus dem Verlauf erkannten Regeln zum Merken.
  const taskKey = n => String(n || '').toLowerCase().replace(/\s+/g, ' ').trim();
  function nextOcc(d, rule) {
    const i = rule.i || 1;
    if (rule.f === 'DAILY') return addDays(d, i);
    if (rule.f === 'WEEKLY') return addDays(d, 7 * i);
    if (rule.f === 'MONTHLY') { const t = +d.slice(5, 7) - 1 + i, yy = +d.slice(0, 4) + Math.floor(t / 12), mm = t % 12 + 1; return iso(yy, mm, Math.min(+d.slice(8, 10), daysInMonth(yy, mm))); }
    return iso(+d.slice(0, 4) + i, +d.slice(5, 7), Math.min(+d.slice(8, 10), daysInMonth(+d.slice(0, 4) + i, +d.slice(5, 7))));
  }
  // Trick: Steht die Wiederholung im Titel („Gabapentin täglich“), gilt sie sofort – Google selbst verrät sie ja nicht.
  // Das Stichwort wird aus dem angezeigten Titel entfernt.
  const TITLE_RULES = [
    [/\b(?:vierteljährlich|quartalsweise)\b/i, () => ({ f: 'MONTHLY', i: 3 })],
    [/\bhalbjährlich\b/i, () => ({ f: 'MONTHLY', i: 6 })],
    [/\b(?:14-?tägig|vierzehntägig|zweiwöchentlich)\b/i, () => ({ f: 'WEEKLY', i: 2 })],
    [/\balle\s+(\d{1,2})\s+tage?n?\b/i, m => +m[1] > 1 ? { f: 'DAILY', i: +m[1] } : { f: 'DAILY' }],
    [/\balle\s+(\d{1,2})\s+wochen?\b/i, m => +m[1] > 1 ? { f: 'WEEKLY', i: +m[1] } : { f: 'WEEKLY' }],
    [/\balle\s+(\d{1,2})\s+monate?n?\b/i, m => +m[1] > 1 ? { f: 'MONTHLY', i: +m[1] } : { f: 'MONTHLY' }],
    [/\b(?:täglich|jeden\s+tag)\b/i, () => ({ f: 'DAILY' })],
    [/\b(?:wöchentlich|jede\s+woche)\b/i, () => ({ f: 'WEEKLY' })],
    [/\b(?:monatlich|jeden\s+monat)\b/i, () => ({ f: 'MONTHLY' })],
    [/\b(?:jährlich|jedes\s+jahr)\b/i, () => ({ f: 'YEARLY' })]
  ];
  function titleRule(n) {
    for (const [re, mk] of TITLE_RULES) {
      const m = re.exec(n); if (!m) continue;
      const clean = n.replace(re, ' ').replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–,:;]+|[\s\-–,:;]+$/g, '').trim();
      return { rule: mk(m), n: clean || n };
    }
    return null;
  }
  function parseTasksJSON(obj, fallbackName, rules) {
    rules = rules || {};
    const lists = [], learned = {};
    const today = (() => { const d = new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); })();
    const walk = (o, listName) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) return o.forEach(x => walk(x, listName));
      if (Array.isArray(o.items) && (o.kind === 'tasks#taskList' || (o.title && o.items.some(x => x && (x.due || x.scheduled_time || x.kind === 'tasks#task'))))) {
        const l = { name: o.title || listName || fallbackName || 'Aufgaben', ev: [] }; lists.push(l);
        const series = {}, byTitle = {};
        o.items.forEach(t => {
          if (!t || t.deleted) return;
          const w = taskWhen(t); if (!w) return;
          const open = String(t.status || '').toLowerCase() !== 'completed' && !t.completed;
          let n = noEmoji(t.title || '').replace(/\s+/g, ' ').trim() || '(ohne Titel)';
          const tr = titleRule(n);
          if (tr) { n = tr.n; byTitle[taskKey(n)] = tr.rule; }
          const key = taskKey(n), sid = tr || rules[key] ? 'titel:' + key : t.task_recurrence_id;
          if (sid) { (series[sid] = series[sid] || []).push({ w, open, n, key }); return; }
          if (open) l.ev.push({ s: w.d, e: w.d, n, t: w.t, k: 'a' });
        });
        Object.values(series).forEach(v => {
          const open = v.filter(x => x.open).sort((a, b) => a.w.d < b.w.d ? -1 : 1);
          const dates = [...new Set(v.map(x => x.w.d))].sort();
          const key = v[0].key, found = taskRule(dates);
          if (found && !byTitle[key]) learned[key] = Object.assign({ n: v[v.length - 1].n }, found);
          const rule = byTitle[key] || rules[key] || found;
          if (!open.length) {
            // Zuletzt erledigt: Google legt das nächste Vorkommen oft erst später an.
            // Läuft die Serie noch (letztes Vorkommen kürzlich), ab dem nächsten fälligen Tag weiterführen.
            if (!rule) return;
            const lastD = dates[dates.length - 1];
            let next = nextOcc(lastD, rule);
            if (diffDays(next, today) > 2 * diffDays(lastD, next) + 1) return;   // lange nichts mehr: Serie gilt als beendet
            l.ev.push({ s: next, e: next, n: v[v.length - 1].n, t: v.find(x => x.w.d === lastD).w.t, k: 'a', r: rule });
            return;
          }
          const last = open[open.length - 1];             // nächste offene Aufgabe = Startpunkt
          const ev = { s: last.w.d, e: last.w.d, n: last.n, t: last.w.t, k: 'a' };
          if (rule) ev.r = rule;
          l.ev.push(ev);
        });
      }
      else Object.keys(o).forEach(k => walk(o[k], listName));
    };
    walk(obj, fallbackName);
    lists.learned = learned;
    return lists;
  }
  // Vorkommen eines importierten Eintrags im Jahr y (mit Wiederholungen nach RRULE) → [{ from, to }]
  function externInYear(ev, y) {
    const y0 = iso(y, 1, 1), y1 = iso(y, 12, 31), dur = Math.max(0, diffDays(ev.s, ev.e || ev.s)), out = [];
    const hit = s => { const e = addDays(s, dur); if (e >= y0 && s <= y1) out.push({ from: s, to: e }); };
    const r = ev.r;
    if (!r) { hit(ev.s); return out; }
    const ex = new Set(ev.x || []), until = r.u || '9999-12-31', iv = Math.max(1, r.i || 1);
    const sy = yearOf(ev.s), sm = +ev.s.slice(5, 7), sd = +ev.s.slice(8, 10);
    const days = (r.d || []).map(x => { const m = /^([+-]?\d*)(\w\w)$/.exec(x); return { n: m[1] ? +m[1] : 0, w: ICS_DAYS[m[2]] }; });
    const monthDates = (yy, mm) => {   // Kandidaten in einem Monat (MONTHLY / YEARLY mit BYMONTH)
      const dim = daysInMonth(yy, mm), res = [];
      if (days.length) days.forEach(({ n, w }) => {
        const all = []; for (let d = 1; d <= dim; d++) if (dow(iso(yy, mm, d)) === w) all.push(d);
        if (!n) all.forEach(d => res.push(d)); else { const d = n > 0 ? all[n - 1] : all[all.length + n]; if (d) res.push(d); }
      });
      else (r.m || [sd]).forEach(d => { const dd = d < 0 ? dim + d + 1 : d; if (dd >= 1 && dd <= dim) res.push(dd); });
      return res.sort((a, b) => a - b).map(d => iso(yy, mm, d));
    };
    let n = 0;
    for (let k = 0; k < 20000; k++) {
      let cand = [];
      if (r.f === 'DAILY') cand = [addDays(ev.s, k * iv)];
      else if (r.f === 'WEEKLY') {
        const ws = addDays(addDays(ev.s, -dow(ev.s)), k * 7 * iv);
        const wd = days.length ? days.map(x => x.w) : [dow(ev.s)];
        cand = wd.slice().sort((a, b) => a - b).map(w => addDays(ws, w));
      } else if (r.f === 'MONTHLY') {
        const t = sm - 1 + k * iv; cand = monthDates(sy + Math.floor(t / 12), t % 12 + 1);
      } else {
        const yy = sy + k * iv;
        if (r.b || days.length) (r.b || [sm]).forEach(mm => cand = cand.concat(monthDates(yy, mm)));
        else if (sd <= daysInMonth(yy, sm)) cand = [iso(yy, sm, sd)];
      }
      if (cand.length && cand[0] > until) break;
      for (const c of cand) {
        if (c < ev.s) continue;
        if (c > until || (r.c && n >= r.c)) return out;
        n++;
        if (c > y1) return out;
        if (!ex.has(c)) hit(c);
      }
      if (!cand.length && r.f === 'YEARLY' && sy + k * iv > y) break;
    }
    return out;
  }

  // Tagestyp: Arbeitstag ja/nein (Wochentag-Einstellung, freie Feiertage, Termine mit Art des Tages)
  function workdayMap(y, prof, hols) {
    const map = {};
    const freeHol = new Set(hols.filter(h => h.kind === 'feiertag' && h.free).map(h => h.date));
    for (let s = iso(y, 1, 1); yearOf(s) === y; s = addDays(s, 1)) map[s] = !!prof.weekdays[dow(s)] && !freeHol.has(s);
    (prof.termine || []).forEach(t => {
      if (t.art !== 'freier Tag' && t.art !== 'Arbeitstag') return;
      terminInYear(t, y).forEach(r => {
        for (let s = r.from; s <= r.to; s = addDays(s, 1)) if (s in map) map[s] = t.art === 'Arbeitstag';
      });
    });
    return map;
  }

  // Abwesenheiten: zählt Arbeitstage je Eintrag innerhalb des Jahres
  function absenceStats(y, prof, work) {
    const reasons = prof.reasons;
    return (prof.persons || []).map(p => {
      const byReason = {}; reasons.forEach(r => byReason[r] = 0);
      const entries = (p.entries || []).map(e => {
        let days = 0, from = e.from < iso(y, 1, 1) ? iso(y, 1, 1) : e.from, to = (e.to || e.from) > iso(y, 12, 31) ? iso(y, 12, 31) : (e.to || e.from);
        for (let s = from; s <= to; s = addDays(s, 1)) if (work[s]) days++;
        const inYear = from <= to;
        if (inYear) byReason[e.reason] = (byReason[e.reason] || 0) + days;
        return Object.assign({}, e, { days: inYear ? days : 0, inYear });
      });
      const urlaub = byReason[reasons[0]] || 0;
      const total = Object.values(byReason).reduce((a, b) => a + b, 0);
      return { person: p, entries, byReason, urlaub, other: total - urlaub, total, rest: (+p.days || 0) - urlaub };
    });
  }

  // Überschneidungen der Abwesenheiten einer Person finden (Index-Paare)
  function overlaps(entries, skip) {
    const res = [];
    entries.forEach((a, i) => entries.forEach((b, j) => {
      if (j <= i || i === skip || j === skip) return;
      if (a.from <= (b.to || b.from) && b.from <= (a.to || a.from)) res.push([i, j]);
    }));
    return res;
  }

  // Alle Einträge eines Tages zusammenstellen (für Kalender und Jahresliste)
  function buildYear(y, prof, ferienAll) {
    const show = prof.show || {};
    const hols = holidays(y, prof.holidays);
    const work = workdayMap(y, prof, hols);
    const days = {};
    for (let s = iso(y, 1, 1); yearOf(s) === y; s = addDays(s, 1))
      days[s] = { date: s, top: [], mid: [], bot: [], items: [], work: work[s], holidayFree: false, ferien: null, abs: [], kw: null, moon: null };
    const add = (date, line, item) => { const d = days[date]; if (!d) return; if (line) d[line].push(item); d.items.push(item); };

    hols.forEach(h => {
      if (h.kind === 'jahreszeit') { if (show.jahreszeiten !== false) add(h.date, 'bot', { type: 'jahreszeit', text: h.name, time: h.time }); return; }
      if (show.feiertage === false) return;
      const it = { type: h.kind, text: h.name, free: !!h.free };
      add(h.date, 'top', it);
      if (h.free && days[h.date]) days[h.date].holidayFree = true;
    });
    const fb = ferienAll && ferienAll[prof.bundesland];
    const fr = ferienRanges(fb, y);
    if (show.ferien !== false) fr.forEach(r => {
      const short = r.type.replace('ferien', 'f.');
      for (let s = r.from; s <= r.to; s = addDays(s, 1)) if (days[s]) days[s].ferien = r.type;
      add(r.from, 'bot', { type: 'ferien', text: r.type + (r.from === r.to ? '' : ' Beginn') });
      if (r.to !== r.from) add(r.to, 'bot', { type: 'ferien', text: short + ' Ende' });
    });
    if (show.geburtstage !== false) (prof.birthdays || []).forEach((b, bi) => {
      const r = birthdayInYear(b, y); if (r.age < 0) return;
      add(r.date, 'mid', { type: 'geburtstag', text: (b.short || b.name) + (r.age > 0 ? '(' + r.age + ')' : ''), name: b.name, age: r.age, born: b.date, bi });
    });
    if (show.termine !== false) (prof.termine || []).forEach((t, ti) => {
      terminInYear(t, y).forEach(r => {
        // Wie in Excel: der Termin steht an JEDEM Tag seines Zeitraums im Kalender.
        // Nur der erste Tag im Jahr zählt für die Jahresliste (cont = Folgetag).
        const label = t.short || t.name;
        let first = true;
        for (let s = r.from; s <= r.to; s = addDays(s, 1)) {
          if (!days[s]) continue;
          add(s, 'mid', { type: 'termin', text: label, name: t.name, from: r.from, to: r.to, art: t.art, cont: !first, ti });
          first = false;
        }
      });
    });
    // Importierte Kalender (z. B. Google): Termine an jedem Tag ihres Zeitraums, Aufgaben am Fälligkeitstag.
    // Beides lässt sich getrennt ein- und ausblenden, jeder Kalender zusätzlich einzeln.
    (prof.extern || []).forEach((cal, ci) => {
      if (!cal || cal.on === false) return;
      (cal.ev || []).forEach(ev => {
        if (ev.k === 'b') {   // Geburtstag aus Google Kontakte: wie ein eigener, nur ohne „Ändern“
          if (show.geburtstage === false) return;
          const r = birthdayInYear({ date: ev.s }, y), age = ev.ny ? 0 : r.age;
          if (age < 0 || !days[r.date]) return;
          add(r.date, 'mid', { type: 'geburtstag', text: ev.n + (age > 0 ? '(' + age + ')' : ''), name: ev.n, age, born: ev.s, cal: cal.name, ci });
          return;
        }
        const task = ev.k === 'a';
        if (task ? show.extAufgaben === false || (ev.r && show.extSerien === false) : show.extTermine === false) return;
        externInYear(ev, y).forEach(r => {
          let first = true;
          for (let s = r.from < iso(y, 1, 1) ? iso(y, 1, 1) : r.from; s <= r.to; s = addDays(s, 1)) {
            if (!days[s]) break;
            add(s, 'mid', { type: task ? 'aufgabe' : 'extern', text: (task ? '» ' : '') + ev.n, name: ev.n, time: ev.t || '', from: r.from, to: r.to, cal: cal.name, ci, cont: !first });
            first = false;
          }
        });
      });
    });
    if (show.mond !== false) moonPhases(y).forEach(m => { const d = days[m.date]; if (d) { d.moon = m; d.items.push({ type: 'mond', text: (m.full ? 'Vollmond' : 'Neumond') + ' ' + m.time + ' Uhr' }); } });
    if (show.kw !== false) Object.values(days).forEach(d => { if (dow(d.date) === 0 || d.date.endsWith('-01-01')) d.kw = isoWeek(d.date); });
    // Sonnenauf- und -untergang für jeden Tag (Ort aus den Einstellungen bzw. Landeshauptstadt)
    if (show.sonne !== false) { const pl = sunPlace(prof); Object.values(days).forEach(d => { d.sun = sunTimes(d.date, pl); }); }
    const stats = absenceStats(y, prof, work);
    if (show.abwesenheit !== false) stats.forEach((st, pi) => st.entries.forEach((e, ei) => {
      for (let s = e.from; s <= (e.to || e.from); s = addDays(s, 1)) if (days[s]) {
        days[s].abs.push({ pi, ei, reason: e.reason, comment: e.comment || '', from: e.from, to: e.to || e.from, color: st.person.color, name: st.person.name, ri: Math.max(0, prof.reasons.indexOf(e.reason)) });
      }
    }));
    const workdays = Object.values(work).filter(Boolean).length;
    const total = Object.keys(work).length;
    return { year: y, days, hols, ferien: fr, stats, workdays, freedays: total - workdays, total };
  }

  // Ganze Abwesenheit (auch über den Jahreswechsel): Kalendertage und davon Arbeitstage
  function absenceDays(e, prof) {
    const to = e.to || e.from, maps = {};
    let work = 0;
    for (let s = e.from; s <= to; s = addDays(s, 1)) {
      const y = yearOf(s);
      const m = maps[y] || (maps[y] = workdayMap(y, prof, holidays(y, prof.holidays)));
      if (m[s]) work++;
    }
    return { total: diffDays(e.from, to) + 1, work };
  }
  // „10 Urlaubstage“ für den ersten Grund (Urlaub), sonst „10 Arbeitstage“
  function workLabel(n, reason, prof) {
    const urlaub = prof && prof.reasons && reason === prof.reasons[0];
    return n + (urlaub ? (n === 1 ? ' Urlaubstag' : ' Urlaubstage') : (n === 1 ? ' Arbeitstag' : ' Arbeitstage'));
  }

  // Kommentartext einer Abwesenheit, z. B. "Van. und Herb. Urlaub: Dubai 2027\n08.02.2027 - 21.02.2027 / 14 Tage"
  function absenceTip(name, e, prof) {
    // Kommentar zum Balken: "Vanessa: Dubai 14 Tage (10 Urlaubstage)" und darunter der Zeitraum
    const to = e.to || e.from, n = diffDays(e.from, to) + 1;
    const d = x => x.slice(8, 10) + '.' + x.slice(5, 7) + '.' + x.slice(0, 4);
    const w = prof ? ' (' + workLabel(absenceDays(e, prof).work, e.reason, prof) + ')' : '';
    return name + ': ' + (e.comment || e.reason) + ' ' + n + (n === 1 ? ' Tag' : ' Tage') + w + '\n' + d(e.from) + (to !== e.from ? ' - ' + d(to) : '');
  }

  const fmt = {
    de: s => s ? s.slice(8, 10) + '.' + s.slice(5, 7) + '.' + s.slice(0, 4) : '',
    deShort: s => s ? WD[dow(s)] + ' ' + s.slice(8, 10) + '.' + s.slice(5, 7) + '.' : '',
    deLong: s => WD_LONG[dow(s)] + ', ' + s.slice(8, 10) + '. ' + MONTHS[+s.slice(5, 7) - 1] + ' ' + s.slice(0, 4)
  };

  // Streifen im Kalender: an arbeitsfreien Tagen (Wochenende, freier Feiertag, freier Termin) unterbrechen?
  // Abwesenheit: standardmäßig unterbrochen (gezählt werden nur Arbeitstage), Schulferien: standardmäßig durchgehend
  function absBar(d, show) { show = show || {}; return !!(d.abs && d.abs.length) && (!!d.work || show.absLuecke === false); }
  function ferBar(d, show) { show = show || {}; return !!d.ferien && show.ferien !== false && (!!d.work || show.ferLuecke !== true); }

  const api = { DAY, iso, parseISO, toISO, addDays, dow, diffDays, yearOf, daysInMonth, isLeap, WD, WD_LONG, MONTHS,
    FERIEN_TYPES, BUNDESLAENDER, HOLIDAY_KEYS, HOLIDAY_DEFAULT_FREE, HOLIDAYS_BY_STATE, holidaysForState, easter, holidays, moonPhases, seasonJD, jdToLocal,
    isoWeek, SONNE_ORTE, SONNE_HAUPTSTADT, sunPlace, sunTimes, dayLen, absenceTip, absenceDays, workLabel, absBar, ferBar, terminInYear, birthdayInYear, taskKey, titleRule, cleanTitle: v => noEmoji(v).replace(/\s+/g, ' ').trim(), parseICS, parseTasksJSON, externInYear, ferienRanges, workdayMap, absenceStats, overlaps, buildYear, fmt };
  if (typeof module !== 'undefined') module.exports = api; else root.Calc = api;
})(typeof window !== 'undefined' ? window : globalThis);
