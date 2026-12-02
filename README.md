# Jahreskalender (Web-App)

Web-Version der Excel-Mappe *Jahreskalender-V6.xlsb*: Jahreskalender mit Feiertagen, Schulferien,
Geburtstagen, Terminen, Mondphasen, Kalenderwochen und Abwesenheiten (Urlaub, krank …).

* **PDF von DIN A4 bis DIN A0**: reine Vektorgrafik mit eingebetteter Schrift, in jeder Größe gestochen scharf.
  Für A4 gibt es zusätzlich „2 Seiten, je ein Halbjahr“ mit größerer Schrift.
* **Eingaben** für Geburtstage, Termine, Abwesenheiten und Schulferien (Download über openholidaysapi.org).
* **Profile** mit eigenen Einstellungen (freie Feiertage, Arbeitstage, Farben, Überschrift, Legende).
* **Offline nutzbar** und auf dem Handy installierbar (PWA).

## Datenschutz
Alle Einträge bleiben **nur im Browser des jeweiligen Geräts** (localStorage). Auf GitHub liegt nur das Programm.
Zum Übertragen auf ein anderes Gerät: *Einstellungen → Daten exportieren* bzw. *Daten importieren*.
Sicherungsdateien (`*.json` mit deinen Einträgen) **nicht** in dieses Repository hochladen.

## Dateien
| Datei | Inhalt |
|---|---|
| `index.html`, `style.css`, `app.js` | Oberfläche |
| `calc.js` | Feiertage, Jahreszeiten, Mondphasen, KW, Arbeitstage, Urlaubsrechnung |
| `pdf.js` | PDF-Export |
| `ferien.js` | mitgelieferte Schulferien aller Bundesländer |
| `fonts.js` | Schrift Liberation Sans Narrow (GPL-2 mit Font-Ausnahme, siehe `fonts.LICENSE.txt`) für das PDF |
| `jspdf.umd.min.js` | jsPDF (MIT-Lizenz, siehe `jspdf.LICENSE.txt`) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline-Betrieb und Installation |

Bei Änderungen an den Dateien in `sw.js` die `VERSION` erhöhen, damit die Geräte das Update laden.
