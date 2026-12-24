# Susi Labs — Production Docker + Private Admin Subdomain Deployment

This stack runs **Next.js**, **PostgreSQL 16**, **real headless Linux OrcaSlicer** (auto-detecting **ARM64** for Oracle Cloud Always Free Ampere A1 and **x86_64** for Azure/Hetzner/DigitalOcean), and a **Cloudflare Zero Trust Tunnel** with zero exposed firewall ports.

- **Public site:** `https://susilabs.in` (`/admin` and `/api/admin/*` return **404 Not Found**)
- **Private Admin Panel:** `https://ops.susilabs.in` (served directly at `/`, protected by **Cloudflare Access** RS256 JWT verification **plus** your studio admin password)

---

## 0. Create an Oracle Cloud Always Free VM (Optional — \$0/mo)

1. Sign up at [cloud.oracle.com](https://cloud.oracle.com) (choose Home Region **India West (Mumbai)** or **India South (Hyderabad)**).
2. Go to **Compute → Instances → Create Instance**:
   - **Image:** `Canonical Ubuntu 24.04` (ARM64)
   - **Shape:** **Ampere → `VM.Standard.A1.Flex`** → set **2–4 OCPUs** and **12–24 GB RAM** (all within Always Free limits!)
   - **Boot volume:** `100 GB` (Always Free includes up to 200 GB total)
   - Download your **SSH private key** and click **Create**.
   *(If Mumbai/Hyderabad says "Out of host capacity", upgrade the account to Pay-As-You-Go — staying within ≤ 4 OCPUs / ≤ 24 GB RAM / ≤ 200 GB storage still bills ₹0/month.)*
3. SSH into the VM and install Docker:
   ```bash
   ssh -i your-key.key ubuntu@<VM_PUBLIC_IP>
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER
   newgrp docker
   ```

---

## 1. Set Up Cloudflare Tunnel & Cloudflare Access (5 minutes)

1. Move DNS for `susilabs.in` to Cloudflare (Free plan includes Zero Trust Tunnel + Access for up to 50 users).
2. In **Cloudflare Zero Trust → Networks → Tunnels → Create a tunnel**:
   - Choose **Cloudflared**, name it `susilabs-prod`, and copy the **Tunnel Token** (`CLOUDFLARE_TUNNEL_TOKEN`).
   - Add **two Public Hostnames** pointing to the exact same internal Docker service:
     - `susilabs.in` → Service: `http://web:3000`
     - `ops.susilabs.in` → Service: `http://web:3000`
     *(Optionally add `www.susilabs.in` → `http://web:3000` too.)*
3. In **Cloudflare Zero Trust → Access → Applications → Add an application → Self-hosted**:
   - **Application name:** `Susi Labs Admin`
   - **Application domain:** `ops.susilabs.in`
   - **Policy:** Allow → Include → Emails: `susilabs.global@gmail.com` (and any team email you want).
   - After saving, copy two values into `.env`:
     - **Application Audience (AUD) Tag** → `CF_ACCESS_AUD`
     - **Team domain** (from *Settings → Custom Pages*, e.g. `susilabs.cloudflareaccess.com`) → `CF_ACCESS_TEAM_DOMAIN`

---

## 2. Configure Production `.env` on Your VPS / Docker Host

```bash
git clone https://github.com/daivagna81/susilabs.git
cd susilabs
cp .env.example .env
```

Generate secrets and fill in `.env`:

```bash
# Random 64-char hex secrets
openssl rand -hex 32   # -> FILE_TOKEN_SECRET
openssl rand -hex 32   # -> ADMIN_SESSION_SECRET
openssl rand -hex 24   # -> POSTGRES_PASSWORD

# SHA-256 hash of your chosen Admin Panel password -> ADMIN_PASSWORD_HASH
printf '%s' 'YOUR_STRONG_ADMIN_PASSWORD' | sha256sum
```

Make sure these are set in `.env`:
- `ADMIN_SUBDOMAIN_HOST=ops.susilabs.in`
- `CF_ACCESS_REQUIRED=true`
- `CF_ACCESS_TEAM_DOMAIN=<your-team>.cloudflareaccess.com`
- `CF_ACCESS_AUD=<your-aud-tag>`
- `CF_ACCESS_ALLOWED_EMAILS=susilabs.global@gmail.com`
- `CLOUDFLARE_TUNNEL_TOKEN=<your-tunnel-token>`
- `SUSI_PRODUCTION_RATES_CONFIRMED=true`
- `SUSI_INR_PER_HOUR=180`

---

## 3. Launch the Full Stack

```bash
docker compose up -d --build
```

Verify OrcaSlicer + Postgres health:

```bash
docker compose ps
docker compose exec worker python3 worker/slice_worker.py --verify-binary
curl -s http://127.0.0.1:3000/api/studio/status
```

---

## 4. Verify Admin Subdomain Isolation

- `https://susilabs.in/admin` → returns **404 Not Found**
- `https://susilabs.in/api/admin/inbox` → returns **404 Not Found**
- `https://ops.susilabs.in` → prompts for **Cloudflare Access Email OTP**, then opens the Susi Labs Admin Panel directly at `/` where you manage live **Colours**, **Pricing & Rates (INR/hr)**, **Print Quotes**, and **Idea Enquiries**.
