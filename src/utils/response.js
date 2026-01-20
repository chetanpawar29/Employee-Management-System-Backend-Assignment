export const successResponse = (data, message = 'Success', statusCode = 200) => {
  return Response.json({
    success: true,
    message,
    data
  }, { status: statusCode })
}

export const errorResponse = (message, statusCode = 400, errors = null) => {
  const response = {
    success: false,
    message
  }
  
  if (errors) {
    response.errors = errors
  }
  
  return Response.json(response, { status: statusCode })
}

export const notFoundResponse = (message = 'Resource not found') => {
  return errorResponse(message, 404)
}

export const unauthorizedResponse = (message = 'Unauthorized access') => {
  return errorResponse(message, 401)
}

export const forbiddenResponse = (message = 'Forbidden') => {
  return errorResponse(message, 403)
}

export const validationErrorResponse = (errors) => {
  return errorResponse('Validation failed', 400, errors)
}