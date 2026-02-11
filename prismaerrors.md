# Quick Fix Guide for Your Friend's Prisma Issues

## If They Have Prisma 7+ with Old Configuration

### **Problem:** Getting this error:
```
Error: Prisma schema validation - (get-config wasm)
error: The datasource property `url` is no longer supported in schema files.
Move connection URLs for Migrate to `prisma.config.ts`
```

### **Quick Solution:**

**Option 1: Downgrade to Prisma 5 (Recommended for existing projects)**

```bash
# 1. Remove current Prisma
npm uninstall prisma @prisma/client

# 2. Install Prisma 5.15.0
npm install prisma@5.15.0 @prisma/client@5.15.0 --save-dev

# 3. Generate client
npx prisma generate

# 4. Test build
npm run build
```

**Option 2: Upgrade to Prisma 7 format**

```bash
# 1. Create prisma.config.ts
cat > prisma.config.ts << 'EOF'
import { defineConfig } from '@prisma/cli'

export default defineConfig({
  datasource: {
    provider: 'mysql',
    url: process.env.DATABASE_URL!,
  },
})
EOF'

# 2. Update package.json scripts
npm pkg set scripts.prisma="prisma --config prisma.config.ts"

# 3. Use with config
npx prisma --config prisma.config.ts generate
```

---

## If Database Schema is Out of Sync

### **Quick Reset (Development Only - Loses Data!)**

```bash
# 1. Stop Docker containers
docker compose down

# 2. Remove database volume
docker volume rm $(docker volume ls -q | grep mysql) 2>/dev/null || true

# 3. Clean Prisma
rm -rf node_modules/.prisma
rm -rf node_modules/@prisma

# 4. Reinstall
npm install

# 5. Start fresh
docker compose up -d

# 6. Wait for MySQL
sleep 20

# 7. Push schema
npx prisma db push --force-reset

# 8. Generate client
npx prisma generate

# 9. Test
npm run build
docker compose build --no-cache
docker compose up -d
```

---

## If Tables Exist But Schema Doesn't Match

### **Pull Existing Database Schema**

```bash
# 1. Make sure MySQL is running
docker compose up mysql -d
sleep 10

# 2. Pull schema from database
npx prisma db pull

# 3. Generate client
npx prisma generate

# 4. Update code to match new schema
# Check your auth.controller.ts matches the pulled schema
```

---

## If TypeScript Build Fails

### **Quick TypeScript Fix**

```typescript
// Temporary fix in auth.controller.ts
// Add type assertions for problematic Prisma calls

const user = await (prisma.user.create as any)({
  data: {
    email,
    password: hashedPassword,
    user_type: 'adminstore'
  }
});

const adminstore = await (prisma.adminStore.create as any)({
  data: {
    nom: name,
    prenom: prenom,
    user_id: user.id,
    phone: phone
  }
});
```

---

## Network Issues Between Containers

### **Fix Docker Network Problems**

```bash
# 1. Check networks
docker network ls

# 2. Create shared network
docker network create app-network

# 3. Connect all containers
docker network connect app-network node_app
docker network connect app-network mysql_db
docker network connect app-network frontend_container_name

# 4. Or update docker-compose.yml for all services:
# networks:
#   default:
#     external: true
#     name: app-network
```

---

## Emergency Cheat Sheet

### **When Nothing Works:**

```bash
# NUCLEAR OPTION - Fresh start
docker system prune -a -f --volumes
rm -rf node_modules package-lock.json
rm -rf prisma/migrations  # Keep schema.prisma!
npm install
docker compose up -d
sleep 30
npx prisma db push
npx prisma generate
npm run build
```

### **Quick Test Commands:**

```bash
# Test database connection
mysql -u root -p'password' -h 127.0.0.1 -P 3306 -e "SELECT 1;"

# Test Prisma generation
npx prisma --version
npx prisma generate

# Test Docker networking
docker exec frontend_container curl http://node_app:9876/health

# Test API directly
curl http://localhost:3100/api/health
```

---

## Most Common Fixes:

1. **Prisma version mismatch** → Use `prisma@5.15.0`
2. **Database out of sync** → `npx prisma db pull` or `npx prisma db push`
3. **Missing tables** → Check MySQL is running, then migrate
4. **Network issues** → Containers on same Docker network
5. **TypeScript errors** → Regenerate Prisma client: `npx prisma generate`

---

## Share This One-Liner Fix:

```bash
# Copy-paste this to friend:
npm uninstall prisma @prisma/client && \
npm install prisma@5.15.0 @prisma/client@5.15.0 && \
npx prisma generate && \
docker compose down && \
docker compose up -d && \
sleep 20 && \
npx prisma db push --force-reset
```

This should solve 90% of Prisma/Database issues quickly!