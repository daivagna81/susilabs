# =============================================================================
# Susi Labs — Production Docker Image
# Next.js Standalone Server + Python Worker + Headless Linux OrcaSlicer
# =============================================================================

# --- Stage 1: Build Next.js standalone bundle ---
FROM node:22-bookworm-slim AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
ENV DOCKER_BUILD=true
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# --- Stage 2: Ubuntu 24.04 Runtime (matches official OrcaSlicer Linux AppImage) ---
FROM ubuntu:24.04 AS runtime

ARG DEBIAN_FRONTEND=noninteractive
# Optional: pin a specific OrcaSlicer Ubuntu2404 AppImage URL at build time;
# if left blank, the latest official Ubuntu2404 x86_64 AppImage is resolved from GitHub Releases.
ARG ORCA_APPIMAGE_URL=""

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    gnupg \
    python3 \
    python3-pip \
    python3-venv \
    xvfb \
    libgl1 \
    libglu1-mesa \
    libegl1 \
    libopengl0 \
    libgtk-3-0t64 \
    libwebkit2gtk-4.1-0 \
    libgstreamer1.0-0 \
    libgstreamer-plugins-base1.0-0 \
    libdbus-1-3 \
    libxkbcommon0 \
    libsm6 \
    libice6 \
    libxrender1 \
    libxi6 \
    libxrandr2 \
    libxcursor1 \
    libxinerama1 \
    libfontconfig1 \
    libfuse2t64 \
    && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/*

# Install Python Postgres driver for worker daemon
WORKDIR /app
COPY worker/requirements.txt ./worker/requirements.txt
RUN pip3 install --no-cache-dir --break-system-packages -r worker/requirements.txt

# Download & extract official OrcaSlicer Linux AppImage (auto-detects amd64 vs arm64/Oracle Ampere)
RUN set -eux; \
    mkdir -p /opt/orcaslicer; \
    URL="${ORCA_APPIMAGE_URL}"; \
    if [ -z "${URL}" ]; then \
      URL="$(python3 -c 'import json, platform, urllib.request; \
        arch = platform.machine().lower(); \
        want_arm = arch in ("aarch64", "arm64"); \
        req = urllib.request.Request("https://api.github.com/repos/OrcaSlicer/OrcaSlicer/releases/latest", headers={"User-Agent": "susi-labs-docker"}); \
        data = json.loads(urllib.request.urlopen(req, timeout=30).read().decode()); \
        assets = [a["browser_download_url"] for a in data.get("assets", []) \
          if a["name"].endswith(".AppImage") and "Ubuntu2404" in a["name"] \
          and (("aarch64" in a["name"].lower() or "arm64" in a["name"].lower()) == want_arm)]; \
        print(assets[0] if assets else "")')"; \
    fi; \
    test -n "${URL}" || (echo "Failed to resolve OrcaSlicer Ubuntu2404 AppImage URL for $(uname -m). Pass --build-arg ORCA_APPIMAGE_URL=..." && exit 1); \
    curl -fL "${URL}" -o /opt/orcaslicer/OrcaSlicer.AppImage; \
    chmod +x /opt/orcaslicer/OrcaSlicer.AppImage; \
    cd /opt/orcaslicer; \
    ./OrcaSlicer.AppImage --appimage-extract; \
    rm -f /opt/orcaslicer/OrcaSlicer.AppImage

# Create headless OrcaSlicer CLI wrapper (no GPU / X11 server needed)
RUN printf '#!/usr/bin/env bash\nset -euo pipefail\nexport QT_QPA_PLATFORM=offscreen\nexport LIBGL_ALWAYS_SOFTWARE=1\nBIN="/opt/orcaslicer/squashfs-root/bin/orca-slicer"\nif [ ! -x "$BIN" ]; then BIN="/opt/orcaslicer/squashfs-root/AppRun"; fi\nexec xvfb-run -a -s "-screen 0 1024x768x24" "$BIN" "$@"\n' > /usr/local/bin/orca-slicer-headless \
    && chmod +x /usr/local/bin/orca-slicer-headless

# Copy Next.js standalone build, static assets, public models, worker & migrations
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY worker ./worker
COPY db ./db

# Non-root studio user & persistent private storage directory
RUN useradd --create-home --shell /bin/bash susi \
    && mkdir -p /data/storage/models /data/storage/enquiries /data/storage/outputs \
    && chown -R susi:susi /app /data

USER susi

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV PYTHON_PATH=python3
ENV ORCA_SLICER_PATH=/usr/local/bin/orca-slicer-headless
ENV ORCA_PRESETS_DIR=/app/worker/presets
ENV PRIVATE_STORAGE_DIR=/data/storage

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/studio/status || exit 1

CMD ["node", "server.js"]
