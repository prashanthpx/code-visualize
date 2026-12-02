# Node tools for the web app: npm, Vite dev server, TypeScript, build.
FROM node:22-slim

ENV HOME=/tmp \
    npm_config_cache=/tmp/.npm \
    npm_config_update_notifier=false \
    npm_config_fund=false

WORKDIR /repo/apps/web
EXPOSE 5173
