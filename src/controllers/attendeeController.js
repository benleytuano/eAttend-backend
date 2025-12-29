const prisma = require("../prisma");
const csv = require("csv-parser");
const XLSX = require("xlsx");
const fs = require("fs");

// Upload attendees from CSV/Excel file
const uploadAttendees = async (req, res) => {
  try {
    const { eventId } = req.params;
    // Get upload mode from query parameter (default: replace)
    // Modes: 'replace' | 'merge' | 'add-only'
    const mode = req.query.mode || "replace";

    // Validate mode
    const validModes = ["replace", "merge", "add-only"];
    if (!validModes.includes(mode)) {
      return res.status(400).json({
        success: false,
        message: `Invalid mode. Valid modes: ${validModes.join(", ")}`,
        error: "INVALID_MODE",
      });
    }

    // Check if file was uploaded
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
        error: "FILE_REQUIRED",
      });
    }

    // Verify event exists and user owns it
    const event = await prisma.event.findUnique({
      where: { id: parseInt(eventId) },
    });

    if (!event) {
      // Clean up uploaded file
      fs.unlinkSync(req.file.path);
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    if (event.status === "deleted") {
      fs.unlinkSync(req.file.path);
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    if (event.created_by !== req.user.userId) {
      fs.unlinkSync(req.file.path);
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You don't have permission to add attendees to this event.",
        error: "FORBIDDEN",
      });
    }

    // Parse file based on type
    let attendeesData = [];
    const fileExtension = req.file.originalname.split(".").pop().toLowerCase();

    try {
      if (fileExtension === "csv") {
        attendeesData = await parseCSV(req.file.path);
      } else if (["xlsx", "xls"].includes(fileExtension)) {
        attendeesData = await parseExcel(req.file.path);
      } else {
        fs.unlinkSync(req.file.path);
        return res.status(400).json({
          success: false,
          message:
            "Invalid file format. Only CSV and Excel files are supported.",
          error: "INVALID_FILE_FORMAT",
        });
      }
    } catch (parseError) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({
        success: false,
        message: "Failed to parse file. Please check file format.",
        error: "PARSE_ERROR",
        details: parseError.message,
      });
    }

    // Debug: Log parsed data to see what we're getting
    console.log("=== PARSED DATA DEBUG ===");
    console.log("Total rows:", attendeesData.length);
    if (attendeesData.length > 0) {
      console.log("First row keys:", Object.keys(attendeesData[0]));
      console.log("First row data:", attendeesData[0]);
    }
    console.log("========================");

    // Validate data
    const validationErrors = validateAttendees(attendeesData);
    if (validationErrors.length > 0) {
      fs.unlinkSync(req.file.path);
      return res.status(422).json({
        success: false,
        message: "The given data was invalid",
        error: "VALIDATION_ERROR",
        errors: validationErrors,
      });
    }

    // Check for duplicate employee_ids within the file
    const employeeIds = attendeesData.map((a) => a.employee_id);
    const duplicates = employeeIds.filter(
      (id, index) => employeeIds.indexOf(id) !== index
    );
    if (duplicates.length > 0) {
      fs.unlinkSync(req.file.path);
      return res.status(422).json({
        success: false,
        message: "Duplicate employee IDs found in file",
        error: "DUPLICATE_EMPLOYEE_IDS",
        duplicates: [...new Set(duplicates)],
      });
    }

    // Process based on mode
    let result;
    if (mode === "replace") {
      result = await replaceAttendees(parseInt(eventId), attendeesData);
    } else if (mode === "merge") {
      result = await mergeAttendees(parseInt(eventId), attendeesData);
    } else {
      // add-only mode
      result = await addOnlyAttendees(parseInt(eventId), attendeesData);
    }

    // Clean up uploaded file
    fs.unlinkSync(req.file.path);

    res.status(201).json({
      success: true,
      message: result.message,
      data: result.data,
    });
  } catch (error) {
    // Clean up file if it exists
    if (req.file && fs.existsSync(req.file.path)) {
      fs.unlinkSync(req.file.path);
    }

    console.error("Upload attendees error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to upload attendees",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Get all attendees for an event
const getEventAttendees = async (req, res) => {
  try {
    const { eventId } = req.params;

    // Verify event exists and user owns it
    const event = await prisma.event.findUnique({
      where: { id: parseInt(eventId) },
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    if (event.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    if (event.created_by !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You don't have permission to view attendees for this event.",
        error: "FORBIDDEN",
      });
    }

    const attendees = await prisma.eventAttendee.findMany({
      where: {
        event_id: parseInt(eventId),
      },
      orderBy: {
        name: "asc",
      },
    });

    res.json({
      success: true,
      message: "Attendees retrieved successfully",
      data: {
        count: attendees.length,
        attendees,
      },
    });
  } catch (error) {
    console.error("Get attendees error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to retrieve attendees",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Delete attendee from event
const deleteAttendee = async (req, res) => {
  try {
    const { eventId, attendeeId } = req.params;

    // Verify event exists and user owns it
    const event = await prisma.event.findUnique({
      where: { id: parseInt(eventId) },
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    if (event.status === "deleted") {
      return res.status(404).json({
        success: false,
        message: "Event not found",
        error: "NOT_FOUND",
      });
    }

    if (event.created_by !== req.user.userId) {
      return res.status(403).json({
        success: false,
        message:
          "Access denied. You don't have permission to delete attendees from this event.",
        error: "FORBIDDEN",
      });
    }

    // Check if attendee exists
    const attendee = await prisma.eventAttendee.findFirst({
      where: {
        id: parseInt(attendeeId),
        event_id: parseInt(eventId),
      },
    });

    if (!attendee) {
      return res.status(404).json({
        success: false,
        message: "Attendee not found",
        error: "NOT_FOUND",
      });
    }

    // Delete attendee
    await prisma.eventAttendee.delete({
      where: {
        id: parseInt(attendeeId),
      },
    });

    res.json({
      success: true,
      message: "Attendee deleted successfully",
    });
  } catch (error) {
    console.error("Delete attendee error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete attendee",
      error: "INTERNAL_SERVER_ERROR",
    });
  }
};

// Mode 1: Replace - Delete all existing attendees and insert new ones (Transaction-safe)
const replaceAttendees = async (eventId, attendeesData) => {
  // Use transaction to ensure atomicity (all-or-nothing)
  const result = await prisma.$transaction(async (tx) => {
    // Delete all existing attendees for this event
    await tx.eventAttendee.deleteMany({
      where: { event_id: eventId },
    });

    // Prepare attendees to insert
    const attendeesToInsert = attendeesData.map((attendee) => ({
      event_id: eventId,
      employee_id: attendee.employee_id,
      name: attendee.name,
      section: attendee.section || null,
      position: attendee.position || null,
      employment_status: attendee.employment_status || null,
    }));

    // Batch insert new attendees
    const insertResult = await tx.eventAttendee.createMany({
      data: attendeesToInsert,
    });

    return insertResult;
  });

  return {
    message: `Successfully replaced all attendees. ${result.count} attendees added.`,
    data: {
      count: result.count,
      event_id: eventId,
      mode: "replace",
    },
  };
};

// Mode 2: Merge - Update existing attendees and add new ones
const mergeAttendees = async (eventId, attendeesData) => {
  const employeeIds = attendeesData.map((a) => a.employee_id);

  // Get existing attendees
  const existingAttendees = await prisma.eventAttendee.findMany({
    where: {
      event_id: eventId,
      employee_id: { in: employeeIds },
    },
  });

  const existingIds = new Set(existingAttendees.map((a) => a.employee_id));

  // Separate data into updates and inserts
  const toUpdate = attendeesData.filter((a) => existingIds.has(a.employee_id));
  const toInsert = attendeesData.filter((a) => !existingIds.has(a.employee_id));

  let updateCount = 0;
  let insertCount = 0;

  // Perform updates and inserts in a transaction
  await prisma.$transaction(async (tx) => {
    // Update existing attendees
    for (const attendee of toUpdate) {
      await tx.eventAttendee.updateMany({
        where: {
          event_id: eventId,
          employee_id: attendee.employee_id,
        },
        data: {
          name: attendee.name,
          section: attendee.section || null,
          position: attendee.position || null,
          employment_status: attendee.employment_status || null,
        },
      });
      updateCount++;
    }

    // Insert new attendees
    if (toInsert.length > 0) {
      const attendeesToInsert = toInsert.map((attendee) => ({
        event_id: eventId,
        employee_id: attendee.employee_id,
        name: attendee.name,
        section: attendee.section || null,
        position: attendee.position || null,
        employment_status: attendee.employment_status || null,
      }));

      const insertResult = await tx.eventAttendee.createMany({
        data: attendeesToInsert,
      });
      insertCount = insertResult.count;
    }
  });

  return {
    message: `Successfully merged attendees. ${updateCount} updated, ${insertCount} added.`,
    data: {
      updated: updateCount,
      added: insertCount,
      total: updateCount + insertCount,
      event_id: eventId,
      mode: "merge",
    },
  };
};

// Mode 3: Add-only - Only add new attendees, reject if duplicates exist
const addOnlyAttendees = async (eventId, attendeesData) => {
  const employeeIds = attendeesData.map((a) => a.employee_id);

  // Check for existing attendees
  const existingAttendees = await prisma.eventAttendee.findMany({
    where: {
      event_id: eventId,
      employee_id: { in: employeeIds },
    },
    select: {
      employee_id: true,
    },
  });

  if (existingAttendees.length > 0) {
    throw {
      status: 422,
      json: {
        success: false,
        message: "Some employees are already registered for this event",
        error: "DUPLICATE_ATTENDEES",
        existing: existingAttendees.map((a) => a.employee_id),
      },
    };
  }

  // Batch insert attendees
  const attendeesToInsert = attendeesData.map((attendee) => ({
    event_id: eventId,
    employee_id: attendee.employee_id,
    name: attendee.name,
    section: attendee.section || null,
    position: attendee.position || null,
    employment_status: attendee.employment_status || null,
  }));

  const result = await prisma.eventAttendee.createMany({
    data: attendeesToInsert,
  });

  return {
    message: `Successfully added ${result.count} attendees`,
    data: {
      count: result.count,
      event_id: eventId,
      mode: "add-only",
    },
  };
};

// Helper: Normalize column names (trim whitespace, lowercase)
const normalizeData = (data) => {
  // Map of possible column name variations to standard names
  const columnMapping = {
    employeeid: "employee_id",
    employee_id: "employee_id",
    "employee id": "employee_id",
    employmentstatus: "employment_status",
    employment_status: "employment_status",
    "employment status": "employment_status",
  };

  return data.map((row) => {
    const normalized = {};
    Object.keys(row).forEach((key) => {
      // Normalize key: trim whitespace, lowercase, remove all underscores and spaces
      const cleanKey = key.trim().toLowerCase().replace(/[_\s]+/g, "");

      // Try to map to standard column name, otherwise use cleaned key
      let finalKey = cleanKey;
      for (const [variant, standard] of Object.entries(columnMapping)) {
        if (variant.replace(/[_\s]+/g, "") === cleanKey) {
          finalKey = standard;
          break;
        }
      }

      normalized[finalKey] = row[key];
    });
    return normalized;
  });
};

// Helper: Parse CSV file
const parseCSV = (filePath) => {
  return new Promise((resolve, reject) => {
    const results = [];
    fs.createReadStream(filePath)
      .pipe(csv())
      .on("data", (data) => results.push(data))
      .on("end", () => {
        const normalized = normalizeData(results);
        resolve(normalized);
      })
      .on("error", (error) => reject(error));
  });
};

// Helper: Parse Excel file
const parseExcel = (filePath) => {
  return new Promise((resolve, reject) => {
    try {
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0]; // Use first sheet
      const worksheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json(worksheet);
      const normalized = normalizeData(data);
      resolve(normalized);
    } catch (error) {
      reject(error);
    }
  });
};

// Helper: Validate attendees data
const validateAttendees = (attendees) => {
  const errors = [];

  if (!Array.isArray(attendees) || attendees.length === 0) {
    errors.push({
      row: "file",
      field: "data",
      message: "File is empty or invalid format",
    });
    return errors;
  }

  attendees.forEach((attendee, index) => {
    const row = index + 2; // +2 because index starts at 0 and row 1 is header

    // Check required fields
    if (!attendee.employee_id || attendee.employee_id.trim() === "") {
      errors.push({
        row,
        field: "employee_id",
        message: "employee_id is required",
      });
    }

    if (!attendee.name || attendee.name.trim() === "") {
      errors.push({
        row,
        field: "name",
        message: "name is required",
      });
    }

    // Validate field lengths
    if (attendee.employee_id && attendee.employee_id.length > 50) {
      errors.push({
        row,
        field: "employee_id",
        message: "employee_id must not exceed 50 characters",
      });
    }

    if (attendee.name && attendee.name.length > 255) {
      errors.push({
        row,
        field: "name",
        message: "name must not exceed 255 characters",
      });
    }

    if (attendee.section && attendee.section.length > 255) {
      errors.push({
        row,
        field: "section",
        message: "section must not exceed 255 characters",
      });
    }

    if (attendee.position && attendee.position.length > 255) {
      errors.push({
        row,
        field: "position",
        message: "position must not exceed 255 characters",
      });
    }

    if (
      attendee.employment_status &&
      attendee.employment_status.length > 100
    ) {
      errors.push({
        row,
        field: "employment_status",
        message: "employment_status must not exceed 100 characters",
      });
    }
  });

  return errors;
};

module.exports = {
  uploadAttendees,
  getEventAttendees,
  deleteAttendee,
};
