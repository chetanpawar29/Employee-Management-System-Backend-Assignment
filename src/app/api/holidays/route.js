import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { holidaySchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type')
    const date = searchParams.get('date')
    const month = searchParams.get('month')
    const year = searchParams.get('year')

    // Build query based on filters
    const query = {
      orderBy: { date: 'asc' }
    }

    if (type) {
      query.where = { ...query.where, type }
    }

    if (date) {
      query.where = {
        ...query.where,
        date: {
          gte: new Date(date).setHours(0, 0, 0, 0),
          lte: new Date(date).setHours(23, 59, 59, 999)
        }
      }
    } else if (month && year) {
      query.where = {
        ...query.where,
        date: {
          gte: new Date(`${year}-${month}-01`),
          lt: new Date(`${year}-${parseInt(month) + 1}-01`)
        }
      }
    } else if (year) {
      query.where = {
        ...query.where,
        date: {
          gte: new Date(`${year}-01-01`),
          lt: new Date(`${parseInt(year) + 1}-01-01`)
        }
      }
    }

    const holidays = await prisma.holiday.findMany(query)

    return successResponse(holidays, 'Holidays retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Get holidays error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function POST(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Only OWNER and TEAM_LEAD can create holidays
    if (!['OWNER', 'TEAM_LEAD'].includes(user.role)) {
      return errorResponse('Insufficient permissions', 403)
    }

    const body = await request.json()
    
    // Validate input
    const validationResult = holidaySchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { name, date, type, description } = validationResult.data

    // Check if holiday already exists for this date
    const existingHoliday = await prisma.holiday.findFirst({
      where: {
        date: {
          gte: new Date(date).setHours(0, 0, 0, 0),
          lte: new Date(date).setHours(23, 59, 59, 999)
        }
      }
    })

    if (existingHoliday) {
      return errorResponse('Holiday already exists for this date', 409)
    }

    // Create holiday
    const holiday = await prisma.holiday.create({
      data: {
        name,
        date: new Date(date),
        type: type || 'REGULAR',
        description: description || ''
      }
    })

    return successResponse(holiday, 'Holiday created successfully', 201)

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Create holiday error:', error)
    return errorResponse('Internal server error', 500)
  }
}