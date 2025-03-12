import { PostgrestError } from "@supabase/supabase-js";

interface ErrorWithCode extends Error {
  code?: string;
}

export function handleError(error: PostgrestError | Error | unknown): {
  title: string;
  description: string;
  variant: "default" | "destructive";
} {
  if (!error) {
    return {
      title: "Error",
      description: "An unknown error occurred",
      variant: "destructive",
    };
  }

  // Handle PostgrestError
  if ("code" in (error as PostgrestError)) {
    const pgError = error as PostgrestError;

    switch (pgError.code) {
      case "42501":
      case "PGRST301":
        return {
          title: "Permission Denied",
          description:
            "You do not have permission to perform this action. Please contact an administrator if you believe this is a mistake.",
          variant: "destructive",
        };
      case "23505":
        return {
          title: "Duplicate Entry",
          description: "This record already exists.",
          variant: "destructive",
        };
      default:
        return {
          title: "Database Error",
          description:
            pgError.message ||
            "An error occurred while processing your request",
          variant: "destructive",
        };
    }
  }

  // Handle standard Error objects
  if (error instanceof Error) {
    const err = error as ErrorWithCode;

    // Check for specific error codes or messages
    if (err.code === "23503") {
      return {
        title: "Reference Error",
        description:
          "This action cannot be completed because it references non-existent data.",
        variant: "destructive",
      };
    }

    if (err.message.includes("permission denied")) {
      return {
        title: "Permission Denied",
        description: "You do not have permission to perform this action.",
        variant: "destructive",
      };
    }

    return {
      title: "Error",
      description: err.message,
      variant: "destructive",
    };
  }

  // Handle unknown errors
  return {
    title: "Error",
    description: "An unexpected error occurred",
    variant: "destructive",
  };
}
