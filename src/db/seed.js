const bcrypt = require("bcryptjs");

function seedDatabase(db) {
  const existingUsers = db.prepare("SELECT COUNT(*) AS count FROM users").get().count;
  if (existingUsers > 0) {
    return;
  }

  const createUser = db.prepare(
    `
      INSERT INTO users (role, full_name, email, password_hash, status)
      VALUES (?, ?, ?, ?, 'active')
    `
  );

  const createStudentProfile = db.prepare(
    `
      INSERT INTO student_profiles (
        user_id,
        headline,
        college,
        degree,
        graduation_year,
        skills,
        location,
        phone,
        portfolio_url,
        bio
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `
  );

  const createIndustryProfile = db.prepare(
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
  );

  const createInternship = db.prepare(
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
  );

  const createApplication = db.prepare(
    `
      INSERT INTO applications (
        internship_id,
        student_id,
        cover_letter,
        status,
        interview_at,
        industry_notes
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `
  );

  const createMessage = db.prepare(
    `
      INSERT INTO messages (application_id, sender_id, sender_role, body, is_system)
      VALUES (?, ?, ?, ?, ?)
    `
  );

  const createNotification = db.prepare(
    `
      INSERT INTO notifications (user_id, title, body, link, is_read)
      VALUES (?, ?, ?, ?, ?)
    `
  );

  const createActivity = db.prepare(
    `
      INSERT INTO activity_logs (user_id, role, action, metadata)
      VALUES (?, ?, ?, ?)
    `
  );

  const password = (value) => bcrypt.hashSync(value, 10);

  const transaction = db.transaction(() => {
    const adminId = Number(
      createUser.run(
        "admin",
        "Platform Administrator",
        "admin@internplatform.local",
        password("Admin@123")
      ).lastInsertRowid
    );

    const studentId = Number(
      createUser.run(
        "student",
        "Priya Sharma",
        "student@internplatform.local",
        password("Student@123")
      ).lastInsertRowid
    );

    const industryId = Number(
      createUser.run(
        "industry",
        "Rahul Verma",
        "industry@internplatform.local",
        password("Industry@123")
      ).lastInsertRowid
    );

    createStudentProfile.run(
      studentId,
      "Final-year Computer Science student looking for full-stack opportunities",
      "National Institute of Technology",
      "B.Tech Computer Science",
      2026,
      "Node.js, Express, React, SQL, UI Design",
      "Bengaluru",
      "+91 98765 12345",
      "https://portfolio.example.com/priya",
      "Motivated student with strong interest in building user-friendly web platforms."
    );

    createIndustryProfile.run(
      industryId,
      "BrightPath Technologies",
      "Software Development",
      "https://brightpath.example.com",
      "Bengaluru",
      "Rahul Verma",
      "BrightPath builds digital products for education and hiring workflows."
    );

    const internshipOne = Number(
      createInternship.run(
        industryId,
        "Full Stack Developer Intern",
        "Bengaluru",
        "Hybrid",
        "Software Development",
        12,
        "₹20,000 / month",
        "Work with the product team to build and improve student-facing web features.",
        "Knowledge of JavaScript, HTML, CSS, APIs, and SQL basics.",
        "2026-06-30",
        "open"
      ).lastInsertRowid
    );

    createInternship.run(
      industryId,
      "UI/UX Design Intern",
      "Remote",
      "Remote",
      "Design",
      10,
      "₹18,000 / month",
      "Support the design team with dashboard flows, design systems, and user research.",
      "Figma proficiency, visual design fundamentals, and attention to usability.",
      "2026-07-10",
      "open"
    );

    createInternship.run(
      industryId,
      "Data Analytics Intern",
      "Pune",
      "On-site",
      "Analytics",
      16,
      "₹22,000 / month",
      "Build internal reports and dashboards for hiring and internship conversion trends.",
      "Excel, SQL, dashboarding, and data storytelling skills.",
      "2026-07-20",
      "open"
    );

    const applicationId = Number(
      createApplication.run(
        internshipOne,
        studentId,
        "I am excited to contribute to a product that directly helps students discover opportunities.",
        "interview_scheduled",
        "2026-05-02 11:00:00",
        "Strong portfolio and clear communication."
      ).lastInsertRowid
    );

    createMessage.run(
      applicationId,
      industryId,
      "industry",
      "Thanks for applying. We would like to schedule a first-round interview with you.",
      0
    );

    createMessage.run(
      applicationId,
      studentId,
      "student",
      "Thank you. I am available and looking forward to the discussion.",
      0
    );

    createNotification.run(
      studentId,
      "Interview scheduled",
      "Your interview for Full Stack Developer Intern has been scheduled for 02 May 2026, 11:00 AM.",
      `/student/applications/${applicationId}`,
      0
    );

    createNotification.run(
      industryId,
      "New application received",
      "Priya Sharma applied for Full Stack Developer Intern.",
      `/industry/applications/${applicationId}`,
      1
    );

    createActivity.run(
      adminId,
      "admin",
      "seed.admin-created",
      JSON.stringify({ message: "Default admin user created" })
    );

    createActivity.run(
      studentId,
      "student",
      "seed.student-created",
      JSON.stringify({ message: "Demo student created" })
    );

    createActivity.run(
      industryId,
      "industry",
      "seed.industry-created",
      JSON.stringify({ message: "Demo industry created" })
    );
  });

  transaction();
}

module.exports = {
  seedDatabase
};
