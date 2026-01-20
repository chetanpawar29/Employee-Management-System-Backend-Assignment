# Employee Management Platform Backend

A comprehensive employee management platform backend built with Next.js, featuring authentication, employee management, attendance tracking, leave management, holiday calendar, and salary processing.

## Tech Stack

- **Framework**: Next.js (App Router)
- **Language**: JavaScript (ES6+)
- **Authentication**: JWT
- **Database**: PostgreSQL
- **ORM**: Prisma
- **API Style**: REST APIs
- **Validation**: Zod
- **Password Hashing**: bcrypt
- **Environment Config**: dotenv

## Features

### 1. Authentication & Roles
- JWT-based authentication system
- Role-based access control (RBAC) with three roles:
  - Owner (Admin)
  - Team Lead (Sub-admin)
  - Employee

### 2. Employee Management
- Create and update employees
- Assign roles
- Assign employees to team leads
- Employee profile management

### 3. Attendance System
- In-time / Out-time APIs
- Daily attendance records
- Monthly attendance summary

### 4. Leave Management
- Apply for leaves
- Approve or reject leaves
- Leave balance tracking
- Leave history APIs

### 5. Holiday & Calendar
- Create and update holidays
- Differentiate between regular and restricted holidays
- Calendar fetch API

### 6. Salary System
- Salary structure setup
- Attendance-based salary calculation
- Monthly salary generation
- Salary summary APIs

## Database Schema

The system uses the following entities:

- **User**: Main user accounts with roles
- **EmployeeProfile**: Additional employee details
- **Attendance**: Daily attendance records
- **LeaveRequest**: Leave applications and statuses
- **Holiday**: Holiday calendar
- **SalaryRecord**: Monthly salary calculations

## Setup Instructions

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd employee-management-backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables:
   ```bash
   cp .env.example .env.local
   ```
   
   Update the `.env.local` file with your database connection string and JWT secret:
   ```env
   DATABASE_URL="postgresql://username:password@localhost:5432/employee_management"
   JWT_SECRET="your-super-secret-jwt-key-here-change-in-production"
   PORT=3000
   NODE_ENV="development"
   ```

4. Set up the database:
   ```bash
   npx prisma migrate dev
   npx prisma generate
   ```

5. Run the development server:
   ```bash
   npm run dev
   ```

The server will start on `http://localhost:3000`.

## API Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration (only for initial admin setup)

### Employees
- `GET /api/employees` - Get all employees (Owner/Team Lead only)
- `POST /api/employees` - Create employee (Owner/Team Lead only)
- `GET /api/employees/:id` - Get specific employee
- `PUT /api/employees/:id` - Update employee
- `DELETE /api/employees/:id` - Deactivate employee (Owner only)

### Profile
- `GET /api/profile` - Get current user's profile
- `PUT /api/profile` - Update current user's profile

### Attendance
- `GET /api/attendance` - Get attendance records
- `POST /api/attendance` - Record attendance
- `GET /api/attendance/:id` - Get specific attendance record
- `PUT /api/attendance/:id` - Update attendance record
- `DELETE /api/attendance/:id` - Delete attendance record (Owner only)

### Leaves
- `GET /api/leaves` - Get leave requests
- `POST /api/leaves` - Apply for leave
- `GET /api/leaves/:id` - Get specific leave request
- `PUT /api/leaves/:id` - Approve/reject leave request
- `DELETE /api/leaves/:id` - Cancel leave request (by employee)

### Holidays
- `GET /api/holidays` - Get holidays
- `POST /api/holidays` - Create holiday (Owner/Team Lead only)
- `GET /api/holidays/:id` - Get specific holiday
- `PUT /api/holidays/:id` - Update holiday
- `DELETE /api/holidays/:id` - Delete holiday (Owner/Team Lead only)

### Salaries
- `GET /api/salaries` - Get salary records
- `POST /api/salaries` - Generate salary record
- `POST /api/salaries/generate` - Generate salary for all employees (bulk)
- `GET /api/salaries/:id` - Get specific salary record
- `PUT /api/salaries/:id` - Update salary record status
- `DELETE /api/salaries/:id` - Delete salary record (Owner only)

## Role-Based Access Control (RBAC)

- **Owner**: Full access to all features
- **Team Lead**: Can manage team members, approve/reject their leaves, generate attendance/salary reports for their team
- **Employee**: Can view own profile, apply for leaves, view own attendance and salary records

## Business Logic Notes

1. **Leave Approval Process**: Leaves are automatically assigned to the employee's team lead for approval. If no team lead exists, it goes to an owner.

2. **Attendance Calculation**: The system calculates hours worked based on in/out times and marks holidays/absences accordingly.

3. **Salary Calculation**: Salaries are calculated based on attendance, with provisions for allowances, bonuses, and deductions. Absent days may reduce the salary proportionally.

4. **Holiday Impact**: Attendance records automatically mark holidays differently from regular days.

5. **Permission Hierarchy**: Owners have full access, team leads can manage their teams, and employees have limited access to their own data.

## Running Tests

To run tests (if any are added):
```bash
npm test
```

## Deployment

For production deployment:
1. Set `NODE_ENV=production`
2. Use a production-ready database
3. Secure your JWT secrets
4. Implement proper logging and monitoring