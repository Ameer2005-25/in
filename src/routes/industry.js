const express = require("express");
const { db } = require("../db");
const asyncHandler = require("../lib/async-handler");
const { applicationStatuses, internshipStatuses, workModes } = require("../lib/constants");
const { requireRole } = require("../middleware/auth");
const { setFlash } = require("../middleware/flash");
const { logActivity } = require("../services/activity-service");
const { notifyUser } = require("../services/notification-service");

const router = express.Router();

router.use(requireRole("industry"));

router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const profile = db
      .prepare("SELECT * FROM industry_profiles WHERE user_id = ?")
      .get(req.user.id);

    const counts = db
      .prepare(
        `
          SELECT
            COUNT(DISTINCT internships.id) AS internships,
            COUNT(applications.id) AS applicants,
            SUM(CASE WHEN applications.status = 'interview_scheduled' THEN 1 ELSE 0 END) AS interviews,
            SUM(CASE WHEN applications.status = 'applied' THEN 1 ELSE 0 END) AS newApplications
          FROM internships
          LEFT JOIN applications ON applications.internship_id = internships.id
          WHERE internships.industry_id = ?
        `
      )
      .get(req.user.id);

    const internships = db
      .prepare(
        `
          SELECT
            internships.*,
            COUNT(applications.id) AS applicant_count
          FROM internships
          LEFT JOIN applications ON applications.internship_id = internships.id
          WHERE internships.industry_id = ?
          GROUP BY internships.id
          ORDER BY internships.created_at DESC
          LIMIT 5
        `
      )
      .all(req.user.id);

    const latestApplications = db
      .prepare(
        `
          SELECT
            applications.*,
            internships.title,
            users.full_name AS student_name
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          JOIN users ON users.id = applications.student_id
          WHERE internships.industry_id = ?
          ORDER BY applications.updated_at DESC
          LIMIT 5
        `
      )
      .all(req.user.id);

    res.render("industry/dashboard", {
      title: "Industry Dashboard",
      profile,
      counts,
      internships,
      latestApplications
    });
  })
);

router.get(
  "/profile",
  asyncHandler(async (req, res) => {
    const profile = db
      .prepare("SELECT * FROM industry_profiles WHERE user_id = ?")
      .get(req.user.id);

    res.render("industry/profile", {
      title: "Company Profile",
      profile
    });
  })
);

router.post(
  "/profile",
  asyncHandler(async (req, res) => {
    const values = {
      companyName: String(req.body.companyName || "").trim(),
      industry: String(req.body.industry || "").trim(),
      website: String(req.body.website || "").trim(),
      location: String(req.body.location || "").trim(),
      contactPerson: String(req.body.contactPerson || "").trim(),
      description: String(req.body.description || "").trim()
    };

    if (!values.companyName || !values.industry || !values.location) {
      setFlash(req, "error", "Company name, industry, and location are required.");
      res.redirect("/industry/profile");
      return;
    }

    db.prepare(
      `
        UPDATE industry_profiles
        SET
          company_name = ?,
          industry = ?,
          website = ?,
          location = ?,
          contact_person = ?,
          description = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `
    ).run(
      values.companyName,
      values.industry,
      values.website,
      values.location,
      values.contactPerson,
      values.description,
      req.user.id
    );

    logActivity(req.user, "industry.profile.updated");
    setFlash(req, "success", "Company profile updated successfully.");
    res.redirect("/industry/profile");
  })
);

router.get(
  "/internships",
  asyncHandler(async (req, res) => {
    const internships = db
      .prepare(
        `
          SELECT
            internships.*,
            COUNT(applications.id) AS applicant_count
          FROM internships
          LEFT JOIN applications ON applications.internship_id = internships.id
          WHERE internships.industry_id = ?
          GROUP BY internships.id
          ORDER BY internships.created_at DESC
        `
      )
      .all(req.user.id);

    res.render("industry/internships", {
      title: "Manage Internships",
      internships
    });
  })
);

router.get(
  "/internships/new",
  (req, res) => {
    res.render("industry/internship-form", {
      title: "Post Internship",
      internship: null,
      internshipStatuses,
      workModes
    });
  }
);

router.post(
  "/internships/new",
  asyncHandler(async (req, res) => {
    const renderWithError = (message, values) => {
      res.locals.flash = { type: "error", message };
      res.render("industry/internship-form", {
        title: "Post Internship",
        internship: values,
        internshipStatuses,
        workModes
      });
    };

    const values = {
      title: String(req.body.title || "").trim(),
      location: String(req.body.location || "").trim(),
      workMode: String(req.body.workMode || "").trim(),
      industry: String(req.body.industry || "").trim(),
      durationWeeks: Number(req.body.durationWeeks || 0),
      stipend: String(req.body.stipend || "").trim(),
      description: String(req.body.description || "").trim(),
      requirements: String(req.body.requirements || "").trim(),
      applicationDeadline: String(req.body.applicationDeadline || "").trim(),
      status: internshipStatuses.includes(req.body.status) ? req.body.status : "open"
    };

    if (
      !values.title ||
      !values.location ||
      !workModes.includes(values.workMode) ||
      !values.industry ||
      !values.durationWeeks ||
      !values.description ||
      !values.requirements ||
      !values.applicationDeadline
    ) {
      renderWithError("Please fill in all required internship fields.", values);
      return;
    }

    const internshipId = Number(
      db
        .prepare(
          `
            INSERT INTO internships (
              industry_id,
              title,
              location,
              work_mode,
              industry,
              duration_weeks,
              stipend,
              description,
              requirements,
              application_deadline,
              status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `
        )
        .run(
          req.user.id,
          values.title,
          values.location,
          values.workMode,
          values.industry,
          values.durationWeeks,
          values.stipend,
          values.description,
          values.requirements,
          values.applicationDeadline,
          values.status
        ).lastInsertRowid
    );

    logActivity(req.user, "industry.internship.created", { internshipId });
    setFlash(req, "success", "Internship opportunity posted successfully.");
    res.redirect("/industry/internships");
  })
);

router.get(
  "/internships/:id/edit",
  asyncHandler(async (req, res) => {
    const internship = db
      .prepare(
        `
          SELECT *
          FROM internships
          WHERE id = ? AND industry_id = ?
        `
      )
      .get(req.params.id, req.user.id);

    if (!internship) {
      res.status(404).render("errors/404", { title: "Internship Not Found" });
      return;
    }

    res.render("industry/internship-form", {
      title: "Edit Internship",
      internship,
      internshipStatuses,
      workModes
    });
  })
);

router.post(
  "/internships/:id/edit",
  asyncHandler(async (req, res) => {
    const internshipId = Number(req.params.id);
    const internship = db
      .prepare("SELECT id FROM internships WHERE id = ? AND industry_id = ?")
      .get(internshipId, req.user.id);

    if (!internship) {
      res.status(404).render("errors/404", { title: "Internship Not Found" });
      return;
    }

    const values = {
      title: String(req.body.title || "").trim(),
      location: String(req.body.location || "").trim(),
      workMode: String(req.body.workMode || "").trim(),
      industry: String(req.body.industry || "").trim(),
      durationWeeks: Number(req.body.durationWeeks || 0),
      stipend: String(req.body.stipend || "").trim(),
      description: String(req.body.description || "").trim(),
      requirements: String(req.body.requirements || "").trim(),
      applicationDeadline: String(req.body.applicationDeadline || "").trim(),
      status: internshipStatuses.includes(req.body.status) ? req.body.status : "open"
    };

    db.prepare(
      `
        UPDATE internships
        SET
          title = ?,
          location = ?,
          work_mode = ?,
          industry = ?,
          duration_weeks = ?,
          stipend = ?,
          description = ?,
          requirements = ?,
          application_deadline = ?,
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND industry_id = ?
      `
    ).run(
      values.title,
      values.location,
      values.workMode,
      values.industry,
      values.durationWeeks,
      values.stipend,
      values.description,
      values.requirements,
      values.applicationDeadline,
      values.status,
      internshipId,
      req.user.id
    );

    logActivity(req.user, "industry.internship.updated", { internshipId });
    setFlash(req, "success", "Internship updated successfully.");
    res.redirect("/industry/internships");
  })
);

router.post(
  "/internships/:id/delete",
  asyncHandler(async (req, res) => {
    db.prepare(
      `
        UPDATE internships
        SET status = 'archived', updated_at = CURRENT_TIMESTAMP
        WHERE id = ? AND industry_id = ?
      `
    ).run(req.params.id, req.user.id);

    logActivity(req.user, "industry.internship.archived", {
      internshipId: Number(req.params.id)
    });

    setFlash(req, "success", "Internship archived successfully.");
    res.redirect("/industry/internships");
  })
);

router.get(
  "/applications",
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || "").trim();
    const internshipId = String(req.query.internshipId || "").trim();
    const conditions = ["internships.industry_id = ?"];
    const params = [req.user.id];

    if (status) {
      conditions.push("applications.status = ?");
      params.push(status);
    }

    if (internshipId) {
      conditions.push("internships.id = ?");
      params.push(Number(internshipId));
    }

    const applications = db
      .prepare(
        `
          SELECT
            applications.*,
            internships.title,
            internships.location,
            users.full_name AS student_name,
            student_profiles.college,
            student_profiles.degree
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          JOIN users ON users.id = applications.student_id
          LEFT JOIN student_profiles ON student_profiles.user_id = applications.student_id
          WHERE ${conditions.join(" AND ")}
          ORDER BY applications.updated_at DESC
        `
      )
      .all(...params);

    const internships = db
      .prepare(
        `
          SELECT id, title
          FROM internships
          WHERE industry_id = ?
          ORDER BY title ASC
        `
      )
      .all(req.user.id);

    res.render("industry/applications", {
      title: "Applications",
      applications,
      internships,
      filters: { status, internshipId },
      applicationStatuses
    });
  })
);

router.get(
  "/applications/:id",
  asyncHandler(async (req, res) => {
    const application = db
      .prepare(
        `
          SELECT
            applications.*,
            internships.title,
            internships.location,
            internships.work_mode,
            internships.industry,
            internships.duration_weeks,
            internships.stipend,
            users.full_name AS student_name,
            users.email AS student_email,
            student_profiles.headline,
            student_profiles.college,
            student_profiles.degree,
            student_profiles.graduation_year,
            student_profiles.skills,
            student_profiles.location AS student_location,
            student_profiles.phone,
            student_profiles.portfolio_url,
            student_profiles.bio,
            student_profiles.resume_path
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          JOIN users ON users.id = applications.student_id
          LEFT JOIN student_profiles ON student_profiles.user_id = applications.student_id
          WHERE applications.id = ? AND internships.industry_id = ?
        `
      )
      .get(req.params.id, req.user.id);

    if (!application) {
      res.status(404).render("errors/404", { title: "Application Not Found" });
      return;
    }

    const messages = db
      .prepare(
        `
          SELECT
            messages.*,
            users.full_name AS sender_name
          FROM messages
          JOIN users ON users.id = messages.sender_id
          WHERE messages.application_id = ?
          ORDER BY messages.created_at ASC
        `
      )
      .all(application.id);

    res.render("industry/application-show", {
      title: `${application.student_name} - ${application.title}`,
      application,
      messages,
      applicationStatuses
    });
  })
);

router.post(
  "/applications/:id/status",
  asyncHandler(async (req, res) => {
    const status = String(req.body.status || "").trim();
    const interviewAt = String(req.body.interviewAt || "").trim();
    const industryNotes = String(req.body.industryNotes || "").trim();

    if (!applicationStatuses.includes(status)) {
      setFlash(req, "error", "Invalid application status.");
      res.redirect(`/industry/applications/${req.params.id}`);
      return;
    }

    const application = db
      .prepare(
        `
          SELECT
            applications.id,
            applications.student_id,
            internships.title
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          WHERE applications.id = ? AND internships.industry_id = ?
        `
      )
      .get(req.params.id, req.user.id);

    if (!application) {
      res.status(404).render("errors/404", { title: "Application Not Found" });
      return;
    }

    db.prepare(
      `
        UPDATE applications
        SET
          status = ?,
          interview_at = ?,
          industry_notes = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
    ).run(status, interviewAt || null, industryNotes, application.id);

    if (industryNotes) {
      db.prepare(
        `
          INSERT INTO messages (application_id, sender_id, sender_role, body, is_system)
          VALUES (?, ?, 'industry', ?, 1)
        `
      ).run(application.id, req.user.id, `Status update note: ${industryNotes}`);
    }

    await notifyUser(application.student_id, {
      title: `Application status updated to ${status.replace(/_/g, " ")}`,
      body:
        status === "interview_scheduled" && interviewAt
          ? `Your interview for ${application.title} is scheduled for ${interviewAt}.`
          : `Your application for ${application.title} is now marked as ${status.replace(/_/g, " ")}.`,
      link: `/student/applications/${application.id}`,
      emailSubject: `Application update: ${application.title}`
    });

    logActivity(req.user, "industry.application.status-updated", {
      applicationId: application.id,
      status
    });

    setFlash(req, "success", "Application status updated.");
    res.redirect(`/industry/applications/${application.id}`);
  })
);

router.post(
  "/applications/:id/messages",
  asyncHandler(async (req, res) => {
    const body = String(req.body.body || "").trim();

    if (!body) {
      setFlash(req, "error", "Message cannot be empty.");
      res.redirect(`/industry/applications/${req.params.id}`);
      return;
    }

    const application = db
      .prepare(
        `
          SELECT
            applications.id,
            applications.student_id,
            internships.title
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          WHERE applications.id = ? AND internships.industry_id = ?
        `
      )
      .get(req.params.id, req.user.id);

    if (!application) {
      res.status(404).render("errors/404", { title: "Application Not Found" });
      return;
    }

    db.prepare(
      `
        INSERT INTO messages (application_id, sender_id, sender_role, body)
        VALUES (?, ?, 'industry', ?)
      `
    ).run(application.id, req.user.id, body);

    await notifyUser(application.student_id, {
      title: "New message from recruiter",
      body: `You received a new message about ${application.title}.`,
      link: `/student/applications/${application.id}`,
      emailSubject: `Recruiter message: ${application.title}`
    });

    logActivity(req.user, "industry.message.sent", { applicationId: application.id });
    setFlash(req, "success", "Message sent to applicant.");
    res.redirect(`/industry/applications/${application.id}`);
  })
);

module.exports = router;
