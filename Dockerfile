FROM node:22-slim
WORKDIR /app
COPY . .
RUN mkdir -p /data && chown node:node /data
ENV DATABASE=/data/nassau.db PORT=3000
USER node
VOLUME /data
EXPOSE 3000
CMD ["node","--disable-warning=ExperimentalWarning","server/server.mjs"]
