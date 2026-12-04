# Servis Auto — car service work orders

An internal app for a car repair shop: record who brought which car, what was
agreed, what was actually replaced, and print a signed work order for the client.

It exists to remove the gray area. Every job is written down **before** the work
starts (what the client reported, what was agreed) and closed when the car is
handed over. The printed sheet states the guarantee and says in plain words that
the shop answers only for the work listed on it — so "you broke something else"
has a dated document to argue with.

Angular 21 + Firebase (Firestore, Auth, Hosting). Works as a website and installs
as a phone app (PWA), including offline.

---

## 1. Prerequisites

- **Node.js 22.12+** (you have 22.17 — fine).
- A Google account for Firebase.

> **npm note for this machine:** npm 10.9.2 has a bug that crashes with
> `Cannot read properties of null (reading 'edgesOut')` on this dependency tree.
> Install with npm 11 instead:
>
> ```bash
> npx -y npm@11 install
> ```
>
> Or upgrade once with `npm install -g npm@latest` and then plain `npm install`
> works.

---

## 2. Create the Firebase project

1. Go to <https://console.firebase.google.com> → **Add project**. Google Analytics
   is not needed.
2. **Build → Firestore Database → Create database.** Pick a region close to you
   (`eur3` / `europe-west3`). Start in **production mode** — the rules in this
   repo replace the defaults.
3. **Build → Authentication → Get started → Email/Password → Enable.**
4. Still in Authentication → **Users → Add user**. Create the one account you
   will sign in with. There is no sign-up screen in the app on purpose: accounts
   are created here, by you.
5. **Project settings (gear) → General → Your apps → Web (`</>`)**. Register the
   app (no hosting setup needed here), then copy the `firebaseConfig` object.

## 3. Point the app at your project

Paste the values into [`src/environments/environment.ts`](src/environments/environment.ts):

```ts
export const environment = {
  production: false,
  firebase: {
    apiKey: 'AIza…',
    authDomain: 'your-project.firebaseapp.com',
    projectId: 'your-project',
    storageBucket: 'your-project.firebasestorage.app',
    messagingSenderId: '1234567890',
    appId: '1:1234567890:web:abc123',
  },
};
```

These values are not secrets — they identify the project. Access is controlled by
[`firestore.rules`](firestore.rules), which requires a signed-in user.

Then put your project id in [`.firebaserc`](.firebaserc).

## 4. Run it

```bash
npx -y npm@11 install     # first time only
npm start                 # http://localhost:4200
```

## 5. Deploy

```bash
npm install -g firebase-tools
firebase login
npm run deploy            # builds, then deploys hosting + rules + indexes
```

The first deploy also creates the Firestore indexes the filters need. If you ever
see a console error asking for an index, the link in that error creates it — or
add it to [`firestore.indexes.json`](firestore.indexes.json) and run
`npm run deploy:rules`.

## 6. Install it on a phone

Open the deployed URL in Chrome (Android) or Safari (iOS) → **Add to Home
screen**. It then opens like an app, and keeps working when the shop wifi drops:
changes are saved locally and sync when the connection returns.

---

## How the app is meant to be used

1. **Car arrives** → _New work order_. Pick the client (or create one), pick the
   car, write what the client reported **in their words**, add the parts and
   labour you agreed. Save — the job is now `Dakorduar` / `Договорено` with
   today's date.
2. **Print it and have the client sign it** before you touch the car, if the job
   is one where that matters.
3. **Work finished** → open the job, fill in _work done_, adjust the parts if
   they changed, then **Mark as finished**. That sets the handover date, and the
   guarantee runs from there.
4. **Print the final sheet** for the client.

Everything ever done is on the **Work orders** page, filterable by client, car,
status and date range, with a free-text box that also searches inside part names.
The total of whatever you filtered is shown at the top.

### Appointments (Terminet)

Built for taking a booking while the client is still on the phone:

1. **Terminet** → tap the time (or **+**). Type a name, a phone or a car — any
   one of them is enough — and what it is for. Save.
2. A **regular client** comes up as you type their name; tapping them fills in
   the phone and shows their cars, and a client with one car gets it picked
   automatically. Someone new is just typed in — nothing is added to the client
   register until the car actually arrives.
3. Several cars can be booked at the same time.
4. **The car arrives** → tap the booking → **Start work order**. The work order
   opens with the client, the car and the complaint already filled in. For
   someone booked by name only, it offers to add them (and their car) to the
   register on the spot — choose the language their sheet should print in.
   The booking is then marked _Arrived_.
5. Didn't come? **Didn't come** on the booking keeps a record; **Delete** if
   they called to cancel.

Today's bookings are on the home screen; tapping one opens it. Opening hours
and the length of a row (15 / 30 / 60 minutes) are in **Settings**. On a phone,
Settings is the gear on the home screen.

### Languages

The app chrome is in Albanian, Macedonian or English — your choice, in Settings.

**The printed work order is in the client's language**, set per client. An
Albanian client gets an Albanian sheet, a Macedonian client a Macedonian one,
whatever language you are using the app in. The print screen has an override
selector for the odd case.

### Guarantee

Fixed at 1 month on replaced parts, configurable in Settings. The month is
stored _on each job_, so changing the setting later never rewrites what an old
printed sheet promised. Jobs still inside their guarantee show a badge.

---

## Data model (Firestore)

| Collection     | What it holds                                                                                                                      |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `clients`      | name, phone, **language**, note                                                                                                    |
| `vehicles`     | plate (+ normalized key), make, model, year, VIN, owner (`clientId`)                                                               |
| `jobs`         | the work order — see below                                                                                                         |
| `appointments` | bookings: day (`yyyy-MM-dd`), time (`HH:mm`), free-text name/phone/car, optional links to a client, car and the job opened from it |
| `parts`        | remembered part/labour names with their last price, for autocomplete                                                               |
| `counters`     | per-year sequence behind work order numbers (`2026-0001`)                                                                          |
| `settings`     | one `shop` doc: name, phone, address, currency, guarantee months                                                                   |

A job **copies** the client and vehicle details onto itself (name, phone, plate,
language). That is deliberate: a printed work order is evidence of one day, and
must not change because the client later switched phone number or sold the car.

Job fields worth knowing:

- `complaint` — what the client said was wrong.
- `workDone` — what was actually done.
- `note` — internal only, never printed (e.g. "client refused to replace the
  second disc").
- `items[]` — each line is a `part` or `labor` with qty, unit price, amount.
- `status` — `agreed` → `done`, or `cancelled`.
- `agreedAt`, `doneAt`, `guaranteeUntil`.

Appointments are deliberately loose — free text first, links second — because
the point is to take a booking in seconds. They are never printed; the work
order opened from one is still the record. The day is a plain string rather
than a timestamp, so a 09:00 booking cannot shift to another day across a
timezone or daylight-saving change, and only a single-field range on `day` is
queried, so no extra index is needed.

## Project layout

```
src/app/
  core/
    firebase.ts          Firebase init (offline persistence on)
    guards.ts            auth / guest route guards
    i18n/                runtime dictionaries (sq, mk, en) + I18n service
    models/models.ts     every domain type
    services/            auth, clients, vehicles, jobs, appointments, parts, settings, toasts
    utils/format.ts      dates, times, money, plate keys, month arithmetic
    utils/schedule.ts    schedule rows: opening-hours slots, grouping bookings into them
  features/
    auth/ dashboard/ clients/ jobs/ schedule/ settings/
  shared/shell.*         sidebar on desktop, bottom nav on mobile
```

Angular's built-in i18n is not used, because one build has to render the UI in
one language while printing a client's work order in another — per-locale builds
cannot do that. The dictionaries are plain objects in
[`src/app/core/i18n/translations.ts`](src/app/core/i18n/translations.ts); a test
fails if the three languages ever drift apart.

## Tests

```bash
npm run test:ci
```

They cover the parts that are expensive to get wrong: money and totals rounding,
guarantee date arithmetic (including 31 January + 1 month), plate normalization,
schedule rows (several cars per slot, bookings outside opening hours, Monday-first
weeks across month ends), and that all three dictionaries stay in sync.

## Things deliberately left out

- **No client logins.** Clients get paper, not accounts.
- **No photos.** Easy to add later (Firebase Storage) if "you scratched it"
  becomes the next argument.
- **No invoicing/VAT.** Prices are recorded, but this is not an accounting tool.
- **One user.** The rules allow any signed-in account; to restrict to specific
  people, see the comment at the top of [`firestore.rules`](firestore.rules).
