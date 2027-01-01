import { z } from "zod";

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ message: "Enter a valid email address" }));

export const passwordLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { message: "Enter your password" }).max(72),
  next: z.string().optional(),
});

export const magicLinkSchema = z.object({
  email: emailSchema,
  next: z.string().optional(),
});

export const setPasswordSchema = z
  .object({
    password: z
      .string()
      .min(12, { message: "Use at least 12 characters" })
      .max(72, { message: "Use at most 72 characters" }),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, { message: "Enter your name" }).max(120),
});
