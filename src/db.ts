import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import { prisma } from './controllers/product.controller';


dotenv.config();
export default prisma;
export const db = mysql.createPool({
  host: 'mysql',
  user: 'root',
  password: process.env.MYSQL_ROOT_PASSWORD!,
  database: process.env.MYSQL_DATABASE!,
});

