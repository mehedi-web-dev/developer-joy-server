import { Router } from 'express';
import { requireAdmin } from '../middleware/auth.middleware.js';
import {
  getPublicFaqs,
  getPublicFaqById,
  getAdminFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
} from '../controllers/faq.controller.js';

const router = Router();

// ==========================================
// Public Endpoints (Published FAQs only)
// ==========================================
router.get('/faqs', getPublicFaqs);
router.get('/faqs/:id', getPublicFaqById);

// ==========================================
// Admin-only Endpoints (Requires Authorized Admin Session)
// ==========================================
router.get('/admin/faqs', requireAdmin, getAdminFaqs);
router.post('/admin/faqs', requireAdmin, createFaq);
router.put('/admin/faqs/:id', requireAdmin, updateFaq);
router.delete('/admin/faqs/:id', requireAdmin, deleteFaq);

export default router;
