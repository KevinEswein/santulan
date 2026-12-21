# Projekt: Badminton-Einteilung

## Ziel
Eine Single-Page-App, die beim Vereinstraining Einzel- und Doppelspiele einteilt. Sie läuft im Browser und wird als statische Seite über GitHub Pages bereitgestellt. Kein Backend, keine Datenbank, kein Login. Nur der Trainer nutzt die App; alle Daten liegen im localStorage seines Browsers.

## Tech-Stack
- Vue 3 mit Composition API und `<script setup>`, TypeScript, Vite
- Tailwind CSS
- Pinia für den State, gespeichert im localStorage
- Vitest für Tests
- Weitere Libraries nur, wenn sie echte Arbeit sparen, z. B. für Drag & Drop. Begründe jede zusätzliche Dependency in einem Satz.
- Code und Bezeichner auf Englisch, alle UI-Texte auf Deutsch.

## Datenmodell und Speicherung
- Mitglied: ID und Name. Mitglieder kann ich anlegen, umbenennen und entfernen (im Bearbeiten-Modus der Spielerliste). Wer schon gespielt hat, bleibt beim Entfernen unsichtbar in den Daten, damit die Historie stimmt. Die Liste bleibt dauerhaft gespeichert.
- Trainingstag: Datum, Anzahl Felder, optional die „doofen Felder“, Stärken-Reihenfolge der Anwesenden, bestätigte Runden.
- Runde: Doppel und Einzel mit Feldnummer und den beiden Teams, dazu die Spieler mit Pause und welche Felder in dieser Runde doof waren.
- Nur bestätigte Runden zählen in der Historie. Vorschläge, die ich per Retry verwerfe, zählen nicht.
- Jeder Trainingstag startet mit leerer Historie. Ein laufender Trainingstag übersteht ein Neuladen der Seite.
- Export und Import aller Daten als JSON-Datei, als Backup.

## Ablauf
1. Ansicht "Trainingstag": alle Mitglieder als große Schaltflächen. Ein Klick hängt den Spieler an die Stärken-Reihenfolge an. Der erste Klick ist der stärkste Anwesende. Gewählte Spieler sind markiert, die Reihenfolge steht mit Platznummern daneben.
2. Ich kann Spieler aus der Reihenfolge entfernen und per Drag & Drop umsortieren. Die Reihenfolge bleibt auch zwischen den Runden bearbeitbar.
3. Neue Mitglieder lege ich direkt in dieser Ansicht an. Sie erscheinen sofort als Schaltfläche.
4. Ich gebe die Anzahl der Felder an. Einzelne Felder kann ich als „Doofes Feld“ markieren (z. B. ohne Bodenmarkierung), auch noch während des Tages. Bis zur ersten bestätigten Runde steht unter der Liste nur „Weiter“: Eine Rückfrage zeigt die Reihenfolge und fragt, ob sie nach Stärke sortiert ist. „Bearbeiten“ springt zurück nach oben, „Ja“ zeigt Schritt 5 und springt ans Seitenende.
5. Die App berechnet nach den Regeln im nächsten Abschnitt, wie viele Spieler Pause machen und ob ein Einzel nötig ist. Diese Spieler wähle ich selbst aus. Neben jedem Namen steht, wie oft er heute schon Pause hatte und wie oft er Einzel gespielt hat; gibt es ein doofes Feld, auch wie oft er schon darauf stand.
6. "Einteilung starten" verteilt alle übrigen Spieler auf die Doppel. Alle Felder werden gleichzeitig eingeteilt.
7. "Retry" erzeugt eine erkennbar andere, weiterhin gute Doppel-Einteilung. Pause und Einzel bleiben dabei wie gewählt.
8. Im Vorschlag kann ich zwei beliebige Spieler anklicken und tauschen, auch zwischen Doppel, Einzel und Pause.
9. "Runde bestätigen" speichert die Runde in der Historie. Erst ab diesem Klick zählt sie. Die zuletzt bestätigte Runde kann ich rückgängig machen. Nach dem Bestätigen wechselt die App direkt zum Reiter „Spiele“; die neue Runde ist dort kurz grün hervorgehoben.
10. Danach beginnt die nächste Runde wieder bei Schritt 5.
11. Tagesübersicht pro Spieler: Anzahl Spiele, Pausen und Einzel, mit wem schon zusammen und gegen wen schon gespielt. Gibt es ein doofes Feld, auch wie oft darauf; doofe Felder sind im Vorschlag und in der Spieleliste dunkelrot.

Bedient wird die App in der Sporthalle: große Klickflächen, gut lesbare Feldnummern, wenige Klicks pro Runde.

## Regeln für Pause und Einzel
Bei n Anwesenden und f Feldern:
- Mehr als 4·f Anwesende: n − 4·f Spieler machen Pause, auf allen Feldern wird Doppel gespielt.
- Sonst entscheidet der Rest von n geteilt durch 4:
  - Rest 0: nur Doppel
  - Rest 1: 1 Spieler macht Pause
  - Rest 2: 1 Einzel
  - Rest 3: 1 Einzel und 1 Spieler macht Pause
- Beispiel: 11 Spieler auf 3 Feldern ergibt 2 Doppel, 1 Einzel und 1 Pause.
- Bei weniger als 2 Anwesenden erscheint ein verständlicher Hinweis statt eines Fehlers.

## Einteilungs-Algorithmus für die Doppel
Das ist der wichtigste Teil. Implementiere ihn als reines TypeScript-Modul ohne Vue-Abhängigkeit in `src/scheduler/`.
Eingabe: die Doppel-Spieler mit Rang, Historie des Tages, alle in dieser Runde verworfenen Vorschläge, Seed.
Eingabe außerdem: Anzahl Felder, die doofen Felder und die beiden Einzel-Spieler (falls es ein Einzel gibt).
Ausgabe: die Doppel mit Team A und Team B und die Feldnummer jedes Doppels und des Einzels.

Stärke: Rang 1 von n hat Stärke n, Rang n hat Stärke 1. Die Teamstärke ist die Summe beider Spieler.

Kriterien in dieser Rangfolge:
1. Doofes Feld (nur wenn es eines gibt und es gebraucht wird): Auf einem doofen Feld soll möglichst niemand mehrmals spielen. Jede weitere Wiederholung wiegt schwerer als die vorherige. Dieses Kriterium steht über der Balance und darf deshalb auch die Gruppenbildung bestimmen. Das Einzel zählt mit; bei Gleichstand kommt bevorzugt das Einzel auf das doofe Feld (nur 2 statt 4 Betroffene). Werden nicht alle Felder gebraucht, bleiben die doofen leer. Gibt es kein doofes Feld, entfällt dieses Kriterium und alles bleibt wie zuvor.
2. Ausgeglichene Teams: In jedem Doppel sollen beide Teams möglichst gleich stark sein.
3. Wechselnde Partner und Gegner: Wer heute schon zusammen gespielt hat, soll möglichst nicht wieder ein Team bilden. Jede weitere Wiederholung wiegt schwerer als die vorherige. Gegner-Wiederholungen zählen ebenfalls, aber weniger als Partner-Wiederholungen. Gegner aus Einzeln zählen mit.

Toleranz: Ein Konfigurationswert legt fest, um wie viele Punkte die Teamstärke eines Doppels von der bestmöglichen Balance abweichen darf, um eine Wiederholung zu vermeiden. Standardwert 0, also streng nach Rangfolge. Innerhalb der Toleranz entscheidet Kriterium 3, bei Gleichstand die geringere Differenz. Kriterium 1 wird für die Toleranz nie aufgeweicht. Ist keine exakt ausgeglichene Einteilung möglich, gilt die bestmögliche als Maßstab. Toleranz und alle Gewichte stehen kommentiert in einer Konfigurationsdatei.

Suche: mehrere zufällige Startlösungen, jeweils verbessert durch Tauschen von Spielern. Die beste Lösung gewinnt. Bis 40 Spieler und 10 Felder muss das deutlich unter einer Sekunde dauern. Nutze einen seedbaren Zufallsgenerator, damit Tests reproduzierbar sind.

Retry: neuer Seed plus Strafkosten für Partnerschaften und Paarungen aus allen bisher verworfenen Vorschlägen dieser Runde. Mehrfaches Retry darf nicht zwischen zwei Lösungen hin und her springen.

## Tests und Nachweis der Fairness
- Unit-Tests, mindestens: kein Spieler doppelt in einer Runde; Pause- und Einzel-Regeln für alle Reste und für mehr Spieler als Plätze; 4 Spieler mit Rang 1 bis 4 ergeben Rang 1 und 4 gegen Rang 2 und 3; Retry liefert einen anderen Vorschlag; nur bestätigte Runden landen in der Historie.
- Ein Skript `npm run simulate`, das diese Szenarien über je 10 Runden durchspielt: 16 Spieler auf 4 Feldern, 13 Spieler auf 3 Feldern, 10 Spieler auf 3 Feldern, 8 Spieler auf 2 Feldern. Pause macht, wer bisher am seltensten Pause hatte. Einzel spielt, wer bisher am seltensten Einzel gespielt hat. Ausgabe als Tabelle: durchschnittliche und maximale Stärkedifferenz der Teams, maximale Partner-Wiederholung, maximale Gegner-Wiederholung, Anzahl verschiedener Partner pro Spieler. Das Skript nimmt die Toleranz als Parameter, damit ich verschiedene Werte vergleichen kann, und optional ein doofes Feld; dann zeigt es zusätzlich, wie oft ein Spieler höchstens darauf stand.

## Vorgehen
Bevor du Code schreibst: Lies die ganze Spezifikation, nenne Widersprüche und Lücken und stell mir deine Rückfragen. Triff bei der Einteilungslogik keine stillen Annahmen.

Arbeite danach in Phasen und warte nach jeder Phase auf mein OK:
1. Projekt-Setup, Datenmodell, Speicherung
2. Algorithmus mit Tests und Simulationsskript
3. Oberfläche für den kompletten Ablauf, Export und Import

## Nicht im Umfang
Login, mehrere Vereine oder Nutzer, Abgleich der Daten zwischen Geräten, Ergebniserfassung, Turniermodus, unterschiedliche Abstände zwischen den Spielstärken.
