import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { errorResponse, successResponse } from '@/utils/response'

export async function POST(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Only OWNER can generate salary for all employees
    if (user.role !== 'OWNER') {
      return errorResponse('Insufficient permissions', 403)
    }

    const body = await request.json()
    const { month, year, basicSalary, allowances = 0, deductions = 0, bonus = 0 } = body

    // Validate inputs
    if (!month || !year || typeof month !== 'number' || typeof year !== 'number' || month < 1 || month > 12 || year < 2020) {
      return errorResponse('Month and year are required and must be valid numbers', 400)
    }

    // Get all active employees
    const employees = await prisma.user.findMany({
      where: {
        isActive: true,
        role: { in: ['EMPLOYEE', 'TEAM_LEAD'] } // Exclude OWNER from salary calculation if needed, or include based on business logic
      }
    })

    const results = []
    const errors = []

    for (const employee of employees) {
      try {
        // Check if salary record already exists for this user and month/year
        const existingRecord = await prisma.salaryRecord.findUnique({
          where: {
            userId_month_year: {
              userId: employee.id,
              month,
              year
            }
          }
        })

        if (existingRecord) {
          errors.push({
            userId: employee.id,
            message: 'Salary record already exists for this user and month'
          })
          continue
        }

        // Calculate attendance data for the month
        const attendanceRecords = await prisma.attendance.findMany({
          where: {
            userId: employee.id,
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
        let absentDays = 0
        let hoursWorked = 0

        for (const attendance of attendanceRecords) {
          totalWorkingDays++
          
          if (attendance.status === 'PRESENT') {
            presentDays++
          } else if (attendance.status === 'LEAVE') {
            leaveDays++
          } else if (attendance.status === 'ABSENT') {
            absentDays++
          }
          
          if (attendance.hoursWorked) {
            hoursWorked += attendance.hoursWorked
          }
        }

        // Calculate net salary based on attendance
        // For example: reduce salary for absent days
        let adjustedBasicSalary = basicSalary
        
        // Deduct for absent days (this is a simplified approach)
        if (totalWorkingDays > 0) {
          const dailySalary = basicSalary / totalWorkingDays
          adjustedBasicSalary -= absentDays * dailySalary
        }

        // Calculate net salary
        const netSalary = Math.max(0, adjustedBasicSalary + allowances + bonus - deductions)

        // Create salary record
        const salaryRecord = await prisma.salaryRecord.create({
          data: {
            userId: employee.id,
            month,
            year,
            basicSalary: adjustedBasicSalary,
            allowances,
            deductions,
            bonus,
            totalWorkingDays,
            presentDays,
            leaveDays,
            netSalary,
            status: 'GENERATED'
          }
        })

        results.push({
          userId: employee.id,
          status: 'success',
          salaryRecordId: salaryRecord.id
        })
      } catch (err) {
        errors.push({
          userId: employee.id,
          message: err.message
        })
      }
    }

    return successResponse({
      results,
      errors,
      summary: {
        totalProcessed: results.length,
        totalErrors: errors.length,
        month,
        year
      }
    }, 'Salary records generated successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Generate bulk salary error:', error)
    return errorResponse('Internal server error', 500)
  }
}