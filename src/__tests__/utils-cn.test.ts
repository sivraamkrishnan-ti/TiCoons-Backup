import { describe, it, expect } from "vitest";
import { cn } from "@/lib/utils";

describe("cn utility function", () => {
  it("should merge class names correctly", () => {
    const result = cn("class1", "class2");
    expect(result).toBe("class1 class2");
  });

  it("should handle conditional classes", () => {
    const result = cn("base", true && "conditional", false && "hidden");
    expect(result).toBe("base conditional");
  });

  it("should handle undefined and null values", () => {
    const result = cn("base", undefined, null, "valid");
    expect(result).toBe("base valid");
  });

  it("should handle empty strings", () => {
    const result = cn("base", "", "valid");
    expect(result).toBe("base valid");
  });

  it("should merge Tailwind classes correctly", () => {
    // twMerge should handle conflicting Tailwind classes
    const result = cn("p-4", "p-2");
    // p-2 should override p-4
    expect(result).toBe("p-2");
  });

  it("should handle arrays of classes", () => {
    const result = cn(["class1", "class2"], "class3");
    expect(result).toBe("class1 class2 class3");
  });

  it("should handle objects with boolean values", () => {
    const result = cn({
      "class1": true,
      "class2": false,
      "class3": true,
    });
    expect(result).toBe("class1 class3");
  });

  it("should handle mixed inputs", () => {
    const result = cn(
      "base",
      ["array1", "array2"],
      { conditional: true, hidden: false },
      "string"
    );
    expect(result).toContain("base");
    expect(result).toContain("array1");
    expect(result).toContain("array2");
    expect(result).toContain("conditional");
    expect(result).toContain("string");
    expect(result).not.toContain("hidden");
  });

  it("should return empty string for no inputs", () => {
    const result = cn();
    expect(result).toBe("");
  });

  it("should handle only falsy values", () => {
    const result = cn(false, null, undefined, "");
    expect(result).toBe("");
  });
});
