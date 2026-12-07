# ClaimIt

ClaimIt is a lost-and-found website for a campus. Someone who finds an item posts it with the public details (what it is, where, when) and one private detail only the real owner would know, like "the sticker on the lid is a red dinosaur". Everyone can see the item, but nobody sees the private detail or the finder's phone number. To get the phone number, a person has to type the correct private detail. Three wrong guesses on an item and they are blocked from it.

## How it fits together

```
Browser ──HTTPS 443──▶ VM 1  (192.168.131.10)  Nginx + website files
                          │ HTTP 8000
                          ▼
                       VM 2  (192.168.131.20)  API (FastAPI) + PostgreSQL

Docker VM (192.168.131.30): the same app as 3 containers (web, api, db)
Cloud (Azure VM & AWS EC2): deployed using the same Nginx + FastAPI + PostgreSQL setup
```

| Part | Tech |
|---|---|
| Frontend | React (Vite) |
| Backend | Python FastAPI |
| Database | PostgreSQL |
| Web server | Nginx (HTTPS, login rate limit) |

The IPs above are the ones used in this repo. If yours differ, see [Using different IPs](#using-different-ips).

---

## 0. Before you start

Generate your secrets once per deployment. Keep them out of git.

```bash
openssl rand -hex 16                              # DB_PASSWORD
openssl rand -hex 32                              # JWT_SECRET
openssl rand -base64 32 | tr '+/' '-_'            # ENCRYPTION_KEY
```

Pick an `ADMIN_PASSWORD` too. You will log in as user `admin` with it.

Build the website files once, on any machine with Node 20+:

```bash
cd frontend
npm ci
npm run build        # creates frontend/dist
```

---

## 1. Run locally on your host machine

Needs Python 3.12+ and Node 20+. This uses SQLite, so no database install.

**Terminal 1: backend**

```bash
cd backend
python3 -m venv venv
source venv/bin/activate            # Windows: venv\Scripts\activate
pip install -r requirements.txt

export DATABASE_URL=sqlite:///claimit.db
export JWT_SECRET=<your JWT_SECRET>
export ENCRYPTION_KEY=<your ENCRYPTION_KEY>
export COOKIE_SECURE=false          # required: local is HTTP, not HTTPS
export ADMIN_PASSWORD=<your ADMIN_PASSWORD>

python -m app.seed                  # creates tables, admin user, 10 demo items
uvicorn app.main:app --port 8000
```

**Terminal 2: frontend**

```bash
cd frontend
npm ci
npm run dev
```

Open http://localhost:5173. Log in as `admin`, or register a new user.

---

## 2. Deploy on VM 2 (API + database). Do this first.

Ubuntu, user `student`, IP `192.168.131.20`.

**Install**

```bash
sudo apt update
sudo apt install -y python3-venv postgresql
```

**Create the database**

```bash
sudo -u postgres psql -c "CREATE USER proveit WITH PASSWORD '<DB_PASSWORD>';"
sudo -u postgres psql -c "CREATE DATABASE proveit OWNER proveit;"
```

PostgreSQL listens on localhost only by default. Leave it that way.

**Copy the backend** from your host (run on the host):

```bash
scp -r backend student@192.168.131.20:/home/student/
```

**Set up Python** (on VM 2):

```bash
cd /home/student/backend
python3 -m venv venv
venv/bin/pip install -r requirements.txt
```

**Create the secrets file**

```bash
sudo mkdir -p /etc/proveit
sudo nano /etc/proveit/api.env
```

```
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=proveit
DB_USER=proveit
DB_PASSWORD=<DB_PASSWORD>
JWT_SECRET=<JWT_SECRET>
ENCRYPTION_KEY=<ENCRYPTION_KEY>
HOST_IP=192.168.131.20
COOKIE_SECURE=true
```

```bash
sudo chmod 640 /etc/proveit/api.env
```

**Create tables and demo data**

```bash
set -a; source <(sudo cat /etc/proveit/api.env); set +a
ADMIN_PASSWORD=<ADMIN_PASSWORD> venv/bin/python -m app.seed
```

**Start the API as a service**

```bash
sudo cp /path/to/repo/deploy/proveit-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now proveit-api
curl http://192.168.131.20:8000/api/v1/health      # should say db_reachable: true
```

**Firewall**

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from <ADMIN_IP> to any port 22 proto tcp
sudo ufw allow from 192.168.131.10 to any port 8000 proto tcp
sudo ufw enable
```

Port 5432 is deliberately not opened.

---

## 3. Deploy on VM 1 (website + HTTPS)

Ubuntu, user `student`, IP `192.168.131.10`.

**Install**

```bash
sudo apt update
sudo apt install -y nginx
```

**Copy the website files** from your host (run on the host, after `npm run build`):

```bash
scp -r frontend/dist student@192.168.131.10:/tmp/app
```

```bash
sudo mkdir -p /var/www/app
sudo cp -r /tmp/app/* /var/www/app/
```

**Point to VM 2 by name**

```bash
echo "192.168.131.20 api.lab.local" | sudo tee -a /etc/hosts
```

**Make a self-signed certificate**

```bash
sudo mkdir -p /etc/ssl/lab
sudo openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout /etc/ssl/lab/web.key -out /etc/ssl/lab/web.crt \
  -subj '/CN=bscs25031-web' \
  -addext 'subjectAltName=DNS:bscs25031-web,IP:192.168.131.10'
```

**Enable the site**

```bash
sudo cp /path/to/repo/deploy/nginx-vm.conf /etc/nginx/sites-available/lab
sudo ln -s /etc/nginx/sites-available/lab /etc/nginx/sites-enabled/lab
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

**Firewall**

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from <ADMIN_IP> to any port 22 proto tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

**Check:** open `https://192.168.131.10`. The browser will warn about the self-signed certificate; that is expected. Port 80 redirects to HTTPS.

---

## 4. Deploy on the Docker VM

Ubuntu with Docker Engine and the Compose plugin installed, IP `192.168.131.30`. Everything runs in 3 containers. Only port 443 is exposed.

**Install Docker** (skip if already installed)

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER      # log out and back in after this
```

**Copy the repo to the VM and add the website files**

```bash
# on the host, after npm run build
cp -r frontend/dist deploy/docker/web/dist
scp -r backend deploy student@192.168.131.30:/home/student/claimit/
```

**Make the certificate**

```bash
cd /home/student/claimit/deploy/docker
mkdir certs
openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout certs/web.key -out certs/web.crt \
  -subj '/CN=bscs25031-docker' \
  -addext 'subjectAltName=DNS:bscs25031-docker,IP:192.168.131.30'
```

**Create the secrets file** `deploy/docker/.env`

```
DB_PASSWORD=<DB_PASSWORD>
JWT_SECRET=<JWT_SECRET>
ENCRYPTION_KEY=<ENCRYPTION_KEY>
```

**Start**

```bash
docker compose up -d --build
docker compose ps                                   # db, api, web should be running
```

**Create tables and demo data**

```bash
docker compose exec -e ADMIN_PASSWORD=<ADMIN_PASSWORD> api python -m app.seed
```

**Check:** `curl -k https://localhost/api/v1/health`, or open `https://192.168.131.30`.

Do not enable UFW on this VM to protect containers: Docker-published ports bypass UFW. Only 443 is published, which is the protection.

Data survives restarts (`docker compose down` then `up -d`). `docker compose down -v` deletes the database.

---

## 5. Test it

From any machine that can reach the server:

```bash
bash deploy/tests/run_tests.sh https://192.168.131.10     # VMs
bash deploy/tests/run_tests.sh https://192.168.131.30     # Docker
```

Each line prints expected vs got status codes. They should match. Wait 60 seconds between runs because the login rate limit counts these logins.

---

## Cloud Deployments (Azure & AWS)

In addition to the local VirtualBox and Docker deployments, ClaimIt was deployed on both **Microsoft Azure (Azure Virtual Machines)** and **Amazon Web Services (AWS EC2)** using the same **Nginx + FastAPI + PostgreSQL** architecture:

- **Compute & Services:** Ubuntu VMs running Nginx (static React build, TLS termination, `/api/` reverse proxy, login rate limiting), FastAPI under `uvicorn` managed by `systemd` (`proveit-api.service`), and PostgreSQL bound to `127.0.0.1:5432`.
- **Cloud Firewalling (NSGs / Security Groups):** Inbound rules mirror the local UFW policy — ports `80` and `443` open for web traffic, port `22` restricted to the admin IP, port `8000` restricted to the web tier, and port `5432` kept closed to external traffic.
- **Configuration & Secrets:** Environment variables (`DB_PASSWORD`, `JWT_SECRET`, `ENCRYPTION_KEY`, `COOKIE_SECURE=true`) are stored in `/etc/proveit/api.env` (`chmod 640`) on the server and never committed to the repository.

---

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| `502 Bad Gateway` | API on VM 2 is down: `sudo systemctl status proveit-api` |
| `504 Gateway Timeout` | VM 2 firewall is blocking port 8000 from VM 1 |
| `500` on items, health says `db_reachable: false` | Wrong `DB_PASSWORD` in `/etc/proveit/api.env`, or PostgreSQL is stopped |
| Login works but you are logged out instantly (local) | `COOKIE_SECURE` must be `false` on plain HTTP |
| API crashes with `Missing environment variable` | `JWT_SECRET`, `ENCRYPTION_KEY` or `DB_PASSWORD` not set |
| `429` on login | Login rate limit (5 per minute per IP). Wait a minute. |

## Using different IPs

Edit these before deploying:

- `deploy/proveit-api.service`: `--host` (VM 2 IP) and `--forwarded-allow-ips` (VM 1 IP); also `User` and `WorkingDirectory` if not `student`
- `deploy/nginx-vm.conf`: `server_name` (VM 1 IP)
- The certificate `subjectAltName` IP on each machine

## Security notes

- Never commit `.env` files, `*.key` or `*.pem` files.
- Never reuse the secrets from `deploy/api.env.example`. Generate your own (section 0).
- Changing `ENCRYPTION_KEY` after data exists makes old secrets and phone numbers unreadable.
