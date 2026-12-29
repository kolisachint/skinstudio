# Run it on a small server

The app is one program, one folder for its backups, and a PostgreSQL. The plan is to run both on the same server. Together they fit a Linux server with 1 GB of memory, x64 or Arm. Nothing has been put online yet.

## 1. Build

Build on the same kind of machine it will run on. Bun's ahead-of-time compiler cannot build for another kind.

```
bun install && bun run build
```

For an Arm server without a build machine, build on the server itself, or make the slower version elsewhere: `bun run web && bun compile --no-aot --target=bun-linux-arm64 ./src/server/main.ts --outfile dist/skinstudio`.

The website is a folder, `dist/site`. Copy it beside the program and name it in `SITE_DIR`. The website opens at `/`, the app at `/app`. Without the folder the app opens at `/` too. The server compresses the pages and tells browsers to keep pictures and films.

## 2. PostgreSQL on the same server

Version 16 or newer. Ubuntu 24.04 brings 16: `sudo apt install postgresql`. It listens only inside the server, so leave it like that, and keep port 5432 closed in the firewall.

Make two logins and a database, once. Choose two long passwords of letters and numbers, for example with `openssl rand -hex 24`.

```
sudo -u postgres psql
create role skin_owner login password 'OWNER-PASSWORD';
create role skin_app login password 'APP-PASSWORD';
create database clinic owner skin_owner template template0 encoding 'UTF8';
```

| Login | Used | May |
|---|---|---|
| `skin_owner` | Only by the command `tables` | Make and complete the tables |
| `skin_app` | By the server, all day | Read and write. The record of who did what: read and add only |

Put the addresses in two files that only root can read:

```
sudo install -d -m 700 /etc/skinstudio
# /etc/skinstudio/app.env
DATABASE_URL=postgres://skin_app:APP-PASSWORD@localhost:5432/clinic
# /etc/skinstudio/owner.env
DATABASE_OWNER_URL=postgres://skin_owner:OWNER-PASSWORD@localhost:5432/clinic

sudo chmod 600 /etc/skinstudio/*.env
```

Make the tables. **Run this again after every update of the app**, before it starts. It adds what is new and changes nothing that has data.

```
sudo sh -c 'set -a; . /etc/skinstudio/app.env; . /etc/skinstudio/owner.env; exec /opt/skinstudio/skinstudio tables'
```

The server never needs the owner's password. Without the right tables, or with the owner's login in `DATABASE_URL`, it does not start and says why. With `DATABASE_OWNER_URL` set, it makes the tables itself at the start. That is handy for trying, not for a clinic.

A database on another server needs an encrypted connection: add `?sslmode=verify-full` to both addresses. This was not tried.

## 3. Settings

| Name | Meaning | Default |
|---|---|---|
| `DATABASE_URL` | The app's login at the database | none, it must be set |
| `DATABASE_OWNER_URL` | The owner's login, for the command `tables` | none |
| `DATA_DIR` | Folder for the backups | `./data` |
| `PORT`, `HOST` | Where it listens | `4180`, all addresses |
| `TRUST_PROXY` | `1` when a web server in front adds HTTPS | off |
| `SITE_DIR` | Folder with the built website | `dist/site` beside the program |
| `SETUP_CODE` | The code for the first login | a new one, printed at the first start |
| `DEMO` | `1` for the demo with invented people | off |

## 4. Keep it running

`/etc/systemd/system/skinstudio.service`:

```
[Unit]
Description=The Skin Studio
After=network-online.target postgresql.service
Wants=postgresql.service

[Service]
ExecStart=/opt/skinstudio/skinstudio
EnvironmentFile=/etc/skinstudio/app.env
Environment=DATA_DIR=/var/lib/skinstudio SITE_DIR=/opt/skinstudio/site HOST=127.0.0.1 TRUST_PROXY=1
User=skinstudio
StateDirectory=skinstudio
Restart=always
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

## 5. HTTPS

Patient data must never travel without HTTPS. With [Caddy](https://caddyserver.com) this is the whole file:

```
clinic.example.com {
  reverse_proxy 127.0.0.1:4180
}
```

Close every other port in the server's firewall. `GET /healthz` answers `ok` while the app and its database work.

## 6. Backups, and moving to another server

- The owner sets a backup password in More, Backup. From then on the app makes an encrypted backup every night after 2 AM, opens it once to prove that it works, and keeps the last 14 in `DATA_DIR/backups`. Photos are inside. No other tool is needed.
- Copy that folder to another place every day. A backup on the same disk does not help when the server is lost.
- To move: make a backup on the old server and download it. On the new server do steps 2 to 5, make a login, and restore the file in More, Backup with its password. Patients, bills, stock, photos, logins and the record all come along.
- A restore replaces everything in one step or changes nothing. The app first saves today's data as "before a restore" in the same list. The record keeps its lines and gets the missing ones.
- An older version of the app kept its data in one SQLite file, `clinic.db`. To bring it over, stop the old app, make the tables as above, and run this before the first start:

```
sudo sh -c 'set -a; . /etc/skinstudio/app.env; exec /opt/skinstudio/skinstudio copy /path/to/clinic.db'
```

It copies in one step, compares the money, the stock and the number of rows on both sides, and leaves the file as it is. Then everyone signs in again.

## The prototype on GitHub Pages

`bun scripts/site.ts pages` makes `dist/pages`, a folder without any server part. It can lie on any plain host. For GitHub Pages it goes to a branch of its own, `gh-pages`, and the owner of the repository chooses that branch once: Settings, Pages, Build and deployment, Source "Deploy from a branch", `gh-pages`, `/ (root)`, Save.

Everybody with the address can open it, and the address is public. The pages ask search engines to stay out. Never put real patients there: it holds the demo only.
