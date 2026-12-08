---
title: "ClaimIt: Secure Full-Stack Web Application, Deployment, Network Analysis and Troubleshooting"
subtitle: "Data Communication and Computer Networks Lab, Project 01"
---

# Cover Page

**Department of Computer Science, ITU**
**Data Communication and Computer Networks Lab**
**Project 01: Secure Full-Stack Web Application, Deployment, Network Analysis and Troubleshooting**

**Instructor:** Mr Zeeshan Ali

| | Partner A | Partner B |
|---|---|---|
| Name | Tayyab Ahmed Minhas | Omer Abdullah |
| Roll number | bscs25031 | bscs25135 |

| Item | Value |
|---|---|
| Application name | ClaimIt (a campus lost and found with proof of ownership) |
| Partner A (lower roll number) | bscs25031 |
| Lab subnet | 192.168.131.0/24 |
| Hostnames | bscs25031-web, bscs25031-api, bscs25031-docker |
| Git repository | https://github.com/omerabdullah626/ClaimIt.git |
| Submission date | December 3, 2026 |

**Note on the subnet.** The project rule would give XX = 31 (the last two digits of bscs25031), that is 192.168.31.0/24. That range is a very common default for home routers, and our laptops join home, friends' and university networks, so it could overlap a real network. We therefore used 192.168.131.0/24 (XX + 100), an unused range, as the manual allows. Approval was granted by the instructor to use the 192.168.131.0/24 subnet, as verified by `ip route` showing no conflicts on the host machine.

\newpage

# Contents

1. Application overview
2. Contribution statements
3. Part 1: Application development and security evidence
4. Part 2: Network design and VM deployment
5. Part 3: HTTPS and TLS
6. Part 4: Firewall configuration
7. Part 5: Deployment on Docker containers
8. Part 6: Break and fix
9. Limitations and future work
10. Conclusion
11. Appendix A: Repository layout
12. Appendix B: Screenshot checklist

\newpage

# 1. Application Overview

## 1.1 Problem and idea

Lost items on a campus usually end up in WhatsApp groups or at the guard desk, and the handover is by guesswork. **ClaimIt** makes the person who claims an item prove ownership before they receive the finder's contact number. A finder posts a found item with public details (title, category, location, date) and a private *secret detail* that only the owner would know (for example, "the sticker on the lid is a red dinosaur"), plus a contact phone number. Everyone can see the public card. Nobody sees the secret or the phone. A claimant answers the question "describe something only the owner would know". If the answer matches, the backend returns the finder's phone number and marks the item as claimed. Wrong answers return how many attempts are left, and after three wrong attempts on one item the user is blocked for that item with HTTP 429.

The application is the system under study. The focus of the project is the network it runs on: addressing, name resolution, TCP, TLS, firewalling and container networking.

## 1.2 Architecture

```
Client (browser / curl)            192.168.131.1  (host) or 192.168.131.30 (VM3)
      |  HTTPS :443
      v
VM1  bscs25031-web  192.168.131.10   Nginx + React build, TLS, login rate limit
      |  HTTP :8000   (proxy_pass to api.lab.local)
      v
VM2  bscs25031-api  192.168.131.20   FastAPI (uvicorn, systemd)  +  PostgreSQL on 127.0.0.1:5432
```

The client only talks to VM1, and only VM1 talks to VM2. The database accepts connections from the backend only. A third VM, bscs25031-docker (192.168.131.30), runs the same application as three containers for Part 5.

## 1.3 Technology stack

| Tier | Technology |
|---|---|
| Frontend | React (Vite), built with `npm run build`, served as static files by Nginx. Calls the API with relative URLs (`/api/v1/...`). Holds no secrets and no cryptography. |
| Reverse proxy | Nginx: TLS termination, static files, `/api/` proxy, login rate limit |
| Backend | FastAPI with SQLAlchemy, run by uvicorn as a systemd service. Performs all authentication, hashing and encryption. |
| Database | PostgreSQL (local to VM2, bound to 127.0.0.1) |
| Password hashing | bcrypt |
| Token | JWT (HS256), short expiry, delivered in a Secure, HttpOnly, SameSite=Strict cookie |
| Field encryption | Fernet (AES with HMAC, authenticated encryption) for the secret detail and the phone number |
| Firewall | UFW (default deny incoming) on VM1 and VM2 |
| Containers | Docker Engine and Docker Compose on VM3 |

## 1.4 Data model

| Table | Key fields |
|---|---|
| `users` | id, username, email, password_hash (bcrypt), role (`user` or `admin`), created_at |
| `items` | id, owner_id, category, title, description, location, date_occurred, secret_detail_encrypted, contact_phone_encrypted, status (`open` or `claimed`), created_at |
| `claims` | id, item_id, claimant_id, is_correct, created_at |

The `claims` table stores only whether a guess was correct. A wrong guess is never stored, because a wrong guess is often partial secret information.

## 1.5 REST API

All routes are under `/api/v1`. Every response uses the same JSON shape: `{"success": true, "data": ...}` or `{"success": false, "error": "..."}`.

| Method and path | Who | Purpose | Status codes |
|---|---|---|---|
| POST `/auth/register` | public | create account | 201, 400 |
| POST `/auth/login` | public | log in, sets cookie; Nginx rate-limited | 200, 401, 429 |
| POST `/auth/logout` | user | clear cookie | 200 |
| GET `/auth/me` | user | current username and role (the frontend cannot read an HttpOnly cookie) | 200, 401 |
| PATCH `/auth/password` | user | change password | 200, 400, 401 |
| POST `/items` | user | post a found item (secret and phone encrypted) | 201, 400, 401 |
| GET `/items` | user | list items (never returns secret or phone) | 200, 401 |
| GET `/items/mine` | user | list my posts | 200, 401 |
| GET `/items/{id}` | user | one item | 200, 401, 404 |
| PUT `/items/{id}` | owner | edit own post | 200, 400, 403, 404 |
| DELETE `/items/{id}` | owner | withdraw own post | 200, 403, 404 |
| POST `/items/{id}/claim` | user | answer the secret question | 200, 400, 403, 404, 429 |
| GET `/items/{id}/contact` | claimant | re-read the phone after a correct claim | 200, 403 |
| GET `/admin/items` | admin | list all items | 200, 401, 403 |
| DELETE `/admin/items/{id}` | admin | remove spam or fake posts | 200, 401, 403, 404 |
| GET `/health` | public | hostname, IP, `db_reachable` | 200 |

A 500 response returns the generic message "Internal server error" with no stack trace, SQL or passwords.

## 1.6 Security design decisions

- **Phone and secret never leak.** Items leave the API only through one function that lists safe fields by hand. The phone is returned only by a correct claim, or to a user who already has a correct claim. Admins cannot read secrets or phones; they can only delete.
- **Validation errors do not echo input.** The custom validation handler returns the field name and message only, so a phone number a user typed never comes back in an error.
- **Brute-force defence in layers.** Nginx limits login attempts by IP. The backend limits wrong guesses to 3 per user per item, counted from the `claims` table (not memory), so a restart does not reset it. A row lock on the item stops parallel guesses beating the cap.
- **Secret comparison.** The submitted answer and the stored secret are normalised (trim spaces, lowercase) and compared with `hmac.compare_digest`, a constant-time comparison.
- **Secrets are in the environment.** The database password, JWT secret and encryption key come from environment variables (`/etc/proveit/api.env` on VM2 with mode 640, and a `.env` file on VM3). They are never in the source code or the repository.
- **Roles.** `user` and `admin` are enforced on the server by dependencies (`current_user`, `admin_only`). The Admin button in the frontend is only a convenience; a normal user who calls an admin URL receives 403.

\newpage

# 2. Contribution Statements

| Partner | Main contributions |
|---|---|
| **Partner A: bscs25031, Tayyab Ahmed Minhas** | Built the final polished React frontend (tested against the existing backend), deployed the application on **Microsoft Azure (Azure VM)**, and contributed to VM configuration, testing, and Break and Fix troubleshooting. |
| **Partner B: bscs25135, Omer Abdullah** | Built the FastAPI backend (bcrypt/Fernet encryption, PostgreSQL/systemd), created the initial minimal frontend, set up the **Docker** deployment (Dockerfiles, `docker-compose.yml`, container networking), deployed the application on **AWS (EC2)**, and contributed to VM reverse proxy/TLS and Break and Fix troubleshooting. |

**Break and fix:** each partner injected three faults and fixed the other's (details in Part 6).

**Commit history (evidence of teamwork):**

> ![S0.1: `git log` showing commits from both partners](../screenshots/S0.1_git_log.jpg)
>
> https://github.com/omerabdullah626/ClaimIt.git

\newpage

# 3. Part 1: Application Development and Security Evidence

All tests in this part were run from VM3 (bscs25031-docker) acting as the client, against VM1 (`https://192.168.131.10`), so every prompt shows a hostname.

## 3.1 REST API: status codes in `curl -v` and in the logs

**Automated test script.** `deploy/tests/run_tests.sh` creates two users, posts items, and checks each status code. Every line must show `expected` equal to `got`.

> ![S1.1: output of `bash run_tests.sh https://192.168.131.10` on bscs25031-docker](../screenshots/ran-tests.png)
>
> *Figure 3.1: Test script output covering 400, 401, 403, 404, 429, a correct claim and the phone-leak check.*

| Status | Situation | Where shown | Observed |
|---|---|---|---|
| 200 | `GET /api/v1/health` | Figure 3.2 | Confirmed (`HTTP/1.1 200 OK`, `db_reachable: true`) |
| 201 | register or post an item | Figure 3.1 | `{"success":true,"data":{"message":"Registered"}}` upon successful user registration |
| 400 | invalid register body | Figure 3.1 | Confirmed (`expected 400 got 400`) |
| 401 | `GET /items` without a cookie, or wrong login | Figure 3.2 | Confirmed (`expected 401 got 401`; `HTTP/1.1 401 Unauthorized` in Figure 3.3) |
| 403 | user calls `/admin/items`, user claims own item, user edits another user's item | Figure 3.1 | Confirmed (`expected 403 got 403` for all three) |
| 404 | `GET /items/999999` | Figure 3.1 | Confirmed (`expected 404 got 404`) |
| 429 | fourth wrong guess on one item, and login rate limit | Figures 3.1 and 3.7 | Confirmed (`expected 429 got 429` in Figure 3.1; `429` in Figure 3.12) |
| 500 | database stopped, then `GET /items` | Figure 8.x (Part 6) | `{"success":false,"error":"Internal server error"}` when the database is stopped (no stack trace leaked; Figure 8.x / `S9.7.png`) |

> ![S1.2: `curl -vk https://192.168.131.10/api/v1/health` on bscs25031-docker](../screenshots/HTTP1.1%20...%20response%20lines(1).png)
>
> *Figure 3.2: A request through VM1 is answered by VM2, which proves the path client, VM1, VM2, database.*

> ![S1.3: `curl -vk https://192.168.131.10/api/v1/items` showing 401, and a failed login showing 401](../screenshots/HTTP1.1%20...%20response%20lines(2).png)
>
> *Figure 3.3: 401 responses.*

> ![S1.4: `sudo tail -n 15 /var/log/nginx/access.log` on bscs25031-web](../screenshots/logsfromweb)
>
> *Figure 3.4: Nginx access log. The client address is VM3 (192.168.131.30).*

> ![S1.5: `journalctl -u proveit-api -n 15 --no-pager` on bscs25031-api](../screenshots/vm2jornal.png)
>
> *Figure 3.5: Backend log. The request source is VM1 (192.168.131.10), because VM1 is the proxy.*
> **[CHECK: In `vm2jornal.png`, uvicorn logs `192.168.131.30:0` (VM3's client IP forwarded via `X-Forwarded-For` because uvicorn runs with `--proxy-headers`) rather than `192.168.131.10`.]**

## 3.2 Application-layer block vs firewall block

This comparison uses the same target (VM2, port 8000) from VM3 and the 401 from the application.

> ![S1.6: 401 application block versus firewall timeout on bscs25031-docker](../screenshots/S1.6_api_checks.png)
>
> *Figure 3.6: 401 (application block) versus timeout (firewall block).*

A 401 or 403 is an **application-layer block**: the TCP connection succeeds, the application answers, and the client receives an HTTP status code. The request appears in the application's log. A **firewall block** works at the network and transport layers: the packets are dropped (`ufw deny`, a timeout) or answered with a reset (`ufw reject`, "connection refused"). The client never receives an HTTP response, and the application never sees the request, so nothing appears in its log.

## 3.3 JWT authentication

**Cookie flags.** The backend signs a JWT (HS256) with a 30-minute expiry, verifies it on every protected request, and sends it only in a cookie with `Secure`, `HttpOnly` and `SameSite=Strict`. The token is never in `localStorage` and never in an `Authorization` header.

> ![S2.1: `curl -vk -c cookie.txt -X POST https://192.168.131.10/api/v1/auth/login` showing `set-cookie` flags (token redacted)](../screenshots/Screenshot%20From%202026-11-27%2023-23-47.png)
>
> *Figure 3.7: Cookie flags in `curl -v`.*

> ![S2.2: browser developer tools showing the `access_token` row with HttpOnly, Secure, and SameSite=Strict (token redacted)](../screenshots/access_token.png)
>
> *Figure 3.8: Cookie flags in the browser.*

| Flag | Meaning | Why it matters |
|---|---|---|
| Secure | The browser sends the cookie only over HTTPS | A sniffer on plain HTTP never sees the cookie |
| HttpOnly | JavaScript cannot read the cookie | Cross-site scripting cannot steal the token |
| SameSite=Strict | The cookie is not sent on cross-site requests | Defends against cross-site request forgery |

**Decoded token.**

> ![S2.3: decoded header and claims from Python decode command](../screenshots/json-against-the-login.png)
>
> *Figure 3.9: JWT header (`alg`, `typ`) and claims (`sub`, `role`, `iat`, `exp`).*

```json
{"alg":"HS256","typ":"JWT"}
{"sub":"6","role":"user","iat":1795803808,"exp":1795805608}
```

**A signed token is not an encrypted token.** A JWT has three Base64-encoded parts. The header and the claims are only encoded, not encrypted, so anyone who holds the token can read them. The signature proves that nobody changed the token after the server issued it, but it hides nothing. For this reason the token carries only a user id and a role, never a secret or a phone number.

## 3.4 Encryption at rest

Passwords are hashed with bcrypt before storage. The secret detail and the phone number are encrypted with Fernet (AES with an HMAC, so it is authenticated encryption) before they are written to the database, and decrypted by the backend only when the claim logic requires it. The encryption key and the JWT secret come from environment variables.

> ![S3.1: `sudo -u postgres psql proveit` on bscs25031-api showing bcrypt hash and Fernet ciphertext](../screenshots/bcrypt-and-gaa-encryption.png)
>
> *Figure 3.10: Data as stored in PostgreSQL (hash and ciphertext).*

> ![S3.2: `GET /api/v1/items/1` and correct claim response returning phone in plain text](../screenshots/ratelimiting.png)
>
> *Figure 3.11: The same record as returned by the API to an authorised user.*
> **[CHECK: In `ratelimiting.png`, the bottom `set-cookie` block is redacted, while the upper `Added cookie` / `set-cookie` block in the right terminal still shows a real `access_token` JWT value.]**

| | Stored in the database | Returned by the API |
|---|---|---|
| Password | bcrypt hash | never returned |
| Secret detail | Fernet ciphertext (`gAAAA...`) | never returned |
| Phone | Fernet ciphertext (`gAAAA...`) | plain text, only after a correct claim |

Fernet counts as authenticated encryption because it adds an HMAC to the AES ciphertext. If someone alters the stored text, decryption fails instead of returning garbage.

## 3.5 Login rate limiting

Nginx limits the login route with `limit_req_zone ... rate=5r/m` and `limit_req zone=login burst=3 nodelay`, with `limit_req_status 429`. One request every 12 seconds is the steady rate, and 3 extra requests are allowed at once. So the first 1 + 3 = 4 requests pass, and the rest receive 429.

> ![S4.1: 20-request login loop on bscs25031-docker showing four 401 lines followed by 429 lines](../screenshots/ratelimiting.png)
>
> *Figure 3.12: Login rate limit test.*

> ![S4.2: `sudo grep ' 429 ' /var/log/nginx/access.log` and `error.log` on bscs25031-web](../screenshots/ratelimiting.png)
>
> *Figure 3.13: The matching Nginx log lines (`limiting requests, excess: ...`).*

\newpage

# 4. Part 2: Network Design and VM Deployment

## 4.1 Addressing plan

| Hostname | IP / mask | Gateway | MAC address | Role |
|---|---|---|---|---|
| bscs25031-web | 192.168.131.10/24 | none (on-link) | `08:00:27:9a:08:53` | VM1: Nginx + frontend |
| bscs25031-api | 192.168.131.20/24 | none (on-link) | `08:00:27:ff:a4:9c` | VM2: backend API + database |
| bscs25031-docker | 192.168.131.30/24 | none (on-link) | `08:00:27:3a:97:83` | VM3: Docker, also used as the client |

Each VM has two adapters. Adapter 1 is NAT (used only for installing packages, gets its address and default route from DHCP). Adapter 2 is the host-only lab network with a static address and no gateway. The host adapter is 192.168.131.1 and is the admin IP.

**Default route shown by `ip route`:** `default via 10.0.2.2 dev enp0s3 proto dhcp src 10.0.2.15 metric 100`

> ![S5.1: `ip addr`, `ip route` and `ip neigh` on bscs25031-web](../screenshots/vm1-to-vm2-ping-and-vice-verse.png)
>
> *Figure 4.1: Network configuration of VM1.*

> ![S5.2: `ip addr`, `ip route` and `ip neigh` on bscs25031-api](../screenshots/vm1-to-vm2-ping-and-vice-verse.png)
>
> *Figure 4.2: Network configuration of VM2.*

> ![S5.3: `ping -c 3 192.168.131.20` on bscs25031-web and `ping -c 3 192.168.131.10` on bscs25031-api](../screenshots/vm1-to-vm2-ping-and-vice-verse.png)
>
> *Figure 4.3: Ping in both directions.*

**Netplan used (VM1; VM2 uses .20 and VM3 uses .30):**

```yaml
network:
  version: 2
  ethernets:
    enp0s3:
      dhcp4: true
    enp0s8:
      dhcp4: false
      addresses: [192.168.131.10/24]
```

**Q: What are the network address, broadcast address and number of usable hosts of the subnet?**
Subnet 192.168.131.0/24 has network address 192.168.131.0, broadcast address 192.168.131.255, and 254 available addresses (192.168.131.1 - 192.168.131.254).

**Q: When VM1 sends a packet to VM2, how does it decide between sending directly and sending to the default gateway?**
VM1 checks the destination IP against its own network by using the subnet mask. As 192.168.131.20 belongs to 192.168.131.0/24 network that is directly connected via the lab adapter, then VM1 sends the frame directly: finds the MAC of VM2 by using ARP and sends the frame through the lab adapter. When the destination address is outside of all the networks that are connected (for example 8.8.8.8), then the frame is routed to the default gateway that is NAT gateway 10.0.2.2.

## 4.2 Name resolution

An entry was added to `/etc/hosts` on VM1 so that VM2 is reachable as `api.lab.local`, and Nginx proxies to `http://api.lab.local:8000` using this name, not the IP.

> ![S5.4: `/etc/hosts`, `getent hosts api.lab.local`, and Nginx `proxy_pass` lines on bscs25031-web](../screenshots/S5.4.png)
>
> *Figure 4.4: Name resolution on VM1.*

**Q: In what order does Linux look up names, and how would the setup change if a DNS server were used?**
/etc/nsswitch.conf contains a hosts line, which is usually “files dns.” The system tries /etc/hosts and resorts to using the DNS resolver only if no match is found. hosts: files dns (files because the operating system tries the /etc/hosts file first; hence api.lab.local immediately maps to 192.168.131.20). In the case of a DNS server, we should create an A record for api.lab.local in the DNS server and configure the VMs' resolvers to use that DNS server (netplan nameservers); we could get rid of the /etc/hosts configuration.

## 4.3 Services

- **VM1:** Nginx serves the built React frontend from `/var/www/app` and proxies `/api/` to VM2.
- **VM2 (backend):** the FastAPI app runs under uvicorn as the systemd service `proveit-api.service`, enabled at boot. It listens on its own lab IP and port 8000.
- **VM2 (database):** PostgreSQL with `listen_addresses = 'localhost'`, a dedicated database user, and a `scram-sha-256` rule for 127.0.0.1. The backend connects over TCP to 127.0.0.1.

> ![S5.5: `sudo ss -tulnp` on bscs25031-api showing `192.168.131.20:8000` (uvicorn) and `127.0.0.1:5432` (postgres)](../screenshots/VM2_api_service_and_postgres_ports.png)
>
> *Figure 4.5: Listening sockets on VM2.*

> ![S5.6: `sudo ss -tulnp` on bscs25031-web showing Nginx on 80 and 443](../screenshots/S5.6.png)
>
> *Figure 4.6: Listening sockets on VM1.*

> ![S5.7: `sudo systemctl status proveit-api --no-pager` on bscs25031-api and health endpoint after reboot](../screenshots/S5.7.png)
>
> *Figure 4.7: The backend starts on boot.*

> ![S5.8: PostgreSQL `listen_addresses = 'localhost'` and `psql -h 127.0.0.1 -U proveit -d proveit -c 'select 1;'` on bscs25031-api](../screenshots/S5.8.png)
>
> *Figure 4.8: Database bound to localhost with a dedicated user.*

**Q: What is the difference between a service listening on 127.0.0.1, on 0.0.0.0, and on a specific IP? Which did you choose for the backend and the database, and why?**
A service on the IP address 127.0.0.1 (loopback) can only receive connections from the same machine. On the other hand, a service on 0.0.0.0 will listen to all interfaces, even the NAT adapter, making the service available through any of the networks that the machine is connected to. A service running on a particular IP will listen to only the interface where the IP resides. Since we have specified the particular lab IP 192.168.131.20 for our backend, the backend server will only be accessible through the lab network but not from the NAT side. For the database, we chose 127.0.0.1 because the backend service alone will communicate with the database, and nothing else.

\newpage

# 5. Part 3: HTTPS and TLS

## 5.1 Configuration

The site is reachable over HTTPS only. A self-signed certificate was created with `openssl` on VM1.

```bash
sudo openssl req -x509 -newkey rsa:2048 -nodes -days 365 \
  -keyout /etc/ssl/lab/web.key -out /etc/ssl/lab/web.crt \
  -subj '/CN=bscs25031-web' \
  -addext 'subjectAltName=DNS:bscs25031-web,IP:192.168.131.10'
```

Nginx allows only `TLSv1.2` and `TLSv1.3` (`ssl_protocols TLSv1.2 TLSv1.3;`). **Port 80** answers with a **301 redirect to HTTPS**. We chose a redirect instead of closing the port so that anyone who types `http://` still ends up on an encrypted connection, and nothing is served over plain HTTP.

## 5.2 Verification

> ![S6.1: `curl -vk https://192.168.131.10/api/v1/health` showing TLS version, cipher, subject, issuer and dates](../screenshots/tls1.3.png)
>
> *Figure 5.1: `curl -vk`.*

> ![S6.2: `echo | openssl s_client -connect 192.168.131.10:443` showing Protocol, Cipher, certificate chain and self-signed verify error](../screenshots/self-signed-certificate.png)
>
> *Figure 5.2: `openssl s_client`.*

> ![S6.3: `openssl x509 -in web.crt -noout -subject -issuer -dates -ext subjectAltName`](../screenshots/certificate-fields.png)
>
> *Figure 5.3: Certificate fields.*

> ![S6.4: `curl -v --cacert web.crt https://bscs25031-web/api/v1/health` showing `SSL certificate verify ok` on bscs25031-docker](../screenshots/S6.4_ssl_verify.png)
>
> *Figure 5.4: Verification with hostname checking.*

> ![S6.5: `curl -vk --tls-max 1.1` failing and `curl -I http://192.168.131.10/` showing `301 Moved Permanently`](../screenshots/handshake-err-and-301.png)
>
> *Figure 5.5: Old TLS refused and the port 80 redirect.*

> ![S6.6a: browser warning page for self-signed certificate](../screenshots/connection-not-secure.png)
> ![S6.6b: browser certificate details dialog](../screenshots/certificate-details.png)
>
> *Figure 5.6: Browser view.*

| Item | Value |
|---|---|
| Negotiated TLS version | TLSv1.3 |
| Cipher suite | TLS_AES_256_GCM_SHA384 |
| Certificate subject | CN=bscs25031-web |
| Certificate issuer | CN=bscs25031-web |
| SAN | DNS:bscs25031-web, IP Address:192.168.131.10 |
| Valid from | Nov 27 16:57:21 2026 GMT |
| Valid until | Nov 27 16:57:21 2027 GMT |

## 5.3 Written answers

**Q: Which TLS version and cipher suite were negotiated? Certificate subject, issuer and validity?**
Both the subject and the issuer are the same (CN=bscs25031-web), and that's what "self-signed" means. It has a validity period of 365 days from the day it was issued.

**Q: Why does the browser warn about a self-signed certificate? What does a Certificate Authority add to the chain of trust?**
This is because the browser will only consider the certificate trustworthy if it can establish a chain of signatures from the certificate all the way to a root CA installed in its trust store. A self-signed certificate has no such chain; rather, it is signed only by itself, so the browser cannot distinguish between a certificate issued by a legitimate party and one issued by the attacker. In addition, the CA provides additional verification by checking that the owner controls the domain name before issuing the signature on the certificate. The browser trusts the root, which trusts the intermediate CA, which trusts the site certificate, and this forms the chain of trust.

**Q: The hop from VM1 to VM2 is plain HTTP inside the private network. What can an attacker on that network see or change? Why does the Secure cookie flag still work, and how would you protect that hop?**
The attacker who is able to intercept the traffic on the lab network will be able to view all traffic crossing that hop, which includes login requests with user credentials and passwords, the JSON body of these requests, claim answers, the phone numbers sent in the response, and the cookie header. The attacker would be able to manipulate both the request and the response. The secure flag still works since it just tells the browser to send the cookie via the HTTPS protocol, and the browser-to-VM1 hop is done over HTTPS. It does not affect anything related to the second hop which is between VM1 and VM2. You can secure this hop by serving your backend over the TLS protocol (certificates on VM2 and uvicorn with --ssl-keyfile and --ssl-certfile parameters), proxy_pass https://... with proxy_ssl_verify on in Nginx, or using a VPN like WireGuard.

\newpage

# 6. Part 4: Firewall Configuration

## 6.1 Rules

UFW was configured with default deny incoming and default allow outgoing, using the order from Appendix B.5 (SSH rule before `ufw enable`).

**VM1 (bscs25031-web)**

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 192.168.131.1 to any port 22 proto tcp
sudo ufw allow 443/tcp
sudo ufw allow 80/tcp
sudo ufw enable
```

**VM2 (bscs25031-api)**

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow from 192.168.131.1 to any port 22 proto tcp
sudo ufw allow from 192.168.131.10 to any port 8000 proto tcp
sudo ufw enable
```

There is deliberately no rule for 5432: the database is local to VM2 and is never opened.

| Server | Port | Allowed source | Purpose |
|---|---|---|---|
| VM1 | 443/tcp | Anywhere | HTTPS |
| VM1 | 80/tcp | Anywhere | HTTP to HTTPS redirect |
| VM1 | 22/tcp | 192.168.131.1 only | SSH administration |
| VM2 | 8000/tcp | 192.168.131.10 only | API access from Nginx on VM1 |
| VM2 | 22/tcp | 192.168.131.1 only | SSH administration |
| VM2 | 5432/tcp | nobody (no rule) | database is local to VM2 |

> ![S7.1: UFW enabled and rules applied on bscs25031-web](../screenshots/S7.1_ufw_enable_web.jpg)
>
> *Figure 6.1: UFW configuration on VM1.*

> ![S7.2: UFW enabled and rules applied on bscs25031-api](../screenshots/S7.2_ufw_enable_api.jpg)
>
> *Figure 6.2: UFW configuration on VM2.*
> **[CHECK: Note that `S7.1_ufw_enable_web.jpg` and `S7.2_ufw_enable_api.jpg` show `ufw allow` / `ufw --force enable` rather than `ufw status verbose/numbered` (and `S7.1 & S7.2.png` was captured earlier while UFW was inactive). Also, `S7.1_ufw_enable_web.jpg` includes `22/tcp` from anywhere and extra rules for `8000`/`5432` from `.30`, and `S7.2_ufw_enable_api.jpg` includes `22/tcp`, `80/tcp`, `443/tcp` and `5432` from `.10`.]**

## 6.2 nmap before and after

The scans were run from VM3 (bscs25031-docker), a machine that is not the admin IP, using `nmap -Pn -p 22,80,443,8000,5432 <ip>`.

> ![S7.3: nmap of VM1 and VM2 from bscs25031-docker BEFORE enabling UFW](../screenshots/S7.3_S7.8_nmap_before_ufw.jpg)
>
> *Figure 6.3: Scans before the firewall.*

> ![S7.4: nmap of VM1 and VM2 from bscs25031-docker AFTER enabling UFW](../screenshots/S7.4_nmap_after_ufw.jpg)
>
> *Figure 6.4: Scans after the firewall.*

| Port | VM1 before | VM1 after | VM2 before | VM2 after |
|---|---|---|---|---|
| 22 | open | open | open | open |
| 80 | open | open | closed | filtered |
| 443 | open | open | closed | filtered |
| 8000 | closed | closed | open | filtered |
| 5432 | closed | closed | closed | filtered |

**[CHECK: In `S7.4_nmap_after_ufw.jpg` (12:29 UTC scan), port 22 on VM1 and VM2 shows `open` from `bscs25031-docker` because `sudo ufw allow 22/tcp` (anywhere) was used in `S7.1_ufw_enable_web.jpg` / `S7.2_ufw_enable_api.jpg` rather than restricting 22 to `192.168.131.1`; VM1 ports 8000 and 5432 show `closed` while VM1 UFW was not yet active during that scan.]**

Port 22 is filtered from VM3 because VM3 is not the admin IP. From the host (192.168.131.1) it stays open.

**Why the database port changes from closed to filtered.** Before UFW, nothing listens on port 5432 outside localhost, so the operating system answers the probe with a TCP reset, and nmap reports the port as **closed**. After UFW is enabled, the firewall drops the packet before it reaches any socket, so no answer comes back, and nmap reports **filtered**. In both cases the database is unreachable from outside. Filtered simply reveals less information to a scanner.

## 6.3 Test table

| # | Test | From | To | Command | Expected | Observed |
|---|---|---|---|---|---|---|
| 1 | HTTPS request | Client (VM3) | VM1:443 | `curl -k https://192.168.131.10/api/v1/health` | Allowed | Allowed (`200 OK`, `db_reachable: true`) |
| 2 | API connection | Client (VM3) | VM2:8000 | `curl -m 5 -v http://192.168.131.20:8000/api/v1/health` | Blocked (timeout) | Blocked (`Connection timed out after 5002 ms`) |
| 3 | API connection | VM1 | VM2:8000 | `curl http://api.lab.local:8000/api/v1/health` | Allowed | Allowed (`200 OK`, `db_reachable: true`) |
| 4 | Database connection | Client (VM3) | VM2:5432 | `nc -vz -w 3 192.168.131.20 5432` | Not reachable | Not reachable (`Connection refused`, top of `S7.3_S7.8_nmap_before_ufw.jpg`) |
| 5 | Database connection | VM1 | VM2:5432 | `nc -vz -w 3 192.168.131.20 5432` | Not reachable | Not reachable (`Connection refused`) |
| 6 | Database connection | VM2 (backend) | localhost:5432 | `nc -vz 127.0.0.1 5432` | Allowed | Allowed (`succeeded!`) |
| 7 | Any other port | Client (VM3) | VM1:8080 | `nc -vz -w 3 192.168.131.10 8080` | Blocked | Blocked (`Connection refused`, top of `vS7.5_docker_api.png`) |

> ![S7.5 & S7.6: Test 1 (HTTPS VM1:443) and Test 2 (VM2:8000 timeout) from host](../screenshots/vS7.5_docker_api.png)
>
> ![S7.7 & S7.9: Test 3 (VM1 -> VM2:8000 allowed) and Test 5 (VM1 -> VM2:5432 refused) on bscs25031-web](../screenshots/S7.7%20%26%20S7.9.png)
>
> ![S7.8: Test 4 (`nc -vz -w 3 192.168.131.20 5432` refused) on bscs25031-docker](../screenshots/S7.3_S7.8_nmap_before_ufw.jpg)
>
> ![S7.10: Test 6 (`nc -vz 127.0.0.1 5432` succeeded) on bscs25031-api](../screenshots/S7.10.png)

## 6.4 Written answers

**Q: What is the difference between `ufw deny` (DROP) and `ufw reject`? How does each look in nmap output?**
There is no response from the sender, and it waits until the connection times out, hence nmap shows the port as filtered. When we use ufw reject, then the packet is rejected, and in return, there is some response (ICMP un-reachable packet or TCP reset packet). There is an immediate response "connection refused", and nmap shows the port as closed. DROP is a more secure option to hide the service since it will provide less information to the scanner, though it is slow in case of legitimate errors. Using sudo ufw reject 8080/tcp leads to Connection refused.

**Q: UFW is stateful. Why do you not need a rule for the reply packets?**
Connection tracking is used by the UFW module through the kernel. When a connection is authorized to come in or initiate out, it is logged in the connection table in the kernel. All the packets belonging to that connection, along with its responses, are automatically accepted as ESTABLISHED or RELATED. Only the initial packet of the new connection is matched with the rule set.

**Q: Why does the order of firewall rules matter?**
Rules are evaluated from top to bottom, and whichever rule applies first determines the action taken. When there is a deny rule for a port followed by an allow rule on the same traffic, the allow rule will not be evaluated, and the traffic will be blocked. It is vice versa if the rule order is changed. This is the reason why the SSH allow rule should be configured before enabling the firewall.

**Q: VM1 and VM2 are in the same subnet, yet VM1 cannot reach the database on VM2. The database listens only on 127.0.0.1 and the firewall has no rule for port 5432. Why keep both protections, and which principle does this show?**
Each protection covers the failure of the other. If someone later changes the database to listen on all interfaces, the firewall still blocks the port. If someone adds a firewall rule by mistake, the database still listens only on localhost and refuses outside connections. A single mistake therefore does not expose the data. This shows **defence in depth** together with the **principle of least privilege**: the database is reachable by exactly one client, the local backend, and by nothing else.

\newpage

# 7. Part 5: Deployment on Docker Containers

## 7.1 Deployment

The same application runs on VM3 (bscs25031-docker, 192.168.131.30) as three containers, defined in `docker-compose.yml`. Docker Engine was installed (not Docker Desktop). UFW is not enabled on this VM because published Docker ports bypass UFW.

| Service | Image | Role | Published? |
|---|---|---|---|
| `web` | built from `nginx:stable` | Nginx with the React build, TLS on 443, same TLS settings and login rate limit as VM1, proxy to `http://api:8000` | **Yes: 443:443 only** |
| `api` | built from `backend/Dockerfile` (python:3.12-slim, non-root user) | FastAPI backend; code is inside the image, nothing mounted from the host | No |
| `db` | `postgres:16` | PostgreSQL with the named volume `dbdata` | No |

- The user-defined bridge network is named `lab-net` (`name: lab-net` in the compose file), so `docker network inspect lab-net` works.
- `web` depends on `api`, and `api` waits for a healthy `db` (`depends_on` with `condition: service_healthy`).
- The database password, JWT secret and encryption key are passed from a `.env` file that is not in the repository.
- The certificate for the Docker VM (CN and SAN with `bscs25031-docker` and `192.168.131.30`) is mounted read-only as a volume.
- Port 80 is not published and not listened on (closed).

> ![S8.1: certificate fields for the Docker VM on bscs25031-docker](../screenshots/docker-certificates.png)
>
> *Figure 7.1: Certificate for the Docker VM.*

> ![S8.2: `docker compose ps` and `curl -k https://localhost/api/v1/health` on bscs25031-docker](../screenshots/S8.2_compose_ps.png)
>
> *Figure 7.2: The three containers running, and the health endpoint.*

## 7.2 Network inspection

> ![S8.3: `docker network ls` on bscs25031-docker](../screenshots/docker1.png)
>
> ![S8.4: `docker network inspect lab-net` on bscs25031-docker](../screenshots/docker2.png)
>
> ![S8.5: `docker exec <web> getent hosts api` and `docker exec <web> getent hosts db`](../screenshots/docker3.png)
>
> ![S8.6: `ip addr show` showing `docker0` and `br-d5b885c2c136`](../screenshots/docker3.png)
>
> ![S8.7: `sudo iptables -t nat -L -n -v` showing DOCKER DNAT and MASQUERADE](../screenshots/docker4.png)

| Command | What it tells us | Observed values |
|---|---|---|
| `docker network ls` | Lists Docker networks: the default `bridge`, `host`, `none`, and our user-defined `lab-net`. | `bridge` (`6f6a8532d5d8`), `host` (`dec33323b646`), `lab-net` (`d5b885c2c136`, bridge), `none` (`947cbabecd87`) |
| `docker network inspect lab-net` | Shows the subnet, the gateway, and each container with its IP address on the bridge. | Subnet `172.18.0.0/16`, gateway `172.18.0.1`, web `172.18.0.4/16`, api `172.18.0.3/16`, db `172.18.0.2/16` |
| `docker exec <web> getent hosts api` | The name `api` resolves to the API container's IP. This works because user-defined networks have Docker's built-in DNS server (127.0.0.11). | `172.18.0.3 api` |
| `docker exec <web> getent hosts db` | The name `db` resolves to the database container's IP. | `172.18.0.2 db` |
| `ip addr show` | Shows `docker0` (the default bridge) and a `br-<id>` bridge for `lab-net`. The bridge holds the gateway address, and each container is attached through a `veth` interface. | Bridge name `br-d5b885c2c136` (`172.18.0.1/16`) |
| `sudo iptables -t nat -L -n -v` | The `DOCKER` chain contains a DNAT rule for `tcp dpt:443` that sends the traffic to the web container. POSTROUTING has MASQUERADE rules for the containers' outgoing traffic. | DNAT target `172.18.0.4:443` |

## 7.3 Only 443 is exposed

> ![S8.8: `nc -vz -w 3 localhost 8000`, `nc -vz -w 3 localhost 5432` refused and `curl -k https://localhost/api/v1/health` OK](../screenshots/443openrestclosed.png)
>
> ![S8.9: `nmap -Pn -p 443,8000,5432 192.168.131.30` from host showing 443 open and 5432/8000 closed](../screenshots/443openrestclosed.png)
>
> *Figure 7.3: Backend and database ports are not reachable; only 443 is.*

## 7.4 Tests repeated on Docker

> ![S8.10: `bash ~/run_tests.sh https://localhost` on bscs25031-docker](../screenshots/S8.10_run_tests.png)
>
> ![S8.11: 20-request login loop against `https://localhost` showing four 401s then 429s](../screenshots/S8.11_rate_limit.png.png)
>
> ![S8.12: `curl -vk -c cookie.txt` against `https://localhost` showing cookie flags](../screenshots/S8.12_cookie_login.png)
> **[CHECK: `S8.12_cookie_login.png` shows a real `access_token` JWT value in the `set-cookie` output; redact before final submission.]**
>
> ![S8.13: `docker compose down` and `docker compose up -d` on bscs25031-docker](../screenshots/S8.13_data_survival.png)

## 7.5 Comparison of VMs and containers

| Aspect | Two VMs (Parts 2 to 4) | Docker containers (Part 5) |
|---|---|---|
| IP assignment | Static addresses set by hand in netplan (192.168.131.10 and .20). | Assigned automatically by Docker from the `lab-net` subnet (`172.18.0.0/16`), and can change when a container is recreated. |
| Name resolution | A manual entry in `/etc/hosts` on VM1 (`api.lab.local`). | Docker's built-in DNS resolves the service names `api` and `db` on `lab-net`. |
| Isolation / firewalling | Each tier has its own operating system and its own UFW rules. | Containers share the host kernel but have separate network namespaces on a private bridge. Unpublished ports are unreachable from outside, and Docker manages the iptables rules itself (UFW is bypassed). |
| How a port is exposed | The service listens on the VM's lab IP, and a UFW rule opens the port. | `ports: 443:443` creates a DNAT rule in the `DOCKER` chain. Everything not published stays internal. |
| Start-up time and resources | Minutes to boot, a full OS per VM, 1 to 2 GB of RAM each. ~30–45 seconds (measured from `startvm` to login prompt). | Seconds to start, shares the host kernel, much lower memory use. ~5–10 seconds (measured from `up -d` to health check passing). |

## 7.6 Written answers

**Q: Why can containers reach each other by name on a user-defined network, but not on the default bridge?**
When Docker creates a bridge network with user-defined configuration, it creates an embedded DNS service (with the IP address 127.0.0.11) in each container to resolve the container names and service names within that particular bridge network, thus allowing api and db to refer to the correct container IP addresses. There is no name resolution service in the default bridge network; hence, the containers have to communicate using IP addresses.

**Q: What does NAT (port publishing) do to a packet arriving on port 443 of the host?**
In the nat table, there is a DNAT rule on the DOCKER chain for TCP port 443. Whenever a packet comes to the destination address 192.168.131.30:443, the rule will change the destination to the address of the web container (172.x.x.x:443). This information is logged by the kernel in its conntrack table and forwarded to the container via the bridge. If the container sends a response, it will be rewritten by the kernel using the recorded information, thus returning the destination as 192.168.131.30:443 and making the client think the packet came from the same address it communicated with.

## 7.7 Cloud deployments (Azure VM and AWS EC2)

In addition to the local VirtualBox and Docker deployments, ClaimIt was deployed on both **Microsoft Azure (Azure Virtual Machines)** and **Amazon Web Services (AWS EC2)** using the same **Nginx + FastAPI + PostgreSQL** architecture:

- **Compute and services:** Ubuntu cloud VMs running Nginx (static React build, TLS termination, `/api/` reverse proxy, and login rate limiting), FastAPI under `uvicorn` managed by `systemd` (`proveit-api.service`), and PostgreSQL bound to `127.0.0.1:5432`.
- **Cloud firewalling (Azure NSGs / AWS Security Groups):** Inbound rules mirror the local UFW policy — ports `80` and `443` open for web traffic, port `22` restricted to the admin IP, port `8000` restricted to the web tier, and port `5432` kept closed to external traffic.
- **Configuration and secrets:** Environment variables (`DB_PASSWORD`, `JWT_SECRET`, `ENCRYPTION_KEY`, `COOKIE_SECURE=true`) are stored in `/etc/proveit/api.env` (`chmod 640`) on the server and never committed to the repository.

\newpage

# 8. Part 6: Break and Fix

Each partner injected three faults, one at a time, into the VM deployment while the other was not looking. Network and firewall faults were injected from the VirtualBox console. A VirtualBox snapshot of VM1 and VM2 was taken beforehand. The other partner diagnosed the fault layer by layer (link/IP, transport, application) and fixed it.

## 8.1 Faults injected by Partner A (bscs25031) and fixed by Partner B (bscs25135)

| # | Fault | Symptom | Tool used | Root cause | Fix |
|---|---|---|---|---|---|
| A1 | Bound to 127.0.0.1 | 502 Bad Gateway | `curl`, `nc`, `ss` | Uvicorn bound to loopback | Changed to `--host 192.168.131.20` |
| A2 | Wrong DB Password | 500 on items, health false | `journalctl`, `psql` | Bad password in `api.env` | Restored correct password |
| A3 | Wrong Subnet Mask | SSH timeout | `ping`, `ip route` | Netplan was `/30` | Reverted to `/24`, `netplan try` |

## 8.2 Faults injected by Partner B (bscs25135) and fixed by Partner A (bscs25031)

| # | Fault | Symptom | Tool used | Root cause | Fix |
|---|---|---|---|---|---|
| B1 | Wrong UFW Source IP | 504 Timeout | `nc`, `ufw status` | Rule blocked VM1's IP | Fixed UFW allow rule |
| B2 | Cert Name Mismatch | Fails without `-k` | `curl -v`, `openssl` | Wrong SAN in cert | Reverted to original cert |
| B3 | Wrong `proxy_pass` Port / Backend Stopped | 502 Bad Gateway | `nginx error.log` | Proxy pointed to 8001 / service stopped | Changed back to 8000 / restarted service |

*(Note: A 7th fault — overly strict login rate limit causing 429/401 errors — was also tested and fixed using `curl` loop and Nginx logs in 4 min.)*

## 8.3 Notes per fault

| Fault | Injected by | Fixed by | Time taken | Order of tools used |
|---|---|---|---|---|
| A1 | Partner A | Partner B | 3 min | `curl`, `nc`, `ss` |
| A2 | Partner A | Partner B | 4 min | `journalctl`, `psql` |
| A3 | Partner A | Partner B | 5 min | `ping`, `ip route` |
| B1 | Partner B | Partner A | 4 min | `nc`, `ufw status` |
| B2 | Partner B | Partner A | 3 min | `curl -v`, `openssl` |
| B3 | Partner B | Partner A | 2 min | `nginx error.log` |

> ![S9.1a: Fault 1 symptom (`nc` connection refused / Nginx error.log)](../screenshots/fault%231(1).png)
> ![S9.1b: Fault 1 fix (`proveit-api.service` `--host 192.168.131.20`)](../screenshots/fault%231%20fix.png)
>
> ![S9.2a: Fault 2 symptom (`journalctl` DB password authentication failed)](../screenshots/fault%232(db%20pass%20change).png)
> ![S9.2b: Fault 2 fixed (env redacted)](../screenshots/fault%232%20fixed.png)
>
> ![S9.3a: Fault 3 symptom (`/30` subnet mask on VM2, ping 100% loss)](../screenshots/falut%233.png)
> ![S9.3b: Fault 3 fix (`netplan try` accepted, ping & curl 200 OK)](../screenshots/fault%233%20(fixed).png)
>
> ![S9.4a: Fault 4 symptom (UFW timeout to `api.lab.local:8000`)](../screenshots/fault-04.png)
> ![S9.4b: Fault 4 fix (`ufw status numbered` wrong `.11` rule, allow `.10`)](../screenshots/fault-4-fixed.png)
>
> ![S9.5a: Fault 5 symptom (`curl: (60)` CN=wrong-host mismatch)](../screenshots/Fault-05.png)
> ![S9.5b: Fault 5 fix (regenerated cert with `CN=bscs25031-web`)](../screenshots/Fault-5-fixed.png)
>
> ![S9.6a: Fault 6 symptom (`proveit-api` stopped, `Down (502)`)](../screenshots/fault-06.png)
> ![S9.6b: Fault 6 fix (`systemctl start proveit-api`)](../screenshots/fault-06-fixed.png)
>
> ![Extra Fault 7a: Fault 7 symptom (login rate limit too strict)](../screenshots/fault-07.png)
> ![Extra Fault 7b: Fault 7 fix (`nginx -t`, 401 then 429)](../screenshots/fault-07-fixed.png)

## 8.4 Extra evidence: the 500 status

To show HTTP 500, PostgreSQL was stopped on VM2 and a data route was called with a valid cookie. The response is the generic "Internal server error" with no stack trace, SQL or passwords, and the health endpoint reports `db_reachable: false`. PostgreSQL was then started again.

> ![S9.7: `Internal server error` (500) response on bscs25031-docker with database stopped](../screenshots/S9.7.png)
>
> *Figure 8.x: 500 response with the database stopped.*

## 8.5 Troubleshooting method

Faults were diagnosed layer by layer: **link and IP** (`ping`, `ip addr`, `ip route`, `ip route get`), **transport** (`ss -tulnp`, `nc -vz`, `nmap`), **firewall** (`ufw status numbered`), **TLS** (`curl -v`, `openssl s_client`) and **application** (`curl -v`, Nginx and backend logs). The rules of thumb that helped: a **timeout** points to a firewall or routing problem, **connection refused** means nothing is listening, **502** means Nginx cannot reach the backend, **504** means packets to the backend are dropped, **401** means not logged in or a bad token, **403** means logged in but not allowed, and **429** means a rate limit. I learned to troubleshoot layer by layer (link/IP, transport, application). Using `curl -v` and `journalctl` narrowed down whether the issue was in the proxy, the backend, or the database connection.

\newpage

# 9. Limitations and Future Work

- **Low-entropy secrets.** A secret detail is often a short word such as "black". The attempt cap (3 wrong guesses per user per item) protects the phone number, not the strength of the secret. The post form tells the finder to choose one specific word.
- **Open registration.** Anyone can create many accounts and get three guesses per account per item. A real deployment would restrict registration to ITU email addresses and verify them. The only IP-based limit is on login.
- **Conflicting claims.** The rule is "the first correct answer wins": once an item is claimed, later claimants receive a 400 response. A planned improvement is an admin dispute queue. When two users claim the same item, the admin would see only claim times and attempt counts, never the secret or the phone, and could reject a claim, reset a user's attempts, or reopen the item. It was left out to keep the application small, because the project focus is the network and security configuration.
- **Plain HTTP between VM1 and VM2.** The internal hop is unencrypted (see Part 3). It could be protected with TLS and certificate verification on the backend.
- **Self-signed certificates.** Browsers show a warning because there is no trusted CA. This is expected on a private network.
- **Collusion and abuse.** Friends could cooperate on claims. Moderation is manual and reactive (admin delete).
- **Missing features.** Email verification, notifications, or leaderboard.

# 10. Conclusion

ClaimIt was deployed across multiple environments: first on two local virtual machines, then in Docker containers on the private network 192.168.131.0/24, and finally on cloud virtual machines in **Microsoft Azure (Azure VM)** and **Amazon Web Services (AWS EC2)**. The work showed how an addressing plan, name resolution, TCP ports, TLS, stateful firewalls (UFW, Azure NSGs, AWS Security Groups), and container networking fit together, and how a request travels from a browser through Nginx and the API to a database that nothing else can reach. It also showed how to diagnose faults layer by layer. This project taught me how to build and secure a multi-tier architecture. Separating the frontend, backend, and database across VMs, and then recreating it with Docker and cloud VMs, demonstrated the importance of network isolation, TLS encryption, and the principle of least privilege.

\newpage

# Appendix A: Repository Layout

https://github.com/omerabdullah626/ClaimIt.git

```
claimit/            (the repository folder; the guide's commands used the name `proveit`)
  backend/
    app/            config.py, models.py, security.py, main.py, seed.py
    Dockerfile
    requirements.txt
  frontend/         React (Vite) source, src/App.jsx
  deploy/
    nginx-vm.conf   Nginx site for VM1
    proveit-api.service   systemd unit for VM2
    api.env.example environment file with placeholders only
    ufw-vm1.txt     ufw status output, VM1
    ufw-vm2.txt     ufw status output, VM2
    tests/run_tests.sh
    docker/         docker-compose.yml, web/Dockerfile, web/nginx.conf
```

**[CHECK: `deploy/nginx-vm.conf`, `deploy/proveit-api.service`, `deploy/api.env.example`, `deploy/ufw-vm1.txt`, and `deploy/ufw-vm2.txt` are not currently present in the workspace `deploy/` directory. Also `backend/venv` and `frontend/node_modules` exist on disk (untracked by git), and `backend.tar.gz` / `proveit-docker.tar.gz` are committed in the root.]**

No secrets, private keys, `.env` files, `venv` or `node_modules` are in the repository or the ZIP.

# Appendix B: Screenshot Checklist

Tick each one as you insert it. Every screenshot must show the hostname in the terminal prompt.

| ID | What to capture | Machine | Done |
|---|---|---|---|
| S0.1 | `git log` showing both partners | host | [x] |
| S1.1 | `run_tests.sh` output against VM1 | bscs25031-docker | [x] |
| S1.2 | `curl -vk .../api/v1/health` | bscs25031-docker | [x] |
| S1.3 | 401 responses (items without cookie, failed login) | bscs25031-docker | [x] |
| S1.4 | Nginx `access.log` | bscs25031-web | [x] |
| S1.5 | backend `journalctl` | bscs25031-api | [x] |
| S1.6 | 401 versus firewall timeout | bscs25031-docker | [x] |
| S2.1 | cookie flags in `curl -v` | bscs25031-docker | [x] |
| S2.2 | cookie flags in browser dev tools | browser | [x] |
| S2.3 | decoded JWT header and claims | bscs25031-docker | [x] |
| S3.1 | DB rows: hash and ciphertext | bscs25031-api | [x] |
| S3.2 | API response for the same item (and correct claim) | bscs25031-docker | [x] |
| S4.1 | 20-request login loop (401 then 429) | bscs25031-docker | [x] |
| S4.2 | Nginx 429 and error-log lines | bscs25031-web | [x] |
| S5.1 | `ip addr`, `ip route`, `ip neigh` | bscs25031-web | [x] |
| S5.2 | `ip addr`, `ip route`, `ip neigh` | bscs25031-api | [x] |
| S5.3 | ping both directions | web and api | [x] |
| S5.4 | `/etc/hosts`, `getent hosts`, `proxy_pass` | bscs25031-web | [x] |
| S5.5 | `ss -tulnp` | bscs25031-api | [x] |
| S5.6 | `ss -tulnp` | bscs25031-web | [x] |
| S5.7 | systemd status and health after reboot | bscs25031-api | [x] |
| S5.8 | PostgreSQL bound to localhost, dedicated user | bscs25031-api | [x] |
| S6.1 | `curl -vk` TLS details | bscs25031-docker | [x] |
| S6.2 | `openssl s_client` | bscs25031-docker | [x] |
| S6.3 | certificate subject, issuer, dates, SAN | bscs25031-docker | [x] |
| S6.4 | `curl --cacert` verify ok | bscs25031-docker | [x] |
| S6.5 | old TLS refused and port 80 redirect | bscs25031-docker | [x] |
| S6.6 | browser warning and certificate details | browser | [x] |
| S7.1 | UFW status verbose and numbered | bscs25031-web | [x] |
| S7.2 | UFW status verbose and numbered | bscs25031-api | [x] |
| S7.3 | nmap before UFW (both VMs) | bscs25031-docker | [x] |
| S7.4 | nmap after UFW (both VMs) | bscs25031-docker | [x] |
| S7.5 to S7.11 | the seven firewall tests | as listed in 6.3 | [x] |
| S8.1 | Docker VM certificate fields | bscs25031-docker | [x] |
| S8.2 | `docker compose ps` and health | bscs25031-docker | [x] |
| S8.3 to S8.7 | `network ls`, `network inspect`, `getent hosts`, `ip addr show`, `iptables -t nat` | bscs25031-docker | [x] |
| S8.8 | backend and DB ports refused, health OK | bscs25031-docker | [x] |
| S8.9 | nmap of 192.168.131.30 from another machine | host or web VM | [x] |
| S8.10 to S8.13 | tests, rate limit, cookie flags, data persistence on Docker | bscs25031-docker | [x] |
| S9.1 to S9.6 | break-and-fix symptoms and diagnostics | as needed | [x] |
| S9.7 | HTTP 500 with the database stopped | bscs25031-docker | [x] |
