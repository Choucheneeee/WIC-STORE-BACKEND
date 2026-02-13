// test-simple.js
console.log('Testing Prisma setup...\n');

// Check if .env exists
const fs = require('fs');
const path = require('path');

console.log('1. Checking required files:');
const requiredFiles = [
  { path: '.env', desc: 'Environment file' },
  { path: 'prisma/schema.prisma', desc: 'Prisma schema' },
  { path: 'node_modules/@prisma/client', desc: 'Prisma Client' }
];

requiredFiles.forEach(({ path: filePath, desc }) => {
  const exists = fs.existsSync(filePath);
  console.log(`${exists ? '✅' : '❌'} ${desc}: ${filePath}`);
  
  if (!exists && filePath === '.env') {
    console.log('   Creating .env file...');
    fs.writeFileSync('.env', 'DATABASE_URL="mysql://root:H@iGhT_Str0ng_Pass!92@localhost:3306/wic-store"');
  }
});

console.log('\n2. Checking .env content:');
try {
  const envContent = fs.readFileSync('.env', 'utf8');
  console.log(envContent.trim());
} catch (err) {
  console.log('Cannot read .env file');
}

console.log('\n3. Testing Prisma Client import:');
try {
  const { PrismaClient } = require('@prisma/client');
  console.log('✅ PrismaClient imported successfully');
  
  const prisma = new PrismaClient({
    log: ['query', 'info', 'warn', 'error'],
  });
  
  console.log('✅ PrismaClient instantiated');
  
  // Test connection
  console.log('\n4. Testing database connection...');
  prisma.$connect()
    .then(async () => {
      console.log('✅ Connected to database');
      
      // Try a simple raw query
      const result = await prisma.$queryRaw`SELECT 1 as test`;
      console.log('✅ Test query successful:', result);
      
      // Try to create tables if they don't exist
      console.log('\n5. Pushing schema to database...');
      await prisma.$disconnect();
      
      // Run prisma db push
      const { execSync } = require('child_process');
      try {
        execSync('npx prisma db push --accept-data-loss', { stdio: 'inherit' });
        console.log('✅ Schema pushed successfully!');
        
        // Test if we can query the tables
        await prisma.$connect();
        const tables = await prisma.$queryRaw`
          SELECT TABLE_NAME 
          FROM INFORMATION_SCHEMA.TABLES 
          WHERE TABLE_SCHEMA = 'wic-store'
        `;
        console.log('\n6. Tables in database:');
        console.log(tables);
        
        console.log('\n🎉 SUCCESS! Prisma is working correctly!');
        await prisma.$disconnect();
        process.exit(0);
      } catch (pushError:any) {
        console.error('❌ Failed to push schema:', pushError.message);
        process.exit(1);
      }
    })
    .catch((err:any) => {
      console.error('❌ Database connection failed:', err.message);
      console.log('\n💡 Troubleshooting:');
      console.log('1. Make sure MySQL is running: docker-compose up -d mysql');
      console.log('2. Check DATABASE_URL in .env file');
      console.log('3. Wait for MySQL to fully start (10-20 seconds)');
      process.exit(1);
    });
} catch (err:any) {
  console.error('❌ Failed to import PrismaClient:', err.message);
  console.log('\n💡 Try running: npx prisma generate');
  process.exit(1);
}