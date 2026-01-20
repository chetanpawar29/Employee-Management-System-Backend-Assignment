import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { attendanceSchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Get attendance record
    const attendance = await prisma.attendance.findUnique({
      where: { id },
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

    if (!attendance) {
      return errorResponse('Attendance record not found', 404)
    }

    // Check permissions based on user role
    if (user.role === 'OWNER') {
      // Owner can see any attendance record
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can see attendance for their team members
      const teamMemberIds = await prisma.user.findMany({
        where: { teamLeadId: user.id },
        select: { id: true }
      }).then(members => members.map(member => member.id))

      if (!teamMemberIds.includes(attendance.userId)) {
        return errorResponse('Insufficient permissions', 403)
      }
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only see their own attendance
      if (attendance.userId !== user.id) {
        return errorResponse('Insufficient permissions', 403)
      }
    }

    return successResponse(attendance, 'Attendance record retrieved successfully')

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

export async function PUT(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params
    const body = await request.json()
    
    // Validate input
    const validationResult = attendanceSchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { date, inTime, outTime } = validationResult.data

    // Get existing attendance record
    const existingAttendance = await prisma.attendance.findUnique({
      where: { id }
    })

    if (!existingAttendance) {
      return errorResponse('Attendance record not found', 404)
    }

    // Check permissions based on user role
    let canUpdate = false
    if (user.role === 'OWNER') {
      canUpdate = true
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can update attendance for their team members
      const teamMemberIds = await prisma.user.findMany({
        where: { teamLeadId: user.id },
        select: { id: true }
      }).then(members => members.map(member => member.id))

      if (teamMemberIds.includes(existingAttendance.userId)) {
        canUpdate = true
      }
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only update their own attendance
      if (existingAttendance.userId === user.id) {
        canUpdate = true
      }
    }

    if (!canUpdate) {
      return errorResponse('Insufficient permissions', 403)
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

    // Update attendance record
    const updatedAttendance = await prisma.attendance.update({
      where: { id },
      data: {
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

    return successResponse(updatedAttendance, 'Attendance record updated successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Update attendance error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function DELETE(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Only OWNER can delete attendance records
    if (user.role !== 'OWNER') {
      return errorResponse('Insufficient permissions', 403)
    }

    // Get existing attendance record
    const existingAttendance = await prisma.attendance.findUnique({
      where: { id }
    })

    if (!existingAttendance) {
      return errorResponse('Attendance record not found', 404)
    }

    // Delete attendance record
    await prisma.attendance.delete({
      where: { id }
    })

    return successResponse(null, 'Attendance record deleted successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Delete attendance error:', error)
    return errorResponse('Internal server error', 500)
  }
}