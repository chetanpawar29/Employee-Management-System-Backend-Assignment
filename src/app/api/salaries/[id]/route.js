import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { errorResponse, successResponse } from '@/utils/response'

export async function GET(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Get salary record
    const salaryRecord = await prisma.salaryRecord.findUnique({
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

    if (!salaryRecord) {
      return errorResponse('Salary record not found', 404)
    }

    // Check permissions based on user role
    if (user.role === 'OWNER') {
      // Owner can see any salary record
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can see salary records for their team members
      const teamMemberIds = await prisma.user.findMany({
        where: { teamLeadId: user.id },
        select: { id: true }
      }).then(members => members.map(member => member.id))

      if (!teamMemberIds.includes(salaryRecord.userId)) {
        return errorResponse('Insufficient permissions', 403)
      }
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only see their own salary record
      if (salaryRecord.userId !== user.id) {
        return errorResponse('Insufficient permissions', 403)
      }
    }

    return successResponse(salaryRecord, 'Salary record retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Get salary error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function PUT(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Only OWNER can update salary records
    if (user.role !== 'OWNER') {
      return errorResponse('Insufficient permissions', 403)
    }

    const { id } = params
    const body = await request.json()

    const { status } = body

    // Check if salary record exists
    const existingRecord = await prisma.salaryRecord.findUnique({
      where: { id }
    })

    if (!existingRecord) {
      return errorResponse('Salary record not found', 404)
    }

    // Update salary record
    const updateData = {}
    if (status) {
      updateData.status = status
      if (status === 'PAID') {
        updateData.paidAt = new Date()
      }
    }

    const updatedSalaryRecord = await prisma.salaryRecord.update({
      where: { id },
      data: updateData,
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

    return successResponse(updatedSalaryRecord, 'Salary record updated successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Update salary error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function DELETE(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Only OWNER can delete salary records
    if (user.role !== 'OWNER') {
      return errorResponse('Insufficient permissions', 403)
    }

    const { id } = params

    // Check if salary record exists
    const existingRecord = await prisma.salaryRecord.findUnique({
      where: { id }
    })

    if (!existingRecord) {
      return errorResponse('Salary record not found', 404)
    }

    // Delete salary record
    await prisma.salaryRecord.delete({
      where: { id }
    })

    return successResponse(null, 'Salary record deleted successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Delete salary error:', error)
    return errorResponse('Internal server error', 500)
  }
}