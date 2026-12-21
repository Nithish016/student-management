# EduManage — Student Management System 

EduManage is a full-stack College ERP and Student Management System built with **MongoDB, Express.js, React (Vite), and Node.js**, styled with **Tailwind CSS** and **Shadcn UI** primitives. It implements secure JWT authentication and role-based access control (RBAC) across **Admin**, **Faculty**, and **Student** portals.

---

## Core Modules & Capabilities

1. **Authentication & Role-Based Authorization**
   - JWT authentication with `bcryptjs` password hashing (`$2a$`/`$2b$`), protected API middleware (`protect`, `authorize`), and role-scoped React routes (`ADMIN`, `FACULTY`, `STUDENT`).
   - Student self-registration, login, logout, profile updates, and password changes.
2. **Role-Specific Dashboards**
   - **Admin Executive Dashboard:** Quick actions, live KPIs, department capacity charts (students, faculty, courses), attendance distribution & trend charts, fee collection breakdown, recent activities feed, recent enrollments, and upcoming examinations.
   - **Faculty Portal:** Assigned subjects, assigned student count, subject attendance overview chart, scheduled exams, and recent gradebook entries.
   - **Student Portal:** Attendance percentage, average exam score, pending fees, subject-wise attendance bars, and academic score trends.
3. **Student & Faculty Management**
   - Full CRUD with collision-safe unique IDs (`STUYYYYXXXX`, `FACYYYYXXXX`), department & course allocation, faculty subject assignment, search, sorting, multi-filter support, pagination, and 360° profile modals.
4. **Department, Course & Subject Management**
   - Full CRUD for Departments (with HOD assignment), Degree Courses, and Semester Subjects linked to Faculty.
5. **Attendance Management**
   - Bulk daily class attendance marking (`PRESENT`, `ABSENT`, `LATE`, `EXCUSED`), individual record updates, date-range logs, class attendance reports (with CSV export), and student subject-wise percentage tracking.
6. **Examination & Marks Management**
   - Exam scheduling, editing, and **Result Publishing** (notifies students; students only see marks for `PUBLISHED` exams).
   - Bulk gradebook entry with live percentage, letter grade (`A+` to `F`, `AB`), and pass/fail computation, plus Performance Analytics charts.
7. **Fee Management & Financial Reports**
   - Reusable **Fee Structures** per department/course/semester with 1-click bulk invoice generation.
   - Student-wise invoices, paid/pending tracking, Admin-verified manual payment recording (`MANUAL_ADMIN_ENTRY`), printable/downloadable official receipts, student-wise ledger CSV export, and fee analytics charts.
   - *(Note: Online payment gateway checkout such as Stripe/Razorpay is intentionally not mocked; self-service student payment confirmation is disabled unless a live gateway is integrated.)*
8. **Reports, Notifications & Settings**
   - Cross-departmental analytics with CSV exports, low-attendance (<75%) alerts, role-targeted notifications with unread counters, and user profile/security settings.

---

## Project Structure

```text
student management/
├── backend/
│   ├── src/
│   │   ├── config/          # Environment loader & MongoDB Mongoose connection
│   │   ├── controllers/     # MVC controllers
│   │   ├── middleware/      # JWT protect, RBAC authorize, Zod validate, error handler
│   │   ├── models/          # 12 Mongoose schemas (users, students, faculty, departments, courses, subjects, attendance, examinations, marks, fees, feestructures, notifications)
│   │   ├── routes/          # Express REST API routers
│   │   ├── services/        # Auth & notification business logic
│   │   ├── utils/           # ApiError, ApiResponse, pagination, seed, E2E test suites
│   │   ├── validators/      # Zod validation schemas
│   │   └── app.js           # Express application
│   ├── server.js
│   ├── .env
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── common/      # PageHeader, StatCard, Pagination, EmptyState, ErrorState, ConfirmDialog
│   │   │   └── ui/          # Shadcn UI primitives (Button, Card, Dialog, Table, Tabs, etc.)
│   │   ├── context/         # AuthContext, ToastContext
│   │   ├── hooks/           # useDebounce
│   │   ├── layouts/         # AdminLayout, FacultyLayout, StudentLayout, DashboardShell
│   │   ├── lib/             # Tailwind cn utility
│   │   ├── pages/           # Auth, Admin, Faculty, Student & Shared module pages
│   │   ├── routes/          # ProtectedRoute & role redirect helpers
│   │   ├── services/        # Axios instance & API modules
│   │   └── utils/           # Formatters & CSV export
│   ├── .env
│   └── package.json
├── .gitignore
└── README.md
```

---

## Prerequisites

- **Node.js** v18+ (tested on Node v26.14.0)
- **MongoDB** running locally at `mongodb://127.0.0.1:27017/` (or a MongoDB Atlas URI)

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Default / Example | Description |
| :--- | :--- | :--- |
| `PORT` | `5000` | Express API server port |
| `NODE_ENV` | `development` | Environment mode (`development` or `production`) |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/edumanage` | MongoDB connection string |
| `JWT_SECRET` | `your_super_secret_jwt_key_here` | Secret key used to sign JWT tokens |
| `JWT_EXPIRES_IN` | `7d` | JWT expiration duration |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |

### Frontend (`frontend/.env`)

| Variable | Default / Example | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://localhost:5000/api` | Backend REST API base URL |

---

## Installation, Database Setup & Running

### 1. Start MongoDB

Ensure your local MongoDB instance is running on `mongodb://localhost:27017/`.

### 2. Backend Setup & Seed

```bash
cd backend
npm install
npm run seed
npm run dev
```

The backend API will run on `http://localhost:5000` (health check: `GET /api/health`).

### 3. Frontend Setup

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

To build the frontend for production:

```bash
cd frontend
npm run build
```

---

## Demo Login Credentials (Seeded)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@edumanage.edu` | `Password@123` |
| **Faculty** | `faculty@edumanage.edu` | `Password@123` |
| **Student** | `student@edumanage.edu` | `Password@123` |

---

## Running End-to-End API & Integration Tests

With MongoDB running on `mongodb://localhost:27017/`:

```bash
cd backend
npm test
```

This runs all four integration suites:
- `testAuth.js` — Registration, bcrypt hashing, JWT middleware, login/logout, password updates, RBAC matrix
- `testPeople.js` — Student & Faculty CRUD, unique IDs, profiles, search/sort/pagination, subject assignment
- `testAcademics.js` — Attendance bulk mark/update/reports, exams, bulk marks, grade calculation, publishing & analytics
- `testApi.js` — Full REST CRUD across departments, courses, subjects, fee structures, receipts, notifications, validation/404 handling, and institutional reports
  ## 👤 Author & Credits
- **Developed by**: **Gubba Nithish** ❤️
