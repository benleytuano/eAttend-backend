const { z } = require("zod");

const createEventSchema = z.object({
  event_name: z
    .string({
      required_error: "The event_name field is required",
      invalid_type_error: "The event_name field must be a string",
    })
    .min(1, "The event_name field is required")
    .max(255, "The event_name field must not exceed 255 characters"),
  event_start_date: z
    .string({
      required_error: "The event_start_date field is required",
      invalid_type_error: "The event_start_date field must be a string",
    })
    .min(1, "The event_start_date field is required")
    .refine((date) => !isNaN(Date.parse(date)), {
      message: "The event_start_date field must be a valid date",
    }),
  event_end_date: z
    .string({
      required_error: "The event_end_date field is required",
      invalid_type_error: "The event_end_date field must be a string",
    })
    .min(1, "The event_end_date field is required")
    .refine((date) => !isNaN(Date.parse(date)), {
      message: "The event_end_date field must be a valid date",
    }),
});

const updateEventSchema = z.object({
  event_name: z
    .string({
      invalid_type_error: "The event_name field must be a string",
    })
    .min(1, "The event_name field must not be empty")
    .max(255, "The event_name field must not exceed 255 characters")
    .optional(),
  event_start_date: z
    .string({
      invalid_type_error: "The event_start_date field must be a string",
    })
    .min(1, "The event_start_date field must not be empty")
    .refine((date) => !isNaN(Date.parse(date)), {
      message: "The event_start_date field must be a valid date",
    })
    .optional(),
  event_end_date: z
    .string({
      invalid_type_error: "The event_end_date field must be a string",
    })
    .min(1, "The event_end_date field must not be empty")
    .refine((date) => !isNaN(Date.parse(date)), {
      message: "The event_end_date field must be a valid date",
    })
    .optional(),
  status: z
    .string({
      invalid_type_error: "The status field must be a string",
    })
    .max(20, "The status field must not exceed 20 characters")
    .optional(),
});

module.exports = {
  createEventSchema,
  updateEventSchema,
};
