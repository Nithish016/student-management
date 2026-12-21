import { Router } from 'express';
import {
  getFeeStructures,
  createFeeStructure,
  updateFeeStructure,
  deleteFeeStructure,
  applyFeeStructure,
  getFees,
  getFeeAnalytics,
  createFee,
  recordPayment,
  getPaymentReceipt,
  getPaymentReceiptPdf,
  deleteFee,
} from '../controllers/feeController.js';
import { protect, authorize } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createFeeStructureSchema,
  createFeeSchema,
  recordPaymentSchema,
} from '../validators/operationsValidator.js';

const router = Router();

router.use(protect);

// Fee Structures
router.get('/structures', authorize('ADMIN', 'STUDENT'), getFeeStructures);
router.post('/structures', authorize('ADMIN'), validate(createFeeStructureSchema), createFeeStructure);
router.put('/structures/:id', authorize('ADMIN'), validate(createFeeStructureSchema.partial()), updateFeeStructure);
router.delete('/structures/:id', authorize('ADMIN'), deleteFeeStructure);
router.post('/structures/:id/apply', authorize('ADMIN'), applyFeeStructure);

// Fee Analytics
router.get('/analytics', authorize('ADMIN'), getFeeAnalytics);

// Student Fee Invoices, Ledger & Receipts
router.get('/', authorize('ADMIN', 'STUDENT'), getFees);
router.post('/', authorize('ADMIN'), validate(createFeeSchema), createFee);
router.post('/:id/pay', authorize('ADMIN'), validate(recordPaymentSchema), recordPayment);
router.get('/:id/receipt/:paymentId', authorize('ADMIN', 'STUDENT'), getPaymentReceipt);
router.get('/:id/receipt/:paymentId/pdf', authorize('ADMIN', 'STUDENT'), getPaymentReceiptPdf);
router.delete('/:id', authorize('ADMIN'), deleteFee);

export default router;
