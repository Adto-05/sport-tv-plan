# 📺 Sport-TV-Plan

Eine Web-App (PWA) für dich und deine Freunde: Sportarten und Ligen als Favoriten wählen, eigene Abos
(DAZN, Sky/WOW, Prime Video, RTL+, MagentaSport, Dyn …) anhaken und im Zeitplan sehen, **wann** was
läuft und **wo**. Grün heißt: kannst du mit deinen Abos sehen. Mit der 🔔 bekommst du vor einzelnen
Spielen eine Benachrichtigung aufs Handy.

Alles läuft kostenlos: GitHub Pages (Webseite), GitHub Actions (tägliches Laden, Erinnerungen) und
Supabase Free (Konten, gespeicherte Einstellungen).

## So funktioniert es

| Teil | Wie | Wann |
|---|---|---|
| Termine | `scripts/build-data.mjs` lädt aus ESPN, Jolpica (Formel 1), OpenLigaDB (3. Liga), IBU (Biathlon), TheSportsDB | täglich ca. 4:15 Uhr + bei jedem Update |
| Aktualisieren-Knopf | lädt die neuste Datei und holt deine Favoriten-Ligen live von ESPN/Jolpica | wenn du drückst |
| Sender DE/AT/CH | Rechte-Tabelle `shared/rights.js` (Saison 2026/27) mit festen Sendeplätzen | – |
| Sender USA | direkt pro Spiel aus ESPN | – |
| Erinnerungen | `scripts/send-push.mjs` schickt Web-Push | alle ~10 Minuten |

### Ehrliche Grenzen
- Für Deutschland/Österreich/Schweiz gibt es **keine kostenlose Schnittstelle**, die pro Spiel den Sender
  nennt. Die App zeigt deshalb, wer die Rechte für den jeweiligen Sendeplatz hat (z. B. Bundesliga
  Samstag 15:30 → Sky Einzelspiel + DAZN Konferenz). „teilw.“ heißt: Der Sender zeigt nur einige Spiele.
- **Ski alpin, Skispringen, Langlauf**: keine kostenlose Datenquelle → nur Link zum FIS-Kalender.
- **Handball, Darts, DEL, BBL, MotoGP, Volleyball, Radsport, Snooker** kommen von TheSportsDB. Der
  Gratis-Zugang liefert nur **3 Termine pro Tag und Sportart** → lückenhaft.
- GitHub startet die Erinnerungen manchmal ein paar Minuten zu spät.
- Die Rechte ändern sich jedes Jahr (z. B. Champions League ab 2027/28). `shared/rights.js` bitte zum
  Saisonstart prüfen.

## Einrichtung (einmalig, ca. 15 Minuten)

### 1. GitHub Pages einschalten
Repo → **Settings** → **Pages** → bei „Source“ **GitHub Actions** wählen.
Danach unter **Actions** → „Zeitplan aktualisieren und veröffentlichen“ → **Run workflow**.
Die App ist dann unter `https://adto-05.github.io/sport-tv-plan/` erreichbar (zuerst im Modus
„Nur auf diesem Gerät“, ohne Konto).

### 2. Supabase (Konten) anlegen
1. Auf <https://supabase.com> kostenlos registrieren → **New project** (Region: Frankfurt), Passwort
   merken.
2. Links **SQL Editor** → **New query** → Inhalt von `supabase/schema.sql` einfügen → **Run**.
3. Links **Authentication** → **URL Configuration**: bei **Site URL**
   `https://adto-05.github.io/sport-tv-plan/` eintragen und speichern.
4. Links **Project Settings** → **API**: Dort stehen die **Project URL**, der **anon/publishable key**
   (öffentlich) und der **service_role/secret key** (geheim).

### 3. Push-Schlüssel erzeugen
Öffne `https://adto-05.github.io/sport-tv-plan/tools/vapid.html` und klicke auf „Schlüssel erzeugen“.

### 4. Alles bei GitHub eintragen
Repo → **Settings** → **Secrets and variables** → **Actions**:

Reiter **Variables** → „New repository variable“:
- `SUPABASE_URL` = Project URL
- `SUPABASE_ANON_KEY` = anon/publishable key
- `VAPID_PUBLIC_KEY` = öffentlicher Push-Schlüssel

Reiter **Secrets** → „New repository secret“:
- `SUPABASE_SERVICE_KEY` = service_role/secret key
- `VAPID_PRIVATE_KEY` = geheimer Push-Schlüssel

Dann unter **Actions** den Ablauf „Zeitplan aktualisieren und veröffentlichen“ noch einmal starten.
Fertig: Jetzt gibt es Konten und Push.

### 5. Aufs Handy
- **Android (Chrome):** Seite öffnen → Menü ⋮ → „App installieren“.
- **iPhone (Safari, ab iOS 16.4):** Seite öffnen → Teilen → „Zum Home-Bildschirm“ → App von dort öffnen.
  Push geht auf dem iPhone nur so.
- Dann unter **Konto** → „Benachrichtigungen aktivieren“.

Freunde öffnen denselben Link und legen ihr eigenes Konto an.

## Entwicklung
```
npm install
npm test               # Regeln & Zuordnung prüfen
npm run build-data     # Termine laden (braucht Internet)
npx serve .            # lokal ansehen
```
