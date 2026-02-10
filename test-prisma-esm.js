import { PrismaClient } from '@prisma/client';

async function test() {
  console.log('=== Testing Prisma Connection ===\n');
  
  try {
    const prisma = new PrismaClient();
    
    console.log('1. Connecting to database...');
    await prisma.$connect();
    console.log('✅ Connected to database');
    
    console.log('\n2. Running test query...');
    const result = await prisma.$queryRaw`SELECT 1 as test_value`;
    console.log('✅ Query result:', result);
    
    console.log('\n3. Checking tables...');
    const tables = await prisma.$queryRaw`
      SELECT TABLE_NAME 
      FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_SCHEMA = 'wic-store'
    `;
    console.log(`✅ Found ${tables.length} tables in database`);
    
    tables.forEach(table => {
      console.log(`  - ${table.TABLE_NAME}`);
    });
    
    console.log('\n4. Testing CRUD operations...');
    const testUser = await prisma.user.create({
      data: {
        email: `test${Date.now()}@example.com`,
        password: 'test123',
        phone: '1234567890',
        user_type: 'adminstore'
      }
    });
    console.log(`✅ Created test user with ID: ${testUser.id}`);
    
    // Clean up
    await prisma.user.delete({
      where: { id: testUser.id }
    });
    console.log(`✅ Deleted test user`);
    
    console.log('\n🎉 SUCCESS! Prisma is working perfectly!');
    
    await prisma.$disconnect();
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error('\n💡 Make sure:');
    console.log('1. MySQL is running');
    console.log('2. .env file has correct DATABASE_URL');
  }
}

test();
