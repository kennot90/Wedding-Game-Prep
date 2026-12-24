# Build the client, then run the server with tsx. One image, no native build steps.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci
COPY shared shared
COPY client client
COPY server server
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY client/package.json client/
COPY server/package.json server/
RUN npm ci --omit=dev
COPY shared shared
COPY server/src server/src
COPY server/tsconfig.json server/
COPY --from=build /app/client/dist client/dist
COPY content content
COPY deploy/start.sh deploy/
EXPOSE 3001
ENTRYPOINT ["sh", "deploy/start.sh"]
CMD ["node", "--import", "tsx", "server/src/index.ts"]
