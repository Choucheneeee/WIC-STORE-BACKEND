


````markdown
# Prisma Commands Cheat Sheet

This file explains the main Prisma commands for updating your database and schema, in a **simple way**.

---

## 1. Update Database to Match `schema.prisma` (Safe, No Data Loss)

```bash
npx prisma db push
````

* Updates your database schema to match `schema.prisma`
* **Does NOT delete data**
* Use this **when you add/modify tables or columns** in development
* After running, always run:

```bash
npx prisma generate
```

---

## 2. Create & Apply Migrations (Dev, Can Reset DB)

```bash
npx prisma migrate dev --name descriptive_name
```

* Generates a migration file based on your `schema.prisma`
* Applies it to the database
* **Can delete data** if Prisma detects drift
* Use this **only if you can reset your database safely**

---

## 3. Apply Migrations in Production (Safe, Non-Destructive)

```bash
npx prisma migrate deploy
```

* Applies all pending migrations in the database
* **Safe for production**
* Does not reset or drop tables

---

## 4. Generate Prisma Client

```bash
npx prisma generate
```

* Updates the Prisma Client to match `schema.prisma`
* Always run **after any schema changes**

---

## 5. Check Migration Status

```bash
npx prisma migrate status
```

* Shows which migrations are applied or pending
* Useful to see the current state of your database

---

## ✅ Quick Rules

* **Safe everyday workflow:**

  1. Edit `schema.prisma`
  2. `npx prisma db push`
  3. `npx prisma generate`

* **Use migrations only if:**

  * You want versioned migrations
  * You can reset the database in dev OR are deploying to production with `migrate deploy`

```

---

```
