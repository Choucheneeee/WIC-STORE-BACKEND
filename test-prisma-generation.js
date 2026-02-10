import { PrismaClient } from '@prisma/client';

console.log('Testing Prisma Client...');

// Create Prisma client with basic configuration
const prisma = new PrismaClient({
  datasources: {
    db: {
      url: 'mysql://root:password@localhost:3306/test' // Just for testing
    }
  }
});

console.log('Prisma Client created successfully!');
console.log('Available methods:', Object.keys(prisma).filter(key => !key.startsWith('$')).slice(0, 10));
