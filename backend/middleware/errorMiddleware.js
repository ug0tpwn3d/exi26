export const globalErrorHandler = (err, req, res, next) => {
  console.error(`[ERROR] ${new Date().toISOString()}: ${err.message}`, err.stack);
  
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  
  return res.status(statusCode).json({
    error: err.name || 'ServerError',
    message: err.message || 'Internal Server Error',
    stack: process.env.NODE_ENV === 'production' ? null : err.stack
  });
};

export const notFoundHandler = (req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  res.status(404);
  next(error);
};
