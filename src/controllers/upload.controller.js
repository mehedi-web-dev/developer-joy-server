import { Readable } from 'node:stream';
import { validateImageBuffer, MAX_FILE_SIZE } from '../utils/upload.validation.js';

/**
 * Strips the API key from any error message or string to prevent secret leakage.
 *
 * @param {string} message
 * @param {string} [key]
 * @returns {string}
 */
function sanitizeErrorMessage(message, key) {
  if (!message || typeof message !== 'string') return 'An error occurred during upload';
  if (!key) return message;
  return message.replaceAll(key, '[REDACTED]');
}

/**
 * Admin: Upload an image file to ImgBB.
 * POST /api/admin/uploads/images
 *
 * Protected by requireAdmin middleware.
 * Accepts multipart/form-data with an "image" field.
 * Validates magic bytes for JPEG, PNG, and WEBP, max 5 MB.
 */
export async function uploadImage(req, res, next) {
  try {
    const apiKey = process.env.IMGBB_API_KEY;
    if (!apiKey) {
      console.error('[Upload Controller] Missing IMGBB_API_KEY environment variable');
      return res.status(500).json({
        success: false,
        message: 'Image upload service is not configured. Missing IMGBB_API_KEY.',
      });
    }

    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      return res.status(400).json({
        success: false,
        message: 'Invalid content type. Expected multipart/form-data.',
      });
    }

    // Quick content-length check to reject oversized uploads early
    const contentLength = parseInt(req.headers['content-length'] || '0', 10);
    // Allow up to MAX_FILE_SIZE + 1MB buffer for multipart boundaries & headers
    if (contentLength > MAX_FILE_SIZE + 1024 * 1024) {
      return res.status(400).json({
        success: false,
        message: 'File size exceeds the 5 MB limit.',
      });
    }

    // Parse multipart form data using native Node.js web standard streams
    let formData;
    try {
      const webStream = Readable.toWeb(req);
      const response = new Response(webStream, {
        headers: {
          'content-type': contentType,
        },
      });
      formData = await response.formData();
    } catch (parseError) {
      console.error('[Upload Controller] Multipart parsing failed:', parseError.message);
      return res.status(400).json({
        success: false,
        message: 'Failed to parse multipart form data. Please ensure the payload is valid.',
      });
    }

    const file = formData.get('image');
    if (!file || typeof file === 'string' || typeof file.arrayBuffer !== 'function') {
      return res.status(400).json({
        success: false,
        message: 'Image file is required in field "image".',
      });
    }

    if (file.size === 0) {
      return res.status(400).json({
        success: false,
        message: 'Image file cannot be empty.',
      });
    }

    if (file.size > MAX_FILE_SIZE) {
      return res.status(400).json({
        success: false,
        message: `File size exceeds the 5 MB limit (received ${(file.size / (1024 * 1024)).toFixed(2)} MB).`,
      });
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Validate binary magic bytes and size
    const validation = validateImageBuffer(buffer, file.type, file.name);
    if (!validation.isValid) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }

    // Forward image to ImgBB official API
    const uploadUrl = `https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`;
    const outgoingFormData = new FormData();
    outgoingFormData.append('image', buffer.toString('base64'));

    if (validation.sanitizedFileName) {
      const title = validation.sanitizedFileName.replace(/\.[^/.]+$/, '');
      outgoingFormData.append('name', title);
    }

    let imgbbResponse;
    try {
      imgbbResponse = await fetch(uploadUrl, {
        method: 'POST',
        body: outgoingFormData,
        signal: AbortSignal.timeout(30000), // 30-second timeout
      });
    } catch (networkError) {
      console.error('[Upload Controller] ImgBB network request failed:', networkError.message);
      return res.status(502).json({
        success: false,
        message: 'Failed to communicate with image storage provider. Please try again later.',
      });
    }

    let result;
    try {
      result = await imgbbResponse.json();
    } catch (parseError) {
      console.error('[Upload Controller] Failed to parse ImgBB response JSON');
      return res.status(502).json({
        success: false,
        message: 'Invalid response received from image storage provider.',
      });
    }

    if (!imgbbResponse.ok || !result || !result.success || !result.data) {
      const rawError = result?.error?.message || `ImgBB returned HTTP ${imgbbResponse.status}`;
      const safeError = sanitizeErrorMessage(rawError, apiKey);
      console.error('[Upload Controller] ImgBB upload failed:', safeError);
      return res.status(502).json({
        success: false,
        message: 'Image upload failed at storage provider',
        error: safeError,
      });
    }

    const { data } = result;

    return res.status(200).json({
      success: true,
      message: 'Image uploaded successfully',
      data: {
        id: data.id,
        url: data.url,
        displayUrl: data.display_url,
        deleteUrl: data.delete_url,
        width: data.width,
        height: data.height,
        size: data.size,
        mimeType: validation.mimeType,
        extension: validation.extension,
        thumb: data.thumb ? { url: data.thumb.url } : null,
        medium: data.medium ? { url: data.medium.url } : null,
      },
    });
  } catch (error) {
    next(error);
  }
}
