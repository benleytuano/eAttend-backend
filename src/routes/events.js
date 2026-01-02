const express = require("express");
const {
  createEvent,
  getAllEvents,
  getEventById,
  updateEvent,
  deleteEvent,
  generateQRToken,
  verifyQRToken,
  markAttendance,
  getEventAttendance,
} = require("../controllers/eventController");
const authenticateToken = require("../middleware/authMiddleware");

const router = express.Router();

// Public routes - no auth required for scanning
router.post("/verify-qr", verifyQRToken);
router.post("/mark-attendance", markAttendance);

// All routes below require authentication
router.use(authenticateToken);

// Create event
router.post("/", createEvent);

// Get all events
router.get("/", getAllEvents);

// Generate QR token for event attendance
router.post("/:id/generate-qr", generateQRToken);

// Get attendance records for an event
router.get("/:id/attendance", getEventAttendance);

// Get event by ID
router.get("/:id", getEventById);

// Update event
router.put("/:id", updateEvent);

// Delete event
router.delete("/:id", deleteEvent);

module.exports = router;
