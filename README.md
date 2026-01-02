# eAttend Suite API

A RESTful API backend for the eAttend Suite attendance management system. This Node.js application provides comprehensive event management and QR code-based attendance tracking capabilities.

## Description

eAttend Suite API is a robust backend service designed to streamline event attendance management. It allows organizations to create events, manage attendees through bulk imports (CSV/Excel), and track attendance using QR code-based check-ins. The system includes user authentication, event lifecycle management, and detailed attendance reporting.

## Features

- **User Management**: Secure user registration and authentication with JWT
- **Event Management**: Create, update, and manage events with soft delete functionality
- **Attendee Management**:
  - Bulk import attendees via CSV/Excel files
  - Individual attendee registration
  - Track employee information (ID, name, section, position, employment status)
- **QR Code Check-in**: Generate unique QR codes for event attendance tracking
- **Attendance Records**: Track check-in times and attendance status
- **Role-based Authorization**: Users can only manage their own events
- **RESTful API**: Well-structured endpoints following REST principles

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express.js 5.x
- **Database**: MySQL
- **ORM**: Prisma
- **Authentication**: JWT (jsonwebtoken)
- **Password Hashing**: bcryptjs
- **File Upload**: Multer
- **File Parsing**: xlsx, csv-parser
- **Validation**: Zod
- **CORS**: Enabled for cross-origin requests

## Prerequisites

Before you begin, ensure you have the following installed:
- Node.js (v14 or higher)
- MySQL (v5.7 or higher)
- npm or yarn package manager

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd eattend-suite-api-node
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
Create a `.env` file in the root directory with the following variables:
```env
DATABASE_URL="mysql://username:password@localhost:3306/database_name"
JWT_SECRET="your-secret-key-here"
FRONTEND_URL="http://localhost:5173"
PORT=3000
```

4. Set up the database:
```bash
npx prisma generate
npx prisma db push
```

5. Start the development server:
```bash
npm run dev
```

The API will be available at `http://localhost:3000`

## Usage

### Starting the Server

For development with auto-reload:
```bash
npm run dev
```

For production:
```bash
npm start
```

### API Endpoints

The API provides the following main endpoint groups:

#### User Endpoints (`/api/users`)
- `POST /api/users/register` - Register a new user
- `POST /api/users/login` - Authenticate and receive JWT token

#### Event Endpoints (`/api/events`)
- `POST /api/events` - Create a new event
- `GET /api/events` - List all events for the authenticated user
- `GET /api/events/:id` - Get event details
- `PUT /api/events/:id` - Update an event
- `DELETE /api/events/:id` - Soft delete an event
- `POST /api/events/:id/qr-code` - Generate QR code for check-in

#### Attendee Endpoints (`/api/attendees`)
- `POST /api/attendees/upload` - Bulk import attendees via CSV/Excel
- `GET /api/attendees/event/:eventId` - Get all attendees for an event
- `POST /api/attendees/:eventId/check-in` - Check-in attendee via QR code
- `GET /api/attendees/:eventId/attendance` - Get attendance records for an event

### Authentication

Most endpoints require authentication. Include the JWT token in the Authorization header:
```
Authorization: Bearer <your-jwt-token>
```

### Bulk Import Format

When uploading attendees via CSV/Excel, use the following column headers:
- `employee_id` (required)
- `name` (required)
- `section` (optional)
- `position` (optional)
- `employment_status` (optional)

Example CSV:
```csv
employee_id,name,section,position,employment_status
E001,John Doe,IT Department,Developer,Full-time
E002,Jane Smith,HR Department,Manager,Full-time
```

## Database Schema

The application uses the following main models:

- **User**: System users with authentication credentials
- **Event**: Events with date ranges, QR nonce for security, and status tracking
- **EventAttendee**: Registered attendees for specific events
- **AttendanceRecord**: Check-in records with timestamps

## Project Structure

```
eattend-suite-api-node/
├── prisma/
│   └── schema.prisma          # Database schema definition
├── src/
│   ├── controllers/           # Request handlers
│   ├── middleware/            # Authentication & validation middleware
│   ├── routes/                # API route definitions
│   ├── validators/            # Zod validation schemas
│   ├── prisma.js              # Prisma client instance
│   └── server.js              # Application entry point
├── uploads/                   # Temporary file uploads
├── .env                       # Environment variables (not in git)
├── .gitignore
├── package.json
└── README.md
```

## Development

### Database Migrations

After modifying the Prisma schema:
```bash
npx prisma db push
npx prisma generate
```

### Viewing the Database

Use Prisma Studio to browse your data:
```bash
npx prisma studio
```

## Support

For questions, issues, or contributions, please contact the development team or create an issue in the repository.

## License

ISC

## Project Status

Active development. This project is currently being maintained and updated with new features.
