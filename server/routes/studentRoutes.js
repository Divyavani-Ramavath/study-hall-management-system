// Student routes. app.js adds them below requireAdmin, so they all need a login.
import { Router } from 'express';
import {
  createStudent,
  deleteStudent,
  getStudent,
  listStudents,
  updateStudent,
} from '../controllers/studentController.js';

const router = Router();

router.get('/', listStudents); // GET /api/students
router.get('/:id', getStudent); // GET /api/students/:id
router.post('/', createStudent); // POST /api/students
router.put('/:id', updateStudent); // PUT /api/students/:id
router.delete('/:id', deleteStudent); // DELETE /api/students/:id

export default router;
