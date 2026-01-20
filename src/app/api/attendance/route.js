import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { attendanceSchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('userId')
    const date = searchParams.get('date')
    const month = searchParams.get('month')
    const year = searchParams.get('year')

    // Build query based on user role
    let attendanceRecords
    if (user.role === 'OWNER') {
      // Owner can see all attendance records
      const query = {
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        },
        orderBy: { date: 'desc' }
      }

      if (userId) {
        query.where = { userId }
      }

      attendanceRecords = await prisma.attendance.findMany(query)
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can see attendance for their team members
      const teamMemberIds = await prisma.user.findMany({
        where: { teamLeadId: user.id },
        select: { id: true }
      }).then(members => members.map(member => member.id))

      const query = {
        where: {
          userId: {
            in: teamMemberIds
          }
        },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        },
        orderBy: { date: 'desc' }
      }

      if (userId && teamMemberIds.includes(userId)) {
        query.where = { userId }
      }

      attendanceRecords = await prisma.attendance.findMany(query)
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only see their own attendance
      const query = {
        where: { userId: user.id },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        },
        orderBy: { date: 'desc' }
      }

      attendanceRecords = await prisma.attendance.findMany(query)
    }

    return successResponse(attendanceRecords, 'Attendance records retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Get attendance error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function POST(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const body = await request.json()
    
    // Validate input
    const validationResult = attendanceSchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { date, inTime, outTime } = validationResult.data

    // Check if record already exists for this date
    const existingRecord = await prisma.attendance.findUnique({
      where: {
        userId_date: {
          userId: user.id,
          date: new Date(date)
        }
      }
    })

    if (existingRecord) {
      return errorResponse('Attendance record already exists for this date', 409)
    }

    // Check if it's a holiday
    const holiday = await prisma.holiday.findFirst({
      where: {
        date: {
          gte: new Date(date).setHours(0, 0, 0, 0),
          lte: new Date(date).setHours(23, 59, 59, 999)
        }
      }
    })

    // Calculate hours worked if both inTime and outTime are provided
    let hoursWorked = 0
    let status = 'PRESENT'
    
    if (holiday) {
      status = 'HOLIDAY'
    } else if (inTime && outTime) {
      const inTimeDate = new Date(inTime)
      const outTimeDate = new Date(outTime)
      const diffMs = outTimeDate - inTimeDate
      hoursWorked = diffMs / (1000 * 60 * 60) // Convert milliseconds to hours
    } else if (!inTime && !outTime) {
      status = 'ABSENT'
    } else {
      status = 'HALF_DAY'
    }

    // Create attendance record
    const attendance = await prisma.attendance.create({
      data: {
        userId: user.id,
        date: new Date(date),
        inTime: inTime ? new Date(inTime) : null,
        outTime: outTime ? new Date(outTime) : null,
        status,
        hoursWorked
      },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true
          }
        }
      }
    })

    return successResponse(attendance, 'Attendance recorded successfully', 201)

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Create attendance error:', error)
    return errorResponse('Internal server error', 500)
  }
}