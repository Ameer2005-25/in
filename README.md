# Intern Platform

A complete internship connection web application built for the internship project requirements in `Intern Platform.pdf`.

## What this project includes

### Student features
- Student registration and login
- Student profile management
- Resume upload support
- Internship browsing and filtering
- Direct internship applications
- Application status tracking dashboard
- In-app messaging with industries
- Notifications for status updates and interview activity

### Industry features
- Industry registration and login
- Company profile management
- Internship posting, editing, and archiving
- Applicant review dashboard
- Application status updates
- Interview scheduling fields
- Direct messaging with candidates

### Admin features
- Secure admin account
- User management
- Internship moderation
- Report and dispute handling
- Activity monitoring

### Security and privacy support
- Password hashing with `bcryptjs`
- Session-based authentication
- Role-based route protection
- Upload validation for resumes
- Moderation workflows for reported content
- Privacy and security page aligned with GDPR/CCPA-style expectations

### Communication
- In-app notifications
- Optional email notifications through SMTP configuration

## Tech stack

- Node.js
- Express
- EJS templates
- SQLite with `better-sqlite3`
- Session auth
- Multer for resume uploads
- Nodemailer for optional email delivery

## Project structure

```text
src/
  config/
  db/
  lib/
  middleware/
  routes/
  services/
  server.js
views/
public/
storage/        # created automatically at runtime
```

## How to run

1. Install dependencies:

```bash
npm install
```

2. Optionally create a `.env` file from `.env.example`.

3. Start the project:

```bash
npm start
```

4. Open:

```text
http://localhost:3000
```

## Demo accounts

- Admin
  - Email: `admin@internplatform.local`
  - Password: `Admin@123`

- Student
  - Email: `student@internplatform.local`
  - Password: `Student@123`

- Industry
  - Email: `industry@internplatform.local`
  - Password: `Industry@123`

## Environment variables

Use `.env.example` as a guide.

- `PORT`
- `NODE_ENV`
- `SESSION_SECRET`
- `APP_URL`
- `SMTP_HOST`
- `SMTP_PORT`
- `SMTP_USER`
- `SMTP_PASS`
- `SMTP_FROM`

If SMTP values are not configured, email notifications fall back to a safe mock mode and are still stored as in-app notifications.

## Key requirement mapping

- User Registration and Authentication: implemented for students and industries with secure sessions
- Student Features: profile, resume upload, internship search, filters, applications, dashboard, notifications
- Industry Features: company profile, internship posting, application review, interview scheduling, messaging
- Admin Panel: user monitoring, report handling, moderation tools, activity logs
- Notifications and Communication: in-app notifications and optional email delivery
- User Experience and Design: responsive interface for desktop and mobile
- Security and Privacy: hashed passwords, access control, upload validation, privacy guidance

## Notes

- The SQLite database is created automatically inside `storage/intern-platform.sqlite`.
- Seed data is inserted automatically on first run.
- Resume files are stored inside `storage/uploads/resumes`.
- For production deployment, use HTTPS, a stronger session secret, and a production-grade session store.

## Verification completed

- JavaScript syntax check passed with `node --check`
- Server startup smoke test passed with `npm start`
