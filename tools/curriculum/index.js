/* Curriculum source of truth for the 2025–2026 “البرمجة والذكاء الاصطناعي” course.
   One module per unit. The build script turns these objects into:
   - supabase/seed_academy_2025_2026.sql (Supabase seed, replay safe)
   - js/data/curriculum-2025-2026.js (local demo content used by the student UI) */
"use strict";

const units = [
  require("./unit-01"),
  require("./unit-02"),
  require("./unit-03"),
  require("./unit-04"),
  require("./unit-05"),
  require("./unit-06"),
  require("./unit-07"),
  require("./unit-08"),
  require("./unit-09"),
  require("./unit-10"),
  require("./unit-11"),
  require("./unit-12")
];

module.exports = { units };
