import { z } from 'zod';

/**
 * POST /api/auth/login (docs/API_CONTRACT.md §1.1)
 */
export const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8).max(128),
});

export type LoginInput = z.infer<typeof loginSchema>;
