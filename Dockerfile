FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npx vite build

FROM caddy:2-alpine
COPY --from=builder /app/dist /srv
EXPOSE 8301
CMD ["caddy", "file-server", "--listen", ":8301", "--root", "/srv"]
