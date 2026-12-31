FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js uptime.js ./
COPY lib ./lib
COPY data ./data
COPY site ./site
RUN mkdir cache && chown node cache
USER node
ENV PORT=8080
ENV ERROR_LOG=/app/cache/errors.txt
EXPOSE 8080
CMD ["node", "server.js"]
