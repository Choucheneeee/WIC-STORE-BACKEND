import express from 'express';
import authRoutes from './routes/auth.routes'; 
import storeRoutes from './routes/store.routes'; 
import publicRoutes from './routes/public.routes';
import { PrismaClient } from '@prisma/client';
import { errorHandler } from "./middleware/error.middleware";
import templatesRoutes from './routes/templates.route';
import categorieRoutes from './routes/categorie.routes';
import productRoutes from './routes/product.routes';
import memberRoutes from './routes/member.routes';
import adminRoutes from './routes/admin.routes';
import path from 'path';

const app = express();
const PORT = 9876;

// CORS configuration
app.use(
  cors({
    origin: "http://localhost:3000",
    credentials: true,
  })
);

app.use(express.json());

const prisma = new PrismaClient({
  log: ["query", "info", "warn", "error"],
});

// ============================================
// API Routes
// ============================================

// Auth routes (login/register for all user types)
app.use("/api/auth", authRoutes);

// Profile routes (get/update logged-in user profile + password)
app.use("/api/profile", profileRoutes);

// Store routes (for adminstore)
app.use("/api/store", storeRoutes);
app.use('/api/public', publicRoutes);
app?.use('/api/templates', templatesRoutes);
app.use('/api/categories', categorieRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/stores', memberRoutes);
app.use(errorHandler);

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.get('/api/hotreload', async (req, res) => {
  try {
    res.json({
      success: true,
      message: 'Prisma is workingZZZZZZZZZZZZZZZZZZZZZsssssssssssssssssssssZZZZ!',
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  } finally {
    await prisma.$disconnect();
  }
});

app.use(errorHandler);
// Health check endpoint  D
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

app.get("/api/prisma-test", async (req, res) => {
  try {
    const userCount = await prisma.user.count();
    const employeeCount = await prisma.employee.count();
    const invitationCount = await (prisma as any).invitation.count();

    res.json({
      success: true,
      message: "Prisma is working!",
      counts: {
        users: userCount,
        employees: employeeCount,
        invitations: invitationCount,
      },
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

app.get("/", (req, res) => {
  res.send(" WIC-STORE Backend Server is running!");
});

// ============================================
// Error Handler (must be last)
// ============================================
app.use(errorHandler);

// ============================================
// Graceful Shutdown
// ============================================
process.on("SIGINT", async () => {
  await prisma.$disconnect();
  console.log("Prisma disconnected");
  process.exit(0);
});

app.use('/api/product', productRoutes);
app.use('/api/stores', memberRoutes);
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));


app.listen(PORT, () => {
  console.log(` Server running at http://localhost:${PORT}`);
  console.log(` Docker exposed at http://localhost:3100`);
});