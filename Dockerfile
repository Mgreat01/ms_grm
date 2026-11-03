FROM node:22-alpine

RUN apk add --no-cache openssl

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate
RUN npm prune --omit=dev

COPY proto ./proto
COPY src ./src
COPY server.js ./

ENV NODE_ENV=production
EXPOSE 50051
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD node -e "const n=require('net').connect(process.env.GRPC_PORT||50051,'127.0.0.1');n.on('connect',()=>{n.end();process.exit(0)});n.on('error',()=>process.exit(1))"

USER node
CMD ["npm", "start"]
