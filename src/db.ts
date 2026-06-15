import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config();

// Singleton Prisma instance — import this file instead of calling new PrismaClient() in controllers.
const prisma = new PrismaClient();

export default prisma;

export const db = mysql.createPool({
  host: 'mysql',
  user: 'root',
  password: process.env.MYSQL_ROOT_PASSWORD!,
  database: process.env.MYSQL_DATABASE!,
});
