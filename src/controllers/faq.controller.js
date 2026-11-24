import { ObjectId } from 'mongodb';
import { getDB } from '../config/db.js';
import {
  isValidObjectId,
  validateFaqInput,
} from '../utils/faq.validation.js';

/**
 * Public: Get published FAQs with optional category filter, search, and pagination.
 * Sorted by displayOrder ascending, then createdAt descending.
 * GET /api/faqs
 */
export async function getPublicFaqs(req, res, next) {
  try {
    const db = getDB();
    const collection = db.collection('faqs');

    const filter = { status: 'published' };

    // Filter by category
    if (req.query.category && typeof req.query.category === 'string') {
      filter.category = { $regex: new RegExp(`^${req.query.category.trim()}$`, 'i') };
    }

    // Filter by featured flag
    if (req.query.featured !== undefined) {
      filter.featured = req.query.featured === 'true' || req.query.featured === '1';
    }

    // Optional text search in question or answer
    if (req.query.search && typeof req.query.search === 'string') {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      filter.$or = [
        { question: searchRegex },
        { answer: searchRegex },
        { category: searchRegex },
      ];
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [faqs, total] = await Promise.all([
      collection
        .find(filter)
        .sort({ displayOrder: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      collection.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return res.status(200).json({
      success: true,
      count: faqs.length,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      data: faqs,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Public: Get a single published FAQ by ObjectId.
 * GET /api/faqs/:id
 */
export async function getPublicFaqById(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid FAQ ID format. Must be a 24-character hexadecimal string.',
      });
    }

    const db = getDB();
    const collection = db.collection('faqs');

    const faq = await collection.findOne({
      _id: new ObjectId(id),
      status: 'published',
    });

    if (!faq) {
      return res.status(404).json({
        success: false,
        message: 'FAQ not found or is not published',
      });
    }

    return res.status(200).json({
      success: true,
      data: faq,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Get all FAQs (including drafts) with filtering and pagination.
 * GET /api/admin/faqs
 */
export async function getAdminFaqs(req, res, next) {
  try {
    const db = getDB();
    const collection = db.collection('faqs');

    const filter = {};

    // Filter by status if specified
    if (req.query.status && typeof req.query.status === 'string') {
      const normalizedStatus = req.query.status.toLowerCase().trim();
      if (normalizedStatus === 'draft' || normalizedStatus === 'published') {
        filter.status = normalizedStatus;
      }
    }

    // Filter by category
    if (req.query.category && typeof req.query.category === 'string') {
      filter.category = { $regex: new RegExp(`^${req.query.category.trim()}$`, 'i') };
    }

    // Filter by featured flag
    if (req.query.featured !== undefined) {
      filter.featured = req.query.featured === 'true' || req.query.featured === '1';
    }

    // Search filter
    if (req.query.search && typeof req.query.search === 'string') {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      filter.$or = [
        { question: searchRegex },
        { answer: searchRegex },
        { category: searchRegex },
      ];
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [faqs, total] = await Promise.all([
      collection
        .find(filter)
        .sort({ displayOrder: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      collection.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;

    return res.status(200).json({
      success: true,
      count: faqs.length,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      data: faqs,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Create a new FAQ.
 * POST /api/admin/faqs
 */
export async function createFaq(req, res, next) {
  try {
    const { isValid, errors, sanitizedData } = validateFaqInput(req.body, false);

    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    const db = getDB();
    const collection = db.collection('faqs');

    const now = new Date();
    const newFaq = {
      question: sanitizedData.question,
      answer: sanitizedData.answer,
      category: sanitizedData.category || 'General',
      featured: Boolean(sanitizedData.featured),
      displayOrder: Number(sanitizedData.displayOrder) || 0,
      status: sanitizedData.status || 'draft',
      createdAt: now,
      updatedAt: now,
    };

    const insertResult = await collection.insertOne(newFaq);
    newFaq._id = insertResult.insertedId;

    return res.status(201).json({
      success: true,
      message: 'FAQ created successfully',
      data: newFaq,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Update an existing FAQ by ObjectId.
 * PUT /api/admin/faqs/:id
 */
export async function updateFaq(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid FAQ ID format. Must be a 24-character hexadecimal string.',
      });
    }

    const db = getDB();
    const collection = db.collection('faqs');
    const faqObjectId = new ObjectId(id);

    const existing = await collection.findOne({ _id: faqObjectId });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'FAQ not found',
      });
    }

    const { isValid, errors, sanitizedData } = validateFaqInput(req.body, true);
    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    sanitizedData.updatedAt = new Date();

    const updatedFaq = await collection.findOneAndUpdate(
      { _id: faqObjectId },
      { $set: sanitizedData },
      { returnDocument: 'after' }
    );

    return res.status(200).json({
      success: true,
      message: 'FAQ updated successfully',
      data: updatedFaq,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Delete an FAQ by ObjectId.
 * DELETE /api/admin/faqs/:id
 */
export async function deleteFaq(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid FAQ ID format. Must be a 24-character hexadecimal string.',
      });
    }

    const db = getDB();
    const collection = db.collection('faqs');

    const result = await collection.deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'FAQ not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'FAQ deleted successfully',
    });
  } catch (error) {
    next(error);
  }
}
