FROM node:20
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npx prisma generate   # ← ligne ajoutée
EXPOSE 9876
CMD ["npm", "run", "dev"]