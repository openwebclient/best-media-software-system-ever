FROM node:22.18-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runtime
COPY --from=builder /app/dist /usr/share/nginx/html
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY docker/entrypoint.sh /docker-entrypoint.d/40-openclient-config.sh
RUN chmod +x /docker-entrypoint.d/40-openclient-config.sh
ENV JELLYFIN_UPSTREAM_URL=http://jellyfin:8096
ENV JELLYFIN_PUBLIC_URL=/jellyfin
EXPOSE 80
