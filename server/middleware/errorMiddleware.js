// Creates an error with a status code. Example: throw httpError(404, 'Cabin not found');
export function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Runs when no route matched the URL: creates a 404 error and passes it on.
export function notFound(req, res, next) {
  next(httpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

// Every error in the app ends up here, so all errors look the same to the client.
// Express recognises an error handler by its 4 parameters, so keep "next".
export function errorHandler(error, req, res, next) {
  const status = error.status || 500;

  // 500 means a bug or crash on our side. Log the details in the terminal,
  // but do not send them to the browser.
  if (status >= 500) console.error(error);

  res.status(status).json({
    message: status >= 500 ? 'Something went wrong on the server' : error.message,
  });
}
