# Prisma ORM Guide for WIC Store Backend

## 📋 Table of Contents
- [What is Prisma?](#what-is-prisma)
- [Why Use Prisma?](#why-use-prisma)
- [Project Structure](#project-structure)
- [Setup & Installation](#setup--installation)
- [Using Prisma](#using-prisma)
- [Database Changes Workflow](#database-changes-workflow)
- [Docker Integration](#docker-integration)
- [Common Commands](#common-commands)
- [Best Practices](#best-practices)

## 🚀 What is Prisma?

Prisma is a modern **TypeScript/JavaScript ORM (Object Relational Mapper)** that provides:
- **Type-safe database access** - Full TypeScript support
- **Auto-generated query builder** - Based on your schema
- **Database migrations** - Version control for your database schema
- **Visual data browser** - Prisma Studio GUI
- **Multi-database support** - Works with PostgreSQL, MySQL, SQLite, etc.

## 🎯 Why Use Prisma?

### Traditional Way (Without Prisma)
```javascript
// Manual SQL queries
const [rows] = await db.query(
  'SELECT * FROM users WHERE email = ?',
  [email]
);
// No type safety, prone to SQL injection, manual type definitions
```

### With Prisma
```typescript
// Type-safe, auto-completed queries
const user = await prisma.user.findUnique({
  where: { email: email }
});
// Full TypeScript support, compile-time checking
```

### Benefits:
1. **Type Safety** - Auto-generated TypeScript types
2. **Productivity** - IntelliSense/auto-completion in VS Code
3. **Security** - No SQL injection vulnerabilities
4. **Database Agnostic** - Switch databases with minimal changes
5. **Migrations** - Track database schema changes
6. **Relations** - Easy handling of table relationships

## 📁 Project Structure

```
wic-store-backend/
├── prisma/
│   ├── schema.prisma          # Database schema definition
│   └── migrations/            # Generated migration files
├── generated/
│   └── prisma/               # Generated Prisma Client (if using custom output)
├── lib/
│   └── prisma.ts             # Prisma Client instance
├── .env                      # Environment variables
├── prisma.config.ts          # Prisma configuration (Prisma 7+)
├── docker-compose.yml        # Docker services
└── Dockerfile               # Docker build file
```

## 🔧 Setup & Installation

### 1. Prerequisites
- Node.js 18+ & npm
- Docker & Docker Compose
- MySQL 8+

### 2. Installation
```bash
# Install Prisma CLI and dependencies
npm install prisma @prisma/client @prisma/adapter-mariadb --save

# Initialize Prisma with MySQL
npx prisma init --datasource-provider mysql --output ./generated/prisma
```

### 3. Configuration Files

**.env** (Environment variables):
```env
DATABASE_URL="mysql://root:H@iGhT_Str0ng_Pass!92@localhost:3306/wic-store"
DATABASE_HOST="localhost"
DATABASE_USER="root"
DATABASE_PASSWORD="H@iGhT_Str0ng_Pass!92"
DATABASE_NAME="wic-store"
DATABASE_PORT=3306
JWT_SECRET="your-secret-key"
```

**prisma/schema.prisma** (Database schema):
```prisma
generator client {
  provider = "prisma-client"
  output   = "../generated/prisma"
}

datasource db {
  provider = "mysql"
}

model User {
  id         Int         @id @default(autoincrement())
  email      String      @unique @db.VarChar(255)
  password   String      @db.VarChar(255)
  updated_at DateTime?   @map("updated_at")
  created_at DateTime    @default(now()) @map("created_at")
  user_type  String      @db.VarChar(50) @default("adminstore")
  phone      String      @db.VarChar(20)
  
  // Relations
  adminstores AdminStore[]
  employees   Employee[]
  
  @@map("user")
}

// ... other models
```

**lib/prisma.ts** (Prisma Client instance):
```typescript
import "dotenv/config";
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '@prisma/client';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is not defined');
}

const adapter = new PrismaMariaDb(databaseUrl);
const prisma = new PrismaClient({ adapter });

export { prisma };
```

## 💻 Using Prisma

### Importing Prisma Client
```typescript
// In your controllers/routes
import { prisma } from '../lib/prisma.js';

// Or import PrismaClient directly
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
```

### Basic CRUD Operations

**Create (INSERT):**
```typescript
const user = await prisma.user.create({
  data: {
    email: 'user@example.com',
    password: 'hashed_password',
    phone: '1234567890',
    user_type: 'adminstore'
  }
});
```

**Read (SELECT):**
```typescript
// Find single user
const user = await prisma.user.findUnique({
  where: { id: 1 }
});

// Find many with conditions
const users = await prisma.user.findMany({
  where: {
    user_type: 'adminstore',
    created_at: {
      gte: new Date('2024-01-01')
    }
  },
  orderBy: {
    created_at: 'desc'
  },
  take: 10  // Limit results
});
```

**Update (UPDATE):**
```typescript
const updatedUser = await prisma.user.update({
  where: { id: 1 },
  data: {
    phone: '0987654321',
    updated_at: new Date()
  }
});
```

**Delete (DELETE):**
```typescript
await prisma.user.delete({
  where: { id: 1 }
});
```

### Relations (Joins)
```typescript
// Get user with their admin stores and employees
const userWithRelations = await prisma.user.findUnique({
  where: { id: 1 },
  include: {
    adminstores: true,
    employees: {
      include: {
        store: true
      }
    }
  }
});
```

### Raw SQL Queries
```typescript
// For complex queries not supported by Prisma
const results = await prisma.$queryRaw`
  SELECT u.*, COUNT(e.id) as employee_count
  FROM user u
  LEFT JOIN employee e ON e.user_id = u.id
  GROUP BY u.id
`;
```

## 🔄 Database Changes Workflow

### When You Make Database Changes:

**Scenario 1: Adding a new table/model**
1. Add model to `prisma/schema.prisma`:
```prisma
model Product {
  id          Int      @id @default(autoincrement())
  name        String   @db.VarChar(255)
  price       Decimal  @db.Decimal(10, 2)
  store_id    Int
  created_at  DateTime @default(now())
  
  store Store @relation(fields: [store_id], references: [id])
}
```

2. Generate migration:
```bash
# Create a migration file
npx prisma migrate dev --name add_product_table

# Or push changes directly (development only)
npx prisma db push
```

**Scenario 2: Modifying existing table**
1. Update model in `schema.prisma`:
```prisma
model User {
  // ... existing fields
  is_active Boolean @default(true)  // Added field
  last_login DateTime?              // Added field
}
```

2. Generate migration:
```bash
npx prisma migrate dev --name add_user_status_fields
```

**Scenario 3: Changing relations**
1. Update relationship in schema:
```prisma
model Employee {
  // ... existing fields
  department Department @relation(fields: [department_id], references: [id])
  department_id Int
}
```

2. Generate migration:
```bash
npx prisma migrate dev --name add_department_relation
```

### Migration Workflow:
```bash
# 1. Make changes to schema.prisma
# 2. Create migration
npx prisma migrate dev --name descriptive_name

# 3. Apply migration to database
npx prisma migrate deploy

# 4. Generate/update Prisma Client
npx prisma generate

# 5. Reset database (development only, wipes all data!)
npx prisma migrate reset
```

## 🐳 Docker Integration

### Docker Compose Configuration
```yaml
version: '3.9'
services:
  mysql:
    image: mysql:8
    container_name: mysql_db
    restart: always
    environment:
      MYSQL_ROOT_PASSWORD: ${DB_PASSWORD}
      MYSQL_DATABASE: wic-store
    ports:
      - "3306:3306"
    volumes:
      - mysql_data:/var/lib/mysql

  app:
    build: .
    container_name: node_app
    ports:
      - "3100:9876"
    environment:
      DATABASE_URL: "mysql://root:${DB_PASSWORD}@mysql:3306/wic-store"
      DATABASE_HOST: mysql  # Docker service name
      DATABASE_USER: root
      DATABASE_PASSWORD: ${DB_PASSWORD}
      DATABASE_NAME: wic-store
    depends_on:
      - mysql
    volumes:
      - .:/app
      - /app/node_modules

volumes:
  mysql_data:
```

### Dockerfile Configuration
```dockerfile
FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY prisma.config.ts ./

# Install dependencies
RUN npm install

# Copy Prisma schema
COPY prisma ./prisma

# Generate Prisma Client INSIDE container
RUN npx prisma generate

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

EXPOSE 9876

CMD ["npm", "start"]
```

### Important Docker Notes:

1. **Database Hostname**: Use `mysql` (service name) not `localhost` in Docker
2. **Prisma Generate**: Must run INSIDE container after copying schema
3. **Environment Variables**: Must match between .env and docker-compose.yml
4. **Volume Mounts**: Mount prisma directory for development hot-reload

### Running with Docker:
```bash
# Build and start all services
docker-compose up --build

# Run specific commands in container
docker-compose exec app npx prisma generate
docker-compose exec app npx prisma migrate dev

# View logs
docker-compose logs -f app
docker-compose logs -f mysql

# Stop services
docker-compose down

# Stop and remove volumes (deletes database!)
docker-compose down -v
```

## 📝 Common Commands

### Development Commands
```bash
# Generate Prisma Client after schema changes
npx prisma generate

# Push schema changes to database (development)
npx prisma db push

# Create and apply migrations
npx prisma migrate dev --name migration_name

# Open Prisma Studio (GUI)
npx prisma studio

# Check database status
npx prisma db pull  # Introspect existing database

# Reset database (development)
npx prisma migrate reset
```

### Docker Commands
```bash
# Start services
docker-compose up -d

# Rebuild and start
docker-compose up --build -d

# Run commands inside app container
docker-compose exec app npx prisma generate
docker-compose exec app npm run dev

# View logs
docker-compose logs -f
docker-compose logs -f app

# Stop services
docker-compose down

# Clean everything
docker-compose down -v
docker system prune -a
```

### Testing Commands
```bash
# Test database connection
node -e "
const { PrismaClient } = require('@prisma/client');
new PrismaClient().\$connect().then(() => {
  console.log('✅ Connected');
  process.exit(0);
}).catch(e => {
  console.error('❌', e.message);
  process.exit(1);
});
"

# Check tables
docker exec mysql_db mysql -u root -p -e "USE wic-store; SHOW TABLES;"
```

## 🏆 Best Practices

### 1. Schema Design
```prisma
// Good practices:
model Product {
  id        Int      @id @default(autoincrement())
  name      String   @unique @db.VarChar(255)  // Unique constraint
  price     Decimal  @db.Decimal(10, 2)        // Proper decimal type
  is_active Boolean  @default(true)            // Default values
  created_at DateTime @default(now())          // Auto timestamps
  updated_at DateTime @updatedAt               // Auto update
  
  // Indexes for frequently queried fields
  @@index([name])
  @@index([created_at])
  
  // Foreign keys with relations
  category Category @relation(fields: [category_id], references: [id])
  category_id Int
}
```

### 2. Type Safety
```typescript
// Always use Prisma generated types
import { Prisma } from '@prisma/client';

type UserWithRelations = Prisma.UserGetPayload<{
  include: {
    adminstores: true;
    employees: true;
  }
}>;

// Use Prisma validator for input validation
const userData = Prisma.validator<Prisma.UserCreateInput>()({
  email: 'test@example.com',
  password: 'hashed',
  phone: '1234567890'
});
```

### 3. Error Handling
```typescript
try {
  const user = await prisma.user.create({
    data: userData
  });
} catch (error) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // Handle known Prisma errors
    if (error.code === 'P2002') {
      // Unique constraint violation
      return res.status(400).json({ error: 'Email already exists' });
    }
    if (error.code === 'P2025') {
      // Record not found
      return res.status(404).json({ error: 'User not found' });
    }
  }
  // Handle other errors
  console.error('Database error:', error);
  return res.status(500).json({ error: 'Database error' });
}
```

### 4. Performance
```typescript
// Use select to get only needed fields
const users = await prisma.user.findMany({
  select: {
    id: true,
    email: true,
    phone: true  // Don't select password unless needed
  }
});

// Use pagination for large datasets
const users = await prisma.user.findMany({
  skip: 0,
  take: 50,
  orderBy: { created_at: 'desc' }
});

// Use transactions for multiple operations
await prisma.$transaction(async (tx) => {
  const user = await tx.user.create({ data: userData });
  await tx.profile.create({
    data: { userId: user.id, ...profileData }
  });
});
```

## ❓ FAQ & Troubleshooting

### Q: Prisma Client not found after `npx prisma generate`
**A**: Check where Prisma Client is generated:
```bash
# Check generation output
npx prisma generate --verbose

# Look for client in:
ls -la node_modules/@prisma/client/
ls -la generated/prisma/
```

### Q: Can't connect to database in Docker
**A**: Check environment variables:
```bash
# Test from inside container
docker-compose exec app node -e "
console.log('DATABASE_URL:', process.env.DATABASE_URL);
"

# Test MySQL connection
docker-compose exec mysql mysql -u root -p -e "SELECT 1;"
```

### Q: Migration conflicts
**A**: Reset and recreate:
```bash
# WARNING: This deletes all data!
npx prisma migrate reset

# Or manually fix migration files
rm -rf prisma/migrations
npx prisma migrate dev --name init
```

### Q: TypeScript errors with Prisma
**A**: Update tsconfig.json:
```json
{
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "target": "ES2022",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  }
}
```

## 📚 Resources

- [Prisma Documentation](https://www.prisma.io/docs)
- [Prisma Schema Reference](https://www.prisma.io/docs/orm/prisma-schema)
- [Prisma Client API](https://www.prisma.io/docs/orm/reference/prisma-client-reference)
- [Prisma with Docker](https://www.prisma.io/docs/guides/deployment/deployment-guides/deploying-to-docker)
- [MySQL with Prisma](https://www.prisma.io/docs/orm/overview/databases/mysql)

## 🚨 Emergency Procedures

### Database Recovery
```bash
# 1. Backup database
docker-compose exec mysql mysqldump -u root -p wic-store > backup.sql

# 2. Restore from backup
docker-compose exec mysql mysql -u root -p wic-store < backup.sql

# 3. Reset Prisma migrations
rm -rf prisma/migrations
npx prisma migrate dev --name init
```

### Reset Everything
```bash
# Stop and remove all containers/volumes
docker-compose down -v

# Remove node_modules
rm -rf node_modules

# Clean Prisma
rm -rf prisma/migrations generated

# Reinstall and setup
npm install
npx prisma generate
docker-compose up --build -d
npx prisma migrate dev --name init
```

---

**Last Updated**: February 2024  
**Prisma Version**: 7.3.0  
**Database**: MySQL 8  
**Project**: WIC Store Backend

For issues, check:
1. Database connection in `.env`
2. Docker services running
3. Prisma Client generated
4. TypeScript configuration

Happy coding with Prisma! 🎉