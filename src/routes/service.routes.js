import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.middleware.js';
import {
  getPublicServices,
  getPublicServiceByIdOrSlug,
  getAdminServices,
  createService,
  updateService,
  deleteService,
} from '../controllers/service.controller.js';

const router = Router();

// ==========================================
// Public Endpoints (Published services only)
// ==========================================
router.get('/services', getPublicServices);
router.get('/services/:id', getPublicServiceByIdOrSlug);

// ==========================================
// Admin-only Endpoints (Requires Authorized Admin Session)
// ==========================================
router.get('/admin/services', requireAdmin, getAdminServices);
router.post('/admin/services', requireAdmin, createService);
router.put('/admin/services/:id', requireAdmin, updateService);
router.delete('/admin/services/:id', requireAdmin, deleteService);

export default router;
