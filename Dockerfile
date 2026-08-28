FROM node:22-alpine

RUN apk add --no-cache openssl

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY proto ./proto
COPY src ./src
COPY server.js ./

ENV NODE_ENV=production
EXPOSE 50051

USER node
CMD ["npm", "start"]
