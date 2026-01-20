import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { leaveRequestSchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function GET(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get('userId')
    const status = searchParams.get('status')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')

    // Build query based on user role
    let leaveRequests
    if (user.role === 'OWNER') {
      // Owner can see all leave requests
      const query = {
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
        },
        orderBy: { createdAt: 'desc' }
      }

      if (userId) query.where = { ...query.where, userId }
      if (status) query.where = { ...query.where, status }
      
      if (startDate || endDate) {
        query.where = {
          ...query.where,
          AND: [
            startDate ? { startDate: { gte: new Date(startDate) } } : {},
            endDate ? { endDate: { lte: new Date(endDate) } } : {}
          ].filter(Boolean)
        }
      }

      leaveRequests = await prisma.leaveRequest.findMany(query)
    } else if (user.role === 'TEAM_LEAD') {
      // Team lead can see leave requests for their team members and those assigned to them
      const teamMemberIds = await prisma.user.findMany({
        where: { teamLeadId: user.id },
        select: { id: true }
      }).then(members => members.map(member => member.id))

      const query = {
        where: {
          OR: [
            { userId: { in: teamMemberIds } }, // Their team members' requests
            { approverId: user.id } // Requests assigned to them
          ]
        },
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
        },
        orderBy: { createdAt: 'desc' }
      }

      if (userId && teamMemberIds.includes(userId)) query.where = { userId }
      if (status) query.where = { ...query.where, status }
      
      if (startDate || endDate) {
        query.where = {
          ...query.where,
          AND: [
            startDate ? { startDate: { gte: new Date(startDate) } } : {},
            endDate ? { endDate: { lte: new Date(endDate) } } : {}
          ].filter(Boolean)
        }
      }

      leaveRequests = await prisma.leaveRequest.findMany(query)
    } else if (user.role === 'EMPLOYEE') {
      // Regular employee can only see their own leave requests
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
          },
          approver: {
            select: {
              id: true,
              firstName: true,
              lastName: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      }

      if (status) query.where = { ...query.where, status }
      
      if (startDate || endDate) {
        query.where = {
          ...query.where,
          AND: [
            startDate ? { startDate: { gte: new Date(startDate) } } : {},
            endDate ? { endDate: { lte: new Date(endDate) } } : {}
          ].filter(Boolean)
        }
      }

      leaveRequests = await prisma.leaveRequest.findMany(query)
    }

    return successResponse(leaveRequests, 'Leave requests retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Get leaves error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function POST(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    const body = await request.json()
    
    // Validate input
    const validationResult = leaveRequestSchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { leaveType, startDate, endDate, reason } = validationResult.data

    // Check if dates are valid
    const start = new Date(startDate)
    const end = new Date(endDate)
    
    if (start > end) {
      return errorResponse('Start date must be before end date', 400)
    }

    // Check for overlapping leave requests
    const overlappingLeaves = await prisma.leaveRequest.findFirst({
      where: {
        userId: user.id,
        status: { in: ['PENDING', 'APPROVED'] },
        OR: [
          {
            startDate: { lte: end },
            endDate: { gte: start }
          }
        ]
      }
    })

    if (overlappingLeaves) {
      return errorResponse('You already have a leave request for this period', 400)
    }

    // Determine approver based on role
    let approverId = null
    if (user.teamLeadId) {
      // If user has a team lead, assign to them
      approverId = user.teamLeadId
    } else {
      // Otherwise, find an owner to approve
      const owner = await prisma.user.findFirst({
        where: { role: 'OWNER' },
        select: { id: true }
      })
      approverId = owner?.id || null
    }

    // Create leave request
    const leaveRequest = await prisma.leaveRequest.create({
      data: {
        userId: user.id,
        approverId,
        leaveType,
        startDate: start,
        endDate: end,
        reason,
        status: 'PENDING'
      },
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

    return successResponse(leaveRequest, 'Leave request submitted successfully', 201)

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    if (error.message === 'Insufficient permissions') {
      return errorResponse(error.message, 403)
    }
    
    console.error('Create leave error:', error)
    return errorResponse('Internal server error', 500)
  }
}