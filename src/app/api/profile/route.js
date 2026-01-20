import { prisma } from '@/lib/prisma'
import { authenticate } from '@/middleware/auth'
import { errorResponse, successResponse } from '@/utils/response'

export async function GET(request) {
  try {
    // Authenticate user
    const user = await authenticate(request)
    
    // Get user with profile
    const userProfile = await prisma.user.findUnique({
      where: { id: user.id },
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

    if (!userProfile) {
      return errorResponse('User not found', 404)
    }

    return successResponse(userProfile, 'Profile retrieved successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    
    console.error('Get profile error:', error)
    return errorResponse('Internal server error', 500)
  }
}

export async function PUT(request) {
  try {
    // Authenticate user
    const authenticatedUser = await authenticate(request)
    
    const body = await request.json()
    const { firstName, lastName, profile } = body

    // Update user
    const updateUser = {}
    if (firstName) updateUser.firstName = firstName
    if (lastName) updateUser.lastName = lastName

    const updatedUser = await prisma.user.update({
      where: { id: authenticatedUser.id },
      data: updateUser,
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
        where: { userId: authenticatedUser.id },
        update: profile,
        create: {
          ...profile,
          userId: authenticatedUser.id
        }
      })
    }

    // Fetch updated user with profile
    const finalUser = await prisma.user.findUnique({
      where: { id: authenticatedUser.id },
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

    return successResponse(finalUser, 'Profile updated successfully')

  } catch (error) {
    if (error.message === 'Invalid token' || error.message === 'Authentication required') {
      return errorResponse(error.message, 401)
    }
    
    console.error('Update profile error:', error)
    return errorResponse('Internal server error', 500)
  }
}