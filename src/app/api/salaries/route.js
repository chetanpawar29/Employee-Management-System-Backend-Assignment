import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { salarySchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('userId')
    const month = searchParams.get('month')
    const year = searchParams.get('year')
    const status = searchParams.get('status')

    // Build query based on user role
    let salaryRecords
    if (user.role === 'OWNER') {
      // Owner can see all salary records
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
        orderBy: { createdAt: 'desc' }
      }

      if (userId) query.where = { ...query.where, userId }
      if (month && year) {
        query.where = { ...query.where, month: parseInt(month), year: parseInt(year) }
      }
      if (status) query.where = { ...query.where, status }

      salaryRecords = await prisma.salaryRecord.findMany(query)
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can see salary records for their team members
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
        orderBy: { createdAt: 'desc' }
      }

      if (userId && teamMemberIds.includes(userId)) query.where = { userId }
      if (month && year) {
        query.where = { ...query.where, month: parseInt(month), year: parseInt(year) }
      }
      if (status) query.where = { ...query.where, status }

      salaryRecords = await prisma.salaryRecord.findMany(query)
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only see their own salary records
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
        orderBy: { createdAt: 'desc' }
      }

      if (month && year) {
        query.where = { ...query.where, month: parseInt(month), year: parseInt(year) }
      }
      if (status) query.where = { ...query.where, status }

      salaryRecords = await prisma.salaryRecord.findMany(query)
    }

    return successResponse(salaryRecords, 'Salary records retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Get salaries error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function POST(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Only OWNER and TEAM_LEAD can generate salary records
    if (!['OWNER', 'TEAM_LEAD'].includes(user.role)) {
      return errorResponse('Insufficient permissions', 403)
    }

    const body = await request.json()
    
    // Validate input
    const validationResult = salarySchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { userId, month, year, basicSalary, allowances = 0, deductions = 0, bonus = 0 } = validationResult.data

    // Verify user exists
    const employee = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, teamLeadId: true }
    })

    if (!employee) {
      return errorResponse('Employee not found', 404)
    }

    // Check permissions - only owner can generate for anyone, team lead can only for their team
    if (user.role === 'TEAM_LEAD') {
      if (employee.teamLeadId !== user.id) {
        return errorResponse('Insufficient permissions to generate salary for this employee', 403)
      }
    }

    // Check if salary record already exists for this user and month/year
    const existingRecord = await prisma.salaryRecord.findUnique({
      where: {
        userId_month_year: {
          userId,
          month,
          year
        }
      }
    })

    if (existingRecord) {
      return errorResponse('Salary record already exists for this user and month', 409)
    }

    // Calculate attendance data for the month
    const attendanceRecords = await prisma.attendance.findMany({
      where: {
        userId,
        date: {
          gte: new Date(year, month - 1, 1), // First day of the month
          lt: new Date(year, month, 1)       // First day of next month
        }
      }
    })

    // Calculate attendance metrics
    let totalWorkingDays = 0
    let presentDays = 0
    let leaveDays = 0
    let hoursWorked = 0

    for (const attendance of attendanceRecords) {
      totalWorkingDays++
      if (attendance.status === 'PRESENT') {
        presentDays++
      } else if (attendance.status === 'LEAVE') {
        leaveDays++
      }
      if (attendance.hoursWorked) {
        hoursWorked += attendance.hoursWorked
      }
    }

    // Calculate net salary
    const netSalary = basicSalary + allowances + bonus - deductions

    // Create salary record
    const salaryRecord = await prisma.salaryRecord.create({
      data: {
        userId,
        month,
        year,
        basicSalary,
        allowances,
        deductions,
        bonus,
        totalWorkingDays,
        presentDays,
        leaveDays,
        netSalary,
        status: 'GENERATED'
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

    return successResponse(salaryRecord, 'Salary record generated successfully', 201)

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Generate salary error:', error)
    return errorResponse('Internal server error', 500)
  }
}