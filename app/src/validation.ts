const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MIN_PASSWORD_LENGTH = 8;

export type FieldErrors = Partial<Record<"email" | "password" | "repeatPassword", string>>;

export function validateEmail(email: string): string | undefined {
  if (email.trim() === "") {
    return "Please enter your e-mail";
  }
  if (!EMAIL_PATTERN.test(email.trim())) {
    return "Please enter a valid e-mail";
  }
  return undefined;
}

export function validatePassword(password: string): string | undefined {
  if (password === "") {
    return "Please enter your password";
  }
  return undefined;
}

export function validateNewPassword(password: string): string | undefined {
  if (password === "") {
    return "Please enter a password";
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  return undefined;
}

export function validateRepeatPassword(password: string, repeatPassword: string): string | undefined {
  if (repeatPassword === "") {
    return "Please repeat your password";
  }
  if (repeatPassword !== password) {
    return "Passwords do not match";
  }
  return undefined;
}

export function hasErrors(errors: FieldErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}
