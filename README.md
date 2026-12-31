# Gather: wedding planner

<!-- Don't edit the badges when versions change. The release PR writes the new
version into the release badge (release-please-config.json); the others read
their values live (GitHub Actions, SonarQube Cloud, package.json on main).
Keep the release badge in the static/v1 form: in the badge/release-v1.2.3-blue
form, release-please takes "-blue" for part of the version. TypeScript is
installed under an alias (@typescript/native), so its badge pulls the version
out of that line with a regex. -->
[![CI](https://github.com/1red0/gather/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/1red0/gather/actions/workflows/ci.yml?query=branch%3Amain)
[![Release](https://github.com/1red0/gather/actions/workflows/release.yml/badge.svg)](https://github.com/1red0/gather/actions/workflows/release.yml)
[![Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=1red0_gather&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=1red0_gather)
[![Coverage](https://sonarcloud.io/api/project_badges/measure?project=1red0_gather&metric=coverage)](https://sonarcloud.io/component_measures?id=1red0_gather&metric=coverage)
[![Latest release](https://img.shields.io/static/v1?label=release&message=v4.0.0&color=blue)](https://github.com/1red0/gather/releases/latest) <!-- x-release-please-version -->
[![Deployed on Vercel](https://img.shields.io/badge/Deployed-Vercel-black?logo=vercel)](https://gather-wp.mrred.net)
[![Architecture diagram](https://gitdiagram.com/diagram-badge.svg)](https://gitdiagram.com/1red0/gather?utm_source=readme&utm_medium=badge)

[![Next.js](https://img.shields.io/github/package-json/dependency-version/1red0/gather/next?label=Next.js&logo=nextdotjs&color=black)](https://nextjs.org/)
[![React](https://img.shields.io/github/package-json/dependency-version/1red0/gather/react?label=React&logo=react&color=149eca)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/dynamic/regex?url=https%3A%2F%2Fraw.githubusercontent.com%2F1red0%2Fgather%2Fmain%2Fpackage.json&search=%22%40typescript%2Fnative%22%3A%20%22npm%3Atypescript%40%5C%5E%3F%28%5Cd%2B%5C.%5Cd%2B%29&replace=%241&label=TypeScript&logo=typescript&color=3178c6)](https://www.typescriptlang.org/)
[![Node.js](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2F1red0%2Fgather%2Fmain%2Fpackage.json&query=%24.engines.node&label=Node.js&logo=nodedotjs&color=5fa04e)](https://nodejs.org/)
[![Database](https://img.shields.io/badge/database-SQLite%20%7C%20PostgreSQL-4169e1?logo=postgresql&logoColor=white)](#)
[![License](https://img.shields.io/github/license/1red0/gather)](LICENSE)

A private web app for planning weddings, each kept apart from the others: guests and their RSVP links,
the ceremonies and the reception, seating, vendors, budget and PDF exports.
It is built with Next.js 16 and React 19, has a JSON API under `/api/v1`, and
runs on **SQLite** locally or **PostgreSQL** in production.

Every page works on a phone and has a light and a dark theme. There a guest is one
short row that a tap unfolds, the add button floats in reach of a thumb, and
downloads are behind the ⋯ button.
The interface is in Romanian by default, with an RO/EN switch in the sidebar, on
the sign-in page and on RSVP links (remembered in a cookie).

## Home page and demo

Signed-out visitors get a public home page, in Romanian at `/` and in English at
`/en`: what the app does, a guest's invitation that plays and can be answered, all
the invitation drawings, and pictures of the app. Visitors can pick light or dark,
the colours, the decorations, the letters and the material there; the demo opens the same way. The
pictures in `public/home` have the usual look in every theme and palette; once a visitor picks
another look, letters or material, the demo's real screens load over them in frames
(`LiveScreen`), which is why `/demo` may be framed by this site and nothing else may. Whoever is signed in goes from `/`
to their wedding.

`/demo` is the whole planner with an invented wedding, for trying it without an
account. `src/features/demo/model/demo.ts` answers for the API in the visitor's browser, so
nothing is sent or stored and a reload starts over. RSVP links, receipts, members and
the CSV downloads need an account.

`pnpm home:pictures` takes the pictures in `public/home` again, from the demo, with
the app running (`E2E_CHROMIUM_PATH` picks another Chromium than Playwright's).

## Install it as an app

The planner can be installed: in Chrome or Edge from **Settings → Gather as an app**, on
an iPhone or iPad with the browser's Share button and **Add to Home Screen**, on a Mac
with Safari's **Add to Dock**. It then opens from its own icon, without the browser's
bars, at the dashboard. On an iPhone the Home Screen app has a sign-in of its own, so
people sign in once more there. Guests' invitations, invite links and the demo don't
offer it (`INSTALLABLE` in `src/shared/site.ts`; the manifest is `/manifest.webmanifest`).

It needs the internet. Without it, a small service worker (`/sw.js`, from
`src/features/planner/server/service-worker.ts`) shows a page that says so and opens the planner again when
the connection is back. It saves no pages, no data and no old version of the app on the
device, and leaves RSVP links, invite links and the API alone. The installed app loads
again when it is opened after more than 30 minutes, unless something typed isn't saved yet.
In every browser, coming back to an open page brings its data up to date by itself; with a
form open, or something not saved, once that is done.

In the iPhone's Home Screen app, PDFs, CSVs and receipts open through the share sheet:
iOS gives no way back to the app from a file opened there.

## What it does

### Dashboard

The whole wedding at a glance: guests on the list and RSVP answers (adults and
children), how many are seated and who still needs a table, confirmed menu
counts (standard, vegetarian, children's), the estimated budget, and the next
tasks and vendor payments that are due. **New answers** lists who answered on their
link in the last 7 days, with their message and what they can't eat. A **Children and parents** panel lists
each family with their children and menus, and exports to PDF or CSV.

### Guests

- Each guest has a type (bride, groom, godparent, family, friend), a side
  (bride's, groom's, both, none), a menu, a phone number, a table, a money gift
  and private notes that guests never see. **Allergies or diet** (up to 200
  characters) is for the restaurant; the guest sees it on their link and can change it.
- **Plus-ones** are guests of their own: pick someone already on the list or
  add a new person. They share their guest's type, side, table and RSVP, and
  can be unlinked later. When the two had different answers, the form asks which
  one they keep. The bride and groom are added as a pair.
- **Adding many**: "Save and add another" keeps the form open with the type,
  side, menu and ceremonies of the guest before. The menu starts as standard. A
  name that is on the list already is asked about before it is added again.
- **Importing a list**: paste names from a chat or a note, cells copied from a
  spreadsheet, or open a CSV file (the app's own guest list too). Gather finds
  the columns, phones, plus-ones and children, shows everyone before adding them,
  and leaves out who is on the list already until you tick them. What it doesn't
  understand goes to the guest's notes. The whole list is one change, with one undo.
  "Vezi exemplu" gives a filled example file to look at or to start from.
- **Changing several**: "Pick guests" puts a box before each name. Set the
  answer, side, type, table or a ceremony of everyone picked, or delete them.
  Plus-ones follow, except when deleting. It is one change, with one undo; the
  table takes all of them or nobody. The couple and godparents are changed one by one.
- **Children** are not on the guest list but each takes a seat at their
  parents' table and counts in every total. Each child has a menu (children's,
  standard or vegetarian). A guest and their plus-one bring at most 10 together;
  two guests with more between them can't be linked until the number is lowered.
- **Gifts**: a couple gives one gift, recorded on the guest who brings the
  plus-one, in lei, in euros or both. The bride and groom have none. "Write down
  gifts" on the Budget page takes the envelopes one after another: a name, an
  amount, and on to the next.
- The list shows 25 guests at a time: the bride, the groom and the godparents
  first, then everyone else. A button under the list shows them all at once.
- Search plus filters by type, side, RSVP, menu, table, plus-one, children,
  RSVP link state, phone and gift. A phone number is found however it is
  written. CSV export of the list.
- What is searched, filtered and sorted, on every list, is kept in the page's
  address, so a reload, Back and a shared link show the same. What is typed in
  the search box goes after the `#`, which browsers don't send to the server.
- A guest whose answer changes stays in place, faded, until another filter is
  picked; the message names them and offers Undo.
- **PDF** export, after asking which list: everyone from A to Z with their table (the
  groom, the bride and the godparents first, in a small part of their own, then
  everyone else; who hasn't answered has a `*`, who declined is left out), everyone
  with their answer and phone, or only the guests the page shows now, in its order,
  with the same.
- Here and on the other pages, a file says whose wedding it is and when, in its name
  (`lista-invitati-ilinca-matei-28-mai-2027.pdf`) and, in a PDF, under the title and at
  the foot of each page. After a download a message names the file; on a phone it has a
  button that opens it or sends it on.
- **Descarcă tot** (Download everything), in Settings, in a wedding's menu on the Weddings
  page and in the question before a wedding is deleted, makes one ZIP in the browser: the
  guests, the seating, the children, the tables, the suppliers, the payments (made and
  planned), the to-do list and the day plan as CSV files, and every receipt, contract and photo in a
  folder named after what it is for. Prices, payments and files are in it only for who may
  see them.
- Here and on the other pages, the CSV and PDF buttons are off while their file
  would have nothing in it.

### RSVP links

Each invitation gets a private link that the guest opens without an account. The
link button on the guest list opens a message that is ready to send, in Romanian or
English: on WhatsApp, in the guest's own chat when their phone number is on the list;
with the phone's share button; or copied, with or without the words. What you change in it is there
for the next guests too, until you leave the page. The **Invitation** page lists who still
has to be sent theirs, who has it and who answered (also those whose answer you
noted), each pair once. A guest counts as sent once their message or link was sent,
copied or shared from there. It greets them by name, shows the date, time and map link
of every venue they are invited to, and lets them:

- answer yes or no: one no declines everything, and after a yes they answer for
  the party and for each ceremony they are invited to;
- say who comes when two people are invited: both, one of them, or nobody.
  The one who stays home is marked "no" (everywhere) and unpaired, but stays
  on the link, and the two are paired again when both come;
- choose their menu (and their partner's) and write allergies or a diet for each;
- name a plus-one with their menu and what they can't eat, if they come alone (also instead of the
  partner the couple invited them with); a first name is enough;
- say how many children they bring and pick each child's menu.

Sent before everything is answered, the form goes to the first question that is
missing and marks it. It doesn't ask who of them goes to which place: a hint says
to write that in the message.

On the same page you choose what RSVP links open with. Write your names and,
if you want, a few words; then tap one of the eleven drawings to watch it as
one guest or as two get it, see the form that follows (nothing is sent from
there), and choose it. "No invitation" (the default)
opens the form directly. It can be undone.
A phone for questions, written below, is shown on every RSVP link, or on none while
it is empty.

Before the form, the link can open with an animated invitation the couple picks
on the Invitation page: their names, the date, a greeting and a short message, in one of
eleven drawings. The guest taps on to the form, and can watch it again from there.
The form
and the thank-you carry on the same drawing: the cats sit on their edge, or
leaves, flowers or hearts grow along it. Someone who has already answered goes
straight to their answer, with a button that shows the invitation again. When the
couple set the answer by hand (a yes on the phone), the invitation still opens
first, and the page then says what the couple noted instead of thanking for it.

The page opens in Romanian, or in English on a phone that is set to another
language and is abroad; `?lang=en` (or `ro`) at the end of the link decides it, and
the guest's own choice with the RO / EN switch wins.

Whoever comes finds "Add to calendar" under each place they said yes to, with the
day, the hour and the address, and the couple's phone for questions once it is
written on the Invitation page.

While the date or the place is missing, the page says that they will follow on the
same link. On the wedding day it says "see you today" with the places first, and
afterwards it thanks whoever came. A link that is cut or no longer valid says so,
and one that couldn't be loaded can be tried again.

They can answer, and change the answer, until 30 days before the wedding. After
that the link only shows the answer the couple has, with a note asking the
guest to tell the couple if something changed (or, if they never answered,
whether they come); the couple can still set answers in the guest list. When the guest
left a message, a question shows it and asks whether to keep or delete it. The bride, groom
and godparents get no link: their answer is always yes. The guest list shows
who has a link and who replied online.

### Event and venues

- **Venues** come in three types: the restaurant (menu prices per person,
  children's menu price, drinks priced as an open bar or an estimated average
  per person, capacity, contacts), the church and City Hall (an optional fee).
  Each has an address and a Google Maps or Waze link. When more people come, or
  may still come, than the restaurant holds, the venues, the event page and the
  dashboard say so, children included.
  With an estimated drinks price you can also enter the final price of all the
  drinks: the venue then shows the real price per person (for the guests who
  replied yes) next to the estimate, and the budget uses the final price.
- The **Event** page sets the date and time of the party at the restaurant and,
  optionally, of the religious ceremony at the church and the civil ceremony at
  City Hall. Everyone goes to the restaurant; for each ceremony you tick which
  guests are invited, one by one or everyone shown (all, a side, family or
  friends) at once. When everyone is ticked, a new guest starts ticked too.
  A ceremony can also be held at a restaurant, the party's or another one.
  Plus-ones follow their guest, and the couple and godparents are at both
  ceremonies. A preview shows what guests see.
- A new date for the party asks what goes along with it: ceremonies on a day of
  their own, due dates still ahead, and asking the guests again. It is one change,
  with one Undo, and the RSVP links say what the date was until each guest answers.
- **Day plan**, from the Event page, has the wedding day hour by hour: what happens, where and
  who is in charge, among the ceremonies and the party. It downloads as a **PDF** for the vendors
  and whoever helps.

### Seating

Guest tables of 2 to 15 seats (10 unless you pick another number), plus one
parents table and one wedding party table (4 seats unless changed, also 2 to
15; the couple and godparents always sit at the wedding party table, and a
new wedding party table seats them at once). A new wedding starts with its
wedding party table, which you can change or delete; adding or editing the couple
or a godparent makes it again if it is missing. The wedding party table is
always listed first and the parents table second, whenever they were added.
Each table has a number: the wedding party table is always table 1, and the
others get the lowest free number or one you choose (no two tables share one).
"Several tables" adds up to 50 that are all alike in one go ("12 tables of 10"),
and one Undo takes them back. The room can be drawn before there is any table or
guest: its size, the dance floor, the stage and the doors. On the seating plan
you drag guests onto tables, or tap a guest and then a table on a phone.
The search finds guests who have a table too and shows it on the plan; a guest's
table in the guest list opens it as well. In a table's panel on the plan you seat
someone there, or pick a guest to move elsewhere. Two families can swap seats, also
between full tables: drop one on the other, or use "Swap seats". "Pick more guests",
or Ctrl or Shift and a click, picks several, who then go to a table together, as one
change. If the wedding party table was deleted, a line says so and brings it back.
Plus-ones and children move with their guest, and full tables refuse them,
also when someone else gave away the last chair a moment ago. A guest who said no
takes no chair. An RSVP answer is always accepted, even when it brings more people
than the table has chairs; the dashboard then names the table and who answered last. The
plan downloads as a **PDF** (the room plan, a list to set the room up from with how
many tables and chairs and where each thing goes, each table, who still needs a seat,
and a list by last name to find a seat) or as CSV. For the kitchen, allergies and
diets are listed on the PDF's first page and under each name at their table, and have a
column in the CSV.

The **room plan** shows the tables in the room, seen from above, drawn to scale
from their seats (round by default, the wedding party at a long table facing
the room). It moves like a map: drag the empty floor to look around, zoom with two
fingers or with Ctrl and the mouse wheel, and give it the whole screen with one
button (a phone turned on its side does so by itself). It opens where you left it.
The arrows over the plan (or Ctrl+Z and Ctrl+Y) take back what you changed on the
page since you opened it, one step at a time, and do it again; Escape puts back
what you are dragging.
Drag tables to move them (on a phone, hold one until it lifts), or use the keyboard: the arrows go from table to table, Space
picks one up and puts it down. Turn long tables,
switch a table between round and long, and drop guests from the list onto a
table. Set the room's size and add the dance floor, stage, DJ, bar, buffet, cake
table, candy bar, salt bar, gentlemen's corner, photo corner, entrance, walls and
round or square pillars (drawn without a name, to shape the room) or anything else,
each with its own size and label. The panel of a table or an item has its exact place
in metres, to type from the venue's sketch, and "Duplicate" (Ctrl+D) for another one
like it. Pick several tables with Shift and a click, with a box drawn with Shift, or with
"Pick several", then move them together, or put them in a row, in a column or at equal
spaces. While something moves, lines show what it stands in line with, where it also
catches, and how many metres are free around it. "Preset layouts" shows ways to lay
them out, each drawn before anything moves: around the dance floor, in straight
rows or staggered. On a phone the plan itself shows them, one at a time and as
wide as the screen. Choose whether it places only the tables without a place yet,
the ones you pick, or all but the locked ones; a table is locked in its place
from its panel. Each way says how many tables fit, how wide the aisles are and,
when some don't fit, what would help. The couple sits by the stage or at a wall
with the parents beside them, and the entrance and the front of the stage stay
free. Tables without a place wait beside the plan.
What overlaps, sticks out of the room or blocks the entrance is marked and
listed by name, with the narrowest way between two tables. When the room gets
another size, doors and whatever stands at a wall stay at that wall and nothing
is left outside. Every move is in the history and can be undone.

### Budget

Estimated costs from everything that is priced: the restaurant (menus for
everyone who said yes, children included, plus drinks), the church and City
Hall fees, attire, decor (unit price × quantity), entertainment and
photo/video. For each vendor it shows what is paid, what is still owed and the
next due date, then the gifts received and gifts minus costs. The pages of the
venues, vendors and expenses show what is left to pay on each one too.

What is still to pay can be planned: instalments with a date and an amount each,
and a date for the rest. The dashboard, the calendar and the Budget page show each
on its day, with an **I paid** button that has the amount and today's date filled in
and asks when the next payment is once the last known date has come.

A vendor is asked, offered, booked or turned down. Only booked ones count in the
budget, the payments and the restaurant's team menus, so several offers can stand
side by side; what was already paid for an offer counts as spent.

Each venue, vendor and expense has its own currency, RON or EUR: the one it
must be paid in. Payments are entered one by one with their date, amount and
currency, and each counts at the BNR rate of its day. What is left to pay is
therefore fixed in the item's currency: 500 EUR with half paid in RON leaves
250 EUR, whatever the rate does afterwards. A payment can be added
only once there is a price above 0: any menu or drinks price for a restaurant, a
fee for a church or City Hall. Totals over both currencies use
today's rate, unless the item has one of its own: it can be converted at the
BNR rate of a chosen day, such as the day the contract was signed. What is left
to pay follows the item's rate, or can be given today's or another day's. What
was paid always shows at the rate of its day, so a cost can differ from what is
paid plus what is left. The **PDF** export shows the chosen currency, with the other one
beside each amount.

The page and the dashboard show two figures, each with how many guests it
counts. The **budget so far** is for the guests who said yes. The **estimated
value** also counts those who haven't answered, with their children and menus;
those who said no are in neither. A payment that grows with the guests says for
how many it is.

One venue of each type counts in the total: the one picked for the event, or
the first one added until one is picked. When there are several restaurants,
churches or City Halls, the page compares them: how many each holds, a
restaurant's price per person, what each would cost, what is already paid, and
what the whole wedding would cost with it. The restaurants can be compared for a
number of guests you type, before the invitations go out. Picking one there, or on the venues page,
is the same as picking it on the event page. The venues page marks the ones
picked, and after adding the first of its type it asks whether it is the one.
With a ceremony held at a restaurant, no church (or City Hall) counts, and the
restaurant's menus count only if the party is there too. Money already paid to a venue that isn't picked still
counts as spent.

The Budget page starts with what is paid, what is left and the next payment. An
item opens its payments right there. On phones a payment takes two lines, and
what is paid, the comparison and the calculations stay folded until asked for.
A list longer than 25 comes in pages.

A **total budget** can be set for the whole wedding, in RON or EUR. The page
then shows it next to the two figures, with what the estimate leaves of it or by
how much it is over; the dashboard and the PDF say it too. A budget in EUR
is compared at today's rate.

The RON / EUR switch in the menu changes the amounts on every page, and is
remembered in that browser. Euro amounts use the National Bank of Romania's
(BNR) rate of the day, kept in the database; if BNR can't be reached, the
European Central Bank's.

### Receipts and photos

Every venue, vendor and other expense can hold files (contracts, offers,
invoices), and so can each of its payments (the receipt). Add photos (JPEG,
PNG, WebP or an iPhone's HEIC), PDFs and Word documents, up to 8 MB each, or
take a photo on the spot from a phone. Photos are made smaller before they are
sent, and HEIC ones become JPEG so they open everywhere.

Files are private. Only accounts allowed to see receipts get them, or even see
that they exist: admins always, the others when an admin allows it on the
Members page. A removed file can be brought back from the history for
30 days, or for less if the space for files runs out. "Delete permanently"
deletes it from the storage at once instead, and nothing brings it back; only
its name stays in the history (and the file in any backup made before).

Each wedding can keep 128 MB of files. Its admins see in Settings how much is
used, how much remains and who to write to for more. The master account can give
a wedding another limit, and change the total for all of them, on the Weddings page.

### Vendors and to-do

Separate lists for attire (bride, groom, shared), decor (flowers, lighting,
tableware, furniture), entertainment (music, objects) and photo/video, each
with the supplier's name, phone and email, price, payments, due date and notes.
Tapping a phone number, an email or a website calls, writes or opens it, for
venues, vendors and guests alike. The to-do list tracks tasks with deadlines, with
an hour when there is one, and who does each one, in three parts: still to do (by
month), late and finished. It can show only yours, or somebody else's. The dashboard
shows what is overdue or coming up. "Add the usual list" puts what most couples have
to do on it, from booking the church to the papers for City Hall, with dates counted
back from the wedding.

A new wedding's dashboard starts with its first steps: the date, the restaurant, the
guests, a link for your partner, the invitation and the to-dos. Each ticks itself off,
and the list goes once all are done or somebody hides it.

### Calendar

Every date of the wedding, past and coming, a month at a time: the ceremonies and
the party, the last day guests can answer their RSVP link, to-dos, payments due and
payments made. The arrows go from month to month and a date field goes straight to
any day. Each kind can be hidden. Picking a day lists what is on it; from there a
to-do is ticked off or added on that day, and any item opens for changes. With a
mouse, a to-do or a payment due is dragged to another day.

"In your calendar" makes a private link that the calendar on your phone or computer
follows: the ceremonies, the party, the last day for answers, the tasks left and, for
members who see the budget, the payments left, without amounts. Each member has one
link, view-only members too; it is shown once, a new one stops the one before, and it
stops by itself when they leave the wedding or it is cancelled.

### History

Every change is recorded with who made it, including answers that came through
RSVP links. The page lists them by day; search by name, or show only what one person
changed, or only guests, their answers, tables, money, tasks or the event. A guest's form
has a link to everything about that guest. Any change can be reverted there as long as the records have not changed
again since; otherwise the page says what changed and marks the newer change to revert
first. Nor is a change reverted when it no longer fits: a plus-one who comes with
someone else now, a table whose number another table has, a table or venue deleted
since. Bringing back a deleted venue puts it back on the event too.

Guests are the exception: deleting one asks first (and, for a pair, whether the plus-one
goes too or the two are separated and the other stays),
because everything about them is erased at once, from the history as well. What is
left is who deleted how many guests, and when. Changes that also involved other
guests stay, with "(deleted guest)" instead of the name, and can still be reverted.
The same happens to a plus-one named on an RSVP link who no longer comes, and to a
guest whose adding is reverted. Backups made before still hold them.

### Weddings

An account can be a member of more than one wedding, with a role of its own in
each. Every wedding has its own guests, vendors, history, colours and members,
and nobody but the [master account](#master-account) sees anything of a wedding
they aren't a member of.

The open wedding's name is at the top of the menu and leads to the Weddings page,
which lists the ones you made ("My events") and the ones you were added to
("Shared with me"), each as a card with its colours, its day and how far away it
is. The less used actions (rename, leave, delete) are in the card's ⋯ menu. Anyone can make a new wedding there, view-only members
included; they become its admin. Each tab of the browser keeps
its own wedding, also when it is reloaded, so two can be open side by side; a new
tab shows the one opened last. With several weddings, the tab's title says whose it is.
Someone taken out of a wedding while it is open is told so, over the page they were on. After signing in, someone in several
weddings chooses which to open.

An account can own up to 3 weddings, unless the [master account](#master-account) says
otherwise; those shared with it don't count. At the limit it can't make another or be
handed one, until it deletes one or hands it over. The app then says who to write to for
more: the contact in the privacy notice.

Any admin can rename a wedding. It belongs to whoever made it, until they hand it
over to another member. The owner always stays one of its admins, and only they
can delete it, by typing its name: its whole plan, receipts and
history go for everyone, for good, and its RSVP links stop working. The others can
leave it. (If the owner's account is deleted, any of its admins can delete the
wedding or say who it belongs to.) An account that isn't in any wedding, like one just made on the
sign-up page, can still sign in and make one.

When a wedding no longer takes place, its owner cancels it from the same menu. Guests
who open their link then read that, nobody can change the plan, and every member can
still look at it and download it. It is deleted once 30 days have passed, the next
time anyone opens the app; until then the owner can take the cancelling back.

### Members

What follows is about one wedding.

Admins invite people, choose what each may do and remove them, all from the
Members page. Nobody else sees that page, and it shows only the people of this
wedding. There are three roles, and an admin can give any of them:

| Role | What they can do |
| --- | --- |
| Admin | Everything, including the members, the budget and all receipts |
| Editor | See and change the whole plan |
| Viewer | See the plan and download its exports, change nothing (for the godparents). Records open as a card to read, the dashboard starts with finding someone's table, and a line above every page says who to ask for more |

Editors and viewers can also be allowed to see receipts, and editors to add and
remove them; both are off until an admin turns them on.

Who sees the budget and the gifts is chosen in the same place. It starts on for a
new editor and off for a new viewer, and the admin can change it either way.
Without it there is no Budget page, and prices, payments and the guests' gifts are
missing everywhere else too: on the dashboard, in the calendar, the lists, the
history and the CSV of the guest list. The server leaves them out of its answers
and refuses changes to them, so a member without it can still edit everything else.

"Invite by link" makes a link for the role the admin picks. Whoever opens it
first signs in or makes an account and is then a member. A link lets in one
person and works for 7 days; it is shown once, to be sent to the person. Links nobody used yet are
listed under the members and can be cancelled. A link also stops working when
the admin who made it no longer manages the wedding.

The [master account](#master-account) can also add someone by username: a new account
gets a temporary password, shown once, which works for 30 days, and its person
chooses their own when they first sign in. For a username that exists, the app
asks if it is the person you mean. Only it can give a member a new password.

Removing someone takes them out of the wedding; their account stays. The first
account is always an admin. Admins can't change their own role or remove
themselves, nor the wedding's owner, so there always is one.

To hand the wedding over, its owner chooses "Hand it over" in its menu on the
Weddings page, picks a member who has already chosen their own password, and types
the wedding's name. That is only an offer: nothing changes until the other person
accepts it on their own Weddings page, and either of them can end it before that.
The whole plan, the members and the RSVP links stay as they are. The new owner
becomes an admin, and only they can hand it back; the one before stays an admin and
can leave from the Weddings page. The master account hands a wedding over at once.

### Master account

One account manages everything, whichever wedding it belongs to and without being
a member of any. For it:

- the Weddings page also lists all the other weddings; it can open, change, rename,
  hand over and delete each of them, as an admin with access to all receipts;
- the Weddings page also shows how much space receipts take in all, how much is left, and
  how much of it isn't given to a wedding yet. It changes each wedding's limit (saying how much that one
  can be given) and the total, which has to stay below what the plan at Vercel allows;
- "All accounts", under the open wedding's name in the menu, is a page of its own with
  everyone who can sign in and the weddings they are in. It can make accounts, let them into any
  wedding and choose their role there, take them out again, replace anyone's password with a
  temporary one, and block or delete accounts. The weddings of a deleted account stay; when one would have no admin left, the app asks
  who takes it over;
- a blocked account is signed out everywhere and can't sign in, with a password or with Google,
  until it is unblocked. The invitation links it made stop working for good; its weddings and
  their other members aren't affected. Its username and email stay taken, while someone whose
  account was deleted can make a new one;
- "All accounts" also shows how many weddings each account owns, and changes how many it may
  own: the usual number, or another for one account. A lower limit takes no wedding away.
  The master account has no limit, and can hand a wedding to someone who is at theirs.

What it changes in a wedding is in that wedding's history, under its name where it is a
member and as "Master account" elsewhere. It isn't
among a wedding's members unless it was added. No admin can replace its password or
delete it.

The admin of a server that had accounts before this existed is its master account.
On a new server it is the first person to sign in. `pnpm user:master <name>` gives
the role to another account; it can't be left with nobody.

### Settings

In groups: the wedding's own (colours, the app's look,
lettering and material, for admins its storage, and a copy of the whole plan) for those who can edit, then what each person sets for
themselves, view-only accounts included, and last what only the master account sets:

- **Appearance:** System (the default, follows the phone's or computer's light or
  dark mode), Light or Dark. It is remembered on that device, on every
  page. The same choice sits beside the RO/EN switch in the menu, on the
  sign-in page and at the top of each guest's RSVP page.
- **Gather as an app:** a button that installs it, or the steps for this browser
  (see [Install it as an app](#install-it-as-an-app)). Hidden in the installed app.
- **Wedding colours:** green (the default), blue, red or orange, each with a
  light and a dark version. Whoever can edit the plan picks them; the choice is
  saved on the wedding, so it changes the app for everyone, the RSVP pages and
  the PDFs. It applies at once and can be undone.
- **The app's look:** vines and growing numbers (the default), vines, heart
  leaves, growing numbers, Save the Date or plain. It decorates every page of
  the app, the sign-in page and the PDFs (plain keeps those plain too); growing
  numbers draws seats, yes answers and costs as plants in place of bars. Saved on the wedding for everyone, applied
  at once, and can be undone. Guests' pages keep their own invitation.
- **The app's lettering:** how much is in calligraphic letters, with any look:
  nothing, the titles, the headings and the lines under titles too, or all text. In
  the PDFs only the titles follow it. Saved and undone like the look.
- **The app's material:** smooth, or a soft watercolour paper painted in the
  palette's own colours, with any look. On screens only, not in the PDFs. Saved
  and undone like the look.
- **Email:** add or change yours. Nothing is sent to it; it only keeps a second
  account from being made with it (see [Emails](#emails)). With a Google account
  linked it is that one's and can't be changed here.
- **Google account:** link one, after typing your password, to sign in with it
  from then on; the password keeps working. Unlinking needs a password, so there
  is always a way to sign in. Only shown when the server is
  [set up for Google](#sign-in-with-google).
- **Change password:** keeps you signed in and signs every other device using
  the account out. Someone who made their account with Google chooses their first
  password here, after confirming with Google that it's them.
- **Delete your account:** for good, after typing your password (or confirming with
  Google, without one). For each wedding you own you choose who takes it over, or that
  it is deleted for everyone, with its receipts: the app then names who loses the plan
  and asks for the wedding's name. Whoever takes it over becomes its admin, and its
  owner unless they already own as many weddings as they may. One with nobody else in
  it is always deleted. You leave the weddings of others. The
  master account can't be deleted; `pnpm user:master` gives that role to another first.
- **Contact in the privacy notice** (the master account only): the name of who is
  responsible for the app and the email to write to. Everyone can read them in the
  [privacy notice](#privacy-notice); a change shows at once.
- **The app's API** (the master account only): opens the [API reference](#api).

### Privacy notice

`/privacy`, open to everyone, says what the app does with personal data, for
GDPR: what is kept about accounts, guests and suppliers, why, who sees it, for how
long, what stays in the browser, and what people can ask for. Sign-in, sign-up,
invitation and RSVP pages and the Settings page link to it. It describes the app
at gather-wp.mrred.net (Vercel, Neon in Frankfurt, Grafana Cloud): change it if you host
the app elsewhere.

There is no button for some of what it offers: whoever runs the app answers those
requests by hand. Deleting a guest erases everything about them, the
[history](#history) included.

## Run it locally

Requirements: Node.js 26 and pnpm.

```bash
pnpm install
pnpm dev
```

With no configuration the app uses a SQLite file at `data/wedding-planner.db`,
and the schema is created on the first request. Create an account, which becomes
the admin, then open <http://localhost:3000> and sign in:

```bash
pnpm user:add anna          # asks for the password (at least 10 characters)
```

### Use PostgreSQL locally

```bash
cp .env.example .env.local
# in .env.local (generate the password with `openssl rand -hex 24`):
# POSTGRES_PASSWORD=<your-password>
# DATABASE_URL=postgres://wedding:<your-password>@localhost:5432/wedding_planner
pnpm db:postgres            # starts PostgreSQL 18, production's version, in Docker
pnpm dev
```

`GET /api/health` shows which database the app is using.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | SQLite at `data/wedding-planner.db` | `postgres://…` for PostgreSQL, or `file:./path.db` for SQLite. `POSTGRES_URL` is used if `DATABASE_URL` is not set. |
| `DATABASE_AUTO_MIGRATE` | `true` | Apply pending migrations on the first request. Set to `false` to migrate only with `pnpm db:migrate`. Vercel previews never migrate on their own, because they use the production database; set it to `true` for the Preview environment only if previews have a database of their own. |
| `DATABASE_POOL_MAX` | `3` | Maximum PostgreSQL connections per server instance. |
| `BLOB_READ_WRITE_TOKEN` or `BLOB_STORE_ID` | not set | The private Vercel Blob store for receipts and photos. Vercel sets it when the store is connected to the project. Without either, files go to `ATTACHMENTS_DIR`. |
| `ATTACHMENTS_DIR` | `data/attachments` | The folder for receipts and photos when there is no Blob store. |
| `ATTACHMENTS_MAX_TOTAL_MB` | `900` | New files are refused above this total, to stay inside Vercel Blob's free 1 GB. Used until the master account sets a total in the app. |
| `SUPPORT_EMAIL` | not set | The address that a wedding's admins, and anyone whose upload doesn't fit or who is at their limit of weddings, are told to write to for more. Without it they are told to ask whoever runs the app. The public [privacy notice](#privacy-notice) shows it too. Used until the master account sets an email in Settings. |
| `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | not set | The app's client at Google, for [signing in with Google](#sign-in-with-google). Without both, nothing about Google shows. Set them before the build: the sign-in pages are prerendered. |
| `GOOGLE_SITE_VERIFICATION` | not set | The code Google Search Console gives to prove whose site this is (see [Search engines and link previews](#search-engines-and-link-previews)). Set it before the build: pages are prerendered. |
| `GRAFANA_OTLP_ENDPOINT`, `GRAFANA_OTLP_USER` and `GRAFANA_OTLP_TOKEN` | not set | Where to send [monitoring data](#monitoring): the OTLP address of a Grafana Cloud stack, its id, and a token that may write logs and traces. Without all three, the server sends nothing. |
| `GRAFANA_FARO_URL` | not set | Where to send what happens in people's browsers (see [Monitoring](#monitoring)): the address of the app in Grafana's Frontend Observability. Without it, pages report nothing. Set it before the build: pages are prerendered. |

`pnpm dev` and the `pnpm db:*` scripts both read `.env.local`.

## Accounts and sign-in

Every page and API route requires a signed-in user. Only `/login`, `/sign-up`,
`/api/auth/*`, `/api/health`, invite links and guests' RSVP links are public.

Anyone can make an account at `/sign-up`, linked from the sign-in page, with a
username, an email and a password. It starts in no wedding and sees nobody's plan: they
make a wedding of their own, or join someone else's with an invite link.
Each person can change their own username in Settings; the history then shows the new one.
One network address gets 10 tries in 15 minutes. The app sends no email,
so a forgotten password is replaced by the master account (All accounts), or with
`pnpm user:passwd`.

The first wedding's first account is created from the command line and becomes its
admin. The master account can also make accounts in the app. The commands
below do the same against
whatever database `DATABASE_URL` points to (your local file, or production on
Vercel), for instance when the only admin has forgotten their password. Roles and the
receipts and budget permissions set or listed this way are those of the oldest wedding, and
new accounts join it.

| Command | What it does |
| --- | --- |
| `pnpm user:add <name>` | Create an account: the admin if it is the first one, an editor otherwise. Prompts for the password twice. |
| `pnpm user:add <name> --viewer` | Create a view-only account (for the godparents): it sees every page and can download every export, but can't change anything. |
| `pnpm user:role <name> admin\|editor\|viewer` | Change what an existing account may do. |
| `pnpm user:receipts <name> none\|see\|manage` | Choose whether an account sees the receipts and photos of expenses, or can also add and remove them. View-only accounts can only see them; admins always do both. |
| `pnpm user:budget <name> none\|see` | Choose whether an account sees the budget, prices, payments and gifts. Admins always do. |
| `pnpm user:owner <name>` | Hand the wedding over to one of its members, when its owner can't do it from the Weddings page. |
| `pnpm user:master <name>` | Make this the [master account](#master-account), in place of the one there is, and unblock it if it was blocked. |
| `pnpm user:passwd <name>` | Set a new password and sign that user out everywhere. This also clears a lockout and unlinks their Google account. To change your own password while signed in, use the Settings page. |
| `pnpm user:remove <name>` | Delete an account and its sessions. The master account can't be deleted. |
| `pnpm user:list` | List accounts, their role, their last sign-in, and whether they are locked. |

Passwords are never stored. When a password is set, the app stores only a
salted scrypt hash (N=2^15, r=8, p=1). When the user signs in, they get a
random 256-bit session token. It is kept in an `HttpOnly`, `SameSite=Lax`
cookie (also `Secure` and `__Host-` prefixed in production), and the database
keeps only its SHA-256. Sessions last 30 days and are extended while the app is
in use. After 5 wrong passwords an account is locked for 15 minutes. Unknown
usernames get the same answer as wrong passwords, so signing in reveals
nothing about which accounts exist; signing up, and changing your username or email,
have to say when one is taken.
When one ends under an open page, the page stays as it is and asks for the password
(or for signing in with Google in another tab), then does what was asked of it.

### Emails

There is at most one account per email, whether it was made with a password or
with Google. Someone whose email has an account is told to sign in to that one, and
can't make another.

- The email of an account linked to Google is the Google account's, which Google
  has verified. Any other is what someone typed: the app sends no email, so it isn't
  verified, and it never lets anyone in.
- Accounts from before there were emails, and those the master account makes, have none and
  work as before. Their person adds one in Settings, or gets it by linking Google
  there; the master account can fill it in, correct it or remove it under "All
  accounts".
- Until an account has an email, the app can't tell that a Google account belongs to
  the same person. They should sign in with their password and link it, not make a
  new account.
- If someone else typed your email, the master account can remove it from theirs.

### Sign in with Google

"Continue with Google" on the sign-in and sign-up pages opens the account that
Google account is linked to. For one that isn't linked to any, the person chooses:

- **a new account:** they pick a username, and the account has no password until
  they choose one in Settings;
- **the account they already have:** they sign in with its password once, and the
  two are linked.

When an account here already has the Google account's email, only the second is
possible: the email never signs anyone in by itself.

A Google account opens one account here, and an account has at most one Google
account. The app asks Google only for the account's id and email address, and
keeps those two. Linking needs a password of your own, not a temporary one. When
someone else replaces your password (the master account or
`pnpm user:passwd`), Google is unlinked too, so that a reset shuts out whoever got
in; changing it yourself keeps the link.

To set it up:

1. In the [Google Auth Platform](https://console.developers.google.com/auth/clients),
   create a client of type **Web application**.
2. Under **Authorized redirect URIs**, add the app's address followed by
   `/api/auth/google/callback`, exactly, for each address it is used at:
   `https://<your-domain>/api/auth/google/callback`, and
   `http://localhost:3000/api/auth/google/callback` to try it locally.
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (in Vercel, or in
   `.env.local`), then build or deploy again.

Vercel previews each have an address of their own, which Google doesn't know, so
leave the two variables out of the Preview environment.

## Deploy to Vercel

SQLite cannot run on Vercel because each function has its own read-only
filesystem. Production uses PostgreSQL, and the app refuses to start on Vercel
without one.

1. Push this folder to a Git repository and import it in Vercel. Vercel
   detects Next.js, so no settings are needed.
2. Add a database: **Storage → Marketplace → Neon** (or another Postgres
   provider) and connect it to the project. This sets `DATABASE_URL`. Use the
   pooled connection string.
3. Add a file store for receipts: **Storage → Blob**, with **private** access,
   and connect it to the Production environment. Each wedding's files are in a
   folder of their own (`weddings/<id>-<time it was made>/`), deleted with it.
4. Deploy. The tables are created on the first request.
5. Create your account in the production database, from your machine, then sign in
   before anyone else does: that makes it the master account. It is also the admin
   of the first wedding and adds everyone else from the app:

   ```bash
   DATABASE_URL="<the Neon connection string>" pnpm user:add <your-name>
   ```

Preview deployments use the same `DATABASE_URL` as production unless you give
them their own (Neon can create a database branch for each preview). They don't
apply migrations, so a PR can't change the live database before its release;
until then, the pages of such a preview that need the new tables show an error.

## Search engines and link previews

Search engines may list the home page in Romanian (`/`) and English (`/en`), and the
sign-in and sign-up pages (`/sitemap.xml`); everything else is behind sign-in or, like
the demo, says `noindex`. RSVP and invite links, the API and the privacy notice say
`noindex`. RSVP and invite links are left out of `/robots.txt` on purpose: a page
that search engines may not open can't tell them to leave it out.

A link sent in WhatsApp or Messenger shows a picture and a line of text: the app's,
or, for an RSVP link, an invitation. Neither has a name in it. Both, and the
addresses given to search engines, are in `src/shared/site.ts`; they use the project's
production domain on Vercel, so a custom domain needs no change in the code.

After the first production build with a custom domain, pages opened on the project's
`vercel.app` address go to the new one. RSVP links already sent keep working where
they are; people sign in once more, since a session belongs to one address. Before
that build, add the new callback address for [Google](#sign-in-with-google).

To see how the site does in Google, add its domain in
[Search Console](https://search.google.com/search-console), put the TXT record it
gives in the domain's DNS, then submit `sitemap.xml`, with its whole address, under
**Sitemaps**. Without access to the DNS, add the site's address as a URL prefix
instead, choose **HTML tag**, and put the tag's `content` in
`GOOGLE_SITE_VERIFICATION` before the build.

## Monitoring

With the three `GRAFANA_OTLP_*` variables set, the server sends to Grafana Cloud
(its free plan is enough):

- a log line and a trace for each API request: route, status, time taken, and
  each database query with its time;
- unexpected errors on the server.

In Grafana, look for the service `gather`: `{service_name="gather"}` in the logs,
where `kind` is `request` or `error`.

With `GRAFANA_FARO_URL` set, pages also report what happens in people's browsers,
RSVP and invite pages included: which pages a visit opens, how fast the first one
loads, errors, and the browser, its version and the system. They report to the app
(`/api/monitoring`), which cleans it and passes it to Grafana in
[Faro](https://grafana.com/oss/faro/)'s format: look under Frontend Observability,
or for `{service_name="gather-web"}` in the logs. Faro's own browser SDK isn't used,
because it writes to the browser's storage. A visit is a random number kept in the
page's memory until it is closed or reloaded; nothing is stored in the browser, no
account or wedding is named, and there is no session replay.

What identifies people stays out: addresses are sent as patterns
(`/rsvp/:id`), queries without their values, a wedding as its id, and quoted text, emails,
phone numbers and tokens are cut from error messages (`src/shared/monitoring/scrub.ts`).
Request bodies, usernames and network addresses are never sent. If Grafana
can't be reached, the app works as usual.

Don't use the standard `OTEL_EXPORTER_OTLP_*` names for these settings: Vercel's own
tracing reads them, and would send full addresses, RSVP links included.

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Development server |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm test` | API and auth tests on a throwaway SQLite database. Set `TEST_DATABASE_URL=postgres://…` to run them on PostgreSQL: each worker makes a database of its own there, with a number after that name, and **drops any that is already called so**. Add `--coverage` for a report of what they run (`test-results/coverage`; always on CI, shown on the run page). |
| `pnpm test:e2e` | End-to-end tests in real browsers (desktop Chrome and Safari on iPhone) against a production build it makes itself (`pnpm exec playwright install chromium webkit` once first). Each run starts the app on a fresh SQLite database (`data/e2e/`) with made-up guests, never your data. The HTML report is written to `e2e-results/report`. |
| `pnpm api:definition` | Writes the [OpenAPI definition](#api) of the API to `docs/openapi.json`; run it after changing the API |
| `pnpm lint` / `pnpm typecheck` | ESLint and TypeScript checks (`tsc` is TypeScript 7; ESLint uses the TypeScript 6 API package until typescript-eslint supports 7) |
| `pnpm db:migrate` | Apply pending schema migrations |
| `pnpm db:backup [file]` | Copy the database in `DATABASE_URL` into a new SQLite file (default `backups/wedding-planner-<date-time>.db`). Read-only on the source. Receipts and photos go into a folder beside it (`<file>-files`): keep the two together. To include production's, `.env.local` also needs the Blob store's variables (`vercel env pull`). |
| `pnpm db:restore <file> [--yes]` | Replace **all** data (accounts, receipts and photos included) with a backup. Without `--yes` it only shows what the backup holds. |
| `pnpm db:postgres` | Start the local PostgreSQL container |

## Versions and releases

PRs are squash-merged, so each PR becomes one commit on `main` titled after the PR. [release-please](https://github.com/googleapis/release-please) reads those titles and keeps one open PR, "chore(main): release X.Y.Z", up to date with everything merged since the last release: the next version in `package.json` and `sonar-project.properties`, and the new `CHANGELOG.md` entries. Merging that PR tags the merge `vX.Y.Z` and publishes a GitHub Release. Release whenever you like; everything merged since the last one goes out together, with the biggest bump among them.

| PR title (branch) | Bump |
| --- | --- |
| `feat!: ...` or `fix!: ...` (breaking change) | major: `v1.4.2` → `v2.0.0` |
| `feat: ...` (`feature/…`) | minor: `v1.4.2` → `v1.5.0` |
| `fix: ...` (`hotfix/…` or `bugfix/…`), Dependabot's `fix(deps): ...` | patch: `v1.4.2` → `v1.4.3` |
| `refactor:`, `test:`, `build:`, `ci:`, `chore:` (`feature/…`) | none on its own |
| `docs:`, `ci:`, `chore:` (`quiet/…`: docs, `.github/`, `vercel.json`) | none; CI skips the tests and Vercel makes no preview |

The PR title check (`.github/workflows/pr-title.yml`) fails a PR whose title isn't in this form or doesn't fit its branch. Use `!` for changes that break something for whoever uses the app or its data: removing a feature, an API change that old clients can't follow, a data migration that can't be undone. For release notes beyond the generated list, edit `CHANGELOG.md` on the release PR's branch just before merging it. See `.github/workflows/release.yml` and `release-please-config.json`.

Once CI has passed on the release's commit, `.github/workflows/release-report.yml` adds a test report to the release notes (each test suite, unit test coverage, the SonarQube quality gate) and attaches the full HTML reports as zip files. To add it to an older release, run that workflow by hand with the tag.

A merge runs the tests again only if `main` had changed since its PR was tested; a release always runs them. The reports of the latest CI run on `main` that ran the tests are also public at <https://1red0.github.io/gather/> (GitHub Pages): test results, coverage and, for failed browser tests, screenshots and traces. The tests use only made-up data. The `pages` job in `.github/workflows/ci.yml` publishes them, whether the tests passed or not; it needs **Settings → Pages → Source** set to **GitHub Actions**. To publish again without a merge, run the CI workflow by hand on `main`.

Vercel deploys to production only when a release PR is merged (`.github/scripts/vercel-ignore-build.sh`, the `ignoreCommand` in `vercel.json`): other merges into `main` go live with the next release, so each release is deployed once. PRs still get their preview deployments.

[Vercel CI](https://vercel.com/docs/ci) also runs `lint`, `typecheck` and `test` (SQLite) on each push, next to the GitHub Actions workflow, which still holds the required checks. It picks the tasks tagged `ci` in `turbo.json`; run the same set locally with `pnpm exec turbo run lint typecheck test`. It is turned on for the repository with `vercel ci enable`, and `vercel ci inspect` shows the run for the current commit.

## API

[`docs/openapi.json`](docs/openapi.json) is the API's OpenAPI 3.1 definition: every
endpoint with what it takes, answers and refuses, for tools such as Swagger Editor,
Postman or a client generator. `pnpm api:definition` writes it with
[next-openapi-gen](https://github.com/tazo90/next-openapi-gen) (settings in
`openapi-gen.config.mts`) from the comments above the routes and the zod schemas they
name, and the tests fail when the two differ.

`/api-reference` shows it as pages to read and search, drawn by
[Scalar](https://github.com/scalar/scalar), with a button to download it. Only the
master account can open it (from Settings), and it is only for reading: sending requests
from it is off, as they would change a real wedding. It sends nothing to Scalar and keeps nothing in
the browser. What follows says the same in words.

All endpoints are under `/api/v1` and exchange JSON. They require the session
cookie from `POST /api/auth/login` (`{ "username", "password" }`); without it
they answer 401. `POST /api/auth/sign-up` (the same fields and `email`; 409 when either
the username or the email has an account) makes an account,
in no wedding yet, and signs it in. For Google, see [below](#google). `POST /api/auth/logout` ends the session and
`GET /api/auth/me` returns the signed-in user, with their `email` (null until they add one), the `wedding` they have open
(`{ id, name }`, null when they are in none), how many `weddings` they can open, `master` (true, only for the master account), `ask` (only for a viewer: the admin who can let them change the wedding, or null), and
their `role` and `receipts` (`none`, `see` or `manage`: what they may do with the
files of expenses) and `budget` (`none` or `see`: whether they see prices, payments, the budget and gifts) in the open one.
To a member whose `budget` is `none`, every answer comes without its amounts (null, or an empty list), and a change that holds one is refused (403).
`PUT /api/auth/email` (`email`) changes your own; 409 when another account has it or
Google is linked. `PUT /api/auth/username` (`username`) changes your own; 409 when it is taken. `GET /api/auth/account` lists the `weddings` that are yours to settle, with their other `members` (`can_take`: whether it can be left to them) and
`DELETE /api/auth/account` (`current_password`, and every one of those weddings either in `delete_weddings`, `id` and, when others are in it, its `name` typed again, or in `leave_weddings`, `id` and the `user_id` who takes it over) deletes your account. Every other endpoint is about the open wedding. A request may name the one it is
meant for in an `X-Wedding: <id>` header (without it, it is the one opened last); it gets 403 when the account can't open that one. `PUT /api/auth/password`
(`{ "current_password", "new_password" }`) changes your own password and signs
your other devices out. After signing in with a temporary password, login and
`me` answer with `must_change_password: true` and everything else answers 403
until `PUT /api/auth/password` sets a new one (no `current_password` needed
then). An account that has no password yet sets its first one the same way, without
`current_password`, within 10 minutes of [confirming with Google](#google); 409
otherwise. Errors look like
`{ "detail": "…" }`. List endpoints take `offset` (default 0) and `limit`
(1-1000, default 25).

| Resource | Endpoints |
| --- | --- |
| Guests | `GET/POST /guests`, `GET/PATCH/DELETE /guests/{id}` (deletes the plus-one too, unless `?keep_plus_one=true` separates them first), `PATCH/DELETE /guests/{id}/partner`, `PATCH /guests/{id}/rsvp` (`status`, and `keep_message`: false deletes the message the guest left with the old answer), `GET /guests/by-name/{text}`, `/by-exact-name/{name}`, `/by-type/{type}`, `/by-side/{side}`, `/by-menu-type/{menu}` |
| Tables | `GET/POST /tables`, `GET/PATCH/DELETE /tables/{id}`, `GET /tables/available`, `/tables/available/{id}`, `POST /tables/several` (`count` 1-50, `capacity`; one change), `POST /tables/{id}/copy` (`at`: `{ x, y }` on the room plan, or none), `/tables/occupancy/{id}`, `/tables/guests/{id}` |
| Room plan | `GET /room` (room `width`/`length` in metres, `saved`, and `features`), `PUT /room` (`width`, `length`, 3-200 m), `PUT /room/tables` (`tables`: `[{ id, x, y, rotation?, shape? }]`, centres in metres from the top-left corner, one change; tables that no longer exist are left out, 404 when none is left; `unplaced` and `room` are only written where nothing is saved yet; answers with every table named, as it stands now, and the saved `room`), `DELETE /room/tables` (clears every position), `POST /room/features`, `PATCH/DELETE /room/features/{id}` (`kind`, `label`, `x`, `y`, `width`, `length`, `rotation`). Writes answer with the `change_id` of their history entry. Tables carry `plan_x`, `plan_y`, `plan_rotation` and `plan_shape`. |
| Venues | `GET/POST /venues`, `GET/PATCH/DELETE /venues/{id}` |
| Attire, decor, entertainment, photo + video | `GET/POST /attires`, `/decorations`, `/entertainments`, `/photo-videos`; `GET/PATCH/DELETE …/{id}`; `GET …/by-type/{type}`. Each takes `booking_status` (`asked`, `offer`, `booked` or `declined`; `booked` when left out): only `booked` counts in the budget; and `vendor_name`, `contact_phone` and `contact_email` for the supplier. Venues, vendors and other expenses also take `due_date` (YYYY-MM-DD), `currency` (`RON` \| `EUR`, what their prices are in), `rate_on` (the day whose BNR rate converts them; null for today's), `rest_rate_on` (the same for what is left to pay: a day, `today`, or null for the rate above) and `payments`: `[{ id?, paid_on, amount, currency, note? }]`, the whole list (left out, payments stay as they are; keep a payment's `id` to change it) and `planned_payments`: `[{ due_on, amount, note? }]`, the instalments still to pay, in the item's currency (`due_date` is for what they don't cover). Answers add each payment's `rate` (and the item's `rate` and `rest_rate`), RON for 1 EUR on its day, or null until BNR's rate is known. Other expenses also take `link` (http or https), and need a `name` in the category `other`. |
| Weddings | `GET /weddings` (yours, or all of them for the master account, with `mine`, `member`, `role`, `owner`, `date`, `palette`, `can_delete`, `cancelled_at`, `offered_to`, `offered_to_me`), `POST /weddings` (`name`, `date?`) makes one and opens it (409 at your limit), `GET /weddings/limit` (`limit`, how many you may own, null for the master account; `contact_email`), `POST /weddings/{id}/open`, `PATCH /weddings/{id}` (`name`; admins), `POST /weddings/{id}/leave`, `GET /weddings/{id}/owner` (the members who could take it over), `POST /weddings/{id}/owner` (`user_id`, and `name` typed again; its owner) offers it to one of them, or gives it at once for the master account, `PUT /weddings/{id}/owner` takes the offer (409 when it is over, or when you own as many as you may), `DELETE /weddings/{id}/owner` turns it down or takes it back, `POST /weddings/{id}/cancel` (its owner; `DELETE` takes it back) makes its plan read-only and its RSVP links answer 410, and it is deleted 30 days later, `DELETE /weddings/{id}` (`name`, typed again; its owner) deletes its plan, history and files for good. |
| Storage | In bytes. `GET /storage` (the open wedding's admins): `used`, `removed` (the part of it that can still be brought back), `limit`, `contact_email`. The master account only: `GET /storage/overview` (`total`, `used`, and each wedding's `used` and `limit`), `PUT /storage/overview` (`total_mb`), `PUT /weddings/{id}/storage` (`limit_mb`); both answer with the new overview. |
| Contact | The master account only: `GET /contact`, `PUT /contact` (`name` or null, `email`): who the privacy notice names. Until it is set, the email is `SUPPORT_EMAIL`. |
| Accounts | The master account only (403 otherwise). `GET /accounts` (with their `email`, whether `google` is linked, their `weddings`, and their `wedding_limit`, null for the usual one), `PATCH /accounts/{id}` with `email` (null to remove it; 409 while Google is linked) or `wedding_limit` (null for the usual one) or `blocked` (true or false; 409 for the master account; the account then has `blocked_at`), `GET/PUT /accounts/limit` (`limit`: how many weddings an account may usually own), `POST /accounts` (`username`) and `POST /accounts/{id}/password` answer with the `account` and its temporary `password`, shown only this once; `DELETE /accounts/{id}` (`leave_weddings`: the `id` of each wedding that would have no admin left, with the `user_id` who takes it over; 409 when one is missing). `PUT /accounts/{id}/weddings/{weddingId}` (`role`) lets it into a wedding or changes its role there, `DELETE` takes it out; both answer with the account. |
| Members | Admins only (403 otherwise). `GET /members`, `POST /members` (the master account only; `username`, `role` = `admin`, `editor` or `viewer`, `receipts?` = `none`, `see` or `manage`, `budget?` = `none` or `see`) answers with the `member` and their temporary `password`, shown only this once. For a username that has an account it answers 409 until `existing_account: true` confirms it is that person; then `password` is null. `PATCH /members/{id}` (`role`, `receipts`, `budget`), `DELETE /members/{id}`, `POST /members/{id}/password` makes a new temporary password (the master account only). |
| Receipts and photos | `GET /attachments` (all, or one item's with `item_table` and `item_id`), `POST /attachments` (`item_table`, `item_id`, `payment_id?`, `file_name`, `content_type`, `size`) answers with the address to `PUT` the file to, then `POST /attachments/{id}/complete` checks and attaches it. `GET /attachments/{id}/content` returns the file, `DELETE /attachments/{id}` removes it, and `?permanently=true` deletes it from the storage too, for good. All need the receipts permission (403 without it). |
| Tasks | `GET/POST /tasks`, `GET/PATCH/DELETE /tasks/{id}` (`title`, `due_date`, `due_time`, `assignee`, `done`, `notes`). `POST /tasks/many` adds up to 100 (`tasks`) as one change. |
| Day plan | `GET/POST /day-moments`, `GET/PATCH/DELETE /day-moments/{id}` (`time` HH:MM, `title`, `place`, `assignee`, `details`): what happens on the wedding day besides the ceremonies and the party, which `GET /event` has. Hours before 05:00 are the night after. |
| Event | `GET /event`, `PUT /event` (`event_date` YYYY-MM-DD, `event_time` HH:MM and the restaurant's `venue_id`, plus optional `church_venue_id`/`church_date`/`church_time` and `city_hall_*`; all replaced at once). Each location (name, address, map link) is read from its venue, which has a `map_url` (http/https). `POST /event/move` takes the same plus `move_due_dates` and `ask_again`, and answers with the `change_id` to undo. `GET /first-steps` says which first steps of a new wedding are `done`, and `PUT /first-steps` (`hidden`) puts the list away. |
| Wedding colours | `GET /palette`, `PUT /palette` (`palette`: `green` \| `blue` \| `red` \| `orange`). `PUT` also returns `change_id`, the history entry to undo it by (null when nothing changed). |
| App look | `GET /look`, `PUT /look` (`look`: `vine-numbers` \| `vine` \| `leaves` \| `numbers` \| `save-the-date` \| `plain`). `PUT` also returns `change_id`, as above. |
| App lettering | `GET /lettering`, `PUT /lettering` (`lettering`: `simple` \| `script` \| `script-more` \| `script-all`). `PUT` also returns `change_id`, as above. |
| App material | `GET /material`, `PUT /material` (`material`: `smooth` \| `watercolour`). `PUT` also returns `change_id`, as above. |
| Total budget | `GET /budget`, `PUT /budget` (`amount`: more than 0, or null for no budget; `currency`: `RON` \| `EUR`). `PUT` also returns `change_id`, as above. |
| Guests' invitation | `GET /invitation`, `PUT /invitation` (`design`: null for none, or one of `cats-heart`, `cats-vine`, `cats-paws`, `cats-postcard`, `wreath`, `vines`, `meadow`, `flower-heart`, `hearts`, `envelope`, `flower-postcard`; `names`, up to 60 characters, needed with a design; `message`, up to 160, or null for the usual words; all replaced at once). `GET` also returns `phone`, which every RSVP link shows for questions (`PUT /invitation/contact` changes it, null for none), `suggested_names` (the bride's and groom's, from the guest list) and `event_date`; `PUT` returns `change_id`, the history entry to undo it by (null when nothing changed). |
| Several guests | `PATCH /guests/picked` (`guest_ids`, `change`: one of `rsvp_status`, `guest_type`, `guest_side`, `table_id`, `attends_church`, `attends_city_hall`) changes them and their plus-ones as one entry in the history, all or none; `DELETE` with `guest_ids` deletes them for good. |
| Ceremonies | `PUT /event/ceremony-guests` (`ceremony`: `church` \| `city_hall`, `guest_ids`) sets exactly who attends that ceremony. |
| Overview | `GET /overview` returns everything the dashboard and budget need in one call. |
| Exchange rate | `GET /exchange-rate` returns today's RON per euro: `{ "rate", "date", "source" }`, `source` being `BNR`, `ECB` or `Fallback` (a fixed rate, `date` null, when neither can be reached). `?date=YYYY-MM-DD` returns BNR's rate for that day, or null when it can't be had. |
| History | `GET /history` (newest first; `q` for a name, `actor`, `about`: `guests` \| `answers` \| `tables` \| `money` \| `tasks` \| `event`, `guest` for one guest's id), `GET /history/people` (who made changes), `POST /history/{id}/undo` (its `redo_id`, undone the same way, brings the change back). Deleted guests are erased from it. |
| Invite links | Admins only: `GET /invites` (those not used yet), `POST /invites` (`role`, `name?` for who it is for, `receipts?`, `budget?`) answers with the `invite` and its `token`, shown only this once; `DELETE /invites/{id}` cancels one. The link is `/invite/{token}`. `GET /api/invite/{token}` is public and answers with the `wedding`'s name, `from` (the username of who made it), `role`, `expires_at`, the signed-in `username` (or null) and `joined` (they can open it already); `POST` makes the signed-in person a member, opens the wedding and uses the link up. A link that no longer works answers 404. |
| Calendar link | `GET /weddings/{id}/calendar` (`made`), `POST` makes yours and returns its token once, `DELETE` stops it. Public, no session: `GET /api/calendar/{token}` (`lang`) is the calendar for an app to follow. |
| RSVP links | `POST /guests/{id}/rsvp-link` returns the invitation's token, `PUT` on it notes that it was sent (`rsvp_sent`, for whoever shares the link too). Public, no session: `GET/POST /api/rsvp/{token}`, and `GET /api/rsvp/{token}/calendar?place=restaurant` (or `church`, `city_hall`; `lang`) for a place as a calendar file; the answer includes the event and venue details. `GET` returns the invitation: `guests` (the people invited, each with `id`, `name`, `menu_type`, `diet`, `rsvp_status`, `always_attending` and `coming`, true when they come to the party or to a ceremony, and for everyone before the first answer), `ceremony_answers`, `children_count`/`children_menus`, `plus_one_allowed` (true on every ordinary invitation: whoever comes alone may bring one), `plus_one` (`{ id, name, menu_type, diet, with_guest_id }`, the plus-one named on the link and the guest who brings them, or null), `message` and `card` (the couple's invitation: `{ design, names, message }`, or null). `POST` takes `status`, `ceremonies`, `menus` and `diets` (by guest id; an empty diet removes it, one left out stays), `coming` (the ids of the people invited who come; the others answer no; left out, everyone comes), `children`/`children_menus`, `plus_one` (`{ name, menu_type, diet? }` or null, only when one person comes) and `message` |
| Exports | `GET /export/guests` (`?currency=EUR` gives the gifts in euros), `GET /export/seating`, `GET /export/children` (CSV; `?lang=ro` writes it in Romanian, with `;` between cells and a decimal comma, as a Romanian Excel opens it). The PDFs are built in the browser. |

### Rules the API enforces

- A table has 2 to 15 seats: 10 unless another number is given, or 4 for the
  parents and wedding party tables. There can be only one parents table and one
  wedding party table.
- No change seats more people at a table than it has chairs, children included and
  guests who said no left out. Only RSVP answers can. The wedding party table gets
  more chairs by itself, up to 15.
- There is at most one bride and one groom. They are created as a pair, are
  each other's plus-one, and cannot be unpaired.
- The bride, groom and godparents always RSVP yes and sit at the wedding party
  table, which is made for them when there is none. A godparent who becomes an
  ordinary guest leaves that table, and their answer is asked again.
- A plus-one is a guest of their own. They follow their guest's type, side,
  table and RSVP, and they are deleted together with that guest. Two people paired
  with different answers keep the one picked for them; without a pick, a yes or a no
  goes before "pending". Without a table of their own, the guest joins the plus-one's.
- When a table is deleted, the guests seated at it become unassigned.

### Google

| Endpoint | What it does |
| --- | --- |
| `GET /api/auth/google?next=/path` | Sends the browser to Google. |
| `GET /api/auth/google/callback` | Where Google sends it back: signed in and on to `next` (or `/weddings`, or `/new-password`), to `/sign-up/google` for a Google account not linked to anyone, or to `/login` or `/settings` with the outcome in `?google=` (`linked`, `confirmed`, `other`, `cancelled`, `failed`, `unverified`, `taken`, `blocked` or `busy`). |
| `GET /api/auth/google/sign-up` | The Google account waiting for an account here: its `email`, a suggested `username` `has_account` (true when an account has that email: then it can only be linked to it) and `next`. 410 when there is none or it waited over 30 minutes. |
| `POST /api/auth/google/sign-up` | Makes an account for it (`username`), signs it in and answers with the page to go to (`next`); 409 when one has its email. |
| `POST /api/auth/login` with `link_google: true` | Signs in and links it to that account; 409 with a temporary password. |
| `GET /api/auth/google/link` | Whether Google is `available`, whether one is `linked`, the account's `email` (or null), `has_password`, and whether they have just `confirmed` with Google that it's them. |
| `POST /api/auth/google/link` | Starts linking (`current_password`) and answers with the `url` to open. |
| `POST /api/auth/google/confirm` | For an account without a password: answers with the `url` where they confirm it's them, before choosing one. |
| `DELETE /api/auth/google/link` | Unlinks it; 409 for an account without a password. |

## Project structure

What each folder holds and what happens in it, for people and for coding agents. The rules for adding, moving or
splitting a file are in [docs/guides/structure.md](docs/guides/structure.md); this is the map they refer to.

### The idea

The code is split **by feature, then by kind**. Everything about seating is in `src/features/seating/`, and inside it
the screen, the rules, the PDF and the server's part each have a folder. What several features need is outside them:
in `src/shared/` when it can run in the browser, in `src/server/` when only the server may run it.

```mermaid
flowchart TD
  app["src/app<br>addresses: pages and API routes"] --> features["src/features<br>what the app does"]
  app --> server
  app --> shared
  features --> shared["src/shared<br>what several features use, browser-safe"]
  features -- "only from a feature's server folder" --> server["src/server<br>database, sign-in, history"]
  server --> shared
```

An arrow means "may import". Nothing goes the other way, and ESLint fails when it does (`eslint.config.mjs`): only
types may be borrowed against the arrows. The browser never runs the server's code; it asks the API.

### The top folders

| Folder | What is in it |
| --- | --- |
| `src/` | The app itself, explained below |
| `tests/` | Vitest tests of rules, calculations and the API, in folders named like the features. `tests/support/` has what they share: signing in, calling a route, making a database |
| `e2e/` | Playwright tests that click through the app in a real browser, and their made-up wedding |
| `scripts/` | The commands behind `pnpm db:…`, `pnpm user:…`, `pnpm quality` and `pnpm home:pictures`. `scripts/ci/` has the logic of the GitHub workflows, `scripts/legacy/` the import of an older database |
| `docs/` | `guides/` (how to work on the code, one guide for each kind of work), `design-system/` (how the app looks) and `openapi.json` (the API, written by `pnpm api:definition`) |
| `public/` | Files served as they are: the installed app's icons, the PDFs' fonts, the home page's pictures, link previews |
| `.github/` | The workflows (checks, releases, security scans) and what they use |
| `data/`, `backups/` | Made on your computer and never committed: the local SQLite database, receipts and backups |

The files beside them set up one tool each, and are named after it (`next.config.ts`, `vitest.config.mts`,
`playwright.config.ts`, `eslint.config.mjs`). `quality.config.mjs` holds the size limits of files and functions.
`AGENTS.md` and `CLAUDE.md` are the instructions for coding agents.

### `src/app`: the addresses

Next.js turns each folder here into an address: `src/app/login/page.tsx` is `/login`. A folder in round brackets isn't
part of the address, and one in square brackets stands for a value, such as the token of an RSVP link. These files hold
no logic: a page shows a feature's screen, and a route reads the request and calls a feature's service.

| Folder | What is in it |
| --- | --- |
| `(planner)/` | The pages behind sign-in. They share a frame (`layout.tsx`) with the menu |
| `demo/` | Most of the same pages over an invented wedding, for visitors without an account |
| `page.tsx`, `en/` | The public home page, in Romanian and in English |
| `login/`, `sign-up/`, `new-password/` | Getting into the app |
| `rsvp/[token]/`, `invite/[token]/` | What a guest's RSVP link opens, and a link that invites someone to help plan |
| `privacy/` | The privacy notice |
| `api/v1/` | The API of the planner, one folder for each address |
| `api/auth/` | Signing in and out, Google, and one's own account |
| `api/rsvp/`, `api/invite/` | What the two kinds of links ask for. They open signed out; joining a wedding needs an account |
| `api/health/`, `api/monitoring/` | Whether the app and its database work, and the reports that browsers send |
| `globals.css` | The list of every style sheet, in order |

`src/proxy.ts` runs before all of them: it sends whoever has no session to `/login`. It is only a quick first check.
The API routes that need an account check the session for real.

### `src/features`: what the app does

A feature has only the folders it needs, out of these five:

| Folder | What goes in it | Example |
| --- | --- | --- |
| `ui/` | React components and their styles: what people see | `seating/ui/Seating.tsx` |
| `hooks/` | What a screen remembers, loads and saves | `seating/hooks/useSeating.ts` |
| `model/` | Rules and calculations without React, easy to test | `expenses/model/venue-choice.ts` |
| `pdf/` | How its PDF is drawn (in the browser) | `guests/pdf/guest-list-pdf.ts` |
| `server/` | What only the server does: checks, queries, saving | `guests/server/create-guest.ts` |

The features:

| Feature | What it does |
| --- | --- |
| `records` | **The lists**: Guests, Venues, Attire, Decor, Entertainment, Photo + video, Other expenses and To-do are all one screen, `ResourcePage`. Each list is described by a file in `model/resources/` (its columns, fields and filters). It also has the form that edits a record, the server's create, read, update and delete for the lists without rules of their own, the CSV files, the ZIP with the whole plan (`model/everything.ts`), and the overview that loads all lists at once |
| `guests` | What is special about guests: couples and plus-ones, children, who comes to which ceremony, the guest list and children PDFs. The server's side of RSVP links is here too, in `server/rsvp/` |
| `rsvp` | What a guest sees on their link: the animated invitation (`ui/invitation/`, drawn with `ui/art/`) and the form (`ui/form/`) |
| `seating` | Tables, who sits where, the plan of the room (`model/room/`, `ui/room/`) and the seating PDF |
| `event` | The event page: date, times, places and who is invited to the ceremonies. Its server part also keeps the wedding's settings: colours, look, invitation and total budget |
| `expenses` | The budget: what everything costs, which venue counts, payments, the BNR exchange rate, the budget PDF |
| `attachments` | Receipts and photos of expenses: uploading, who may see them, storage limits |
| `calendar` | The month with to-dos, payments and the wedding's own dates |
| `day-plan` | The wedding day hour by hour (`/event/day`) and its PDF. Its moments are saved like the other `records` |
| `dashboard` | The summary people land on, with the first steps of a new wedding |
| `tasks` | The ready-made list of what most couples have to do. The to-do list itself is one of the `records` |
| `history` | The list of changes, in words. Recording and undoing them is in `src/server/audit/` |
| `weddings` | Several weddings for each account, their members and roles, invite links |
| `api-reference` | The API's definition as pages to read, for the master account |
| `accounts` | The sign-in and sign-up screens, the master account's list of accounts, deleting one's own |
| `settings` | The Settings page: password, username, email, Google, colours and look |
| `planner` | The frame around every page: menu, phone bars, the installed app |
| `home` | The public home page |
| `demo` | Stands in for the server at `/demo`: answers the same requests from an invented wedding in the page's memory |
| `privacy` | The privacy notice and the contact address in it |
| `insights` | Page addresses without private links, for Vercel's analytics and for the monitoring |

A feature may use another one, but never in a circle, and nothing that runs in the browser may use a `server` folder.

### `src/shared`: what several features use

It runs in the browser (much of it on the server too) and knows no feature.

| Folder | What is in it |
| --- | --- |
| `domain/` | The words and rules that the browser and the server must agree on: fixed lists (`enums.ts`), what a request may contain (`schemas/`, with zod), the shape of the records, and every reason the app refuses something (`refusals.ts`) |
| `client/` | The browser's tools: calling the API (`api.ts`), formats, currency, sorting, copying, undo |
| `hooks/` | The one way to load (`useLoaded`), to run an action (`useAction`), to offer Undo (`useUndo`) |
| `ui/` | Common components: panels, dialogs, messages, icons, and who is signed in (`PlannerContext.tsx`) |
| `styles/` | Common style sheets. Colours and sizes are in `tokens.css` |
| `appearance/` | Themes, palettes, looks and the plants drawn around the pages |
| `i18n/` | The languages. The code is written in English, and `ro/` has the Romanian for each text |
| `pdf/` | What every PDF is built from: pages, blocks, columns, decorations |
| `monitoring/` | What is sent to Grafana, and removing private data from it first |
| `errors.ts`, `site.ts`, `item-at.ts`, `nothing.ts` | Refusing something (`refuse()`), the app's address and link previews, and two tiny helpers |

### `src/server`: what every request needs

| Folder or file | What is in it |
| --- | --- |
| `http.ts` | `respond()`, which wraps every API route: checks the session, runs the work, turns errors into answers |
| `actor.ts` | Who the request is for, and in which wedding |
| `auth/` | Passwords, sessions, Google, roles, and slowing down whoever guesses |
| `db/` | The connection (SQLite or PostgreSQL), the tables' types (`tables/`), each change of the schema (`migrations/`), and two guards on every query: `event-scope.ts` keeps each wedding's data apart, `read-only.ts` refuses changes from a view-only account |
| `audit/` | The history: the rows before and after each change, and undoing it |
| `openapi/` | The API's answers and parameters, for `docs/openapi.json` |
| `file-store.ts` | Where receipts are kept: Vercel Blob, or a local folder |
| `monitoring.ts` | Errors and timings, sent to Grafana |
| `app-settings.ts` | What the master account chose for the whole app |
| `refused-fields.ts`, `backup-files.ts`, `process-wide.ts`, `plain-http.ts` | Small helpers: which fields a request got wrong, the receipts in a backup, keeping one of something for the whole server, and running without HTTPS in the browser tests |

### Following one change through the folders

What happens when someone adds a guest:

1. `src/app/(planner)/guests/page.tsx` shows `ResourcePage` from `src/features/records/ui/`, set up by
   `src/features/records/model/resources/guests.ts`.
2. The form's **Save** calls `saveRecord()` (`src/features/records/hooks/save-record.ts`), which sends the guest through
   `api()` (`src/shared/client/api.ts`) to `POST /api/v1/guests`.
3. `src/proxy.ts` lets the request through, and `src/app/api/v1/guests/route.ts` answers it. `respond()` checks the
   session and `readJson()` checks the fields against `src/shared/domain/schemas/guests.ts`.
4. `createGuest()` (`src/features/guests/server/create-guest.ts`) applies the rules, such as adding the bride and groom
   together, and saves in one transaction. The database adds the open wedding to each query by itself.
5. In the same transaction, `src/server/audit/` records the change for the History page.
6. The list loads again. If the server refused, its answer has a code, and `errorText()`
   (`src/shared/client/error-text.ts`) says it in the reader's language.

In the demo, step 2 ends in `src/features/demo/model/`, and nothing reaches the server.

### Where to look

| To change… | Start in |
| --- | --- |
| a column, field or filter of a list | `src/features/records/model/resources/` |
| a rule about guests, pairs or RSVP answers | `src/features/guests/server/` |
| how a cost is worked out | `src/features/expenses/model/` |
| the RSVP page or the invitation | `src/features/rsvp/ui/` |
| the menu | `src/features/planner/model/navigation.ts` |
| a Romanian text | `src/shared/i18n/ro/` |
| a colour or a size | `src/shared/styles/tokens.css` and the palettes beside it |
| what a request may contain | `src/shared/domain/schemas/` |
| the database's tables | `src/server/db/migrations/` and `src/server/db/tables/` |
| who may do what | `src/server/auth/` and `src/features/weddings/server/members.ts` |
