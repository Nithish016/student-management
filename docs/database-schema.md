# EduManage — MongoDB Database Architecture & Schema Reference

**Database Engine:** MongoDB Atlas (via Mongoose ODM)  
**Database Name:** `edumanage` (`DB_NAME=edumanage`)  
**Connection Variable:** `DATABASE_URL` in `backend/.env`

---

## Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o| STUDENT : "has profile"
    USER ||--o| FACULTY : "has profile"
    DEPARTMENT ||--o{ COURSE : "offers"
    DEPARTMENT ||--o{ FACULTY : "employs"
    DEPARTMENT ||--o| FACULTY : "HOD"
    COURSE ||--o{ SUBJECT : "contains"
    COURSE ||--o{ STUDENT : "enrolls"
    FACULTY ||--o{ SUBJECT : "teaches"
    STUDENT ||--o{ ATTENDANCE : "records"
    SUBJECT ||--o{ ATTENDANCE : "tracked in"
    SUBJECT ||--o{ EXAMINATION : "assessed by"
    EXAMINATION ||--o{ MARKS : "grades"
    STUDENT ||--o{ MARKS : "earns"
    STUDENT ||--o{ FEE : "billed"
    COURSE ||--o{ TIMETABLE : "scheduled"
    SUBJECT ||--o{ TIMETABLE : "scheduled"
    FACULTY ||--o{ TIMETABLE : "assigned"
    SUBJECT ||--o{ ASSIGNMENT : "publishes"
    FACULTY ||--o{ ASSIGNMENT : "creates"
    ASSIGNMENT ||--o{ SUBMISSION : "receives"
    STUDENT ||--o{ SUBMISSION : "submits"
    USER ||--o{ NOTIFICATION : "receives"
```

---

## Collections Reference

### 1. `users` ([User.js](../backend/src/models/User.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `name` | String | Required, trim, 2–100 chars | Full name |
| `email` | String | Required, unique, lowercase | Login identifier |
| `password` (`passwordHash` alias) | String | Required, `select: false` | Bcrypt hashed in `pre('save')` |
| `role` | String | Enum: `ADMIN`, `FACULTY`, `STUDENT`, indexed | RBAC role |
| `isActive` | Boolean | Default `true`, indexed | Account status |
| `avatar` (`profileImage` alias) | String | Default `""` | Profile image URL |
| `lastLogin` | Date | Default `null` | Updated on login |
| `timestamps` | Date | Auto | `createdAt`, `updatedAt` |

### 2. `students` ([Student.js](../backend/src/models/Student.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `user` (`userId` alias) | ObjectId → `User` | Required, unique | Links auth user |
| `studentId` | String | Required, unique, uppercase | e.g. `STU20260001` |
| `rollNumber` | String | Unique, sparse, uppercase | Class roll number |
| `department` (`departmentId` alias) | ObjectId → `Department` | Required, indexed | Allocated department |
| `course` (`courseId` alias) | ObjectId → `Course` | Required, indexed | Enrolled program |
| `academicYear` | String | Default `2026-2027` | Current academic year |
| `semester` | Number | 1–12, indexed | Current semester |
| `section` | String | Uppercase, default `A` | Class section |
| `phone`, `dateOfBirth`, `address` | String / Date | Optional | Personal info |
| `enrollmentDate` (`admissionDate` alias) | Date | Default `Date.now` | Admission date |
| **Compound Indexes** | | `{ department: 1, course: 1, semester: 1, section: 1 }` | Fast roster queries & pagination |

### 3. `faculties` ([Faculty.js](../backend/src/models/Faculty.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `user` (`userId` alias) | ObjectId → `User` | Required, unique | Links auth user |
| `employeeId` (`facultyId` alias) | String | Required, unique, uppercase | e.g. `FAC20260001` |
| `department` (`departmentId` alias) | ObjectId → `Department` | Required, indexed | Allocated department |
| `designation` | String | Required | Academic title |
| `assignedSubjects` | `[ObjectId → Subject]` | Reference array | Subjects taught |

### 4. `departments` ([Department.js](../backend/src/models/Department.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `name` (`departmentName` alias) | String | Required, unique | Department name |
| `code` (`departmentCode` alias) | String | Required, unique, uppercase | e.g. `CSE` |
| `hod` | ObjectId → `Faculty` | Optional | Head of Department |
| `description` | String | Optional | Overview |

### 5. `courses` ([Course.js](../backend/src/models/Course.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `name` (`courseName` alias) | String | Required | Program title |
| `code` (`courseCode` alias) | String | Required, unique, uppercase | e.g. `BTCSE` |
| `department` (`departmentId` alias) | ObjectId → `Department` | Required, indexed | Parent department |
| `durationYears` (`duration` alias) | Number | 1–6 | Duration in years |

### 6. `subjects` ([Subject.js](../backend/src/models/Subject.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `name` (`subjectName` alias) | String | Required | Subject title |
| `code` (`subjectCode` alias) | String | Required, unique, uppercase | e.g. `CS301` |
| `course` (`courseId` alias) | ObjectId → `Course` | Required, indexed | Parent course |
| `semester` | Number | 1–12, indexed | Target semester |
| `credits` | Number | 1–10 | Credit weight |
| `faculty` (`facultyId` alias) | ObjectId → `Faculty` | Indexed | Assigned instructor |

### 7. `attendances` ([Attendance.js](../backend/src/models/Attendance.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `student` (`studentId` alias) | ObjectId → `Student` | Required, indexed | Student |
| `subject` (`subjectId` alias) | ObjectId → `Subject` | Required, indexed | Subject |
| `faculty` (`facultyId` alias) | ObjectId → `Faculty` | Optional | Instructor |
| `date` | Date | Normalized to UTC `00:00:00Z` | Class date |
| `status` | String | `PRESENT`, `ABSENT`, `LATE`, `EXCUSED` | Attendance state |
| `remarks` | String | Optional | Note |
| **Unique Compound Index** | | `{ student: 1, subject: 1, date: 1 }` | **Prevents duplicate attendance** for the same student, subject & date |

### 8. `examinations` ([Examination.js](../backend/src/models/Examination.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `title` (`examName` alias) | String | Required | Exam title |
| `subject` (`subjectId` alias) | ObjectId → `Subject` | Required, indexed | Assessed subject |
| `examType` | String | `MIDTERM`, `FINAL`, `QUIZ`, `PRACTICAL`, `ASSIGNMENT` | Assessment type |
| `date` (`examDate` alias) | Date | Required | Exam date |
| `maxMarks`, `passingMarks` | Number | Required | Scoring bounds |
| `status` | String | `SCHEDULED`, `ONGOING`, `COMPLETED`, `PUBLISHED` | Publication gate |

### 9. `marks` ([Marks.js](../backend/src/models/Marks.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `student` (`studentId` alias) | ObjectId → `Student` | Required, indexed | Student |
| `examination` (`examinationId` alias) | ObjectId → `Examination` | Required, indexed | Assessment |
| `subject` (`subjectId` alias) | ObjectId → `Subject` | Required, indexed | Subject |
| `marksObtained`, `percentage`, `grade` | Number / String | Validated | Auto-graded |
| **Unique Compound Index** | | `{ examination: 1, student: 1 }` | One mark entry per student per exam |

### 10. `fees` ([Fee.js](../backend/src/models/Fee.js)) & `feestructures` ([FeeStructure.js](../backend/src/models/FeeStructure.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `invoiceNumber` | String | Unique, uppercase | e.g. `INV-2026-1001` |
| `student` (`studentId` alias) | ObjectId → `Student` | Required, indexed | Billed student |
| `feeType` | String | `TUITION`, `HOSTEL`, `EXAM`, `LIBRARY`, `LAB`, `TRANSPORT`, `OTHER` | Category |
| `amount` (`totalAmount` alias) | Number | Min 0 | Total billed |
| `paidAmount`, `dueAmount` | Number | Min 0 | `dueAmount` auto-computed (`amount - paidAmount`) |
| `status` (`paymentStatus` alias) | String | `PENDING`, `PARTIAL`, `PAID`, `OVERDUE` | Payment state |
| `payments` (`transactions` alias) | `[PaymentSubdoc]` | Receipt #, method, ref, `verificationSource` | Audit trail |

### 11. `timetables` ([Timetable.js](../backend/src/models/Timetable.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `departmentId`, `courseId`, `subjectId`, `facultyId` | ObjectId Refs | Required, indexed | Class & instructor |
| `semester`, `section` | Number / String | 1–12, default `A` | Target cohort |
| `dayOfWeek` | String | `MONDAY`..`SATURDAY`, indexed | Weekday |
| `startTime`, `endTime` | String | `HH:mm` (24h), `startTime < endTime` | Time window |
| `roomNumber` | String | Required, uppercase | Classroom / Hall |
| **Compound Indexes & Guards** | | `{ facultyId: 1, dayOfWeek: 1, startTime: 1 }`, `{ roomNumber: 1, dayOfWeek: 1, startTime: 1 }`, `{ courseId: 1, semester: 1, section: 1, dayOfWeek: 1, startTime: 1 }` | `pre('save')` & `assertNoConflict()` block overlapping **faculty**, **room**, or **section** slots |

### 12. `assignments` ([Assignment.js](../backend/src/models/Assignment.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `title`, `description` | String | Required | Assignment prompt |
| `subjectId`, `facultyId` | ObjectId Refs | Required, indexed | Subject & creator |
| `dueDate`, `attachmentUrl`, `maxMarks` | Date / String / Number | Required | Deadline & max score |
| `status` | String | `DRAFT`, `PUBLISHED`, `CLOSED` | Visibility |

### 13. `submissions` ([Submission.js](../backend/src/models/Submission.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `assignmentId`, `studentId` | ObjectId Refs | Required, indexed | Assignment & student |
| `submissionUrl`, `content`, `submittedAt` | String / Date | Optional | Student work |
| `marks`, `feedback`, `status` | Number / String | `SUBMITTED`, `LATE`, `GRADED` | Evaluation |
| **Unique Compound Index** | | `{ assignmentId: 1, studentId: 1 }` | One submission per student per assignment |

### 14. `notifications` ([Notification.js](../backend/src/models/Notification.js))
| Field | Type | Constraints / Index | Notes |
| :--- | :--- | :--- | :--- |
| `recipientId` | ObjectId → `User` | Indexed, optional | Direct recipient |
| `title`, `message`, `type` | String | `INFO`, `SUCCESS`, `WARNING`, `ALERT` | Alert payload |
| `isRead` | Boolean | Default `false`, indexed | Direct read state |
| `targetRole`, `recipients`, `readBy` | String / `[ObjectId]` | Indexed | Role & group broadcasts |
| `timestamps` | Date | Auto | `createdAt`, `updatedAt` |

---

## Security & Query Design Notes

- **Password Storage:** Plain-text passwords are never stored or returned. `User.password` (`passwordHash` alias) has `select: false` and is hashed via `bcryptjs` (`genSalt(10)`).
- **Pagination:** All list endpoints use indexed sort keys (`createdAt`, `date`, `dueDate`, `studentId`) with `.skip()` and `.limit()` capped at `100`.
