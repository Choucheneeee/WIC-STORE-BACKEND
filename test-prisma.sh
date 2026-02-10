#!/bin/bash
echo "=== Testing Prisma Setup ==="
echo

# Check if MySQL is running
echo "1. Checking MySQL..."
docker-compose ps mysql | grep -q "Up" && echo "✅ MySQL is running" || echo "❌ MySQL is not running"

# Check .env file
echo
echo "2. Checking .env file..."
if [ -f .env ]; then
  echo "✅ .env file exists"
  grep DATABASE_URL .env && echo "✅ DATABASE_URL found"
else
  echo "❌ .env file not found"
fi

# Generate Prisma Client
echo
echo "3. Generating Prisma Client..."
npx prisma generate && echo "✅ Prisma Client generated" || echo "❌ Failed to generate"

# Test database connection
echo
echo "4. Testing database connection..."
docker exec mysql_db mysql -u root -pH@iGhT_Str0ng_Pass!92 -e "SELECT 1" 2>/dev/null && echo "✅ Database accessible" || echo "❌ Cannot connect to database"

# Push schema
echo
echo "5. Pushing schema..."
npx prisma db push --accept-data-loss 2>&1 | tail -5

# Check tables
echo
echo "6. Checking tables..."
docker exec mysql_db mysql -u root -pH@iGhT_Str0ng_Pass!92 -D wic-store -e "SHOW TABLES;" 2>/dev/null || echo "No tables found or cannot connect"

echo
echo "=== Test Complete ==="
