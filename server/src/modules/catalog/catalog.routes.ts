import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute } from '../../middleware/async';
import { notFound } from '../../common/errors';
import * as service from './catalog.service';

export const catalogRouter = Router();

const querySchema = z.object({
  species: z.string().trim().min(2).optional(),
  breedId: z.string().uuid().optional(),
  sex: z.enum(['MALE', 'FEMALE', 'UNKNOWN']).optional(),
  regionId: z.string().uuid().optional(),
  ageFrom: z.coerce.number().int().min(0).optional(),
  ageTo: z.coerce.number().int().min(0).optional(),
  q: z.string().trim().min(2).max(200).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursorAt: z.string().datetime().optional(),
  cursorId: z.string().uuid().optional(),
}).refine((data) => data.ageFrom === undefined || data.ageTo === undefined || data.ageFrom <= data.ageTo, {
  message: 'ageFrom должен быть не больше ageTo',
});

catalogRouter.get(
  '/',
  asyncRoute(async (req, res) => {
    const query = querySchema.parse(req.query);
    res.json(await service.searchCatalog(query));
  }),
);

catalogRouter.get(
  '/:id',
  asyncRoute(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const pet = await service.getPublicPet(id);
    if (!pet) throw notFound('Публичная анкета не найдена');
    res.json(pet);
  }),
);
