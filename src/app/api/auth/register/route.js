import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/auth'
import { generateToken } from '@/lib/jwt'
import { registerSchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function POST(request) {
  try {
    const body = await request.json()
    
    // Validate input
    const validationResult = registerSchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { email, password, firstName, lastName, role } = validationResult.data

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email }
    })

    if (existingUser) {
      return errorResponse('User with this email already exists', 409)
    }

    // Hash password
    const hashedPassword = await hashPassword(password)

    // Create user
    const user = await prisma.user.create({
      data: {
        email,
        password: hashedPassword,
        firstName,
        lastName,
        role: role || 'EMPLOYEE' // Default to EMPLOYEE if not specified
      },
      include: {
        profile: true
      }
    })

    // Generate JWT token
    const token = generateToken({ 
      userId: user.id, 
      email: user.email,
      role: user.role
    })

    // Return user data with token
    const userData = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      teamLeadId: user.teamLeadId,
      profile: user.profile
    }

    return successResponse({ 
      user: userData, 
      token 
    }, 'Registration successful')

  } catch (error) {
    console.error('Registration error:', error)
    return errorResponse('Internal server error', 500)
  }
}