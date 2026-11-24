import { ObjectId } from 'mongodb';

/**
 * Checks if a string is a valid 24-character hexadecimal MongoDB ObjectId.
 */
export function isValidObjectId(id) {
  if (typeof id !== 'string') return false;
  return /^[0-9a-fA-F]{24}$/.test(id) && ObjectId.isValid(id);
}

/**
 * Validates and sanitizes FAQ data for creation or update.
 *
 * @param {object} data - Input payload from request body.
 * @param {boolean} [isUpdate=false] - Whether this is a partial update (PUT).
 * @returns {{ isValid: boolean, errors: string[], sanitizedData: object }}
 */
export function validateFaqInput(data, isUpdate = false) {
  const errors = [];
  const sanitized = {};

  if (!data || typeof data !== 'object') {
    return {
      isValid: false,
      errors: ['Invalid request payload. Expected a JSON object.'],
      sanitizedData: {},
    };
  }

  // Question validation
  if (!isUpdate || data.question !== undefined) {
    if (typeof data.question !== 'string' || !data.question.trim()) {
      errors.push('Question is required and must be a non-empty string.');
    } else if (data.question.trim().length < 5) {
      errors.push('Question must be at least 5 characters long.');
    } else if (data.question.trim().length > 300) {
      errors.push('Question must not exceed 300 characters.');
    } else {
      sanitized.question = data.question.trim();
    }
  }

  // Answer validation
  if (!isUpdate || data.answer !== undefined) {
    if (typeof data.answer !== 'string' || !data.answer.trim()) {
      errors.push('Answer is required and must be a non-empty string.');
    } else if (data.answer.trim().length < 5) {
      errors.push('Answer must be at least 5 characters long.');
    } else if (data.answer.trim().length > 5000) {
      errors.push('Answer must not exceed 5000 characters.');
    } else {
      sanitized.answer = data.answer.trim();
    }
  }

  // Category validation (optional, default "General")
  if (data.category !== undefined) {
    if (data.category === '' || data.category === null) {
      sanitized.category = 'General';
    } else if (typeof data.category !== 'string') {
      errors.push('Category must be a string.');
    } else if (data.category.trim().length > 50) {
      errors.push('Category must not exceed 50 characters.');
    } else {
      sanitized.category = data.category.trim();
    }
  } else if (!isUpdate) {
    sanitized.category = 'General';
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
