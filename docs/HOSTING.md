# Run it on a small server

The app is one program and one folder. It fits a Linux server with 1 GB of memory, x64 or Arm. It has not been put online yet.

## 1. Build

Build on the same kind of machine it will run on. Bun's ahead-of-time compiler cannot build for another kind.

```
bun install && bun run build
```

For an Arm server without a build machine, build on the server itself, or make the slower version elsewhere: `bun run web && bun compile --no-aot --target=bun-linux-arm64 ./src/server/main.ts --outfile dist/skinstudio`.

## 2. Settings

| Name | Meaning | Default |
|---|---|---|
| `DATA_DIR` | Folder for the database and the backups | `./data` |
| `PORT`, `HOST` | Where it listens | `4180`, all addresses |
| `TRUST_PROXY` | `1` when a web server in front adds HTTPS | off |
| `SETUP_CODE` | The code for the first login | a new one, printed at the first start |
| `DEMO` | `1` for the demo with invented people | off |

## 3. Keep it running

`/etc/systemd/system/skinstudio.service`:

```
[Unit]
Description=The Skin Studio
After=network-online.target

[Service]
ExecStart=/opt/skinstudio/skinstudio
Environment=DATA_DIR=/var/lib/skinstudio HOST=127.0.0.1 TRUST_PROXY=1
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

## 4. HTTPS

Patient data must never travel without HTTPS. With [Caddy](https://caddyserver.com) this is the whole file:

```
clinic.example.com {
  reverse_proxy 127.0.0.1:4180
}
```

Close every other port in the server's firewall. `GET /healthz` answers `ok` while the app and its database work.

## 5. Backups, and moving to another server

- The owner sets a backup password in More, Backup. From then on the app makes an encrypted backup every night after 2 AM, opens it once to prove that it works, and keeps the last 14 in `DATA_DIR/backups`.
- Copy that folder to another place every day. A backup on the same disk does not help when the server is lost.
- To move: make a backup on the old server and download it. Start the app on the new server, make a login, and restore the file in More, Backup with its password. Patients, bills, stock, photos, logins and the record all come along.
