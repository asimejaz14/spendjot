import { z } from "zod";

const pin = z
  .string()
  .regex(/^\d{6}$/, "Your PIN must be exactly 6 digits.");

const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9]{7,15}$/, "Please enter a valid phone number.")
  .optional()
  .or(z.literal(""));

export const signupSchema = z
  .object({
    email: z.string().trim().email("Please enter a valid email address."),
    phone,
    display_name: z.string().trim().min(1, "Please enter your name.").max(120),
    pin,
    confirm_pin: z.string(),
  })
  .refine((d) => d.pin === d.confirm_pin, {
    message: "Both PINs must match.",
    path: ["confirm_pin"],
  });

export type SignupValues = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, "Enter your email or phone number."),
  pin,
});

export type LoginValues = z.infer<typeof loginSchema>;

export const forgotPinSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
});

export type ForgotPinValues = z.infer<typeof forgotPinSchema>;

export const resetPinSchema = z
  .object({
    code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code from your email."),
    new_pin: pin,
    confirm_pin: z.string(),
  })
  .refine((d) => d.new_pin === d.confirm_pin, {
    message: "Both PINs must match.",
    path: ["confirm_pin"],
  });

export type ResetPinValues = z.infer<typeof resetPinSchema>;

export const changePinSchema = z
  .object({
    current_pin: pin,
    new_pin: pin,
    confirm_pin: z.string(),
  })
  .refine((d) => d.new_pin === d.confirm_pin, {
    message: "Both new PINs must match.",
    path: ["confirm_pin"],
  });

export type ChangePinValues = z.infer<typeof changePinSchema>;

export const expenseSchema = z.object({
  name: z.string().trim().min(1, "Give this expense a name.").max(120),
  amount: z
    .string()
    .min(1, "Enter an amount.")
    .refine((v) => Number(v) > 0, "Amount must be greater than zero."),
  category_id: z.coerce.number().int().positive("Choose a category."),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  spent_at: z.string().min(1, "Pick a date and time."),
});

export type ExpenseValues = z.infer<typeof expenseSchema>;

const amount = z
  .string()
  .min(1, "Enter an amount.")
  .refine((v) => Number(v) > 0, "Amount must be greater than zero.");

export const loanSchema = z
  .object({
    person: z.string().trim().min(1, "Enter a name.").max(120),
    amount,
    loan_date: z.string().min(1, "Pick a date."),
    due_date: z.string(),
    note: z.string().trim().max(2000),
  })
  // "YYYY-MM-DD" strings compare in date order.
  .refine((d) => !d.due_date || d.due_date >= d.loan_date, {
    message: "The due date can't be before the loan date.",
    path: ["due_date"],
  });

export type LoanValues = z.infer<typeof loanSchema>;

/** `remaining` caps the payment; `loanDate` is the earliest it can have been made. */
export const loanPaymentSchema = (remaining: number, loanDate: string) =>
  z.object({
    amount: amount.refine((v) => Number(v) <= remaining, "That's more than what's left."),
    paid_on: z
      .string()
      .min(1, "Pick a date.")
      .refine((v) => v >= loanDate, "This can't be before the loan date."),
  });

export type LoanPaymentValues = z.infer<ReturnType<typeof loanPaymentSchema>>;
