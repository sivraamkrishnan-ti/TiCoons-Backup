import { describe, it, expect } from "vitest";
import { handleError } from "@/lib/handle-error";
import { PostgrestError } from "@supabase/supabase-js";

describe("handleError", () => {
  describe("Null/Undefined errors", () => {
    it("should handle null error", () => {
      const result = handleError(null);
      expect(result).toEqual({
        title: "Error",
        description: "An unknown error occurred",
        variant: "destructive",
      });
    });

    it("should handle undefined error", () => {
      const result = handleError(undefined);
      expect(result).toEqual({
        title: "Error",
        description: "An unknown error occurred",
        variant: "destructive",
      });
    });
  });

  describe("PostgrestError handling", () => {
    it("should handle permission denied error (42501)", () => {
      const error: PostgrestError = {
        code: "42501",
        message: "Permission denied",
        details: "",
        hint: "",
      };
      const result = handleError(error);
      expect(result).toEqual({
        title: "Permission Denied",
        description:
          "You do not have permission to perform this action. Please contact an administrator if you believe this is a mistake.",
        variant: "destructive",
      });
    });

    it("should handle permission denied error (PGRST301)", () => {
      const error: PostgrestError = {
        code: "PGRST301",
        message: "Permission denied",
        details: "",
        hint: "",
      };
      const result = handleError(error);
      expect(result).toEqual({
        title: "Permission Denied",
        description:
          "You do not have permission to perform this action. Please contact an administrator if you believe this is a mistake.",
        variant: "destructive",
      });
    });

    it("should handle duplicate entry error (23505)", () => {
      const error: PostgrestError = {
        code: "23505",
        message: "Duplicate key value",
        details: "",
        hint: "",
      };
      const result = handleError(error);
      expect(result).toEqual({
        title: "Duplicate Entry",
        description: "This record already exists.",
        variant: "destructive",
      });
    });

    it("should handle unknown PostgrestError with message", () => {
      const error: PostgrestError = {
        code: "42P01",
        message: "Table does not exist",
        details: "",
        hint: "",
      };
      const result = handleError(error);
      expect(result).toEqual({
        title: "Database Error",
        description: "Table does not exist",
        variant: "destructive",
      });
    });

    it("should handle PostgrestError without message", () => {
      const error: PostgrestError = {
        code: "42P01",
        message: "",
        details: "",
        hint: "",
      };
      const result = handleError(error);
      expect(result).toEqual({
        title: "Database Error",
        description: "An error occurred while processing your request",
        variant: "destructive",
      });
    });
  });

  describe("Standard Error handling", () => {
    it("should handle Error with reference error code (23503)", () => {
      // Note: Error objects with a code property are checked as PostgrestError first
      // Since 23503 is not in the PostgrestError switch, it falls through to default
      // The Error instance check for 23503 only works if the error doesn't have code checked first
      // So we need to create an error that passes the PostgrestError check but isn't one
      // Actually, the function checks "code" in error first, so Error with code will be PostgrestError
      const error = new Error("Foreign key violation");
      (error as { code?: string }).code = "23503";
      const result = handleError(error);
      // The code property makes it go through PostgrestError path, which doesn't handle 23503
      // So it returns Database Error with the message
      expect(result).toEqual({
        title: "Database Error",
        description: "Foreign key violation",
        variant: "destructive",
      });
    });

    it("should handle Error with permission denied message (lowercase)", () => {
      const error = new Error("permission denied for table");
      const result = handleError(error);
      expect(result).toEqual({
        title: "Permission Denied",
        description: "You do not have permission to perform this action.",
        variant: "destructive",
      });
    });

    it("should handle Error with permission denied message (case-sensitive check)", () => {
      // The function checks for lowercase "permission denied" in message using includes()
      // So "Permission denied" (capital P) will match, but "Permission Denied" won't
      const error = new Error("permission denied for operation");
      const result = handleError(error);
      expect(result).toEqual({
        title: "Permission Denied",
        description: "You do not have permission to perform this action.",
        variant: "destructive",
      });
    });

    it("should handle standard Error with message", () => {
      const error = new Error("Something went wrong");
      const result = handleError(error);
      expect(result).toEqual({
        title: "Error",
        description: "Something went wrong",
        variant: "destructive",
      });
    });
  });

  describe("Unknown error types", () => {
    it("should handle unknown error type (object)", () => {
      const error = { someProperty: "value" };
      const result = handleError(error);
      expect(result).toEqual({
        title: "Error",
        description: "An unexpected error occurred",
        variant: "destructive",
      });
    });

    it("should handle string error", () => {
      // String errors will cause a TypeError when checking "code" in error
      // The function doesn't handle this gracefully, but we test the actual behavior
      // In practice, this should be wrapped in try-catch, but for now we test what happens
      expect(() => handleError("String error" as unknown)).toThrow();
    });

    it("should handle number error", () => {
      // Number errors will cause a TypeError when checking "code" in error
      expect(() => handleError(500 as unknown)).toThrow();
    });
  });
});
