import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { holidaySchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Get holiday
    const holiday = await prisma.holiday.findUnique({
      where: { id }
    })

    if (!holiday) {
      return errorResponse('Holiday not found', 404)
    }

    return successResponse(holiday, 'Holiday retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    
    console.error('Get holiday error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function PUT(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Only OWNER and TEAM_LEAD can update holidays
    if (!['OWNER', 'TEAM_LEAD'].includes(user.role)) {
      return errorResponse('Insufficient permissions', 403)
    }

    const { id } = params
    const body = await request.json()
    
    // Validate input
    const validationResult = holidaySchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { name, date, type, description } = validationResult.data

    // Check if holiday exists
    const existingHoliday = await prisma.holiday.findUnique({
      where: { id }
    })

    if (!existingHoliday) {
      return errorResponse('Holiday not found', 404)
    }

    // Check if another holiday exists for this date (excluding current holiday)
    const conflictingHoliday = await prisma.holiday.findFirst({
      where: {
        id: { not: id },
        date: {
          gte: new Date(date).setHours(0, 0, 0, 0),
          lte: new Date(date).setHours(23, 59, 59, 999)
        }
      }
    })

    if (conflictingHoliday) {
      return errorResponse('Another holiday already exists for this date', 409)
    }

    // Update holiday
    const updatedHoliday = await prisma.holiday.update({
      where: { id },
      data: {
        name,
        date: new Date(date),
        type: type || 'REGULAR',
        description: description || ''
      }
    })

    return successResponse(updatedHoliday, 'Holiday updated successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Update holiday error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function DELETE(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Only OWNER and TEAM_LEAD can delete holidays
    if (!['OWNER', 'TEAM_LEAD'].includes(user.role)) {
      return errorResponse('Insufficient permissions', 403)
    }

    // Check if holiday exists
    const existingHoliday = await prisma.holiday.findUnique({
      where: { id }
    })

    if (!existingHoliday) {
      return errorResponse('Holiday not found', 404)
    }

    // Delete holiday
    await prisma.holiday.delete({
      where: { id }
    })

    return successResponse(null, 'Holiday deleted successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Delete holiday error:', error)
    return errorResponse('Internal server error', 500)
  }
}