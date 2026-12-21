# EduManage — College Management System Architecture

> **Status:** Architecture & Project Structure Ready (Pre-Phase 1)  
> **Scope:** Production MERN College ERP with existing core modules preserved and extended for **MongoDB Atlas**, **Redux Toolkit**, **Timetable Management**, **Assignment Management**, **In-App + Email Notifications (Nodemailer)**, and **PDF Reports (PDFKit)**.

---

## 1. Requirements & Existing Codebase Analysis

### Existing Working Modules (Preserved)
The repository already includes a working MERN baseline that must be preserved (Rule 10):
- **Backend (`backend/`):** Express + Mongoose + JWT + `bcryptjs` + Zod + `helmet` + `cors` + `express-rate-limit`.
  - Models: `User`, `Department`, `Course`, `Subject`, `Faculty`, `Student`, `Attendance`, `Examination`, `Marks`, `Fee`, `FeeStructure`, `Notification`.
  - APIs: `/api/auth`, `/api/departments`, `/api/courses`, `/api/subjects`, `/api/students`, `/api/faculty`, `/api/attendance`, `/api/examinations`, `/api/marks`, `/api/fees`, `/api/notifications`, `/api/analytics`.
- **Frontend (`frontend/`):** React 18 + Vite + Tailwind CSS + shadcn/ui (Radix UI primitives) + React Router + Axios + React Hook Form + Zod + Recharts + Lucide React.
  - Role Layouts: `AdminLayout`, `FacultyLayout`, `StudentLayout`.
  - Pages: Dashboards (Admin, Faculty, Student), Students, Faculty, Departments, Courses & Subjects, Attendance, Examinations & Marks, Fees & Fee Structures, Reports & Analytics, Notifications, Profile & Settings.

### New Requirements & Enhancements to Implement
1. **MongoDB Atlas Database Configuration:**
   - Support Atlas SRV URI (`mongodb+srv://...`) in `backend/.env` (`MONGO_URI`), with graceful connection pooling, startup auto-seeding (`ensureDatabaseSeeded`), and zero credentials exposed to frontend or committed to Git.
2. **Redux Toolkit State Management (`frontend/src/store/`):**
   - Introduce `@reduxjs/toolkit` and `react-redux` for centralized client state (`authSlice`, `notificationsSlice`, `academicSlice`, `uiSlice`) synchronized with Axios API services while keeping existing pages working smoothly.
3. **Timetable Management (`timetables` collection):**
   - Weekly class schedule slots (Department, Course, Semester, Subject, Faculty, Day of Week, Start/End Time, Room/Hall).
   - Server-side conflict detection (prevent overlapping faculty or room bookings on the same day/time).
   - Role views: Admin full CRUD, Faculty "My Teaching Schedule", Student "My Class Timetable".
4. **Assignment Management (`assignments` & `submissions` collections):**
   - Faculty/Admin create assignments per Subject/Course/Semester with instructions, due date, and max marks.
   - Students view pending/submitted assignments and submit work (text response + optional attachment URL/notes) before/after deadline tracking (`SUBMITTED`, `LATE`, `GRADED`).
   - Faculty grade submissions with marks, feedback, and automatic notifications.
5. **Email Notifications (`nodemailer`):**
   - Dedicated `backend/src/services/emailService.js` using Nodemailer SMTP transport configured via `backend/.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`).
   - Triggered on key events (welcome/account creation, exam results published, assignment created/graded, fee invoice issued/payment recorded, admin broadcasts) with non-blocking delivery and graceful skip logging when SMTP env vars are not configured.
6. **PDF Reports (`pdfkit`):**
   - Dedicated `backend/src/services/pdfService.js` streaming formatted PDF documents from Express endpoints:
     - **Student Academic Transcript PDF** (`GET /api/reports/pdf/transcript/:studentId`)
     - **Attendance Report PDF** (`GET /api/reports/pdf/attendance`)
     - **Official Fee Receipt PDF** (`GET /api/fees/:id/receipt/:paymentId/pdf`)
     - **Institutional Summary Report PDF** (`GET /api/reports/pdf/institutional`)

---

## 2. High-Level System Architecture

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Frontend (React + Vite)                      │
│  Tailwind CSS + shadcn/ui + Recharts + React Hook Form + Zod         │
│  Redux Toolkit Store (auth, notifications, academic, ui slices)      │
│  Axios Client (VITE_API_URL only — zero backend secrets)             │
└─────────────────────────────────┬────────────────────────────────────┘
                                  │ HTTPS / REST (Bearer JWT)
                                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                      Backend (Node.js + Express)                     │
│  Helmet + CORS + Rate Limiter + Morgan                               │
│  Middleware: protect (JWT) -> authorize (ADMIN|FACULTY|STUDENT)      │
│              -> validate (Zod) -> Controllers -> Services            │
├──────────────────────┬───────────────────────┬───────────────────────┤
│   Mongoose ODM       │  Email Service        │  PDF Service          │
│   (Models & Indexes) │  (Nodemailer SMTP)    │  (PDFKit Streams)     │
└──────────┬───────────┴──────────┬────────────┴──────────┬────────────┘
           │                      │                       │
           ▼                      ▼                       ▼
   ┌───────────────┐      ┌───────────────┐       ┌───────────────┐
   │ MongoDB Atlas │      │  SMTP Server  │       │ Binary PDF    │
   │  (15 Colls)   │      │  (Email Out)  │       │ Downloads     │
   └───────────────┘      └───────────────┘       └───────────────┘
```

---

## 3. Database Schema Design (MongoDB Atlas)

### Existing Collections (12)
- `users`, `students`, `faculties`, `departments`, `courses`, `subjects`, `attendances`, `examinations`, `marks`, `fees`, `feestructures`, `notifications`

### New Collections (3)

1. **`timetables` (`Timetable.js`)**
   - `department` (ObjectId → `Department`, indexed)
   - `course` (ObjectId → `Course`, indexed)
   - `semester` (Number 1–12, indexed)
   - `subject` (ObjectId → `Subject`, required)
   - `faculty` (ObjectId → `Faculty`, indexed)
   - `dayOfWeek` (`MONDAY` | `TUESDAY` | `WEDNESDAY` | `THURSDAY` | `FRIDAY` | `SATURDAY`)
   - `startTime` (String `HH:mm`), `endTime` (String `HH:mm`)
   - `room` (String, e.g. `Block A-204`)
   - `academicYear` (String, default `2026-2027`)
   - `status` (`ACTIVE` | `CANCELLED`)
   - Compound indexes to accelerate timetable queries and conflict checks.

2. **`assignments` (`Assignment.js`)**
   - `title`, `description`, `instructions`
   - `department` (ObjectId → `Department`), `course` (ObjectId → `Course`, indexed), `subject` (ObjectId → `Subject`, indexed), `semester` (Number)
   - `faculty` (ObjectId → `Faculty`, indexed)
   - `dueDate` (Date, indexed), `maxMarks` (Number, default 100)
   - `attachmentUrl` (String, optional), `status` (`PUBLISHED` | `DRAFT` | `CLOSED`)
   - `createdBy` (ObjectId → `User`)

3. **`submissions` (`Submission.js`)**
   - `assignment` (ObjectId → `Assignment`, indexed)
   - `student` (ObjectId → `Student`, indexed)
   - `content` (String — submission text/notes), `attachmentUrl` (String, optional)
   - `submittedAt` (Date), `status` (`SUBMITTED` | `LATE` | `GRADED`)
   - `marksObtained` (Number, nullable), `feedback` (String), `gradedBy` (ObjectId → `User`), `gradedAt` (Date)
   - Unique compound index `{ assignment: 1, student: 1 }`.

---

## 4. Monorepo Folder Structure

```text
student management/
├── ARCHITECTURE.md
├── README.md
├── .gitignore
├── backend/
│   ├── server.js
│   ├── package.json
│   ├── .env                         # Never committed; holds MONGO_URI, JWT_SECRET, SMTP_*
│   ├── .env.example
│   └── src/
│       ├── config/
│       │   ├── db.js                # Mongoose Atlas connection
│       │   └── env.js               # Validated env vars
│       ├── models/                  # Existing 12 + Timetable.js, Assignment.js, Submission.js
│       ├── validators/              # Existing + timetableValidator.js, assignmentValidator.js
│       ├── middleware/              # authMiddleware.js, validateMiddleware.js, errorMiddleware.js
│       ├── services/                # authService.js, notificationService.js + emailService.js, pdfService.js
│       ├── controllers/             # Existing + timetableController.js, assignmentController.js, pdfReportController.js
│       ├── routes/                  # Existing + timetableRoutes.js, assignmentRoutes.js, pdfReportRoutes.js
│       ├── utils/                   # ApiError, ApiResponse, asyncHandler, pagination, seed, test suites
│       └── app.js
└── frontend/
    ├── index.html
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── .env                         # VITE_API_URL only (no secrets)
    └── src/
        ├── store/                   # Redux Toolkit store
        │   ├── index.js
        │   └── slices/              # authSlice.js, notificationsSlice.js, uiSlice.js
        ├── components/
        │   ├── common/              # PageHeader, StatCard, Pagination, EmptyState, ErrorState, ConfirmDialog
        │   └── ui/                  # shadcn/ui Radix components
        ├── context/                 # AuthContext.jsx, ToastContext.jsx
        ├── hooks/                   # useDebounce.js
        ├── layouts/                 # AdminLayout.jsx, FacultyLayout.jsx, StudentLayout.jsx, DashboardShell.jsx
        ├── pages/
        │   ├── admin/               # AdminDashboard, StudentsPage, FacultyPage, DepartmentsPage, CoursesSubjectsPage
        │   ├── faculty/             # FacultyDashboard
        │   ├── student/             # StudentDashboard
        │   ├── auth/                # LoginPage, RegisterPage
        │   └── shared/              # AttendancePage, ExaminationsPage, FeesPage, ReportsPage, NotificationsPage, SettingsPage + TimetablePage, AssignmentsPage
        ├── routes/                  # ProtectedRoute.jsx
        ├── services/                # api.js, edumanageApi.js
        └── utils/                   # formatters.js
```

---

## 5. Required Dependencies

### Backend (`backend/package.json`)
- **Installed:** `express`, `mongoose`, `jsonwebtoken`, `bcryptjs`, `cors`, `dotenv`, `helmet`, `morgan`, `zod`, `express-rate-limit`
- **To Install (Phase 1):**
  - `nodemailer` — SMTP email notifications
  - `pdfkit` — Server-side PDF generation for receipts & academic/attendance/institutional reports

### Frontend (`frontend/package.json`)
- **Installed:** `react`, `react-dom`, `react-router-dom`, `axios`, `react-hook-form`, `zod`, `@hookform/resolvers`, `recharts`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`, `@radix-ui/*`, `tailwindcss`, `vite`
- **To Install (Phase 1):**
  - `@reduxjs/toolkit` — Centralized state slices and async thunks
  - `react-redux` — React bindings for Redux Toolkit

---

## 6. Security & Environment Variable Rules

- **Backend Secrets (`backend/.env`):** `MONGO_URI` (MongoDB Atlas connection string), `JWT_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. Never returned in API responses or logs.
- **Frontend Variables (`frontend/.env`):** Only `VITE_API_URL` (no secrets, no DB URIs, no SMTP credentials).
- **Authorization:** Every protected endpoint enforces `protect` (JWT verification) + `authorize(...)` (role guard) and scopes query filters by `req.user._id` / Student / Faculty profile.

---

## 7. Phased Development Checklist

- [x] **Phase 0 — Architecture & Structure:** Analyze existing codebase, document architecture, define schemas, prepare folder structure (`frontend/src/store/slices`), and list dependencies.
- [ ] **Phase 1 — Dependencies, MongoDB Atlas & Redux Setup:** Install `nodemailer`, `pdfkit`, `@reduxjs/toolkit`, `react-redux`; configure Atlas URI & SMTP env variables in `backend/.env(.example)`; wire Redux Toolkit store cleanly alongside existing providers.
- [ ] **Phase 2 — Email Notifications & PDF Reports Services:** Implement `emailService.js` (Nodemailer) + integrate email triggers into notifications/exams/fees/assignments; implement `pdfService.js` (PDFKit) + endpoints and frontend download buttons for Transcripts, Attendance Reports, Fee Receipts, and Institutional Summaries.
- [ ] **Phase 3 — Timetable Management Module:** Create `Timetable` model, validator, conflict-checked controller/routes, and responsive weekly Timetable UI for Admin, Faculty, and Student.
- [ ] **Phase 4 — Assignment Management Module:** Create `Assignment` & `Submission` models, validators, controller/routes (create, submit, grade, feedback), notifications, and responsive Assignments UI across all 3 roles.
- [ ] **Phase 5 — End-to-End Verification:** Test all new & existing APIs against MongoDB Atlas, verify Redux Toolkit flows, test PDF downloads & email hooks, run `vite build`, and update `README.md`.
