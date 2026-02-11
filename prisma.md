# Prisma Database Migration Guide

## Table of Contents
- [Introduction](#introduction)
- [Basic Workflow](#basic-workflow)
- [Creating New Tables](#creating-new-tables)
- [Adding New Columns](#adding-new-columns)
- [Updating Existing Columns](#updating-existing-columns)
- [Relationships & Foreign Keys](#relationships--foreign-keys)
- [Migration Commands](#migration-commands)
- [Common Scenarios](#common-scenarios)
- [Troubleshooting](#troubleshooting)

## Introduction

This guide covers how to manage database schema changes using Prisma ORM with MySQL.

## Basic Workflow

1. **Update `prisma/schema.prisma`** - Define your models
2. **Create migration** - Generate SQL migration files
3. **Apply migration** - Execute SQL on database
4. **Generate Prisma Client** - Update TypeScript types

```bash
# Standard workflow
npx prisma migrate dev --name description_of_change
# This automatically:
# 1. Creates migration file
# 2. Applies to database
# 3. Generates Prisma Client
```

## Creating New Tables

### 1. Define Model in schema.prisma

```prisma
// Example: Creating a Product table
model Product {
  id          Int      @id @default(autoincrement())
  name        String   @db.VarChar(255)
  price       Decimal  @db.Decimal(10, 2)
  description String?  @db.Text
  stock       Int      @default(0)
  category    String   @db.VarChar(100)
  created_at  DateTime @default(now()) @map("created_at")
  updated_at  DateTime @updatedAt @map("updated_at")
  
  // Optional: Add relationships
  store       Store    @relation(fields: [store_id], references: [id])
  store_id    Int
  
  @@map("product")  // Table name in database
}
```

### 2. Create Migration

```bash
npx prisma migrate dev --name create_product_table
```

### 3. Verify Migration

```bash
# Check migration file
ls -la prisma/migrations/

# View generated SQL
cat prisma/migrations/YYYYMMDDHHMMSS_create_product_table/migration.sql
```

## Adding New Columns

### 1. Add Field to Existing Model

```prisma
model User {
  id         Int     @id @default(autoincrement())
  email      String  @unique
  password   String
  // ... existing fields
  
  // NEW COLUMNS
  phone      String? @db.VarChar(20)  // Nullable column
  is_active  Boolean @default(true)   // With default value
  last_login DateTime?                // Optional datetime
}
```

### 2. Create Migration

```bash
npx prisma migrate dev --name add_user_fields
```

### 3. With Data Migration (Default Values)

If adding NOT NULL column to existing table with data:

```prisma
model User {
  // ... existing fields
  country    String  @default("Tunisia") @db.VarChar(100)  // NOT NULL with default
}
```

## Updating Existing Columns

### 1. Change Column Type

```prisma
// BEFORE
model Product {
  price Float
}

// AFTER
model Product {
  price Decimal @db.Decimal(10, 2)  // More precise for money
}
```

### 2. Change Column Name

```prisma
// Rename column in Prisma (keeps same DB column)
model User {
  // OLD: phone_number String @db.VarChar(20)
  phone String @db.VarChar(20) @map("phone_number")
}

// To rename DB column, use @map for old name, remove for new
model User {
  phone String @db.VarChar(20)  // Will rename DB column from phone_number to phone
  // Run migration, then remove @map
}
```

### 3. Add/Remove Constraints

```prisma
model User {
  // Add unique constraint
  phone String @unique @db.VarChar(20)
  
  // Add default value
  status String @default("pending") @db.VarChar(50)
  
  // Make nullable to NOT NULL (ensure data exists first!)
  name String  // Remove ? to make required
}
```

## Relationships & Foreign Keys

### 1. One-to-Many Relationship

```prisma
model Store {
  id       Int       @id @default(autoincrement())
  name     String
  // One store has many products
  products Product[]
}

model Product {
  id       Int    @id @default(autoincrement())
  name     String
  // Many products belong to one store
  store    Store  @relation(fields: [store_id], references: [id])
  store_id Int
}
```

### 2. Many-to-Many Relationship

```prisma
// Implicit many-to-many
model Product {
  id       Int       @id @default(autoincrement())
  name     String
  categories Category[]  // Many-to-many
}

model Category {
  id       Int       @id @default(autoincrement())
  name     String
  products Product[]  // Many-to-many
}

// Explicit many-to-many (with extra fields)
model ProductCategory {
  id          Int      @id @default(autoincrement())
  product     Product  @relation(fields: [product_id], references: [id])
  product_id  Int
  category    Category @relation(fields: [category_id], references: [id])
  category_id Int
  added_at    DateTime @default(now())
  
  @@unique([product_id, category_id])
}
```

## Migration Commands

### Development (Auto-apply)

```bash
# Create and apply migration
npx prisma migrate dev --name description

# Create migration without applying
npx prisma migrate dev --create-only --name description

# Reset database (DANGER: loses all data!)
npx prisma migrate reset

# Reset with seed data
npx prisma migrate reset --force
npx prisma db seed
```

### Production (Manual Apply)

```bash
# Generate migration SQL without applying
npx prisma migrate diff \
  --from-schema-datasource prisma/schema.prisma \
  --to-schema-datamodel prisma/schema.prisma \
  --script > migration.sql

# Apply migration manually
npx prisma migrate deploy

# Check migration status
npx prisma migrate status
```

### Schema Management

```bash
# Pull schema from existing database
npx prisma db pull

# Push schema to database (careful!)
npx prisma db push

# Generate Prisma Client only
npx prisma generate

# Format schema file
npx prisma format
```

## Common Scenarios

### Scenario 1: Add Column with Default for Existing Data

```prisma
model Order {
  // Add NOT NULL column to table with existing rows
  status String @default("pending") @db.VarChar(50)
}
```

```bash
npx prisma migrate dev --name add_order_status
```

### Scenario 2: Change Column Type Safely

1. Make column nullable first
2. Migrate data if needed
3. Change type
4. Make NOT NULL if needed

```prisma
// Step 1: Make nullable
model User {
  age Int?  // Change from Int to Int?
}

// Step 3: Change type
model User {
  age String? @db.VarChar(10)
}

// Step 4: Make NOT NULL (after data migration)
model User {
  age String @db.VarChar(10)
}
```

### Scenario 3: Rename Table

```prisma
// Change model name and @@map
model Customer {  // Was: Client
  id   Int    @id @default(autoincrement())
  name String
  
  @@map("client")  // Keeps old table name in DB
}

// After migration, remove @@map to rename DB table
model Customer {
  id   Int    @id @default(autoincrement())
  name String
  
  // Remove: @@map("client")
}
```

### Scenario 4: Add Index

```prisma
model User {
  email    String @unique
  phone    String @db.VarChar(20)
  
  @@index([phone])  // Add index on phone field
  @@index([created_at], name: "idx_created_at")  // Named index
}
```

## Troubleshooting

### "Database is not in sync with migration history"

```bash
# Option 1: Reset (loses data!)
npx prisma migrate reset --force

# Option 2: Manually fix
npx prisma db pull  # Get current schema
npx prisma migrate resolve --applied migration_name  # Mark as applied
```

### "Column cannot be null" when adding NOT NULL column

1. Add as nullable first:
   ```prisma
   model User {
     new_field String?
   }
   ```
2. Migrate and populate data
3. Change to NOT NULL:
   ```prisma
   model User {
     new_field String @default("default_value")
   }
   ```

### Migration Conflicts

```bash
# Check what's different
npx prisma migrate diff \
  --from-local-d1 \
  --to-local-d2

# Create empty migration and manually edit
npx prisma migrate dev --create-only --name fix_conflict
# Then edit the generated SQL file
```

### Rollback Migration

```bash
# Prisma doesn't support automatic rollbacks
# Manual process:
# 1. Revert schema.prisma to previous state
# 2. Create new migration
# OR manually run SQL:
mysql -u root -p database_name < rollback.sql
```

## Best Practices

1. **Always backup database before migrations**
2. **Test migrations on staging first**
3. **Use descriptive migration names**
4. **Review generated SQL before applying**
5. **Keep migrations idempotent when possible**
6. **Use `@default()` for new NOT NULL columns**
7. **Make breaking changes in multiple steps**

## Example Complete Workflow

```bash
# 1. Update schema.prisma
# Add: model Product { ... }

# 2. Create migration
npx prisma migrate dev --name create_product

# 3. Verify
npx prisma studio  # Visual check
npx prisma generate  # Update TypeScript client

# 4. Use in code
import { PrismaClient } from '@prisma/client'
const prisma = new PrismaClient()

const product = await prisma.product.create({
  data: { name: "Test", price: 9.99 }
})
```

## Docker Integration

```dockerfile
# In Dockerfile
COPY prisma ./prisma
RUN npx prisma generate
RUN npm run build
```

```yaml
# docker-compose.yml
services:
  app:
    build: .
    environment:
      DATABASE_URL: mysql://user:pass@mysql:3306/db
    depends_on:
      - mysql
```

This guide should help you manage all common database schema changes with Prisma!