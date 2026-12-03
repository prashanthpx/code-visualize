# Production image: build the static site, then serve it with nginx.
FROM node:22-slim AS build
ENV npm_config_update_notifier=false npm_config_fund=false
WORKDIR /repo
COPY packages/tracer/codeanima_tracer packages/tracer/codeanima_tracer
COPY apps/web/package.json apps/web/package-lock.json apps/web/
RUN cd apps/web && npm ci
COPY apps/web apps/web
RUN cd apps/web && npm run build

FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
