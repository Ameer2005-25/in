const bcrypt = require("bcryptjs");
const express = require("express");
const rateLimit = require("express-rate-limit");
const { db } = require("../db");
const asyncHandler = require("../lib/async-handler");
const { redirectAuthenticated } = require("../middleware/auth");
const { setFlash } = require("../middleware/flash");
const { logActivity } = require("../services/activity-service");

const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false
});

router.get(
  "/login",
  redirectAuthenticated,
  (req, res) => {
    res.render("auth/login", {
      title: "Login"
    });
  }
);

router.post(
  "/login",
  authLimiter,
  redirectAuthenticated,
  asyncHandler(async (req, res) => {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      setFlash(req, "error", "Invalid email or password.");
      res.redirect("/login");
      return;
    }

    if (user.status !== "active") {
      setFlash(req, "error", "Your account is currently suspended. Please contact the administrator.");
      res.redirect("/login");
      return;
    }

    req.session.userId = user.id;
    logActivity(user, "auth.login", { email: user.email });

    const destinations = {
      student: "/student/dashboard",
      industry: "/industry/dashboard",
      admin: "/admin/dashboard"
    };

    setFlash(req, "success", `Welcome back, ${user.full_name}.`);
    res.redirect(destinations[user.role] || "/");
  })
);

router.get(
  "/register",
  redirectAuthenticated,
  (req, res) => {
    const role = req.query.role === "industry" ? "industry" : "student";
    res.render("auth/register", {
      title: "Create Account",
      role,
      values: {}
    });
  }
);

router.post(
  "/register",
  authLimiter,
  redirectAuthenticated,
  asyncHandler(async (req, res) => {
    const renderWithError = (message, values, role) => {
      res.locals.flash = { type: "error", message };
      res.render("auth/register", {
        title: "Create Account",
        role,
        values
      });
    };

    const role = req.body.role === "industry" ? "industry" : "student";
    const fullName = String(req.body.fullName || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const confirmPassword = String(req.body.confirmPassword || "");

    const values = {
      fullName,
      email,
      role,
      college: String(req.body.college || "").trim(),
      degree: String(req.body.degree || "").trim(),
      location: String(req.body.location || "").trim(),
      companyName: String(req.body.companyName || "").trim(),
      companyIndustry: String(req.body.companyIndustry || "").trim(),
      website: String(req.body.website || "").trim()
    };

    if (!fullName || !email || !password) {
      renderWithError("Please fill in all required fields.", values, role);
      return;
    }

    if (password.length < 8) {
      renderWithError("Password must be at least 8 characters long.", values, role);
      return;
    }

    if (password !== confirmPassword) {
      renderWithError("Password confirmation does not match.", values, role);
      return;
    }

    const emailExists = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (emailExists) {
      renderWithError("An account with that email already exists.", values, role);
      return;
    }

    if (role === "student" && (!values.college || !values.degree || !values.location)) {
      renderWithError("College, degree, and location are required for students.", values, role);
      return;
    }

    if (role === "industry" && (!values.companyName || !values.companyIndustry || !values.location)) {
      renderWithError("Company name, industry, and location are required for industries.", values, role);
      return;
    }

    const passwordHash = bcrypt.hashSync(password, 10);

    const transaction = db.transaction(() => {
      const userId = Number(
        db
          .prepare(
            `
              INSERT INTO users (role, full_name, email, password_hash)
              VALUES (?, ?, ?, ?)
            `
          )
          .run(role, fullName, email, passwordHash).lastInsertRowid
      );

      if (role === "student") {
        db.prepare(
          `
            INSERT INTO student_profiles (user_id, college, degree, location)
            VALUES (?, ?, ?, ?)
          `
        ).run(userId, values.college, values.degree, values.location);
      } else {
        db.prepare(
          `
            INSERT INTO industry_profiles (
              user_id,
              company_name,
              industry,
              website,
              location,
              contact_person,
              description
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `
        ).run(
          userId,
          values.companyName,
          values.companyIndustry,
          values.website,
          values.location,
          fullName,
          ""
        );
      }

      return userId;
    });

    const userId = transaction();
    req.session.userId = userId;

    const createdUser = db
      .prepare("SELECT id, role, full_name, email FROM users WHERE id = ?")
      .get(userId);
    logActivity(createdUser, "auth.register", { role });

    setFlash(req, "success", "Your account has been created successfully.");
    res.redirect(role === "student" ? "/student/profile" : "/industry/profile");
  })
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    if (req.user) {
      logActivity(req.user, "auth.logout");
    }

    req.session.destroy(() => {
      res.redirect("/login");
    });
  })
);

module.exports = router;
