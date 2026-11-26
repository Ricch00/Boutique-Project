const express = require('express');
const cors = require('cors');
const productRoutes = require('./routes/productRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const env = require('./config/env');
const HttpError = require('./utils/httpError');
const healthRoutes = require('./routes/healthRoutes');
const authRoutes = require('./routes/authRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const inventoryRoutes = require('./routes/inventoryRoutes');
const app = express();
const salesRoutes = require('./routes/saleRoutes');
const branchRoutes = require('./routes/branchRoute');
const customerRoutes = require('./routes/customerRoutes');
const supplierRoutes = require('./routes/supplierRoutes');
const purchaseRoutes = require('./routes/purchaseRoutes');
const expenseRoutes = require('./routes/expenseRoutes');
const returnsRoutes = require('./routes/returnsRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const inventoryAdjustmentRoutes = require('./routes/inventoryAdjustmentRoutes');
const staffRoutes = require('./routes/staffRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const notificationsRoutes = require('./routes/notificationsRoutes');
const systemSettingsRoutes = require('./routes/systemSettingsRoutes');
const receiptsRoutes = require('./routes/receiptsRoutes');
const auditLogsRoutes = require('./routes/auditLogsRoutes');
const accessControlRoutes = require('./routes/accessControlRoutes');
const allowedOrigins = env.CORS_ORIGIN.split(',').map((origin) => origin.trim());

app.use(helmet());
app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));
app.use((req, res, next) => {
  const origin = req.get('origin');
  const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(req.method);
  if (origin && !safeMethod && !allowedOrigins.includes(origin)) {
    return next(new HttpError(403, 'Request origin is not allowed.'));
  }
  next();
});
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false }));

app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false
}));

app.use('/api/suppliers', supplierRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/returns', returnsRoutes);

app.get('/', (req, res) => res.json({ success: true, message: 'BoutiquePro API is running.' }));
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/sales', salesRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/inventory-adjustments', inventoryAdjustmentRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/settings', systemSettingsRoutes);
app.use('/api/receipts', receiptsRoutes);
app.use('/api/audit-logs', auditLogsRoutes);
app.use('/api/access-control', accessControlRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
