FROM node:22-alpine
WORKDIR /app
RUN apk update && apk upgrade --no-cache
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY . .
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
