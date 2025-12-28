const prisma = require("../prisma");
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
        message: "Access denied. You don't have permission to update this event.",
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
        message: "Access denied. You don't have permission to delete this event.",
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

module.exports = {
  createEvent,
  getAllEvents,
  getEventById,
  updateEvent,
  deleteEvent,
};
