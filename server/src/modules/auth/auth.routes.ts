import { Router } from 'express';
import { z } from 'zod';
import { asyncRoute } from '../../middleware/async';
import { requireAuth } from '../../middleware/auth';
import { signWsToken } from '../../common/security';
import * as service from './auth.service';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8, 'Пароль должен содержать минимум 8 символов'),
  name: z.string().min(2),
  consent: z.literal(true),
});

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

authRouter.post(
  '/register',
  asyncRoute(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const user = await service.register(input.email, input.password, input.name, input.consent);
    res.status(201).json({ message: 'Подтвердите email по ссылке, отправленной на вашу почту', user });
  }),
);

authRouter.get(
  '/verify-email',
  asyncRoute(async (req, res) => {
    await service.verifyEmail(String(req.query.token || ''));
    res.json({ message: 'Email подтверждён' });
  }),
);

authRouter.post(
  '/login',
  asyncRoute(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const result = await service.login(
      input.email,
      input.password,
      req.ip,
      req.get('user-agent') || undefined,
    );
    res.json(result);
  }),
);

authRouter.post(
  '/refresh',
  asyncRoute(async (req, res) => {
    const token = z.string().min(1).parse(req.body?.refreshToken);
    res.json(await service.refresh(token));
  }),
);

authRouter.post(
  '/logout',
  asyncRoute(async (req, res) => {
    const token = z.string().min(1).parse(req.body?.refreshToken);
    await service.logout(token);
    res.json({ message: 'Вы вышли из системы' });
  }),
);

authRouter.post(
  '/forgot-password',
  asyncRoute(async (req, res) => {
    const email = z.string().email().parse(req.body?.email);
    await service.forgotPassword(email);
    res.json({ message: 'Если email зарегистрирован, отправлена ссылка на восстановление' });
  }),
);

authRouter.post(
  '/reset-password',
  asyncRoute(async (req, res) => {
    const input = z.object({ token: z.string().min(1), password: z.string().min(8) }).parse(req.body);
    await service.resetPassword(input.token, input.password);
    res.json({ message: 'Пароль изменён' });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncRoute(async (req, res) => {
    res.json(await service.getMe(req.user!.sub));
  }),
);

authRouter.post(
  '/ws-token',
  requireAuth,
  asyncRoute(async (req, res) => {
    res.json({
      token: signWsToken({ sub: req.user!.sub, role: req.user!.role, status: req.user!.status }),
    });
  }),
);

authRouter.patch(
  '/me',
  requireAuth,
  asyncRoute(async (req, res) => {
    const input = z
      .object({ name: z.string().min(2).optional(), phone: z.string().optional(), about: z.string().optional() })
      .parse(req.body);
    res.json(await service.updateMe(req.user!.sub, input.name, input.phone, input.about));
  }),
);
