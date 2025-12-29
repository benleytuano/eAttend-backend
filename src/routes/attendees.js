const express = require("express");
const {
  uploadAttendees,
  getEventAttendees,
  deleteAttendee,
} = require("../controllers/attendeeController");
const authenticateToken = require("../middleware/authMiddleware");
const upload = require("../middleware/uploadMiddleware");

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);

// Upload attendees from CSV/Excel file for an event
router.post("/:eventId/upload", upload.single("file"), uploadAttendees);

// Get all attendees for an event
router.get("/:eventId", getEventAttendees);

// Delete an attendee from an event
router.delete("/:eventId/:attendeeId", deleteAttendee);

module.exports = router;
