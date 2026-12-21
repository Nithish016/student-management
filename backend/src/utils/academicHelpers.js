export const DEFAULT_TIERS = [
  { grade: 'A+', minPercentage: 90, maxPercentage: 100, gradePoint: 10, remarks: 'Outstanding' },
  { grade: 'A', minPercentage: 80, maxPercentage: 89.99, gradePoint: 9, remarks: 'Excellent' },
  { grade: 'B+', minPercentage: 70, maxPercentage: 79.99, gradePoint: 8, remarks: 'Very Good' },
  { grade: 'B', minPercentage: 60, maxPercentage: 69.99, gradePoint: 7, remarks: 'Good' },
  { grade: 'C', minPercentage: 50, maxPercentage: 59.99, gradePoint: 6, remarks: 'Above Average' },
  { grade: 'D', minPercentage: 40, maxPercentage: 49.99, gradePoint: 5, remarks: 'Pass' },
  { grade: 'F', minPercentage: 0, maxPercentage: 39.99, gradePoint: 0, remarks: 'Fail' },
];

export const calculateGrade = (
  marksObtained,
  maxMarks,
  passingMarks,
  explicitStatus = null,
  customTiers = null
) => {
  if (explicitStatus === 'ABSENT') {
    return { percentage: 0, grade: 'AB', status: 'ABSENT', gradePoint: 0 };
  }
  const percentage = maxMarks > 0 ? Number(((marksObtained / maxMarks) * 100).toFixed(2)) : 0;
  const passed = marksObtained >= passingMarks;
  const status = passed ? 'PASS' : 'FAIL';

  if (!passed) {
    return { percentage, grade: 'F', status: 'FAIL', gradePoint: 0 };
  }

  const tiers = (Array.isArray(customTiers) && customTiers.length > 0 ? customTiers : DEFAULT_TIERS)
    .slice()
    .sort((a, b) => b.minPercentage - a.minPercentage);

  const matched = tiers.find((t) => percentage >= t.minPercentage && percentage <= t.maxPercentage)
    || tiers.find((t) => percentage >= t.minPercentage);

  return {
    percentage,
    grade: matched?.grade || 'D',
    status,
    gradePoint: matched?.gradePoint ?? 5,
  };
};

export const normalizeUtcDate = (dateInput) => {
  const d = new Date(dateInput);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
};
