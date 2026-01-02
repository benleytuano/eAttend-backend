const prisma = require("../prisma");
const jwt = require("jsonwebtoken");
const {
  createEventSchema,
  updateEventSchema,
} = require("../validators/eventValidator");

// Create a new event
const createEvent = async (req, res) => {
  try {
    // Validate input with Zod
    const validation = createEventSchema.safeParse(req.body);

    if (!validation.success) {
      const errors = validation.error?.issues || [];
      return res.status(422).json({
        success: false,
        message: "The given data was invalid",
        error: "VALIDATION_ERROR",
        errors: errors.map((err) => ({
          field: err.path?.join(".") || "unknown",
          message: err.message,
        })),
      });
    }

    const { event_name, event_start_date, event_end_date } = validation.data;

    // Get user ID from JWT token (set by auth middleware)
    const created_by = req.user.userId;

    // Generate event_id: first letter of each word (lowercase) + start date (YYYYMMDD)
    const initials = event_name
      .trim()
      .split(/\s+/)
      .map((word) => word.charAt(0).toLowerCase())
      .join("");
    const dateObj = new Date(event_start_date);
    const year = dateObj.getFullYear();
    const month = String(dateObj.getMonth() + 1).padStart(2, "0");
    const day = String(dateObj.getDate()).padStart(2, "0");
    const event_id = `${initials}-${year}${month}${day}`;

    // Create event
    const event = await prisma.event.create({
      data: {
        event_id,
        event_name,
        event_start_date: new Date(event_start_date),
        event_end_date: new Date(event_end_date),
        created_by,
        status: "active",
      },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    res.status(201).json({
      success: true,
      message: "Event created successfully",
      data: event,
    });
  } catch (error) {
    console.error("Create event error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create event",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Get all events
const getAllEvents = async (req, res) => {
  try {
    const events = await prisma.event.findMany({
      where: {
        created_by: req.user.userId,
        status: { not: "deleted" }, // Exclude soft-deleted events
      },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
      orderBy: {
        created_at: "desc",
      },
    });

    res.json({
      success: true,
      message: "Events retrieved successfully",
      data: {
        count: events.length,
        events,
      },
    });
  } catch (error) {
    console.error("Get events error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve events",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Get event by ID
const getEventById = async (req, res) => {
  try {
    const { id } = req.params;

    const event = await prisma.event.findUnique({
      where: { id: parseInt(id) },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if event is soft-deleted
    if (event.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if the user owns this event
    if (event.created_by !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You don't have permission to view this event.",
        error: "FORBIDDEN",
      });
    }

    res.json({
      success: true,
      message: "Event retrieved successfully",
      data: event,
    });
  } catch (error) {
    console.error("Get event error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve event",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Update event
const updateEvent = async (req, res) => {
  try {
    const { id } = req.params;

    // Validate input with Zod
    const validation = updateEventSchema.safeParse(req.body);

    if (!validation.success) {
      const errors = validation.error?.issues || [];
      return res.status(422).json({
        success: false,
        message: "The given data was invalid",
        error: "VALIDATION_ERROR",
        errors: errors.map((err) => ({
          field: err.path?.join(".") || "unknown",
          message: err.message,
        })),
      });
    }

    // Check if event exists
    const existingEvent = await prisma.event.findUnique({
      where: { id: parseInt(id) },
    });

    if (!existingEvent) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if event is soft-deleted
    if (existingEvent.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if the user owns this event
    if (existingEvent.created_by !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You don't have permission to update this event.",
        error: "FORBIDDEN",
      });
    }

    const updateData = { ...validation.data };

    // Convert date strings to Date objects if provided
    if (updateData.event_start_date) {
      updateData.event_start_date = new Date(updateData.event_start_date);
    }
    if (updateData.event_end_date) {
      updateData.event_end_date = new Date(updateData.event_end_date);
    }

    const event = await prisma.event.update({
      where: { id: parseInt(id) },
      data: updateData,
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    res.json({
      success: true,
      message: "Event updated successfully",
      data: event,
    });
  } catch (error) {
    console.error("Update event error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update event",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Delete event
const deleteEvent = async (req, res) => {
  try {
    const { id } = req.params;

    // Check if event exists
    const existingEvent = await prisma.event.findUnique({
      where: { id: parseInt(id) },
    });

    if (!existingEvent) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if event is already soft-deleted
    if (existingEvent.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if the user owns this event
    if (existingEvent.created_by !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You don't have permission to delete this event.",
        error: "FORBIDDEN",
      });
    }

    // Soft delete: Update status to 'deleted' instead of actually deleting
    await prisma.event.update({
      where: { id: parseInt(id) },
      data: { status: "deleted" },
    });

    res.json({
      success: true,
      message: "Event deleted successfully",
    });
  } catch (error) {
    console.error("Delete event error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete event",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Generate QR token for event attendance
const generateQRToken = async (req, res) => {
  try {
    const { id } = req.params;

    // Get event
    const event = await prisma.event.findUnique({
      where: { id: parseInt(id) },
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if event is soft-deleted
    if (event.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if the user owns this event
    if (event.created_by !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You don't have permission to generate QR code for this event.",
        error: "FORBIDDEN",
      });
    }

    // Calculate expiration: end of event end date (23:59:59)
    const expirationDate = new Date(event.event_end_date);
    expirationDate.setHours(23, 59, 59, 999);
    const expirationTimestamp = Math.floor(expirationDate.getTime() / 1000);

    // Get current timestamp
    const currentTimestamp = Math.floor(Date.now() / 1000);

    // Check if event has already ended
    if (currentTimestamp > expirationTimestamp) {
      return res.status(400).json({
        success: false,
        message: "Event has already ended",
        error: "EVENT_ENDED",
      });
    }

    // Increment nonce to invalidate previous QR codes
    const updatedEvent = await prisma.event.update({
      where: { id: parseInt(id) },
      data: {
        qr_nonce: { increment: 1 },
      },
    });

    const newNonce = updatedEvent.qr_nonce;

    // Create JWT token with nonce
    const token = jwt.sign(
      {
        eventId: event.id,
        eventIdString: event.event_id,
        nonce: newNonce,
        type: "attendance_qr",
        iat: currentTimestamp,
        exp: expirationTimestamp,
      },
      process.env.JWT_SECRET
    );

    // Build attendance URL from environment variable
    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    const attendanceUrl = `${frontendUrl}/attendance/scan?token=${token}`;

    res.json({
      success: true,
      message: "QR token generated successfully",
      data: {
        token,
        url: attendanceUrl,
        expiresAt: expirationDate.toISOString(),
        event: {
          id: event.id,
          event_id: event.event_id,
          event_name: event.event_name,
          event_start_date: event.event_start_date,
          event_end_date: event.event_end_date,
        },
      },
    });
  } catch (error) {
    console.error("Generate QR token error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to generate QR token",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Verify QR token for attendance
const verifyQRToken = async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Token is required",
        error: "TOKEN_REQUIRED",
      });
    }

    // Verify and decode JWT token
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        return res.status(401).json({
          success: false,
          message: "QR code has expired",
          error: "TOKEN_EXPIRED",
        });
      }
      return res.status(401).json({
        success: false,
        message: "Invalid QR code",
        error: "INVALID_TOKEN",
      });
    }

    // Validate token type
    if (decoded.type !== "attendance_qr") {
      return res.status(401).json({
        success: false,
        message: "Invalid token type",
        error: "INVALID_TOKEN_TYPE",
      });
    }

    // Get event from database
    const event = await prisma.event.findUnique({
      where: { id: decoded.eventId },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            email: true,
          },
        },
      },
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "EVENT_NOT_FOUND",
      });
    }

    // Check if event is deleted
    if (event.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "EVENT_NOT_FOUND",
      });
    }

    // CRITICAL: Verify nonce matches (invalidates old QR codes)
    if (decoded.nonce !== event.qr_nonce) {
      return res.status(401).json({
        success: false,
        message:
          "This QR code has been invalidated. A new QR code has been generated for this event.",
        error: "QR_CODE_INVALIDATED",
      });
    }

    // Token is valid!
    res.json({
      success: true,
      message: "QR code verified successfully",
      data: {
        valid: true,
        event: {
          id: event.id,
          event_id: event.event_id,
          event_name: event.event_name,
          event_start_date: event.event_start_date,
          event_end_date: event.event_end_date,
          status: event.status,
          creator: event.creator,
        },
        token_info: {
          issued_at: new Date(decoded.iat * 1000).toISOString(),
          expires_at: new Date(decoded.exp * 1000).toISOString(),
          nonce: decoded.nonce,
        },
      },
    });
  } catch (error) {
    console.error("Verify QR token error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to verify QR token",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Mark attendance using QR token
const markAttendance = async (req, res) => {
  try {
    const { token, employee_id } = req.body;

    // Validate required fields
    if (!token) {
      return res.status(400).json({
        success: false,
        message: "Token is required",
        error: "TOKEN_REQUIRED",
      });
    }

    if (!employee_id) {
      return res.status(400).json({
        success: false,
        message: "Employee ID is required",
        error: "EMPLOYEE_ID_REQUIRED",
      });
    }

    // Verify and decode JWT token
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        return res.status(401).json({
          success: false,
          message: "QR code has expired",
          error: "TOKEN_EXPIRED",
        });
      }
      return res.status(401).json({
        success: false,
        message: "Invalid QR code",
        error: "INVALID_TOKEN",
      });
    }

    // Validate token type
    if (decoded.type !== "attendance_qr") {
      return res.status(401).json({
        success: false,
        message: "Invalid token type",
        error: "INVALID_TOKEN_TYPE",
      });
    }

    // Get event from database
    const event = await prisma.event.findUnique({
      where: { id: decoded.eventId },
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "EVENT_NOT_FOUND",
      });
    }

    // Check if event is deleted
    if (event.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "EVENT_NOT_FOUND",
      });
    }

    // CRITICAL: Verify nonce matches (invalidates old QR codes)
    if (decoded.nonce !== event.qr_nonce) {
      return res.status(401).json({
        success: false,
        message:
          "This QR code has been invalidated. A new QR code has been generated for this event.",
        error: "QR_CODE_INVALIDATED",
      });
    }

    // Find attendee in event_attendees list
    const attendee = await prisma.eventAttendee.findFirst({
      where: {
        event_id: event.id,
        employee_id: employee_id,
      },
    });

    if (!attendee) {
      return res.status(404).json({
        success: false,
        message:
          "Employee not found in event attendee list. Please contact the event organizer.",
        error: "ATTENDEE_NOT_FOUND",
      });
    }

    // Check if current date is within event date range
    const now = new Date();
    const currentDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );
    const eventStartDate = new Date(event.event_start_date);
    const eventEndDate = new Date(event.event_end_date);

    eventStartDate.setHours(0, 0, 0, 0);
    eventEndDate.setHours(23, 59, 59, 999);

    if (currentDate < eventStartDate) {
      return res.status(400).json({
        success: false,
        message: "Event has not started yet",
        error: "EVENT_NOT_STARTED",
      });
    }

    if (currentDate > eventEndDate) {
      return res.status(400).json({
        success: false,
        message: "Event has already ended",
        error: "EVENT_ENDED",
      });
    }

    // Get current date in local timezone as string (YYYY-MM-DD)
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const todayDateString = `${year}-${month}-${day}`;

    // Check if already checked in today
    const existingAttendance = await prisma.$queryRaw`
      SELECT * FROM attendance_records
      WHERE event_id = ${event.id}
      AND attendee_id = ${attendee.id}
      AND DATE(attendance_date) = ${todayDateString}
      LIMIT 1
    `;

    if (existingAttendance && existingAttendance.length > 0) {
      return res.status(409).json({
        success: false,
        message: "You have already checked in today",
        error: "ALREADY_CHECKED_IN",
        data: {
          check_in_time: existingAttendance[0].check_in_time,
          status: existingAttendance[0].status,
        },
      });
    }

    // Insert using raw SQL to avoid timezone conversion
    await prisma.$executeRaw`
      INSERT INTO attendance_records (event_id, attendee_id, attendance_date, check_in_time, status, created_at)
      VALUES (${event.id}, ${attendee.id}, ${todayDateString}, NOW(), 'present', NOW())
    `;

    // Fetch the created record
    const attendance = await prisma.attendanceRecord.findFirst({
      where: {
        event_id: event.id,
        attendee_id: attendee.id,
      },
      orderBy: {
        created_at: "desc",
      },
    });

    res.status(201).json({
      success: true,
      message: "Attendance marked successfully",
      data: {
        attendance_id: attendance.id,
        employee_id: attendee.employee_id,
        name: attendee.name,
        section: attendee.section,
        position: attendee.position,
        employment_status: attendee.employment_status,
        check_in_time: attendance.check_in_time,
        attendance_date: attendance.attendance_date,
        status: attendance.status,
        event: {
          id: event.id,
          event_id: event.event_id,
          event_name: event.event_name,
        },
      },
    });
  } catch (error) {
    console.error("Mark attendance error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to mark attendance",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Get attendance records for an event
const getEventAttendance = async (req, res) => {
  try {
    const { id } = req.params;

    // Get event
    const event = await prisma.event.findUnique({
      where: { id: parseInt(id) },
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if event is soft-deleted
    if (event.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    // Check if the user owns this event
    if (event.created_by !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You don't have permission to view attendance for this event.",
        error: "FORBIDDEN",
      });
    }

    // Get all attendance records for this event
    const attendanceRecords = await prisma.attendanceRecord.findMany({
      where: {
        event_id: parseInt(id),
      },
      include: {
        attendee: {
          select: {
            id: true,
            employee_id: true,
            name: true,
            section: true,
            position: true,
            employment_status: true,
          },
        },
      },
      orderBy: [
        { attendance_date: "desc" },
        { check_in_time: "desc" },
      ],
    });

    // Format the response
    const formattedRecords = attendanceRecords.map((record) => ({
      id: record.id,
      attendance_date: record.attendance_date,
      check_in_time: record.check_in_time,
      status: record.status,
      attendee: {
        id: record.attendee.id,
        employee_id: record.attendee.employee_id,
        name: record.attendee.name,
        section: record.attendee.section,
        position: record.attendee.position,
        employment_status: record.attendee.employment_status,
      },
      created_at: record.created_at,
    }));

    // Calculate summary statistics
    const totalAttendees = await prisma.eventAttendee.count({
      where: { event_id: parseInt(id) },
    });

    const uniqueAttendeesCheckedIn = new Set(
      attendanceRecords.map((record) => record.attendee_id)
    ).size;

    res.json({
      success: true,
      message: "Attendance records retrieved successfully",
      data: {
        event: {
          id: event.id,
          event_id: event.event_id,
          event_name: event.event_name,
          event_start_date: event.event_start_date,
          event_end_date: event.event_end_date,
        },
        summary: {
          total_attendees: totalAttendees,
          unique_checked_in: uniqueAttendeesCheckedIn,
          total_check_ins: attendanceRecords.length,
          attendance_rate: totalAttendees > 0
            ? ((uniqueAttendeesCheckedIn / totalAttendees) * 100).toFixed(2) + '%'
            : '0%',
        },
        records: formattedRecords,
      },
    });
  } catch (error) {
    console.error("Get event attendance error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve attendance records",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

module.exports = {
  createEvent,
  getAllEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  generateQRToken,
  verifyQRToken,
  markAttendance,
  getEventAttendance,
};
