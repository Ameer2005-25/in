const express = require("express");
const { db } = require("../db");
const { uploadResume } = require("../config/uploads");
const asyncHandler = require("../lib/async-handler");
const { requireRole } = require("../middleware/auth");
const { setFlash } = require("../middleware/flash");
const { logActivity } = require("../services/activity-service");
const { notifyUser } = require("../services/notification-service");

const router = express.Router();

router.use(requireRole("student"));

router.get(
  "/dashboard",
  asyncHandler(async (req, res) => {
    const profile = db
      .prepare("SELECT * FROM student_profiles WHERE user_id = ?")
      .get(req.user.id);

    const counts = db
      .prepare(
        `
          SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN status = 'under_review' THEN 1 ELSE 0 END) AS under_review,
            SUM(CASE WHEN status = 'interview_scheduled' THEN 1 ELSE 0 END) AS interviews,
            SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS accepted
          FROM applications
          WHERE student_id = ?
        `
      )
      .get(req.user.id);

    const recentApplications = db
      .prepare(
        `
          SELECT
            applications.*,
            internships.title,
            internships.location,
            industry_profiles.company_name
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          WHERE applications.student_id = ?
          ORDER BY applications.updated_at DESC
          LIMIT 5
        `
      )
      .all(req.user.id);

    const recommendedInternships = db
      .prepare(
        `
          SELECT
            internships.*,
            industry_profiles.company_name
          FROM internships
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          WHERE internships.status = 'open'
            AND (
              internships.location = COALESCE(?, internships.location)
              OR internships.industry LIKE ?
            )
          ORDER BY internships.created_at DESC
          LIMIT 4
        `
      )
      .all(profile?.location || null, `%${profile?.skills?.split(",")[0]?.trim() || ""}%`);

    const latestNotifications = db
      .prepare(
        `
          SELECT *
          FROM notifications
          WHERE user_id = ?
          ORDER BY created_at DESC
          LIMIT 5
        `
      )
      .all(req.user.id);

    res.render("student/dashboard", {
      title: "Student Dashboard",
      profile,
      counts,
      recentApplications,
      recommendedInternships,
      latestNotifications
    });
  })
);

router.get(
  "/profile",
  asyncHandler(async (req, res) => {
    const profile = db
      .prepare("SELECT * FROM student_profiles WHERE user_id = ?")
      .get(req.user.id);

    res.render("student/profile", {
      title: "My Profile",
      profile
    });
  })
);

router.post(
  "/profile",
  uploadResume.single("resume"),
  asyncHandler(async (req, res) => {
    const currentProfile = db
      .prepare("SELECT * FROM student_profiles WHERE user_id = ?")
      .get(req.user.id);

    const values = {
      headline: String(req.body.headline || "").trim(),
      college: String(req.body.college || "").trim(),
      degree: String(req.body.degree || "").trim(),
      graduationYear: Number(req.body.graduationYear || 0) || null,
      skills: String(req.body.skills || "").trim(),
      location: String(req.body.location || "").trim(),
      phone: String(req.body.phone || "").trim(),
      portfolioUrl: String(req.body.portfolioUrl || "").trim(),
      bio: String(req.body.bio || "").trim(),
      resumePath: req.file ? req.file.path : currentProfile?.resume_path || null
    };

    if (!values.college || !values.degree || !values.location) {
      setFlash(req, "error", "College, degree, and location are required.");
      res.redirect("/student/profile");
      return;
    }

    db.prepare(
      `
        UPDATE student_profiles
        SET
          headline = ?,
          college = ?,
          degree = ?,
          graduation_year = ?,
          skills = ?,
          location = ?,
          phone = ?,
          portfolio_url = ?,
          bio = ?,
          resume_path = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `
    ).run(
      values.headline,
      values.college,
      values.degree,
      values.graduationYear,
      values.skills,
      values.location,
      values.phone,
      values.portfolioUrl,
      values.bio,
      values.resumePath,
      req.user.id
    );

    logActivity(req.user, "student.profile.updated");
    setFlash(req, "success", "Your profile has been updated.");
    res.redirect("/student/profile");
  })
);

router.post(
  "/internships/:id/apply",
  asyncHandler(async (req, res) => {
    const internshipId = Number(req.params.id);
    const coverLetter = String(req.body.coverLetter || "").trim();

    if (!coverLetter) {
      setFlash(req, "error", "Please include a short cover letter.");
      res.redirect(`/internships/${internshipId}`);
      return;
    }

    const profile = db
      .prepare("SELECT * FROM student_profiles WHERE user_id = ?")
      .get(req.user.id);

    if (!profile || !profile.resume_path) {
      setFlash(req, "error", "Please complete your profile and upload a resume before applying.");
      res.redirect("/student/profile");
      return;
    }

    const internship = db
      .prepare(
        `
          SELECT
            internships.*,
            industry_profiles.company_name
          FROM internships
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          WHERE internships.id = ? AND internships.status = 'open'
        `
      )
      .get(internshipId);

    if (!internship) {
      setFlash(req, "error", "That internship is no longer available.");
      res.redirect("/internships");
      return;
    }

    const existingApplication = db
      .prepare(
        `
          SELECT id
          FROM applications
          WHERE internship_id = ? AND student_id = ?
        `
      )
      .get(internshipId, req.user.id);

    if (existingApplication) {
      setFlash(req, "error", "You have already applied to this internship.");
      res.redirect(`/student/applications/${existingApplication.id}`);
      return;
    }

    const applicationId = Number(
      db
        .prepare(
          `
            INSERT INTO applications (internship_id, student_id, cover_letter)
            VALUES (?, ?, ?)
          `
        )
        .run(internshipId, req.user.id, coverLetter).lastInsertRowid
    );

    await notifyUser(internship.industry_id, {
      title: "New internship application",
      body: `${req.user.full_name} applied for ${internship.title}.`,
      link: `/industry/applications/${applicationId}`,
      emailSubject: `New application for ${internship.title}`
    });

    await notifyUser(req.user.id, {
      title: "Application submitted",
      body: `Your application for ${internship.title} has been submitted successfully.`,
      link: `/student/applications/${applicationId}`,
      emailSubject: `Application submitted: ${internship.title}`
    });

    logActivity(req.user, "student.application.created", {
      internshipId,
      applicationId
    });

    setFlash(req, "success", "Your application has been submitted.");
    res.redirect(`/student/applications/${applicationId}`);
  })
);

router.get(
  "/applications",
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || "").trim();
    const conditions = ["applications.student_id = ?"];
    const params = [req.user.id];

    if (status) {
      conditions.push("applications.status = ?");
      params.push(status);
    }

    const applications = db
      .prepare(
        `
          SELECT
            applications.*,
            internships.title,
            internships.location,
            internships.work_mode,
            internships.application_deadline,
            industry_profiles.company_name
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          WHERE ${conditions.join(" AND ")}
          ORDER BY applications.updated_at DESC
        `
      )
      .all(...params);

    res.render("student/applications", {
      title: "My Applications",
      applications,
      status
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
            internships.id AS internship_id,
            internships.title,
            internships.location,
            internships.work_mode,
            internships.industry,
            internships.duration_weeks,
            internships.stipend,
            internships.application_deadline,
            industry_profiles.company_name,
            users.full_name AS recruiter_name
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          JOIN industry_profiles ON industry_profiles.user_id = internships.industry_id
          JOIN users ON users.id = internships.industry_id
          WHERE applications.id = ? AND applications.student_id = ?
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

    res.render("student/application-show", {
      title: application.title,
      application,
      messages
    });
  })
);

router.post(
  "/applications/:id/messages",
  asyncHandler(async (req, res) => {
    const body = String(req.body.body || "").trim();

    if (!body) {
      setFlash(req, "error", "Message cannot be empty.");
      res.redirect(`/student/applications/${req.params.id}`);
      return;
    }

    const application = db
      .prepare(
        `
          SELECT
            applications.id,
            internships.industry_id,
            internships.title
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          WHERE applications.id = ? AND applications.student_id = ?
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
        VALUES (?, ?, 'student', ?)
      `
    ).run(application.id, req.user.id, body);

    await notifyUser(application.industry_id, {
      title: "New message from applicant",
      body: `${req.user.full_name} sent a message about ${application.title}.`,
      link: `/industry/applications/${application.id}`,
      emailSubject: `New applicant message: ${application.title}`
    });

    logActivity(req.user, "student.message.sent", { applicationId: application.id });
    setFlash(req, "success", "Your message has been sent.");
    res.redirect(`/student/applications/${application.id}`);
  })
);

router.post(
  "/applications/:id/withdraw",
  asyncHandler(async (req, res) => {
    const application = db
      .prepare(
        `
          SELECT
            applications.id,
            applications.status,
            internships.industry_id,
            internships.title
          FROM applications
          JOIN internships ON internships.id = applications.internship_id
          WHERE applications.id = ? AND applications.student_id = ?
        `
      )
      .get(req.params.id, req.user.id);

    if (!application) {
      res.status(404).render("errors/404", { title: "Application Not Found" });
      return;
    }

    if (["accepted", "rejected", "withdrawn"].includes(application.status)) {
      setFlash(req, "error", "This application can no longer be withdrawn.");
      res.redirect(`/student/applications/${application.id}`);
      return;
    }

    db.prepare(
      `
        UPDATE applications
        SET status = 'withdrawn', updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `
    ).run(application.id);

    await notifyUser(application.industry_id, {
      title: "Application withdrawn",
      body: `${req.user.full_name} withdrew their application for ${application.title}.`,
      link: `/industry/applications/${application.id}`,
      emailSubject: `Application withdrawn: ${application.title}`
    });

    logActivity(req.user, "student.application.withdrawn", { applicationId: application.id });
    setFlash(req, "success", "Your application has been withdrawn.");
    res.redirect(`/student/applications/${application.id}`);
  })
);

module.exports = router;
