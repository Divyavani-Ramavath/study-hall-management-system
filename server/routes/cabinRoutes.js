// Cabin routes. app.js adds them below requireAdmin, so they all need a login.
import { Router } from 'express';
import {
  createCabin,
  deleteCabin,
  getCabin,
  listCabins,
  updateCabin,
} from '../controllers/cabinController.js';

const router = Router();

router.get('/', listCabins); // GET /api/cabins
router.get('/:id', getCabin); // GET /api/cabins/:id
router.post('/', createCabin); // POST /api/cabins
router.put('/:id', updateCabin); // PUT /api/cabins/:id
router.delete('/:id', deleteCabin); // DELETE /api/cabins/:id

export default router;
