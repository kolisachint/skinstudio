# The database

The clinic's data lies in PostgreSQL 16 or newer. The demo in the browser keeps its data in a small SQLite inside the page. Both use the same tables, [`schema.sql`](../src/core/schema.sql), and the same queries in `src/core`.

| File | What it does |
|---|---|
| [`src/core/kit.ts`](../src/core/kit.ts) | `Db`: all, get, run and tx. The app's only door to the data |
| [`src/server/sql.ts`](../src/server/sql.ts) | Turns the shared SQL into PostgreSQL's words, and refuses what would mean something else there |
| [`src/server/store.ts`](../src/server/store.ts) | The connection, the tables, the two logins |
| [`src/server/backup.ts`](../src/server/backup.ts) | Encrypted backups and the restore |
| [`src/server/copy.ts`](../src/server/copy.ts) | Brings over a clinic from the older app's SQLite file |
| [`scripts/pg.ts`](../scripts/pg.ts) | A PostgreSQL of its own for the demo and the tests |

## Rules for writing a query

Write plain SQL with `?` for each value. `bun run test` reads every query in `src/core` with PostgreSQL and names the file and the reason when one does not work.

| Write | Not | Why |
|---|---|---|
| `where active = 1`, `where true` | `where active`, `where 1` | PostgreSQL does not take a number for yes or no |
| A number for a number column, a text for a text column: `String(id)` into `links.ref` | A text for `id` | It does not turn one into the other. The test of single queries cannot see this, so call the new step in a test |
| `x is not distinct from ?` | `x is ?` | For a value that can be empty |
| Every plain column of a `group by` query in the `group by`, or group by the table's `id` | A column left over | SQLite picks any row, PostgreSQL refuses |
| `select * from (select ... as here ...) p order by here is null` | `order by here is null` next to `as here` | A new name works alone in `order by`, not inside an expression, and never in `where` |
| `order by` whenever the order matters, with `id` at the end when two rows can tie | Hoping for the order of entry | PostgreSQL gives changed rows back in another place |
| `string_agg(x, ', ' order by id)`, `coalesce`, `case when`, `substr(x, 1, 7)` | `group_concat`, `iif`, `strftime`, `date('now')`, `json_extract`, `avg`, `round` | The second group is not in both databases. Dates come from `c.now`, lists are opened with `list()` |
| `insert into t (a, b) values (?, ?) on conflict (a) do update set ...` | `insert or replace`, an insert without column names | `insert or ignore` works too |
| Lower case names, `as roomName` for a result | `"quoted"` names | Names that PostgreSQL keeps for itself, like `user` and `full`, are quoted for you |
| Let a mistake inside `tx` end the whole step | Catch it and go on | After one failed statement PostgreSQL takes nothing more in that step |

Done for you: `like` makes no difference between a and A, empty values sort first, texts sort by their letters' codes, sums and counts come back as plain numbers, and yes or no as 1 or 0.

## Rules for tables

- Only `integer` and `text`. Money is whole paise. Dates are text.
- Each table is `create table if not exists name (...) strict;`, and its number is `id integer primary key`.
- A trigger can only refuse: `begin select raise(abort, 'Why'); end;`. A table that refuses deleting also refuses being emptied at once.
- **New tables, columns, indexes, checks and triggers are added by themselves** when the tables are made ready. A new column in a table that exists needs a default, or may be empty. A changed check is made again, and all rows must pass it.
- **A column is never changed or removed by itself.** The app stops and says which one. Add a new column beside it and fill it. If it must be changed, make a backup, change it by hand as the owner, and set its comment to the text that the message shows.

## Two logins

| | Owner, `skin_owner` | App, `skin_app` |
|---|---|---|
| Used | For a moment, to make or complete the tables | All day by the server |
| Address | `DATABASE_OWNER_URL` | `DATABASE_URL` |
| Tables | Owns them | Reads, adds, changes and deletes rows. Cannot change a table |
| The record (`audit`) | A trigger refuses change and delete | May only read and add. Change, delete and emptying are not allowed, and the trigger refuses too |

The server checks at every start that its login could not change the record, and does not start when it could. A real clinic and the demo cannot share a database.

The person who runs the server still has the owner's password and the machine itself. The two logins protect against mistakes and against somebody who breaks into the app, not against that person. Copies of the backups in another place do.

## One change at a time

Every change takes the same lock in the database and holds it until it is finished. Two bookings, payments or sessions at the same moment are looked at one after the other, also with a second copy of the server. Reading never waits.

## Backup and restore

- A backup holds all tables of one moment as lines of text, encrypted while they are written. Nothing readable lies on the disk. Sign-ins, wrong tries and the list of backups stay out.
- A restore first opens the whole file and proves that nobody changed it. Then it saves today's data as a backup of its own, and replaces everything in one step. If anything fails, nothing has changed.
- **The record only grows.** Its lines stay. Lines of the backup that are missing here are added after them, and one new line says who restored what. The app cannot empty the clinic without that line.
- Numbers of rows are not given twice, so an old line never points to a new patient. Bill numbers and patient IDs continue from the restored data.
- A backup of an older version can be restored. New columns get their default. A backup of a newer version is refused.
- In the demo, "Start again" empties the record too. The function for it exists only in a demo database.

## Next step: row-level security

Who sees which patient is decided in [`access.ts`](../src/core/access.ts) on the server, for every read. PostgreSQL could check the same a second time: the server would tell it who is signed in at the start of each step, and rules on `patients`, `appts`, `rx`, `photos` and `treatments` would hide the tenant doctor's rows from the clinic and the other way round. It is not built. The reads of one screen would each need a step of their own, and some checks need rows that the person may not see, for example that a room is taken.
