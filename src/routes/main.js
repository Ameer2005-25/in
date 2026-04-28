const fs = require("fs");
const express = require("express");
const { db } = require("../db");
const asyncHandler = require("../lib/async-handler");
const { reportTargetTypes } = require("../lib/constants");
const { requireAuth } = require("../middleware/auth");
const { setFlash } = require("../middleware/flash");
const { logActivity } = require("../services/activity-service");

const router = express.Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const stats = {
      students: db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'student'").get().count,
      industries: db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'industry'").get().count,
      internships: db.prepare("SELECT COUNT(*) AS count FROM internships WHERE status = 'open'").get().count,
      applications: db.prepare("SELECT COUNT(*) AS count FROM applications").get().count
    };

    const featuredInternships = db
      .prepare(
        `
          SELECT
            internships.*,
            industry_profiles.company_name
          FROM internships
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          WHERE internships.status = 'open'
          ORDER BY internships.created_at DESC
          LIMIT 6
        `
      )
      .all();

    res.render("home", {
      title: "Internship Connection Platform",
      stats,
      featuredInternships
    });
  })
);

router.get(
  "/privacy",
  (_req, res) => {
    res.render("privacy", {
      title: "Privacy and Security"
    });
  }
);

router.get(
  "/internships",
  asyncHandler(async (req, res) => {
    const filters = {
      query: String(req.query.query || "").trim(),
      location: String(req.query.location || "").trim(),
      industry: String(req.query.industry || "").trim(),
      workMode: String(req.query.workMode || "").trim(),
      maxDuration: String(req.query.maxDuration || "").trim()
    };

    const conditions = ["internships.status = 'open'"];
    const params = [];

    if (filters.query) {
      conditions.push(
        "(internships.title LIKE ? OR internships.description LIKE ? OR internships.requirements LIKE ? OR industry_profiles.company_name LIKE ?)"
      );
      const wildcard = `%${filters.query}%`;
      params.push(wildcard, wildcard, wildcard, wildcard);
    }

    if (filters.location) {
      conditions.push("internships.location = ?");
      params.push(filters.location);
    }

    if (filters.industry) {
      conditions.push("internships.industry = ?");
      params.push(filters.industry);
    }

    if (filters.workMode) {
      conditions.push("internships.work_mode = ?");
      params.push(filters.workMode);
    }

    if (filters.maxDuration) {
      conditions.push("internships.duration_weeks <= ?");
      params.push(Number(filters.maxDuration));
    }

    const internships = db
      .prepare(
        `
          SELECT
            internships.*,
            industry_profiles.company_name,
            users.full_name AS recruiter_name,
            (
              SELECT COUNT(*)
              FROM applications
              WHERE applications.internship_id = internships.id
            ) AS application_count
          FROM internships
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          JOIN users ON users.id = internships.industry_id
          WHERE ${conditions.join(" AND ")}
          ORDER BY date(internships.application_deadline) ASC, internships.created_at DESC
        `
      )
      .all(...params);

    const filterOptions = {
      locations: db
        .prepare("SELECT DISTINCT location FROM internships WHERE status = 'open' ORDER BY location ASC")
        .all()
        .map((row) => row.location),
      industries: db
        .prepare("SELECT DISTINCT industry FROM internships WHERE status = 'open' ORDER BY industry ASC")
        .all()
        .map((row) => row.industry)
    };

    res.render("internships/index", {
      title: "Browse Internships",
      internships,
      filters,
      filterOptions
    });
  })
);

router.get(
  "/internships/:id",
  asyncHandler(async (req, res) => {
    const internship = db
      .prepare(
        `
          SELECT
            internships.*,
            industry_profiles.company_name,
            industry_profiles.website,
            industry_profiles.description AS company_description,
            industry_profiles.location AS company_location,
            users.full_name AS recruiter_name,
            (
              SELECT COUNT(*)
              FROM applications
              WHERE applications.internship_id = internships.id
            ) AS application_count
          FROM internships
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          JOIN users ON users.id = internships.industry_id
          WHERE internships.id = ?
        `
      )
      .get(req.params.id);

    if (!internship) {
      res.status(404).render("errors/404", { title: "Internship Not Found" });
      return;
    }

    const existingApplication =
      req.user?.role === "student"
        ? db
            .prepare(
              `
                SELECT id, status
                FROM applications
                WHERE internship_id = ? AND student_id = ?
              `
            )
            .get(internship.id, req.user.id)
        : null;

    const relatedInternships = db
      .prepare(
        `
          SELECT
            internships.id,
            internships.title,
            internships.location,
            internships.work_mode,
            internships.industry,
            internships.duration_weeks,
            internships.stipend,
            internships.application_deadline,
            industry_profiles.company_name
          FROM internships
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          WHERE internships.status = 'open'
            AND internships.id != ?
            AND internships.industry = ?
          ORDER BY internships.created_at DESC
          LIMIT 3
        `
      )
      .all(internship.id, internship.industry);

    res.render("internships/show", {
      title: internship.title,
      internship,
      existingApplication,
      relatedInternships
    });
  })
);

router.post(
  "/reports/:targetType/:id",
  requireAuth,
  asyncHandler(async (req, res) => {
    const targetType = String(req.params.targetType || "").trim();
    const reason = String(req.body.reason || "").trim();

    if (!reportTargetTypes.includes(targetType)) {
      setFlash(req, "error", "Invalid report type.");
      res.redirect("back");
      return;
    }

    if (!reason) {
      setFlash(req, "error", "Please include a reason when submitting a report.");
      res.redirect("back");
      return;
    }

    db.prepare(
      `
        INSERT INTO reports (reporter_id, target_type, target_id, reason)
        VALUES (?, ?, ?, ?)
      `
    ).run(req.user.id, targetType, req.params.id, reason);

    logActivity(req.user, "report.created", {
      targetType,
      targetId: Number(req.params.id)
    });

    setFlash(req, "success", "Your report has been submitted to the admin team.");
    res.redirect("back");
  })
);

router.get(
  "/notifications",
  requireAuth,
  asyncHandler(async (req, res) => {
    const notifications = db
      .prepare(
        `
          SELECT *
          FROM notifications
          WHERE user_id = ?
          ORDER BY created_at DESC
        `
      )
      .all(req.user.id);

    res.render("notifications/index", {
      title: "Notifications",
      notifications
    });
  })
);

router.post(
  "/notifications/:id/read",
  requireAuth,
  asyncHandler(async (req, res) => {
    db.prepare(
      `
        UPDATE notifications
        SET is_read = 1
        WHERE id = ? AND user_id = ?
      `
    ).run(req.params.id, req.user.id);

    const notification = db
      .prepare("SELECT link FROM notifications WHERE id = ? AND user_id = ?")
      .get(req.params.id, req.user.id);

    res.redirect(notification?.link || "/notifications");
  })
);

router.post(
  "/notifications/read-all",
  requireAuth,
  asyncHandler(async (req, res) => {
    db.prepare(
      `
        UPDATE notifications
        SET is_read = 1
        WHERE user_id = ?
      `
    ).run(req.user.id);

    res.redirect("/notifications");
  })
);

router.get(
  "/applications/:id/resume",
  requireAuth,
  asyncHandler(async (req, res) => {
    const application = db
      .prepare(
        `
          SELECT
            applications.id,
            applications.student_id,
            internships.industry_id,
            student_profiles.resume_path,
            users.full_name
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          JOIN users ON users.id = applications.student_id
          LEFT JOIN student_profiles ON student_profiles.user_id = applications.student_id
          WHERE applications.id = ?
        `
      )
      .get(req.params.id);

    if (!application || !application.resume_path) {
      res.status(404).render("errors/404", { title: "Resume Not Found" });
      return;
    }

    const isAllowed =
      req.user.role === "admin" ||
      req.user.id === application.student_id ||
      req.user.id === application.industry_id;

    if (!isAllowed) {
      setFlash(req, "error", "You do not have permission to access that resume.");
      res.redirect("/");
      return;
    }

    if (!fs.existsSync(application.resume_path)) {
      res.status(404).render("errors/404", { title: "Resume File Missing" });
      return;
    }

    res.download(application.resume_path, `${application.full_name.replace(/\s+/g, "-").toLowerCase()}-resume${application.resume_path.slice(application.resume_path.lastIndexOf("."))}`);
  })
);

module.exports = router;
