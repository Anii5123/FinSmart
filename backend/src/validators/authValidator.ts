import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters long'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long')
});

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(6, 'Password is required'),
  deviceId: z.string().min(1, 'Device identifier is required'),
  os: z.string().min(1, 'OS is required'),
  browser: z.string().min(1, 'Browser is required')
});

export const verify2FASchema = z.object({
  code: z.string().length(6, 'Code must be exactly 6 digits'),
  email: z.string().email('Invalid email address'),
  deviceId: z.string().min(1, 'Device identifier is required'),
  os: z.string().min(1, 'OS is required'),
  browser: z.string().min(1, 'Browser is required')
});
