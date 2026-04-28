const fs = require("fs");
const path = require("path");
const multer = require("multer");

const uploadsDir = path.join(process.cwd(), "storage", "uploads", "resumes");
fs.mkdirSync(uploadsDir, { recursive: true });

const allowedExtensions = new Set([".pdf", ".doc", ".docx"]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase();
    cb(null, `${req.user.id}-${Date.now()}-${safeBase || "resume"}${ext}`);
  }
});

const uploadResume = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExtensions.has(ext)) {
      cb(new Error("Only PDF, DOC, and DOCX files are allowed."));
      return;
    }

    cb(null, true);
  }
});

module.exports = {
  uploadResume,
  uploadsDir
};
