FROM node:20-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates curl \
 && rm -rf /var/lib/apt/lists/* \
 && A=$(dpkg --print-architecture) \
 && if [ "$A" = "arm64" ]; then F=yt-dlp_linux_aarch64; else F=yt-dlp_linux; fi \
 && curl -fsSL "https://github.com/yt-dlp/yt-dlp/releases/latest/download/$F" -o /usr/local/bin/yt-dlp \
 && chmod +x /usr/local/bin/yt-dlp
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh","-c","yt-dlp -U >/dev/null 2>&1 || true; node server.js"]
