import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { comparePassword } from '@/lib/auth'
import { generateToken } from '@/lib/jwt'
import { loginSchema } from '@/validation/schemas'
import { errorResponse, successResponse, validationErrorResponse } from '@/utils/response'

export async function POST(request) {
  try {
    const body = await request.json()
    
    // Validate input
    const validationResult = loginSchema.safeParse(body)
    if (!validationResult.success) {
      return validationErrorResponse(validationResult.error.flatten().fieldErrors)
    }

    const { email, password } = validationResult.data

    // Find user with profile
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        profile: true
      }
    })

    if (!user || !user.isActive) {
      return errorResponse('Invalid credentials', 401)
    }

    // Compare password
    const isPasswordValid = await comparePassword(password, user.password)
    if (!isPasswordValid) {
      return errorResponse('Invalid credentials', 401)
    }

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
    }, 'Login successful')

  } catch (error) {
    console.error('Login error:', error)
    return errorResponse('Internal server error', 500)
  }
}