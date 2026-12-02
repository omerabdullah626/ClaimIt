# Missing Items and Submission Checklist

## a. Screenshots Missing

| ID | Machine | Exact Command to Run |
|---|---|---|
| S0.1 | Host | `git log --format='%h %an %ad %s' --date=short` |
| S1.6 | `bscs25031-docker` | `curl -sk -o /dev/null -w '%{http_code}\n' https://192.168.131.10/api/v1/items && curl -m 5 -v http://192.168.131.20:8000/api/v1/health` |
| S5.4 | `bscs25031-web` | `cat /etc/hosts && getent hosts api.lab.local && grep -n -C 2 proxy_pass /etc/nginx/sites-available/lab` |
| S5.6 | `bscs25031-web` | `sudo ss -tulnp` |
| S5.7 | `bscs25031-api` | `sudo reboot` (then after reconnect) `sudo systemctl status proveit-api --no-pager && curl http://192.168.131.20:8000/api/v1/health` |
| S5.8 | `bscs25031-api` | `sudo grep listen_addresses /etc/postgresql/*/main/postgresql.conf && psql -h 127.0.0.1 -U proveit -d proveit -c 'select 1;'` |
| S6.4 | `bscs25031-docker` | `curl -v --cacert web.crt https://bscs25031-web/api/v1/health` |
| S7.1 | `bscs25031-web` | `sudo ufw status verbose && sudo ufw status numbered` |
| S7.2 | `bscs25031-api` | `sudo ufw status verbose && sudo ufw status numbered` |
| S7.3 | `bscs25031-docker` | (Before UFW enabled) `nmap -Pn -p 22,80,443,8000,5432 192.168.131.10 192.168.131.20` |
| S7.4 | `bscs25031-docker` | (After UFW enabled) `nmap -Pn -p 22,80,443,8000,5432 192.168.131.10 192.168.131.20` |
| S7.5 | `bscs25031-docker` | `curl -k https://192.168.131.10/api/v1/health` |
| S7.6 | `bscs25031-docker` | `curl -m 5 -v http://192.168.131.20:8000/api/v1/health` |
| S7.7 | `bscs25031-web` | `curl http://api.lab.local:8000/api/v1/health` |
| S7.8 | `bscs25031-docker` | `nc -vz -w 3 192.168.131.20 5432` |
| S7.9 | `bscs25031-web` | `nc -vz -w 3 192.168.131.20 5432` |
| S7.10 | `bscs25031-api` | `nc -vz 127.0.0.1 5432` |
| S7.11 | `bscs25031-docker` | `nc -vz -w 3 192.168.131.10 8080` |
| S8.2 | `bscs25031-docker` | `docker compose ps && curl -k https://localhost/api/v1/health` |
| S8.10 | `bscs25031-docker` | `bash ~/run_tests.sh https://localhost` |
| S8.11 | `bscs25031-docker` | `for i in $(seq 1 20); do curl -sk -o /dev/null -w '%{http_code}\n' -X POST https://localhost/api/v1/auth/login -H 'Content-Type: application/json' -d '{"username":"x","password":"y"}'; done` |
| S8.12 | `bscs25031-docker` | `curl -vk -c cookie.txt -X POST https://localhost/api/v1/auth/login -H 'Content-Type: application/json' -d '{"username":"alice","password":"Password123"}'` |
| S8.13 | `bscs25031-docker` | `docker compose down && docker compose up -d && curl -sk -b cookie.txt https://localhost/api/v1/items` |
| S9.7 | `bscs25031-docker` | (With `postgresql` stopped on `bscs25031-api`) `curl -vk -b cookie.txt https://192.168.131.10/api/v1/items && curl -sk https://192.168.131.10/api/v1/health` |

## b. Screenshots Present but Unusable / Incomplete

- `screenshots/SSL certificate verify ok.png` (S6.4): Cropped to 4 lines; does not show the `curl -v --cacert` command or the `student@bscs25031-docker` terminal prompt.
- `screenshots/vm1-to-vm2-ping-and-vice-verse.png` (for S5.4): Shows `/etc/hosts` and `getent hosts api.lab.local`, but does not show the Nginx `proxy_pass` configuration lines.
- `screenshots/VM2_api_service_and_postgres_ports.png` (for S5.7): Shows `systemctl status proveit-api` and `curl` health check, but does not show `sudo reboot` / post-reboot persistence.
- `screenshots/443openrestclosed.png` (for S8.2): Shows `curl -k https://localhost/api/v1/health`, but does not show `docker compose ps`.
- `screenshots/fault#1 fix.png`: VirtualBox console shows `proveit-api.service` and `sudo systemctl daemon-reload` (`student@bscs25031-api` is visible at the bottom, though the top of the unit file is slightly clipped).
- `screenshots/logsfromweb`: Valid PNG image, but filename has no `.png` extension (may cause issues with some Markdown/PDF converters).
- `screenshots/db-reachable-hostedon-api.png`: Shows `curl -vk` from `bscs25031-web` instead of `bscs25031-docker` and has a red hand-drawn annotation ("Main thing"); `HTTP1.1 ... response lines(1).png` was used for S1.2 instead.
- `screenshots/comparisontable for report.png` and `screenshots/table for step 1.9.2.png`: Screenshots of the lab guide itself, not VM command outputs.

## c. Secrets Exposed

1. **`screenshots/fault#2 fixed.png`** — **CRITICAL**: The terminal window on `bscs25031-api` displays the full contents of `/etc/proveit/api.env`, including `DB_PASSWORD`, `JWT_SECRET`, and `ENCRYPTION_KEY`. **Action:** Blur/redact the top half of the terminal or retake the screenshot without printing `/etc/proveit/api.env`. (Omitted from `Project01_bscs25031_bscs25135_final.md`.)
2. **`screenshots/Screenshot From 2026-11-27 23-23-47.png`** (S2.1) — Displays the full `access_token` JWT value in `Added cookie` and `set-cookie` lines (and test user password `Password123`). **Action:** Blur the JWT string in the `set-cookie` output.
3. **`screenshots/ratelimiting.png`** (S3.2 / S4.1 / S4.2) — Displays the full `access_token` JWT value in the `Added cookie` and `set-cookie` lines at the top of the right terminal. **Action:** Blur the JWT string or crop out the `set-cookie` lines.
4. **`screenshots/access_token.png`** (S2.2) — Displays the beginning of a real `access_token` JWT value in the browser DevTools `Value` column. **Action:** Blur the `Value` column if required.

## d. Placeholders Still to Fill by Hand

- **Cover Page**: `Submission date`, and optional sentence on instructor approval / `ip route` overlap for `192.168.131.0/24`.
- **Section 2 (Contribution Statements)**: Exact main contributions for Partner A (`Tayyab Ahmed Minhas`) and Partner B (`Omer Abdullah`).
- **Section 3.1 (Table)**: Status `201` observed column (if you want to capture/verify it) and `500` observed column (after capturing S9.7).
- **Section 4.2 (Name resolution)**: `hosts:` line from `grep hosts /etc/nsswitch.conf` on VM1.
- **Section 6.2 (nmap before and after)**: All before/after cells (`22`, `80`, `443`, `8000`, `5432`) once S7.3 and S7.4 are captured, plus optional host nmap screenshot.
- **Section 6.3 (Test table)**: Observed column for tests 1–7 once S7.5–S7.11 are captured.
- **Section 6.4 (Written answers)**: Optional `ufw reject 8080/tcp` demo result.
- **Section 7.5 (Comparison table)**: Measured VM boot time and measured `docker compose up` time.
- **Section 8.1, 8.2, 8.3 (Break and Fix)**: Fault names, symptoms, tools in order, root causes, fixes, partner attribution (which 3 were injected by Partner A vs Partner B — note 7 faults are in `./screenshots/`), and time taken in minutes.
- **Section 8.5 (Troubleshooting method)**: 1–2 sentences on what you learned.
- **Section 10 (Conclusion)**: 2–3 sentences with your own conclusions.

## e. Contradictions Found

1. **Section 3.1, Figure 3.5 (`vm2jornal.png`)**: The template text states: *"Backend log. The request source is VM1 (192.168.131.10), because VM1 is the proxy."* However, `vm2jornal.png` shows uvicorn logging `192.168.131.30:0` (VM3's client IP), because uvicorn was started with `--proxy-headers` and Nginx passes `X-Forwarded-For`.
2. **Appendix A (Repository Layout)**: The template lists `deploy/nginx-vm.conf`, `deploy/proveit-api.service`, `deploy/api.env.example`, `deploy/ufw-vm1.txt`, and `deploy/ufw-vm2.txt`, none of which exist in the workspace `deploy/` directory.

## Submission Check

### 1. Required Files Check
- **Backend source**: Present (`backend/app/config.py`, `main.py`, `models.py`, `security.py`, `seed.py`, `requirements.txt`).
- **Frontend source**: Present (`frontend/src/App.jsx`, `api.js`, `components/*`, `package.json`, `vite.config.js`).
- **Dockerfiles & docker-compose.yml**: Present (`backend/Dockerfile`, `deploy/docker/docker-compose.yml`, `deploy/docker/web/Dockerfile`, `deploy/docker/web/nginx.conf`).
- **Test script**: Present (`deploy/tests/run_tests.sh`).
- **VM Nginx config (`deploy/nginx-vm.conf`)**: **MISSING** from workspace.
- **Systemd unit (`deploy/proveit-api.service`)**: **MISSING** from workspace.
- **Example env (`deploy/api.env.example`)**: **MISSING** from workspace.
- **UFW status outputs (`deploy/ufw-vm1.txt`, `deploy/ufw-vm2.txt`)**: **MISSING** from workspace.

### 2. Committed Secrets & Unwanted Artifacts Check
- **Source code (`backend/app/`, `frontend/src/`, `deploy/`)**: Clean — no hardcoded `JWT_SECRET`, `ENCRYPTION_KEY`, `DB_PASSWORD`, `.env` files, or private keys found.
- **Private key / cert headers in `backend/venv/`**: Only third-party library files (`backend/venv/lib/python3.14/site-packages/cryptography/hazmat/primitives/serialization/ssh.py:77` and `pip/_vendor/certifi/cacert.pem:1971,2010`), not tracked in git.
- **`venv` and `node_modules`**: Present on disk (`./backend/venv`, `./frontend/node_modules`), **not** tracked in git (`git ls-files` confirms they are ignored).
- **Tarballs committed in git**: `backend.tar.gz` and `proveit-docker.tar.gz` are tracked in the repo root (verify they do not contain `.env` or private keys before final submission).

### 3. Git Log & Commit Counts per Author
Both partners have commits in the repository (`git shortlog -sn --all`):
- **Omer Abdullah** (`omerabdullah626@gmail.com`): 9 commits
- **devonecro** (`tayyabahmed835@gmail.com` — Tayyab Ahmed Minhas): 9 commits
- **ShadeHexSD** (`bscs25031@itu.edu.pk` — Tayyab Ahmed Minhas): 1 commit
- **Tayyab Ahmed Minhas** (`85628352+devonecro@users.noreply.github.com`): 1 commit
(Total: 20 commits — 11 by Tayyab Ahmed Minhas / bscs25031, 9 by Omer Abdullah / bscs25135.)
