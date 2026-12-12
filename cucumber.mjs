export default {
  paths: ["features/**/*.feature"],
  import: ["features/support/**/*.ts", "features/step_definitions/**/*.ts"],
  language: "es",
  format: [
    "pretty",
    "junit:reports/junit-cucumber.xml",
    "html:reports/cucumber-report.html",
    "json:reports/cucumber-report.json"
  ],
  formatOptions: {
    snippetInterface: "async-await"
  }
};
