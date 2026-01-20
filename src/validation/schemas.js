import { z } from 'zod'

// Auth validations
export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6)
})

export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  role: z.enum(['OWNER', 'TEAM_LEAD', 'EMPLOYEE']).optional()
})

// Employee validations
export const createEmployeeSchema = z.object({
  email: z.string().email(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  role: z.enum(['TEAM_LEAD', 'EMPLOYEE']),
  teamLeadId: z.string().optional(),
  profile: z.object({
    dateOfBirth: z.string().optional(),
    phoneNumber: z.string().optional(),
    address: z.string().optional(),
    emergencyContact: z.string().optional(),
    bloodGroup: z.string().optional(),
    department: z.string().optional(),
    designation: z.string().optional()
  }).optional()
})

export const updateEmployeeSchema = z.object({
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  role: z.enum(['OWNER', 'TEAM_LEAD', 'EMPLOYEE']).optional(),
  teamLeadId: z.string().optional(),
  isActive: z.boolean().optional(),
  profile: z.object({
    dateOfBirth: z.string().optional(),
    phoneNumber: z.string().optional(),
    address: z.string().optional(),
    emergencyContact: z.string().optional(),
    bloodGroup: z.string().optional(),
    department: z.string().optional(),
    designation: z.string().optional()
  }).optional()
})

// Attendance validations
export const attendanceSchema = z.object({
  date: z.string().datetime(),
  inTime: z.string().datetime().optional(),
  outTime: z.string().datetime().optional()
})

// Leave validations
export const leaveRequestSchema = z.object({
  leaveType: z.string().min(1),
  startDate: z.string().datetime(),
  endDate: z.string().datetime(),
  reason: z.string().min(10)
})

export const leaveActionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  rejectionReason: z.string().optional()
}).refine(data => {
  if (data.status === 'REJECTED' && !data.rejectionReason) {
    return false
  }
  return true
}, {
  message: "Rejection reason is required when rejecting leave"
})

// Holiday validations
export const holidaySchema = z.object({
  name: z.string().min(1),
  date: z.string().datetime(),
  type: z.enum(['REGULAR', 'RESTRICTED']).optional(),
  description: z.string().optional()
})

// Salary validations
export const salarySchema = z.object({
  userId: z.string(),
  month: z.number().min(1).max(12),
  year: z.number().min(2020),
  basicSalary: z.number().positive(),
  allowances: z.number().nonnegative().optional(),
  deductions: z.number().nonnegative().optional(),
  bonus: z.number().nonnegative().optional()
})