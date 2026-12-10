FROM node:24-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts index.html ./
COPY src ./src
COPY tests ./tests
RUN npm run build && npm prune --omit=dev

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=4100
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/src/shared ./src/shared
COPY --from=build /app/src/server ./src/server
COPY --from=build /app/dist ./dist
USER node
EXPOSE 4100
CMD ["npm", "run", "server"]
