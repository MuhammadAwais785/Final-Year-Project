/**
 * Creates an Error object annotated with an HTTP status code for errorHandler.
 */
function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Convenience helper for HTTP 400 validation errors.
 */
function badRequest(message) {
  return httpError(400, message);
}

module.exports = { httpError, badRequest };
