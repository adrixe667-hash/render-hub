FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production TZ=America/Merida PORT=10000
COPY package.json ./
COPY src ./src
USER node
EXPOSE 10000
CMD ["node", "src/index.js"]
