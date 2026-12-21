import mongoose from 'mongoose';

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const timetableSchema = new mongoose.Schema(
  {
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department is required'],
      index: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Course is required'],
      index: true,
    },
    semester: {
      type: Number,
      required: [true, 'Semester is required'],
      min: 1,
      max: 12,
      index: true,
    },
    section: {
      type: String,
      uppercase: true,
      trim: true,
      default: 'A',
    },
    subjectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Subject',
      required: [true, 'Subject is required'],
    },
    facultyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Faculty',
      required: [true, 'Faculty is required'],
      index: true,
    },
    dayOfWeek: {
      type: String,
      enum: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
      required: [true, 'Day of week is required'],
      index: true,
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      match: [TIME_REGEX, 'Start time must be in HH:mm (24h) format'],
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      match: [TIME_REGEX, 'End time must be in HH:mm (24h) format'],
    },
    roomNumber: {
      type: String,
      required: [true, 'Room number is required'],
      uppercase: true,
      trim: true,
    },
    academicYear: {
      type: String,
      trim: true,
      default: '2026-2027',
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'CANCELLED'],
      default: 'ACTIVE',
      index: true,
    },
  },
  { timestamps: true }
);

// Compound indexes for schedule lookup and conflict detection
timetableSchema.index({ facultyId: 1, dayOfWeek: 1, startTime: 1 });
timetableSchema.index({ roomNumber: 1, dayOfWeek: 1, startTime: 1 });
timetableSchema.index({ courseId: 1, semester: 1, section: 1, dayOfWeek: 1, startTime: 1 });

export const detectTimetableConflict = (candidate, existingSlots = [], excludeId = null) => {
  const newStart = toMinutes(candidate.startTime);
  const newEnd = toMinutes(candidate.endTime);
  if (Number.isNaN(newStart) || Number.isNaN(newEnd) || newStart >= newEnd) {
    const err = new Error('End time must be later than start time.');
    err.statusCode = 400;
    throw err;
  }

  if (candidate.status === 'CANCELLED') return;

  const normalizedRoom = String(candidate.roomNumber || '').toUpperCase().trim();
  const normalizedSection = String(candidate.section || 'A').toUpperCase().trim();
  const academicYear = String(candidate.academicYear || '2026-2027').trim();

  for (const existing of existingSlots) {
    if (excludeId && String(existing._id) === String(excludeId)) continue;
    if (existing.status === 'CANCELLED') continue;
    if (existing.dayOfWeek !== candidate.dayOfWeek) continue;
    if (String(existing.academicYear || '2026-2027').trim() !== academicYear) continue;

    const existingRoom = String(existing.roomNumber || '').toUpperCase().trim();
    const existingSection = String(existing.section || 'A').toUpperCase().trim();

    if (
      String(existing.courseId) === String(candidate.courseId) &&
      Number(existing.semester) === Number(candidate.semester) &&
      existingSection === normalizedSection &&
      String(existing.subjectId) === String(candidate.subjectId) &&
      existing.startTime === candidate.startTime &&
      existing.endTime === candidate.endTime
    ) {
      const err = new Error(
        `Duplicate timetable entry: this subject is already scheduled for Section ${normalizedSection} on ${candidate.dayOfWeek} (${candidate.startTime}-${candidate.endTime}).`
      );
      err.statusCode = 409;
      throw err;
    }

    const exStart = toMinutes(existing.startTime);
    const exEnd = toMinutes(existing.endTime);
    const overlaps = exStart < newEnd && exEnd > newStart;
    if (!overlaps) continue;

    if (String(existing.facultyId) === String(candidate.facultyId)) {
      const err = new Error(
        `Faculty conflict: already scheduled on ${candidate.dayOfWeek} (${existing.startTime}-${existing.endTime}).`
      );
      err.statusCode = 409;
      throw err;
    }
    if (existingRoom === normalizedRoom) {
      const err = new Error(
        `Room conflict: Room ${existingRoom} is already booked on ${candidate.dayOfWeek} (${existing.startTime}-${existing.endTime}).`
      );
      err.statusCode = 409;
      throw err;
    }
    if (
      String(existing.courseId) === String(candidate.courseId) &&
      Number(existing.semester) === Number(candidate.semester) &&
      existingSection === normalizedSection
    ) {
      const err = new Error(
        `Class conflict: Section ${existingSection} already has a class on ${candidate.dayOfWeek} (${existing.startTime}-${existing.endTime}).`
      );
      err.statusCode = 409;
      throw err;
    }
  }
};

timetableSchema.statics.assertNoConflict = async function (candidate, excludeId = null) {
  const newStart = toMinutes(candidate.startTime);
  const newEnd = toMinutes(candidate.endTime);
  if (Number.isNaN(newStart) || Number.isNaN(newEnd) || newStart >= newEnd) {
    const err = new Error('End time must be later than start time.');
    err.statusCode = 400;
    throw err;
  }
  if (candidate.status === 'CANCELLED') return;

  const query = {
    dayOfWeek: candidate.dayOfWeek,
    status: 'ACTIVE',
    academicYear: String(candidate.academicYear || '2026-2027').trim(),
    $or: [
      { facultyId: candidate.facultyId },
      { roomNumber: String(candidate.roomNumber).toUpperCase().trim() },
      {
        courseId: candidate.courseId,
        semester: Number(candidate.semester),
        section: String(candidate.section || 'A').toUpperCase().trim(),
      },
    ],
  };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  const candidates = await this.find(query).lean();
  detectTimetableConflict(candidate, candidates, excludeId);
};

timetableSchema.pre('save', async function (next) {
  try {
    await this.constructor.assertNoConflict(this, this.isNew ? null : this._id);
    next();
  } catch (err) {
    next(err);
  }
});

export const Timetable = mongoose.model('Timetable', timetableSchema);
