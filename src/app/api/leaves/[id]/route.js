import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { leaveActionSchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Get leave request
    const leaveRequest = await prisma.leaveRequest.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true
          }
        },
        approver: {
          select: {
            id: true,
            firstName: true,
            lastName: true
          }
        }
      }
    })

    if (!leaveRequest) {
      return errorResponse('Leave request not found', 404)
    }

    // Check permissions based on user role
    if (user.role === 'OWNER') {
      // Owner can see any leave request
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can see leave requests for their team members or assigned to them
      const teamMemberIds = await prisma.user.findMany({
        where: { teamLeadId: user.id },
        select: { id: true }
      }).then(members => members.map(member => member.id))

      if (!(teamMemberIds.includes(leaveRequest.userId) || leaveRequest.approverId === user.id)) {
        return errorResponse('Insufficient permissions', 403)
      }
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only see their own leave requests
      if (leaveRequest.userId !== user.id) {
        return errorResponse('Insufficient permissions', 403)
      }
    }

    return successResponse(leaveRequest, 'Leave request retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Get leave error:', error)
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
    const validationResult = leaveActionSchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { status, rejectionReason } = validationResult.data

    // Get existing leave request
    const existingLeave = await prisma.leaveRequest.findUnique({
      where: { id }
    })

    if (!existingLeave) {
      return errorResponse('Leave request not found', 404)
    }

    // Check if user has permission to approve/reject this leave
    let canApprove = false
    if (user.role === 'OWNER') {
      canApprove = true
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can only approve/reject if they are the designated approver
      if (existingLeave.approverId === user.id) {
        canApprove = true
      }
    }

    if (!canApprove) {
      return errorResponse('Insufficient permissions to approve/reject this leave', 403)
    }

    // Update leave request
    const updateData = {
      status,
      approverId: user.id
    }

    if (status === 'APPROVED') {
      updateData.approvedAt = new Date()
    } else if (status === 'REJECTED') {
      updateData.rejectedAt = new Date()
      if (rejectionReason) {
        updateData.rejectionReason = rejectionReason
      }
    }

    const updatedLeave = await prisma.leaveRequest.update({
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
        },
        approver: {
          select: {
            id: true,
            firstName: true,
            lastName: true
          }
        }
      }
    })

    return successResponse(updatedLeave, `Leave request ${status.toLowerCase()} successfully`)

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Update leave error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function DELETE(request, { params }) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { id } = params

    // Get existing leave request
    const existingLeave = await prisma.leaveRequest.findUnique({
      where: { id }
    })

    if (!existingLeave) {
      return errorResponse('Leave request not found', 404)
    }

    // Only the user who created the leave request can cancel it (if it's pending)
    if (existingLeave.userId !== user.id) {
      return errorResponse('Insufficient permissions', 403)
    }

    if (existingLeave.status !== 'PENDING') {
      return errorResponse('Cannot cancel a leave request that is not pending', 400)
    }

    // Delete the leave request
    await prisma.leaveRequest.delete({
      where: { id }
    })

    return successResponse(null, 'Leave request cancelled successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Cancel leave error:', error)
    return errorResponse('Internal server error', 500)
  }
}