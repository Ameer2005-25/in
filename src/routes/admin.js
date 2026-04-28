const express = require("express");
const { db } = require("../db");
const asyncHandler = require("../lib/async-handler");
const { internshipStatuses, reportStatuses } = require("../lib/constants");
const { requireRole } = require("../middleware/auth");
const { setFlash } = require("../middleware/flash");
const { logActivity } = require("../services/activity-service");

const router = express.Router();

router.use(requireRole("admin"));

router.get(
  "/dashboard",
  asyncHandler(async (_req, res) => {
    const metrics = {
      students: db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'student'").get().count,
      industries: db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'industry'").get().count,
      openInternships: db.prepare("SELECT COUNT(*) AS count FROM internships WHERE status = 'open'").get().count,
      openReports: db.prepare("SELECT COUNT(*) AS count FROM reports WHERE status = 'open'").get().count
    };

    const recentActivities = db
      .prepare(
        `
          SELECT
            activity_logs.*,
            users.full_name
          FROM activity_logs
          LEFT JOIN users ON users.id = activity_logs.user_id
          ORDER BY activity_logs.created_at DESC
          LIMIT 12
        `
      )
      .all();

    const recentReports = db
      .prepare(
        `
          SELECT
            reports.*,
            users.full_name AS reporter_name
          FROM reports
          JOIN users ON users.id = reports.reporter_id
          ORDER BY reports.created_at DESC
          LIMIT 6
        `
      )
      .all();

    res.render("admin/dashboard", {
      title: "Admin Dashboard",
      metrics,
      recentActivities,
      recentReports
    });
  })
);

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    const role = String(req.query.role || "").trim();
    const status = String(req.query.status || "").trim();
    const query = String(req.query.query || "").trim();
    const conditions = ["users.role != 'admin'"];
    const params = [];

    if (role) {
      conditions.push("users.role = ?");
      params.push(role);
    }

    if (status) {
      conditions.push("users.status = ?");
      params.push(status);
    }

    if (query) {
      conditions.push("(users.full_name LIKE ? OR users.email LIKE ?)");
      const wildcard = `%${query}%`;
      params.push(wildcard, wildcard);
    }

    const users = db
      .prepare(
        `
          SELECT
            users.*,
            student_profiles.college,
            industry_profiles.company_name
          FROM users
          LEFT JOIN student_profiles ON student_profiles.user_id = users.id
          LEFT JOIN industry_profiles ON industry_profiles.user_id = users.id
          WHERE ${conditions.join(" AND ")}
          ORDER BY users.created_at DESC
        `
      )
      .all(...params);

    res.render("admin/users", {
      title: "User Management",
      users,
      filters: { role, status, query }
    });
  })
);

router.post(
  "/users/:id/status",
  asyncHandler(async (req, res) => {
    const status = req.body.status === "suspended" ? "suspended" : "active";
    db.prepare(
      `
        UPDATE users
        SET status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND role != 'admin'
      `
    ).run(status, req.params.id);

    logActivity(req.user, "admin.user.status-updated", {
      userId: Number(req.params.id),
      status
    });

    setFlash(req, "success", "User status updated.");
    res.redirect("/admin/users");
  })
);

router.get(
  "/internships",
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || "").trim();
    const conditions = ["1 = 1"];
    const params = [];

    if (status) {
      conditions.push("internships.status = ?");
      params.push(status);
    }

    const internships = db
      .prepare(
        `
          SELECT
            internships.*,
            industry_profiles.company_name,
            COUNT(applications.id) AS applicant_count
          FROM internships
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          LEFT JOIN applications ON applications.internship_id = internships.id
          WHERE ${conditions.join(" AND ")}
          GROUP BY internships.id
          ORDER BY internships.created_at DESC
        `
      )
      .all(...params);

    res.render("admin/internships", {
      title: "Internship Oversight",
      internships,
      status,
      internshipStatuses
    });
  })
);

router.post(
  "/internships/:id/status",
  asyncHandler(async (req, res) => {
    const status = internshipStatuses.includes(req.body.status) ? req.body.status : "open";
    db.prepare(
      `
        UPDATE internships
        SET status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
    ).run(status, req.params.id);

    logActivity(req.user, "admin.internship.status-updated", {
      internshipId: Number(req.params.id),
      status
    });

    setFlash(req, "success", "Internship status updated.");
    res.redirect("/admin/internships");
  })
);

router.get(
  "/reports",
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || "").trim();
    const conditions = ["1 = 1"];
    const params = [];

    if (status) {
      conditions.push("reports.status = ?");
      params.push(status);
    }

    const reports = db
      .prepare(
        `
          SELECT
            reports.*,
            users.full_name AS reporter_name,
            users.role AS reporter_role
          FROM reports
          JOIN users ON users.id = reports.reporter_id
          WHERE ${conditions.join(" AND ")}
          ORDER BY reports.created_at DESC
        `
      )
      .all(...params);

    res.render("admin/reports", {
      title: "Reports and Disputes",
      reports,
      status,
      reportStatuses
    });
  })
);

router.post(
  "/reports/:id/resolve",
  asyncHandler(async (req, res) => {
    const status = reportStatuses.includes(req.body.status) ? req.body.status : "resolved";
    const adminNotes = String(req.body.adminNotes || "").trim();

    db.prepare(
      `
        UPDATE reports
        SET
          status = ?,
          admin_notes = ?,
          resolved_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
    ).run(status, adminNotes, req.params.id);

    logActivity(req.user, "admin.report.updated", {
      reportId: Number(req.params.id),
      status
    });

    setFlash(req, "success", "Report updated successfully.");
    res.redirect("/admin/reports");
  })
);

router.get(
  "/activities",
  asyncHandler(async (_req, res) => {
    const activities = db
      .prepare(
        `
          SELECT
            activity_logs.*,
            users.full_name
          FROM activity_logs
          LEFT JOIN users ON users.id = activity_logs.user_id
          ORDER BY activity_logs.created_at DESC
          LIMIT 100
        `
      )
      .all();

    res.render("admin/activities", {
      title: "Activity Monitor",
      activities
    });
  })
);

module.exports = router;
