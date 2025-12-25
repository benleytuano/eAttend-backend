const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../prisma");
const { registerSchema, loginSchema } = require("../validators/userValidator");

const JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";

// Register a new user
const register = async (req, res) => {
  try {
    // Validate input with Zod
    const validation = registerSchema.safeParse(req.body);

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

    const { username, email, password } = validation.data;

    // Check if user already exists
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email }, { username }],
      },
    });

    if (existingUser) {
      return res.status(400).json({
        error: "User with this email or username already exists",
      });
    }

    // Hash password
    const saltRounds = 10;
    const password_hash = await bcrypt.hash(password, saltRounds);

    // Create user
    const user = await prisma.user.create({
      data: {
        username,
        email,
        password_hash,
      },
    });

    // Generate JWT token
    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, {
      expiresIn: "7d",
    });

    // Return user data without password
    res.status(201).json({
      message: "User registered successfully",
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        created_at: user.created_at,
      },
    });
  } catch (error) {
    console.error("Registration error:", error);
    res.status(500).json({ error: error.message });
  }
};

// Login user
const login = async (req, res) => {
  try {
    // Validate input with Zod
    const validation = loginSchema.safeParse(req.body);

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

    const { email, password } = validation.data;

    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return res.status(401).json({
        error: "Invalid email or password",
      });
    }

    // Verify password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        error: "Invalid email or password",
      });
    }

    // Generate JWT token
    const token = jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, {
      expiresIn: "7d",
    });

    // Return user data without password
    res.json({
      message: "Login successful",
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        created_at: user.created_at,
      },
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ error: error.message });
  }
};

module.exports = {
  register,
  login,
};
