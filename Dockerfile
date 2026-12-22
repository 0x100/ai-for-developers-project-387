ARG NODE_IMAGE=node:26.13.0-bookworm-slim

FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY contract/ contract/
COPY index.html tsconfig.json ./
COPY web/ web/
RUN npm run build

FROM ${NODE_IMAGE}
WORKDIR /app
COPY package.json ./
COPY server/ server/
COPY --from=build /app/dist/ dist/
USER node
EXPOSE 8080
CMD ["node", "server/index.ts"]
