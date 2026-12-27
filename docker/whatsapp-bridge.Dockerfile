FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN apk add --no-cache git && npm install

COPY tsconfig.json ./
COPY src/ ./src/

RUN npm run build

ENV NODE_ENV=production

EXPOSE 3002

CMD ["npm", "start"]
