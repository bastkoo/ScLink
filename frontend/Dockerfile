FROM node:24-alpine AS dependencies
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
FROM dependencies AS live
COPY wolfRelay.ts chatServer.ts randomServer.ts liveRedis.ts gateway.mjs ./
USER node
CMD ["node","gateway.mjs"]
FROM dependencies AS build
COPY . .
RUN npm run build
FROM nginx:alpine AS web
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
