function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const requestedStatus = error.statusCode || error.status;
  const status = Number.isInteger(requestedStatus) &&
    requestedStatus >= 400 &&
    requestedStatus <= 599
    ? requestedStatus
    : 500;
  if (status >= 500) console.error(error);
  const message = status >= 500
    ? 'An unexpected server error occurred.'
    : error.type === 'entity.parse.failed'
      ? 'Request body must contain valid JSON.'
      : error.message || 'The request could not be processed.';
  res.status(status).json({
    success: false,
    message
  });
}

module.exports = { notFound, errorHandler };
