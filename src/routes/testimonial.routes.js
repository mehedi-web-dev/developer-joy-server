import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.middleware.js';
import {
  getPublicTestimonials,
  getPublicTestimonialById,
  getAdminTestimonials,
  createTestimonial,
  updateTestimonial,
  deleteTestimonial,
} from '../controllers/testimonial.controller.js';

const router = Router();

// ==========================================
// Public Endpoints (Published testimonials only)
// ==========================================
router.get('/testimonials', getPublicTestimonials);
router.get('/testimonials/:id', getPublicTestimonialById);

// ==========================================
// Admin-only Endpoints (Requires Authorized Admin Session)
// ==========================================
router.get('/admin/testimonials', requireAdmin, getAdminTestimonials);
router.post('/admin/testimonials', requireAdmin, createTestimonial);
router.put('/admin/testimonials/:id', requireAdmin, updateTestimonial);
router.delete('/admin/testimonials/:id', requireAdmin, deleteTestimonial);

export default router;
