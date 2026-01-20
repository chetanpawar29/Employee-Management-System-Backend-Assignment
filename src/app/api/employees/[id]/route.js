import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { updateEmployeeSchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Check permissions based on user role
    let employee
    if (user.role === 'OWNER') {
      // Owner can see any employee
      employee = await prisma.user.findUnique({
        where: { id },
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
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can only see their own profile or their team members
      employee = await prisma.user.findUnique({
        where: { 
          id,
          OR: [
            { id: user.id }, // Allow self access
            { teamLeadId: user.id } // Allow team member access
          ]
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
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only see their own profile
      if (user.id !== id) {
        return errorResponse('Insufficient permissions', 403)
      }
      
      employee = await prisma.user.findUnique({
        where: { id },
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
    }

    if (!employee) {
      return errorResponse('Employee not found', 404)
    }

    return successResponse(employee, 'Employee retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Get employee error:', error)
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
    const validationResult = updateEmployeeSchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    // Check permissions based on user role
    let canUpdate = false
    
    if (user.role === 'OWNER') {
      // Owner can update any employee
      canUpdate = true
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can update their team members
      const employee = await prisma.user.findUnique({
        where: { id },
        select: { teamLeadId: true }
      })
      
      if (employee && employee.teamLeadId === user.id) {
        canUpdate = true
      }
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only update their own profile
      if (user.id === id) {
        canUpdate = true
      }
    }

    if (!canUpdate) {
      return errorResponse('Insufficient permissions', 403)
    }

    // Prepare update data
    const { firstName, lastName, role, teamLeadId, isActive, profile } = validationResult.data
    const updateData = {}

    if (firstName) updateData.firstName = firstName
    if (lastName) updateData.lastName = lastName
    if (role && user.role === 'OWNER') updateData.role = role // Only owner can change roles
    if (teamLeadId !== undefined) updateData.teamLeadId = teamLeadId
    if (isActive !== undefined) updateData.isActive = isActive

    // Update employee
    const updatedEmployee = await prisma.user.update({
      where: { id },
      data: updateData,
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

    // Update profile if provided
    if (profile && Object.keys(profile).length > 0) {
      await prisma.employeeProfile.upsert({
        where: { userId: id },
        update: profile,
        create: {
          ...profile,
          userId: id
        }
      })
    }

    // Fetch updated employee with profile
    const finalEmployee = await prisma.user.findUnique({
      where: { id },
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

    return successResponse(finalEmployee, 'Employee updated successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Update employee error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function DELETE(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Only OWNER can delete employees
    if (user.role !== 'OWNER') {
      return errorResponse('Insufficient permissions', 403)
    }

    // Cannot delete own account
    if (user.id === id) {
      return errorResponse('Cannot delete your own account', 400)
    }

    // Soft delete employee by setting isActive to false
    await prisma.user.update({
      where: { id },
      data: { isActive: false }
    })

    return successResponse(null, 'Employee deactivated successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Delete employee error:', error)
    return errorResponse('Internal server error', 500)
  }
}