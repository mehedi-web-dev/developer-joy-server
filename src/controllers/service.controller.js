import { ObjectId } from 'mongodb';
import { getDB } from '../config/db.js';
import {
  isValidObjectId,
  validateServiceInput,
  generateUniqueServiceSlug,
} from '../utils/service.validation.js';

/**
 * Public: Get published services with optional search and pagination.
 * Sorted by displayOrder ascending, then createdAt descending.
 * GET /api/services
 */
export async function getPublicServices(req, res, next) {
  try {
    const db = getDB();
    const collection = db.collection('services');

    const filter = { status: 'published' };

    // Filter by featured flag
    if (req.query.featured !== undefined) {
      filter.featured = req.query.featured === 'true' || req.query.featured === '1';
    }

    // Optional text search in title, shortDescription, or description
    if (req.query.search && typeof req.query.search === 'string') {
      const searchRegex = new RegExp(req.query.search.trim(), 'i');
      filter.$or = [
        { title: searchRegex },
        { shortDescription: searchRegex },
        { description: searchRegex },
      ];
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
    const skip = (page - 1) * limit;

    const [services, total] = await Promise.all([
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
      count: services.length,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      data: services,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Public: Get a single published service by ObjectId or Slug.
 * GET /api/services/:id
 */
export async function getPublicServiceByIdOrSlug(req, res, next) {
  try {
    const db = getDB();
    const collection = db.collection('services');
    const { id } = req.params;

    let filter;
    if (isValidObjectId(id)) {
      filter = {
        $or: [{ _id: new ObjectId(id) }, { slug: id }],
        status: 'published',
      };
    } else {
      filter = { slug: id, status: 'published' };
    }

    const service = await collection.findOne(filter);

    if (!service) {
      return res.status(404).json({
        success: false,
        message: 'Service not found or is not published',
      });
    }

    return res.status(200).json({
      success: true,
      data: service,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Get all services (including drafts) with filtering and pagination.
 * GET /api/admin/services
 */
export async function getAdminServices(req, res, next) {
  try {
    const db = getDB();
    const collection = db.collection('services');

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
        { title: searchRegex },
        { shortDescription: searchRegex },
        { description: searchRegex },
        { slug: searchRegex },
      ];
    }

    // Pagination
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const [services, total] = await Promise.all([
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
      count: services.length,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPrevPage: page > 1,
      },
      data: services,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Create a new service.
 * POST /api/admin/services
 */
export async function createService(req, res, next) {
  try {
    const { isValid, errors, sanitizedData } = validateServiceInput(req.body, false);

    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    const db = getDB();
    const collection = db.collection('services');

    // Generate unique slug from title
    const slug = await generateUniqueServiceSlug(db, sanitizedData.title);

    const now = new Date();
    const newService = {
      title: sanitizedData.title,
      slug,
      shortDescription: sanitizedData.shortDescription,
      description: sanitizedData.description,
      icon: sanitizedData.icon || '',
      image: sanitizedData.image || '',
      deliverables: sanitizedData.deliverables || [],
      featured: Boolean(sanitizedData.featured),
      displayOrder: Number(sanitizedData.displayOrder) || 0,
      status: sanitizedData.status || 'draft',
      createdAt: now,
      updatedAt: now,
    };

    try {
      const insertResult = await collection.insertOne(newService);
      newService._id = insertResult.insertedId;
    } catch (insertError) {
      // Handle rare race-condition duplicate slug
      if (insertError.code === 11000 && insertError.keyPattern?.slug) {
        newService.slug = `${slug}-${Date.now()}`;
        const retryResult = await collection.insertOne(newService);
        newService._id = retryResult.insertedId;
      } else {
        throw insertError;
      }
    }

    return res.status(201).json({
      success: true,
      message: 'Service created successfully',
      data: newService,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Update an existing service by ObjectId.
 * PUT /api/admin/services/:id
 */
export async function updateService(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID format. Must be a 24-character hexadecimal string.',
      });
    }

    const db = getDB();
    const collection = db.collection('services');
    const serviceObjectId = new ObjectId(id);

    const existing = await collection.findOne({ _id: serviceObjectId });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Service not found',
      });
    }

    const { isValid, errors, sanitizedData } = validateServiceInput(req.body, true);
    if (!isValid) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
    }

    // If title is changing, generate a new unique slug
    if (sanitizedData.title && sanitizedData.title !== existing.title) {
      sanitizedData.slug = await generateUniqueServiceSlug(db, sanitizedData.title, serviceObjectId);
    }

    sanitizedData.updatedAt = new Date();

    const updatedService = await collection.findOneAndUpdate(
      { _id: serviceObjectId },
      { $set: sanitizedData },
      { returnDocument: 'after' }
    );

    return res.status(200).json({
      success: true,
      message: 'Service updated successfully',
      data: updatedService,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Admin: Delete a service by ObjectId.
 * DELETE /api/admin/services/:id
 */
export async function deleteService(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid service ID format. Must be a 24-character hexadecimal string.',
      });
    }

    const db = getDB();
    const collection = db.collection('services');

    const result = await collection.deleteOne({ _id: new ObjectId(id) });

    if (result.deletedCount === 0) {
      return res.status(404).json({
        success: false,
        message: 'Service not found',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Service deleted successfully',
    });
  } catch (error) {
    next(error);
  }
}
