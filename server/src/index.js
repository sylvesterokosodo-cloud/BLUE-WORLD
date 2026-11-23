import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import './db.js';
import { uploadsDir } from './upload.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import deptRoutes from './routes/departments.js';
import applicantRoutes from './routes/applicants.js';
import leaveRoutes from './routes/leave.js';
import appraisalRoutes from './routes/appraisals.js';
import attendanceRoutes from './routes/attendance.js';
import visitorRoutes from './routes/visitors.js';
import notificationRoutes from './routes/notifications.js';
import dashboardRoutes from './routes/dashboard.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '2mb' }));
app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (_, res) => res.json({ ok: true, name: 'BLUE WORLD' }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/departments', deptRoutes);
app.use('/api/applicants', applicantRoutes);
app.use('/api/leave', leaveRoutes);
app.use('/api/appraisals', appraisalRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/visitors', visitorRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);

// error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`BLUE WORLD API → http://localhost:${port}`));
