import { prisma } from '@/lib/prisma'
import { authenticate, authorizeRoles } from '@/middleware/auth'
import { createEmployeeSchema, updateEmployeeSchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Only OWNER and TEAM_LEAD can view employees
    if (!['OWNER', 'TEAM_LEAD'].includes(user.role)) {
      return errorResponse('Insufficient permissions', 403)
    }

    // Build query based on user role
    let employees
    if (user.role === 'OWNER') {
      // Owner can see all employees
      employees = await prisma.user.findMany({
        where: { isActive: true },
        include: {
          profile: true,
          teamLead: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      })
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can only see their team members
      employees = await prisma.user.findMany({
        where: {
          teamLeadId: user.id,
          isActive: true
        },
        include: {
          profile: true,
          teamLead: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      })
    }

    return successResponse(employees, 'Employees retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Get employees error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function POST(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Only OWNER and TEAM_LEAD can create employees
    if (!['OWNER', 'TEAM_LEAD'].includes(user.role)) {
      return errorResponse('Insufficient permissions', 403)
    }

    const body = await request.json()
    
    // Validate input
    const validationResult = createEmployeeSchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { email, password, firstName, lastName, role, teamLeadId, profile } = validationResult.data

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    })

    if (existingUser) {
      return errorResponse('User with this email already exists', 409)
    }

    // Verify team lead exists if provided
    if (teamLeadId) {
      const teamLead = await prisma.user.findUnique({
        where: { id: teamLeadId },
        select: { role: true }
      })

      if (!teamLead || teamLead.role !== 'TEAM_LEAD') {
        return errorResponse('Invalid team lead', 400)
      }
    }

    // Import and hash password
    const { hashPassword } = await import('@/lib/auth')
    const hashedPassword = await hashPassword(password)

    // Create employee
    const newEmployee = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        firstName,
        lastName,
        role,
        ...(teamLeadId && { teamLeadId }),
        profile: profile ? {
          create: {
            ...profile,
            joiningDate: new Date()
          }
        } : undefined
      },
      include: {
        profile: true,
        teamLead: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true
          }
        }
      }
    })

    return successResponse(newEmployee, 'Employee created successfully', 201)

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Create employee error:', error)
    return errorResponse('Internal server error', 500)
  }
}