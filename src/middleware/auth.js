import { verifyToken } from '@/lib/jwt'
import { prisma } from '@/lib/prisma'

export const authenticate = async (req) => {
  const authHeader = req.headers.get('authorization')
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Authorization header missing or invalid')
  }

  const token = authHeader.split(' ')[1]
  
  try {
    const decoded = verifyToken(token)
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        teamLeadId: true
      }
    })

    if (!user || !user.isActive) {
      throw new Error('User not found or inactive')
    }

    return user
  } catch (error) {
    throw new Error('Invalid token')
  }
}

export const authorizeRoles = (...roles) => {
  return (req) => {
    const user = req.user
    if (!user) {
      throw new Error('Authentication required')
    }
    
    if (!roles.includes(user.role)) {
      throw new Error('Insufficient permissions')
    }
    
    return user
  }
}