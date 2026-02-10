import { prisma } from './lib/prisma.ts';

async function testConnection() {
  console.log('Testing Prisma connection...\n');
  
  try {
    // Test 1: Connect to database
    console.log('1. Connecting to database...');
    await prisma.$connect();
    console.log('✅ Connected to database');
    
    // Test 2: Run a simple query
    console.log('\n2. Running test query...');
    const result = await prisma.$queryRaw<Array<{test_value: number}>>`SELECT 1 as test_value`;
    console.log('✅ Query result:', result);
    
    // Test 3: Check tables
    console.log('\n3. Checking created tables...');
    const tables = await prisma.$queryRaw<Array<{TABLE_NAME: string}>>`
      SELECT TABLE_NAME 
      FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_SCHEMA = 'wic-store'
    `;
    console.log(`✅ Found ${tables.length} tables in database`);
    
    if (tables.length > 0) {
      console.log('Tables:');
      tables.forEach((table) => console.log(`  - ${table.TABLE_NAME}`));
    }
    
    // Test 4: Test CRUD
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
    
  } catch (error: any) {
    console.error('\n❌ Error:', error.message);
    console.error('\n💡 Make sure:');
    console.log('1. MySQL is running');
    console.log('2. .env file has correct DATABASE_URL');
  } finally {
    await prisma.$disconnect();
  }
}

testConnection();
