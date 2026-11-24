import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.middleware.js';
import { uploadImage } from '../controllers/upload.controller.js';

const router = Router();

// ==========================================
// Admin-only Image Upload Endpoint
// ==========================================
router.post('/admin/uploads/images', requireAdmin, uploadImage);

export default router;
