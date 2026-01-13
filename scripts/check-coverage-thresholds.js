#!/usr/bin/env node

/**
 * Coverage Threshold Checker
 * 
 * This script reads the coverage summary and displays whether thresholds are met.
 * It's called after test:coverage to show clear threshold status.
 */

const fs = require("fs");
const path = require("path");

const coverageSummaryPath = path.join(
  process.cwd(),
  "coverage",
  "coverage-summary.json"
);

const thresholds = {
  lines: 60,
  statements: 60,
  functions: 60,
  branches: 60,
};

function checkThresholds() {
  if (!fs.existsSync(coverageSummaryPath)) {
    console.log("\n⚠️  Coverage summary file not found.");
    return;
  }

  try {
    const summary = JSON.parse(fs.readFileSync(coverageSummaryPath, "utf8"));
    const total = summary.total;

    console.log("\n" + "=".repeat(70));
    console.log("📊 COVERAGE THRESHOLD STATUS");
    console.log("=".repeat(70));

    const results = {
      lines: {
        actual: total.lines.pct,
        threshold: thresholds.lines,
        met: total.lines.pct >= thresholds.lines,
      },
      statements: {
        actual: total.statements.pct,
        threshold: thresholds.statements,
        met: total.statements.pct >= thresholds.statements,
      },
      functions: {
        actual: total.functions.pct,
        threshold: thresholds.functions,
        met: total.functions.pct >= thresholds.functions,
      },
      branches: {
        actual: total.branches.pct,
        threshold: thresholds.branches,
        met: total.branches.pct >= thresholds.branches,
      },
    };

    let allMet = true;

    for (const [metric, data] of Object.entries(results)) {
      const status = data.met ? "✅ PASS" : "❌ FAIL";
      const symbol = data.met ? "✓" : "✗";
      console.log(
        `${symbol} ${metric.padEnd(12)}: ${data.actual.toFixed(2)}% (threshold: ${data.threshold}%) ${status}`
      );
      if (!data.met) allMet = false;
    }

    console.log("=".repeat(70));
    if (allMet) {
      console.log("✅ ALL COVERAGE THRESHOLDS MET!");
    } else {
      console.log("❌ SOME COVERAGE THRESHOLDS NOT MET!");
    }
    console.log("=".repeat(70) + "\n");

    process.exit(allMet ? 0 : 1);
  } catch (error) {
    console.error("Error reading coverage summary:", error.message);
    process.exit(1);
  }
}

checkThresholds();
