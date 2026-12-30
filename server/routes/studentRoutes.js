// Student routes. app.js adds them below requireAdmin, so they all need a login.
import { Router } from 'express';
import {
  createStudent,
  deleteStudent,
  getStudent,
  listStudents,
  updateStudent,
} from '../controllers/studentController.js';
import { listStudentFees } from '../controllers/feeController.js';

const router = Router();

router.get('/', listStudents); // GET /api/students
router.get('/:id', getStudent); // GET /api/students/:id
router.get('/:id/fees', listStudentFees); // GET /api/students/:id/fees
router.post('/', createStudent); // POST /api/students
router.put('/:id', updateStudent); // PUT /api/students/:id
router.delete('/:id', deleteStudent); // DELETE /api/students/:id

export default router;
