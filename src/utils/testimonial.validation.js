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
 * Validates and sanitizes testimonial data for creation or update.
 *
 * @param {object} data - Input payload from request body.
 * @param {boolean} [isUpdate=false] - Whether this is a partial update (PUT).
 * @returns {{ isValid: boolean, errors: string[], sanitizedData: object }}
 */
export function validateTestimonialInput(data, isUpdate = false) {
  const errors = [];
  const sanitized = {};

  if (!data || typeof data !== 'object') {
    return {
      isValid: false,
      errors: ['Invalid request payload. Expected a JSON object.'],
      sanitizedData: {},
    };
  }

  // Client Name validation
  if (!isUpdate || data.clientName !== undefined) {
    if (typeof data.clientName !== 'string' || !data.clientName.trim()) {
      errors.push('Client name is required and must be a non-empty string.');
    } else if (data.clientName.trim().length < 2) {
      errors.push('Client name must be at least 2 characters long.');
    } else if (data.clientName.trim().length > 100) {
      errors.push('Client name must not exceed 100 characters.');
    } else {
      sanitized.clientName = data.clientName.trim();
    }
  }

  // Designation validation (optional, e.g. "Founder & CEO")
  if (data.designation !== undefined) {
    if (data.designation === '' || data.designation === null) {
      sanitized.designation = '';
    } else if (typeof data.designation !== 'string') {
      errors.push('Designation must be a string.');
    } else if (data.designation.trim().length > 100) {
      errors.push('Designation must not exceed 100 characters.');
    } else {
      sanitized.designation = data.designation.trim();
    }
  } else if (!isUpdate) {
    sanitized.designation = '';
  }

  // Company validation (optional)
  if (data.company !== undefined) {
    if (data.company === '' || data.company === null) {
      sanitized.company = '';
    } else if (typeof data.company !== 'string') {
      errors.push('Company must be a string.');
    } else if (data.company.trim().length > 100) {
      errors.push('Company must not exceed 100 characters.');
    } else {
      sanitized.company = data.company.trim();
    }
  } else if (!isUpdate) {
    sanitized.company = '';
  }

  // Photo validation (optional URL)
  if (data.photo !== undefined) {
    if (data.photo === '' || data.photo === null) {
      sanitized.photo = '';
    } else if (typeof data.photo !== 'string' || !isValidUrl(data.photo)) {
      errors.push('Photo must be a valid HTTP or HTTPS URL.');
    } else {
      sanitized.photo = data.photo.trim();
    }
  } else if (!isUpdate) {
    sanitized.photo = '';
  }

  // Client URL validation (optional URL)
  if (data.clientUrl !== undefined) {
    if (data.clientUrl === '' || data.clientUrl === null) {
      sanitized.clientUrl = '';
    } else if (typeof data.clientUrl !== 'string' || !isValidUrl(data.clientUrl)) {
      errors.push('Client URL must be a valid HTTP or HTTPS URL.');
    } else {
      sanitized.clientUrl = data.clientUrl.trim();
    }
  } else if (!isUpdate) {
    sanitized.clientUrl = '';
  }

  // Content validation (required testimonial text)
  if (!isUpdate || data.content !== undefined) {
    if (typeof data.content !== 'string' || !data.content.trim()) {
      errors.push('Content is required and must be a non-empty string.');
    } else if (data.content.trim().length < 10) {
      errors.push('Content must be at least 10 characters long.');
    } else if (data.content.trim().length > 2000) {
      errors.push('Content must not exceed 2000 characters.');
    } else {
      sanitized.content = data.content.trim();
    }
  }

  // Rating validation (integer between 1 and 5)
  if (data.rating !== undefined) {
    const num = Number(data.rating);
    if (!Number.isInteger(num) || num < 1 || num > 5) {
      errors.push('Rating must be an integer between 1 and 5.');
    } else {
      sanitized.rating = num;
    }
  } else if (!isUpdate) {
    sanitized.rating = 5;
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
