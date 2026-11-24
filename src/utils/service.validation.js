import { ObjectId } from 'mongodb';

/**
 * Checks if a string is a valid 24-character hexadecimal MongoDB ObjectId.
 */
export function isValidObjectId(id) {
  if (typeof id !== 'string') return false;
  return /^[0-9a-fA-F]{24}$/.test(id) && ObjectId.isValid(id);
}

/**
 * Checks if a string is a valid HTTP/HTTPS URL.
 */
export function isValidUrl(string) {
  if (typeof string !== 'string' || !string.trim()) return false;
  try {
    const url = new URL(string.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Transforms an arbitrary string into a clean, URL-safe slug.
 */
export function slugify(text) {
  if (!text) return '';
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/&/g, '-and-')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

/**
 * Generates a collision-free slug against the services collection.
 * Appends -1, -2, etc. if the base slug already exists.
 *
 * @param {import('mongodb').Db} db - Active MongoDB database instance.
 * @param {string} title - The service title.
 * @param {ObjectId|string|null} [excludeId=null] - Service ID to exclude when updating.
 * @returns {Promise<string>} Unique slug.
 */
export async function generateUniqueServiceSlug(db, title, excludeId = null) {
  const baseSlug = slugify(title) || 'service';
  let slug = baseSlug;
  let counter = 1;
  const collection = db.collection('services');

  while (true) {
    const query = { slug };
    if (excludeId) {
      const objId = typeof excludeId === 'string' ? new ObjectId(excludeId) : excludeId;
      query._id = { $ne: objId };
    }

    const existing = await collection.findOne(query, { projection: { _id: 1 } });
    if (!existing) {
      return slug;
    }

    slug = `${baseSlug}-${counter}`;
    counter++;
  }
}

/**
 * Validates and sanitizes service data for creation or update.
 *
 * @param {object} data - Input payload from request body.
 * @param {boolean} [isUpdate=false] - Whether this is a partial update (PUT).
 * @returns {{ isValid: boolean, errors: string[], sanitizedData: object }}
 */
export function validateServiceInput(data, isUpdate = false) {
  const errors = [];
  const sanitized = {};

  if (!data || typeof data !== 'object') {
    return {
      isValid: false,
      errors: ['Invalid request payload. Expected a JSON object.'],
      sanitizedData: {},
    };
  }

  // Title validation
  if (!isUpdate || data.title !== undefined) {
    if (typeof data.title !== 'string' || !data.title.trim()) {
      errors.push('Title is required and must be a non-empty string.');
    } else if (data.title.trim().length < 2) {
      errors.push('Title must be at least 2 characters long.');
    } else if (data.title.trim().length > 150) {
      errors.push('Title must not exceed 150 characters.');
    } else {
      sanitized.title = data.title.trim();
    }
  }

  // Short description validation
  if (!isUpdate || data.shortDescription !== undefined) {
    if (typeof data.shortDescription !== 'string' || !data.shortDescription.trim()) {
      errors.push('Short description is required and must be a non-empty string.');
    } else if (data.shortDescription.trim().length < 5) {
      errors.push('Short description must be at least 5 characters long.');
    } else if (data.shortDescription.trim().length > 300) {
      errors.push('Short description must not exceed 300 characters.');
    } else {
      sanitized.shortDescription = data.shortDescription.trim();
    }
  }

  // Description validation (detailed)
  if (!isUpdate || data.description !== undefined) {
    if (typeof data.description !== 'string' || !data.description.trim()) {
      errors.push('Description is required and must be a non-empty string.');
    } else {
      sanitized.description = data.description.trim();
    }
  }

  // Icon validation (optional)
  if (data.icon !== undefined) {
    if (data.icon === '' || data.icon === null) {
      sanitized.icon = '';
    } else if (typeof data.icon !== 'string') {
      errors.push('Icon must be a string identifier.');
    } else {
      sanitized.icon = data.icon.trim();
    }
  } else if (!isUpdate) {
    sanitized.icon = '';
  }

  // Image validation (optional, valid URL if provided)
  if (data.image !== undefined) {
    if (data.image === '' || data.image === null) {
      sanitized.image = '';
    } else if (typeof data.image !== 'string' || !isValidUrl(data.image)) {
      errors.push('Image must be a valid HTTP or HTTPS URL.');
    } else {
      sanitized.image = data.image.trim();
    }
  } else if (!isUpdate) {
    sanitized.image = '';
  }

  // Deliverables validation (optional array of strings)
  if (data.deliverables !== undefined) {
    let delivArray = data.deliverables;
    if (typeof delivArray === 'string') {
      delivArray = delivArray.split(',').map((t) => t.trim()).filter(Boolean);
    }
    if (!Array.isArray(delivArray)) {
      errors.push('Deliverables must be an array of strings.');
    } else {
      sanitized.deliverables = delivArray
        .filter((t) => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim());
    }
  } else if (!isUpdate) {
    sanitized.deliverables = [];
  }

  // Featured validation (optional boolean)
  if (data.featured !== undefined) {
    sanitized.featured = Boolean(
      data.featured === true || data.featured === 'true' || data.featured === 1
    );
  } else if (!isUpdate) {
    sanitized.featured = false;
  }

  // Display order validation (optional non-negative integer)
  if (data.displayOrder !== undefined) {
    const num = Number(data.displayOrder);
    if (!Number.isInteger(num) || num < 0) {
      errors.push('Display order must be a non-negative integer.');
    } else {
      sanitized.displayOrder = num;
    }
  } else if (!isUpdate) {
    sanitized.displayOrder = 0;
  }

  // Status validation ("draft" | "published")
  if (data.status !== undefined) {
    const normalizedStatus = String(data.status).toLowerCase().trim();
    if (normalizedStatus !== 'draft' && normalizedStatus !== 'published') {
      errors.push('Status must be either "draft" or "published".');
    } else {
      sanitized.status = normalizedStatus;
    }
  } else if (!isUpdate) {
    sanitized.status = 'draft';
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitizedData: sanitized,
  };
}
