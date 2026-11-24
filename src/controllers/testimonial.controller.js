import { ObjectId } from 'mongodb';
import { getDB } from '../config/db.js';
import {
  isValidObjectId,
  validateTestimonialInput,
} from '../utils/testimonial.validation.js';

/**
 * Public: Get published testimonials with optional search and pagination.
 * Sorted by displayOrder ascending, then createdAt descending.
 * GET /api/testimonials
 */
export async function getPublicTestimonials(req, res, next) {
  try {
    const db = getDB();
    const collection = db.collection('testimonials');

    const filter = { status: 'published' };

    // Filter by featured flag
    if (req.query.featured !== undefined) {
      filter.featured = req.query.featured === 'true' || req.query.featured === '1';
    }

    // Optional text search in clientName, company, designation, or content
    if (req.query.search && typeof req.query.search === 'string') {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      filter.$or = [
        { clientName: searchRegex },
        { company: searchRegex },
        { designation: searchRegex },
        { content: searchRegex },
      ];
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const [testimonials, total] = await Promise.all([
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
      count: testimonials.length,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      data: testimonials,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Public: Get a single published testimonial by ObjectId.
 * GET /api/testimonials/:id
 */
export async function getPublicTestimonialById(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid testimonial ID format. Must be a 24-character hexadecimal string.',
      });
    }

    const db = getDB();
    const collection = db.collection('testimonials');

    const testimonial = await collection.findOne({
      _id: new ObjectId(id),
      status: 'published',
    });

    if (!testimonial) {
      return res.status(404).json({
        success: false,
        message: 'Testimonial not found or is not published',
      });
    }

    return res.status(200).json({
      success: true,
      data: testimonial,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Get all testimonials (including drafts) with filtering and pagination.
 * GET /api/admin/testimonials
 */
export async function getAdminTestimonials(req, res, next) {
  try {
    const db = getDB();
    const collection = db.collection('testimonials');

    const filter = {};

    // Filter by status if specified
    if (req.query.status && typeof req.query.status === 'string') {
      const normalizedStatus = req.query.status.toLowerCase().trim();
      if (normalizedStatus === 'draft' || normalizedStatus === 'published') {
        filter.status = normalizedStatus;
      }
    }

    // Filter by featured flag
    if (req.query.featured !== undefined) {
      filter.featured = req.query.featured === 'true' || req.query.featured === '1';
    }

    // Search filter
    if (req.query.search && typeof req.query.search === 'string') {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      filter.$or = [
        { clientName: searchRegex },
        { company: searchRegex },
        { designation: searchRegex },
        { content: searchRegex },
      ];
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [testimonials, total] = await Promise.all([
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
      count: testimonials.length,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      data: testimonials,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Create a new testimonial.
 * POST /api/admin/testimonials
 */
export async function createTestimonial(req, res, next) {
  try {
    const { isValid, errors, sanitizedData } = validateTestimonialInput(req.body, false);

    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    const db = getDB();
    const collection = db.collection('testimonials');

    const now = new Date();
    const newTestimonial = {
      clientName: sanitizedData.clientName,
      designation: sanitizedData.designation || '',
      company: sanitizedData.company || '',
      photo: sanitizedData.photo || '',
      clientUrl: sanitizedData.clientUrl || '',
      content: sanitizedData.content,
      rating: Number(sanitizedData.rating) || 5,
      featured: Boolean(sanitizedData.featured),
      displayOrder: Number(sanitizedData.displayOrder) || 0,
      status: sanitizedData.status || 'draft',
      createdAt: now,
      updatedAt: now,
    };

    const insertResult = await collection.insertOne(newTestimonial);
    newTestimonial._id = insertResult.insertedId;

    return res.status(201).json({
      success: true,
      message: 'Testimonial created successfully',
      data: newTestimonial,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Update an existing testimonial by ObjectId.
 * PUT /api/admin/testimonials/:id
 */
export async function updateTestimonial(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid testimonial ID format. Must be a 24-character hexadecimal string.',
      });
    }

    const db = getDB();
    const collection = db.collection('testimonials');
    const testimonialObjectId = new ObjectId(id);

    const existing = await collection.findOne({ _id: testimonialObjectId });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Testimonial not found',
      });
    }

    const { isValid, errors, sanitizedData } = validateTestimonialInput(req.body, true);
    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    sanitizedData.updatedAt = new Date();

    const updatedTestimonial = await collection.findOneAndUpdate(
      { _id: testimonialObjectId },
      { $set: sanitizedData },
      { returnDocument: 'after' }
    );

    return res.status(200).json({
      success: true,
      message: 'Testimonial updated successfully',
      data: updatedTestimonial,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Delete a testimonial by ObjectId.
 * DELETE /api/admin/testimonials/:id
 */
export async function deleteTestimonial(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid testimonial ID format. Must be a 24-character hexadecimal string.',
      });
    }

    const db = getDB();
    const collection = db.collection('testimonials');

    const result = await collection.deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Testimonial not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Testimonial deleted successfully',
    });
  } catch (error) {
    next(error);
  }
}
