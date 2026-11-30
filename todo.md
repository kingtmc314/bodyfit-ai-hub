# BodyFit AI Hub — Project TODO

## Core Infrastructure
- [x] Project scaffold: React 19 + Tailwind 4 + Express + tRPC + Drizzle + Supabase PostgreSQL
- [x] Manus OAuth login
- [x] Account merging: all OAuth providers (Google, GitHub, Manus) for kingsleytsemc314@gmail.com → same user row (ID 2)
- [x] Duplicate user row (ID 13) deleted from database
- [x] HK timezone (UTC+8) used throughout: all dates stored as UTC, displayed in HK time
- [x] i18n: Traditional Chinese / English toggle
- [x] Dark/light theme toggle
- [x] Responsive sidebar navigation (desktop + mobile hamburger)
- [x] Version number displayed in sidebar footer

## Owner-Only Write Access (v2.7.0+)
- [x] ownerProcedure in server/_core/trpc.ts: checks ctx.user.role === 'admin'
- [x] All mutation procedures use ownerProcedure
- [x] useIsOwner() hook in client/src/contexts/OwnerContext.tsx
- [x] Read-only banner shown to non-owner visitors
- [x] Login button shown to unauthenticated visitors (sidebar + banner)
- [x] All Add/Edit/Delete/Save buttons hidden for non-owner visitors across all pages

## Nutrition Page
- [x] Log meals with calories, protein, carbs, fat
- [x] Daily macro progress rings
- [x] Weekly calorie intake bar chart (HK timezone)
- [x] getMealLogs uses HK midnight boundaries
- [x] Workout calories burned deducted from daily net balance
- [x] Net calorie balance card (intake - burned)

## Workout Page
- [x] Start/finish workout session with gym name
- [x] Add exercises from built-in library + custom exercises
- [x] Per-exercise set tracking (reps × weight)
- [x] Total volume per exercise shown in session card header
- [x] Live calories estimate shown in active session header
- [x] Calories burned shown in workout history cards (orange badge)
- [x] AI exercise analysis (analyzeExercise procedure + Sparkles button per exercise)
- [x] Session duration calculated on finish
- [x] Custom exercise creation with muscle group + equipment tags
- [x] Custom exercises show muscle/equipment badges in session
- [x] Fix: exerciseId nullable in workout_sets (allows built-in exercises without DB row)
- [x] Fix: Add Exercise dialog clears search when opened

## Running Page
- [x] Log runs with distance, pace, duration, HR, calories, cadence
- [x] Screenshot import (Garmin/Strava/NRC) via AI extraction
- [x] Shoe tracking (add/edit/retire/delete)
- [x] Race tracking (upcoming + past races)
- [x] Running stats and charts

## Steps Page
- [x] Daily step count logging
- [x] Weekly steps chart
- [x] Stair/floor tracking

## Body Composition Page
- [x] Weight, body fat %, muscle mass logging
- [x] Progress charts

## Heart Rate Page
- [x] Resting HR and max HR logging
- [x] HR history chart

## Sleep Page
- [x] Sleep duration, quality, bedtime/wake time logging
- [x] Sleep history chart

## Supplements Page
- [x] Supplement tracking (name, dose, frequency)
- [x] Purchase log

## Medical Page
- [x] Medical conditions and notes

## Progress Photos Page
- [x] Photo upload and gallery
- [x] Before/after comparison

## Goals Page
- [x] Set and track fitness goals (weight, body fat, muscle, HR, sleep, calories)
- [x] Goal progress rings on Dashboard

## Dashboard Page
- [x] Today's calorie summary
- [x] Weekly calorie chart (HK timezone)
- [x] Streak counter
- [x] Quick stats cards (weight, sleep, HR)
- [x] Goal progress section
- [x] Recent workout sessions

## Trends / Charts Page
- [x] Body composition trends (weight, body fat, muscle)
- [x] Sleep trends
- [x] HR trends
- [x] Calorie trends
- [x] Workout volume trends
- [x] All charts use HK timezone date labels (AT TIME ZONE 'Asia/Hong_Kong')

## Insights Page
- [x] AI health analysis (invokeLLM)

## Import Page
- [x] CSV import for historical data (Garmin/Apple Health)
- [x] Image/screenshot import with AI extraction

## HK Timezone Fixes
- [x] calorieHistory date grouping uses AT TIME ZONE 'Asia/Hong_Kong'
- [x] bodyHistory, sleepHistory, heartRateHistory, workoutHistory use daysAgoHK + HK timezone
- [x] Nutrition.tsx weekChartData uses toHKDateString
- [x] Dashboard.tsx weekCalories uses toHKDateString
- [x] Trends.tsx uses formatHKChartDate
- [x] getMealLogs/getMealLogsRange use HK midnight boundaries (UTC+8)

## v2.9.0 Changes (2026-05-31)
- [x] Delete duplicate user row ID 13 (same email as owner ID 2)
- [x] Add Login button for unauthenticated visitors (sidebar + read-only banner)
- [x] Comprehensive todo.md audit and cleanup
- [x] Bump version to v2.9.0
- [x] All 35 tests pass

## v3.1.0 Changes (2026-05-31)
- [x] Remove all login/auth guards - all pages publicly visible (OwnerContext always returns isOwner=true)
- [x] Add tRPC procedure `dashboard.getDailyCaloriesBurned` aggregating workout, running, steps/stairs calories
- [x] Update Dashboard hero card to show net calories (intake minus burned) with breakdown
- [x] Add today's exercise summary card on Dashboard showing workout/running/steps calories burned
- [x] Add floating FAB quick-add button on Dashboard (log food, log workout, log weight, log sleep)

## v3.3.0 Planned Features
- [x] Steps calorie backfill: server procedure to recalculate calories for steps records with 0 calories using date-specific body weight
- [x] Steps page: add "重新計算卡路里" button to trigger backfill
- [x] Running page: add pace zone distribution bar chart (5 zones)
- [x] Running page: add heart rate zone analysis chart (5 HR zones)
- [x] Dynamic TDEE calorie target: adjust daily calorie goal based on exercise burned (BMR + activity + exercise)
- [x] Dashboard net calorie card: show TDEE-adjusted target instead of fixed 2000 kcal

## v3.3.1 Bug Fix (2026-05-31)
- [x] Fix supplements update SQL error: explicitly destructure known fields instead of spreading `...rest` which could include `userId` in SET clause

## v3.3.2 Bug Fix (2026-06-01)
- [x] Fix supplements add/update: empty string "" passed to PostgreSQL date columns (purchaseDate, expiryDate) causes "Failed query" — convert empty strings to null in backend and to undefined in frontend payload

## v3.4.0 Changes (2026-06-01)
- [x] Update version to v3.4.0
- [x] Fix Medical: endDate/followUpDate empty string → null/undefined in backend and frontend
- [x] Fix Running shoes: purchaseDate/retirementDate/firstUseDate already handled correctly in frontend (|| undefined)
- [x] Steps calorie backfill: confirmed working (dev server was temporarily down, all 4 records now have calories)
- [x] Fix TypeScript errors: runningLogs.userId does not exist → removed userId filter (single-user app)
- [x] Fix Workout finishSession: add totalVolume and exerciseCount to return value

## v3.4.2 Sleep restingHr Fix (2026-06-01)
- [x] Fix sleep add/update/bulkImport: restingHr was destructured as _rhr and discarded, never stored in DB
- [x] Confirmed HRV values (59-61ms) are real Garmin data, not a display bug

## v3.4.1 TypeScript Fix (2026-06-01)
- [x] Fix api/index.ts: add explicit Request/Response types to Express route handlers to fix Vercel TypeScript warnings
- [x] Add api/**/* to tsconfig.json include so local tsc also checks api/ directory
- [x] Fix server/routers.ts updateShoe: date fields empty string → null in backend raw SQL

## v3.4.3 CSV/Image Import Field Fixes (2026-06-01)
- [x] Fix CSV import sleep: restingHr was stored as notes text instead of restingHr DB column
- [x] Fix imageImport.save sleep: restingHr field was missing from schema and DB insert
- [x] Update version to v3.4.3 in AppLayout sidebar

## v3.4.4 Supplement Stock History Fix (2026-06-01)
- [x] Fix 庫存記錄 showing 0 records: addLog now writes intake adjustment to supplement_stock_adjustments
- [x] Fix deleteLog: also writes intake_reversal adjustment to supplement_stock_adjustments
- [x] Update version to v3.4.4 in AppLayout sidebar

## v3.4.5 Supplement Log Edit Feature (2026-06-01)
- [x] Add updateLog procedure to supplements router (with stock adjustment on quantity change)
- [x] Add Edit button (pencil icon) to intake log table rows
- [x] Add Edit Log dialog with date, quantity, time of day, notes fields
- [x] Fix deleteLog to also invalidate stockHistory cache
- [x] Update version to v3.4.5 in AppLayout sidebar

## v3.5.0 Supplement Enhancements (2026-06-01)
- [x] Backend: bulkLogToday procedure — log all active supplements with today's schedule in one call
- [x] Backend: backfillStockHistory procedure — rebuild stock adjustments from existing intake logs
- [x] Frontend: 今日計劃 tab — add 一鍵全部記錄 button
- [x] Frontend: 庫存記錄 tab — color-coded type labels (進食/補貨/手動/修改/還原)
- [x] Frontend: 庫存記錄 tab — add 回填歷史庫存記錄 button
- [x] Update version to v3.5.0

## v3.5.1 Chinese Filename Upload Fix (2026-06-01)
- [x] Fix storage.ts normalizeKey: percent-encode non-ASCII chars in all path segments so Forge presign never rejects Chinese filenames
- [x] Fix uploadAttachment in routers.ts: use safe ASCII-only storage key (nanoid + ext), keep original Chinese filename in DB for display
- [x] Update version to v3.5.1

## v3.5.2 Sleep Dialog Missing Fields Fix (2026-06-01)
- [x] Add bedtime and waketime fields to sleep add/update backend procedures (routers.ts)
- [x] Add 就寢時間 and 起床時間 time inputs to Sleep dialog UI
- [x] Populate bedtime/waketime when opening edit dialog from table row
- [x] Pass bedtime/waketime in handleSubmit payload
- [x] Update version to v3.5.2

## v3.5.3 Nutrition Chart Date Fix (2026-06-01)
- [x] Fix addMealLog: date input was ignored, loggedAt used defaultNow() (UTC time), causing chart grouping to assign HK records to wrong day
- [x] Fix: extract date from input, set loggedAt = HK noon UTC (date + T12:00:00+08:00)
- [x] Backfill: ran SQL to fix all 15 existing meal_logs records (set loggedAt to HK noon of createdAt date)
- [x] Update version to v3.5.3

## v3.5.4 Meal Log Date Field Migration (2026-06-01)
- [x] Schema: add logDate date column to meal_logs, keep loggedAt for backward compat
- [x] Migration: backfill logDate from loggedAt (HK date)
- [x] Routers: update getMealLogs, getMealLogsRange, addMealLog, updateMealLog, calorieHistory to use logDate
- [x] Frontend: add date picker to Log Meal dialog (defaults to selectedDate)
- [x] Frontend: add date picker to Edit Meal dialog (pre-filled from record date)
- [x] Update version to v3.5.4

## v3.5.5 Nutrition Date Improvements (2026-06-01)
- [x] Fix Trends Nutrition chart: use logDate instead of loggedAt for grouping (already fixed in v3.5.4 backend)
- [x] Add prev/next day navigation buttons in Nutrition page header
- [x] Fix Dashboard weekly calorie chart: use logDate instead of loggedAt for grouping
- [x] Update version to v3.5.5

## v3.6.0 User Profile & Mifflin-St Jeor TDEE (2026-06-02)
- [x] Schema: add user_profile table (userId, height, birthYear, gender, createdAt, updatedAt)
- [x] Migration: create user_profile table in DB
- [x] Router: add profile.get and profile.upsert procedures
- [x] Router: update dashboardRouter TDEE to use Mifflin-St Jeor formula (9.99×weight + 6.25×height - 4.92×age + genderOffset)
- [x] Frontend: add Personal Profile section in Goals page (height, birth year, gender)
- [x] Frontend: show BMR formula preview when all profile fields are filled
- [x] Update version to v3.6.0

## v3.6.1 Sleep Chart Y-Axis + Supplement Intake Time Fix (2026-06-02)
- [x] Reverse Y axis on sleep window chart (bedtime on top, waketime on bottom)
- [x] Add/fix intake time (進食時間) field in supplement add/edit dialog
- [x] Add dailyDose (每日劑量) field to supplement add/edit dialog
- [x] Update version to v3.6.1

## v3.6.2 Supplement Card Badge + Sleep Duration Line (2026-06-02)
- [x] Supplement inventory cards: show timeOfDay label + dailyDose badge (e.g. 「早上 · 2粒/日」)
- [x] Sleep window chart (Trends.tsx): overlay sleep duration (hours) as a secondary line using right Y axis
- [x] Update version to v3.6.2

## v3.6.3 Chart/Workout/HR Fixes (2026-06-05)
- [x] Sleep window chart: reverse Y-axis tick labels so earlier times appear at top (bedtime ~22:00 at top, waketime ~07:00 lower)
- [x] Workout log: add cardio machine exercise types (bike/cycling machine, treadmill, stair climber/elliptical, rowing machine)
- [x] Heart rate management table: add HRV column showing sleep HRV value (from sleep_logs via hrHistory map)
- [x] Fix Nutrition.tsx TS errors: fiber field in updateMealLog schema, todayHKString() calls
- [x] Update version to v3.6.3

## v3.6.4 Cardio Fields (2026-06-05)
- [x] DB schema: add avgHr (integer), calories (integer) columns to workout_sets table (duration/distance already existed)
- [x] Migration: applied SQL ALTER TABLE for new columns
- [x] tRPC: updated addSet and updateSet procedures to accept avgHr, calories, distance fields
- [x] UI: detect cardio exercises (muscleGroup==='cardio') and show duration/distance/avgHr/calories fields instead of weight/reps
- [x] History display: show cardio fields in set history rows
- [x] Update version to v3.6.4

## v3.6.5 Dashboard Cardio Calories (2026-06-05)
- [x] tRPC dashboard procedure: added CARDIO_EXERCISE_NAMES list and joined workout_sets to sum cardio calories for today
- [x] Dashboard UI: added 有氧卡路里 card (orange) to exercise summary grid (now 4 columns), shows kcal + duration in minutes
- [x] Update version to v3.6.5
- [x] Trends: add cardio history chart (weekly/monthly calories burned from cardio sets)
- [x] Blood pressure: schema, tRPC procedures, UI page with log and chart
- [x] AI health analysis: use all connected data (workout, sleep, heart rate, nutrition, supplements, blood pressure) for comprehensive analysis

## v3.7.0 Multi-Feature (2026-06-05)
- [x] Workout exercise library: add Cardio sub-tab to separate cardio machines from strength exercises
- [x] Medical records: fix attachment 404 error (use signed URLs from storage)
- [x] Supplements daily plan: add one-tap "log all" button per time slot
- [x] Workout set dialog: add lbs/kg toggle for weight input
- [x] Trends: add cardio history chart (weekly/monthly calories) to workout tab
- [x] Blood pressure: add DB table (blood_pressure_logs), tRPC CRUD router, BloodPressure.tsx page with chart
- [x] AI health analysis: expanded data context to include running, steps, supplements, blood pressure, goals, body composition, cardio sets
- [x] Update version to v3.7.0

## v3.7.1 Bug Fix (2026-06-05)
- [x] Fix workout set log: when weightUnit==='lbs', convert to kg before saving to DB (was saving raw lbs value as kg)
- [x] Update version to v3.7.1

## v3.7.2 (2026-06-05)
- [x] Fix workout set save failure (root cause: MySQL backtick SQL syntax; switched to Drizzle ORM .insert() method)
- [x] Add avgHr and calories columns to workout_sets table in Supabase
- [x] Add historyUnit state to Workout.tsx for lbs/kg toggle in workout history
- [x] Add lbs/kg toggle to workout history session list (All Sessions panel)
- [x] Add blood pressure chart to Trends health tab (Heart tab)
- [x] Update version to v3.7.2

## v3.8.0 Copy Features + Physiotherapy (2026-06-05)
- [x] Workout: add Copy Set icon button on each set row (blue copy icon, pre-fills form with same reps/weight)
- [x] Nutrition: add Copy button on each meal log row (duplicates the meal to currently selected date)
- [x] Exercise library: add Physiotherapy tab (3rd mode toggle)
- [x] Add 20 PT exercises: Straight Leg Raise, Short Arc Quad, Terminal Knee Extension, Clamshell, Hip Abduction, Ankle Pumps, Heel Slides, Quad Sets, Hamstring Curl, Calf Raises, Step-ups, Balance Board, Theraband Shoulder/Ankle, Prone Hip Extension, Wall Slides, TENS Therapy, Ultrasound Therapy, IFC Therapy, Hot/Cold Pack, Traction, Parallel Bars, Hydrotherapy
- [x] Add PT equipment to EQUIPMENT_LIST: Balance Board, TENS Machine, Ultrasound Device, IFC Machine, Hot Pack, Cold Pack, Traction Table, Parallel Bars, Hydrotherapy Pool
- [x] Workout history: allow editing completed session (name, date, start/end time HH:MM, notes) via Edit button
- [x] Edit button in All Sessions history list (opens edit dialog for any past session)
- [x] updateSession procedure expanded to accept startTime, endTime, caloriesBurned
- [x] Update version to v3.8.0

## v3.9.0 (2026-06-05)
- [x] DB schema: create physio_sessions table (id, userId, date, therapist, bodyPart, durationMin, notes, createdAt)
- [x] DB schema: create physio_exercises table (id, sessionId, name, sets, reps, durationSec, equipment, notes)
- [x] Migration: applied physio tables to Supabase via node pg
- [x] tRPC: physioRouter with getSessions, addSession, updateSession, deleteSession, addExercise, deleteExercise
- [x] Frontend: PhysioTherapy.tsx page with session list, add/edit dialog, exercise log per session, pain scale, stats summary
- [x] AppLayout.tsx: add 物理治療 nav item linking to /physio (icon-badge-teal)
- [x] App.tsx: add /physio route
- [x] i18n: added physio nav key to en.json and zh.json
- [x] Workout: allow adding exercises to completed sessions (補錄動作 button shown for completed sessions)
- [x] Nutrition: cross-day copy — dropdown with 複製到今天 / 複製到當前日期
- [x] Update version to v3.9.0

## v3.9.1 (2026-06-05)
- [x] Bug fix: updateSession now recalculates duration and caloriesBurned when startTime/endTime are changed (volume-adjusted MET formula)
- [x] Bug fix: Steps.tsx edit mode now auto-recalculates calories when steps change (same formula as new entry)

## v3.9.2 (2026-06-05)
- [x] Workout: PR badge — added getExercisePRs query (returns max weight per exercise across all sessions)
- [x] Workout: PR badge — frontend shows 🏆 PR in amber next to set weight when it matches the all-time max
- [x] Steps: calcStepsCalories updated to steps × 0.0004 × kg + floors × 0.17 × kg
- [x] Steps: auto-recalc now triggers on floorsClimbed change too
- [x] Steps: backfillCalories now recalculates ALL records (not just 0/null) using new formula
- [x] Update version to v3.9.2

## v3.9.3 (2026-06-05)
- [x] Workout: added getPRHistory server query (returns each exercise's PR weight, reps, date, session name)
- [x] Workout: added "個人最佳" (PR) tab in Workout page (4th tab with 🏆 icon)
- [x] Workout: PR tab UI — cards with exercise name, muscle group badge, PR weight (kg/lbs toggle), reps, date; search + sort by weight/name/date
- [x] Steps: stepGoal and floorGoal stored in localStorage (bf-step-goal, bf-floor-goal), default 10000/10
- [x] Steps: added 設定目標 button in header; goal dialog with validation
- [x] Steps: achievement stats banner showing 7-day and 30-day goal hit rate
- [x] Steps: goal ring and log table row highlighting use dynamic stepGoal/floorGoal
- [x] Update version to v3.9.3

## v3.10.0 (2026-06-05)
- [x] Fix: Sleep chart Y-axis — 22:00 bedtime at top, 10:00 waketime at bottom (reversed domain + corrected ticks)
- [x] Fix: Nutrition fiber input — resetForm and edit mode now include fiber field correctly
- [x] Fix: Calorie formula — dailyCalorieTarget now uses BMR only (not BMR+exercise), prevents double-counting
- [x] Feature: PR improvement delta — prevWeight shown on PR card, +X kg delta shown as green badge
- [x] Feature: Steps chart — orange dashed reference line at stepGoal, teal dashed line at floorGoal
- [x] Feature: AI food nutrition lookup — input restaurant + food name in Nutrition add dialog, AI returns kcal/protein/fat/carbs/fiber and auto-fills form
- [x] Verified: All DB connections use Supabase PostgreSQL (drizzle-orm/node-postgres), no MySQL
- [x] Column audit completed; user decided to keep all columns
- [x] Update version to v3.10.0

## v3.10.1 (2026-06-05)
- [x] Nutrition: save each AI food lookup result to localStorage (bf-food-history, max 30 entries, keyed by foodName+restaurant)
- [x] Nutrition: show "常用食物" panel in add meal dialog when history exists (collapsed by default, shows count)
- [x] Nutrition: each recent food item shows name, restaurant, kcal, macros; click to auto-fill form
- [x] Nutrition: add clear history button in recent foods panel
- [x] Update version to v3.10.1

## v3.10.2 (2026-06-05)
- [x] Nutrition: added ⭐ star button on each meal log row to manually save food to 常用食物 history
- [x] Nutrition: starred foods show ⭐ filled yellow icon; clicking again removes from history with toast confirmation
- [x] Nutrition: 常用食物 panel shows both AI-queried and manually starred foods (same localStorage bf-food-history)
- [x] Update version to v3.10.2

## v3.10.3 (2026-06-05)
- [x] Fix: AI insights system prompt strengthened to enforce strict Traditional Chinese (繁體中文) output — no English paragraphs or headings allowed
- [x] Fix: User prompt rewritten in Traditional Chinese with explicit instruction to use 繁體中文 for all sections
- [x] Fix: Login upsert DB conflict — handle duplicate openId constraint by checking for conflicting row and clearing it before owner account merge (prevents "duplicate key value violates unique constraint users_open_id_key")
- [x] Update version to v3.10.3

## v3.11.0 (2026-06-06)
- [x] DB: create fasting_logs table (id, userId, fasting_type, target_hours, start_time, end_time, actual_hours, is_completed, notes, createdAt, updatedAt)
- [x] tRPC: fastingRouter with list, getActive, start, end, delete, stats procedures
- [x] Frontend: Fasting.tsx page — preset selector (16:8, 18:6, 20:4, OMAD, 24h, custom), real-time HH:MM:SS timer, progress bar, stats cards (次數/平均/最長/連續), history list with delete
- [x] AppLayout: add 斷食紀錄 nav item (Timer icon, orange badge, /fasting)
- [x] App.tsx: add /fasting route
- [x] i18n: add "fasting" key to zh.json and en.json
- [x] Update version to v3.11.0

## v3.11.1 (2026-06-07)
- [x] Fix: Add Exercise dialog now shows Strength/Cardio/Physio tabs so cardio exercises (Treadmill etc.) are accessible
- [x] Fix: Cardio Log Set dialog opens correctly and saves successfully after selecting a cardio exercise

## v3.12.0 Multi-Fix Release (2026-06-07)
- [x] Fix TypeScript errors in foodFavoritesRouter: add await getDb(), null guards for db and ctx.user
- [x] Fix TypeScript errors in foodAnalysisHistoryRouter: add await getDb(), null guards, explicit type annotation for .map() callback
- [x] Register foodFavoritesRouter and foodAnalysisHistoryRouter in appRouter
- [x] Nutrition.tsx: Replace localStorage food favorites (bf-food-history) with DB-backed trpc.foodFavorites.* calls
- [x] Nutrition.tsx: Star button on meal rows now calls trpc.foodFavorites.add/removeByName instead of localStorage
- [x] Nutrition.tsx: AI Food Lookup now auto-saves result to DB favorites
- [x] Nutrition.tsx: AI Photo dialog redesigned with 3 tabs: 單張分析, 批量分析, 分析記錄
- [x] Nutrition.tsx: Batch analysis tab — select multiple photos, analyze each sequentially, show results per photo
- [x] Nutrition.tsx: Analysis history tab — shows last 20 AI analyses from DB, quick re-add food items
- [x] Nutrition.tsx: After successful AI analysis, auto-saves to food_analysis_history DB table
- [x] Bump version to v3.12.0

## v3.12.1 Bug Fix + Favorites Management (2026-06-07)
- [x] Fix updateSet: use explicit Drizzle column mapping instead of spread {...data} to avoid quoted-identifier SQL errors on Supabase PostgreSQL
- [x] Add foodFavorites.rename procedure: update foodName by id
- [x] Add foodFavorites.bulkRemove procedure: delete multiple favorites by id array
- [x] Nutrition.tsx: add showManageFavs, selectedFavIds, renamingFav state
- [x] Nutrition.tsx: add 管理 button in favorites section header
- [x] Nutrition.tsx: add 管理常用食物 dialog with inline rename, single delete, bulk select/delete
- [x] Bump version to v3.12.1

## v3.12.2 Root Fix for Drizzle Quoted-Identifier SQL Error (2026-06-07)
- [x] Export getPool() from server/db.ts to allow direct pg.Pool.query() calls
- [x] Import getPool in server/routers.ts
- [x] Fix updateSet: use pool.query() with parameterised raw SQL instead of Drizzle .update().set()
- [x] Fix finishSession: use pool.query() for UPDATE workout_sessions with camelCase columns
- [x] Fix updateSession: use pool.query() with colMap for camelCase column name quoting
- [x] Root cause: Drizzle ORM generates "column" = $1 (double-quoted identifiers) which Supabase PostgreSQL rejects
- [x] Bump version to v3.12.2

## v3.12.9 — Supplement schedule date picker (補錄模式)
- [x] Added `scheduleDate` state (default: today in HK timezone) to Supplements.tsx schedule tab
- [x] Date picker with ← / → navigation buttons, date input, and "今天" reset button
- [x] Shows "（補錄模式）" amber label when viewing a past date
- [x] All `addLog.mutate()` and `bulkLogToday.mutate()` calls use `scheduleDate` instead of hardcoded `todayHKString()`
- [x] `todaySchedule` useMemo depends on `scheduleDate` so it re-fetches logs for the selected date
- [x] TypeScript 0 errors confirmed

## v3.12.10 Body Composition UX Fix
- [x] Body composition: replace Tabs with always-visible past records list (with edit/delete buttons) below charts

## v3.12.11 Deployment Bundle Fix
- [x] Replace streamdown (12MB bundle) with react-markdown (lightweight) in Dashboard, Insights, Running, AIChatBox
- [x] Add lazy imports for all heavy pages in App.tsx (code splitting)
- [x] Add manualChunks in vite.config.ts (streamdown-vendor, charts-vendor, react-vendor, radix-vendor)
- [x] Total frontend bundle reduced from ~16MB to ~3.7MB

## v3.12.12 Vercel Blank Page Fix
- [x] Fix Vercel blank page: manualChunks with react/radix splits caused circular dependency (Cannot access 'A' before initialization). Removed react/radix splits, kept only recharts/d3 split (safe). Raised chunkSizeWarningLimit to 1800.

## v3.12.13 Running & Sleep Fixes
- [x] Fix getActiveShoes: include firstusedate and retirement_date in SELECT so shoe status badge is correct
- [x] Fix race sorting: upcoming races should sort by date ASC (nearest first), completed races by date DESC
- [x] Add 接觸地面時間 (ground contact time) column to running log table
- [x] Sleep dialog: split Duration input into h (hours) and m (minutes) separate fields

## v3.12.16 CSV Template Downloads
- [x] Add CSV template download button to Import page for all 6 data types
- [x] Add server endpoint /api/csv-template/:type to serve template CSV files with example rows

## v3.12.17 CSV Template Column Fix
- [x] Revised all 6 CSV templates to use exact Supabase table column names (snake_case)
- [x] body_composition: weight, body_fat_pct, muscle_mass, fat_mass, visceral_fat, bmi, bmr
- [x] sleep_logs: sleep_duration, sleep_score, sleep_quality, deep_sleep, rem_sleep, light_sleep, awake_duration, hrv, resting_hr, body_battery, pulse_ox, respiration, bedtime, waketime
- [x] heart_rate_logs: resting_hr, high_hr, hrv, avg_hr, zone1-5, zone1_minutes-zone5_minutes
- [x] workout (sessions+sets): date, session_name, duration, calories_burned, exercise_name, set_number, reps, weight
- [x] meal_logs: log_date, meal_type, food_name, servings, serving_size, calories, protein, carbs, fat, fiber
- [x] running_logs: all fields matching schema (running_type, distance_km, hour, minutes, second, average_pace, best_pace, average_heart_rate, maximum_heart_rate, average_cadence, max_cadence, avg_stride_length_m, avg_vertical_ratio, vertical_oscillation_cm, avg_ground_contact_time_ms, calories, temperature, humidity)

## v3.13.0 Premium Interface Refresh
- [x] Establish a more refined, accessible global visual system for light and dark modes
- [x] Redesign the application shell, navigation, responsive header, and version presentation
- [x] Upgrade the dashboard hierarchy, cards, progress indicators, charts, and quick actions without changing feature behaviour
- [x] Validate Hong Kong-time-based dashboard greeting, desktop/mobile layout, TypeScript, production build, and automated tests

## v3.13.1 Feature Page Visual Consistency
- [x] Create a reusable premium feature-page hero with responsive action and metric slots
- [x] Upgrade Nutrition with a date-aware hero and integrated macro summary cards
- [x] Upgrade Workout with an activity-focused hero and session summary cards
- [x] Upgrade Sleep with a recovery-focused hero and latest sleep data cards
- [x] Verify desktop/mobile presentation, TypeScript, automated tests, and production build

## v3.14 Focused Training & Running Lab
- [x] Permanently remove fasting, supplement, medical and physiotherapy routes, UI, APIs, scheduled handler, schema and related database records
- [x] Remove physiotherapy actions from the Gymwork-style workout experience
- [x] Refine Nutrition into a photo-first CaLoMei-inspired capture → review → log workflow while retaining manual entry and favourites
- [x] Refine Workout into a Gymwork-inspired guided session workflow with focused set logging, rest timer and history context
- [x] Add running-shoe performance API and shoe-level mileage, pace, heart-rate and cadence charts
- [x] Add a data-calibrated, interactive running energy-system lab for sprint, middle-distance and steady-running events
- [x] Retain and improve the AI-powered running analysis tab alongside the simulation lab
- [x] Validate migration result, removal coverage, desktop/mobile UX, automated tests, TypeScript, production build, checkpoint and Vercel release

## v3.14.1 Performance Filters, Training Templates & Scenario Comparison
- [x] Add distance-band and route-type filters to the running-shoe performance analysis, while retaining all historical running metrics
- [x] Add guided workout templates that keep planned exercises distinct from completed workout sets
- [x] Add deterministic progressive-overload recommendations based on existing completed workout sets
- [x] Persist named running-weather simulation scenarios and show a Hong Kong-time comparison view
- [x] Verify schema migration, historical-record preservation, desktop/mobile UX, tests, production build, checkpoint and Vercel release

## v3.14.2 Historical Route & Weather Backfill
- [x] Add complete weather conditions to running logs and race records, including condition, place, Hong Kong time, feels-like temperature, humidity, wind, and precipitation
- [x] Add one-record historical weather lookup for past running and race entries, while retaining manual weather editing
- [x] Build a preview-first batch backfill tool for missing route types and weather, with date range, scope, location, and overwrite controls
- [x] Extend CSV templates/imports and Google Sheets running synchronization for the complete running weather and existing biomechanics fields
- [x] Personalize the running energy lab with historical height, body composition, running-type distribution and performance records
- [x] Add a continuous Garmin multi-screenshot import flow that merges Overview, Stats, Laps, and Charts into one reviewable running record and retains every source screenshot
- [x] Preserve structured Garmin metrics and per-lap values for one run; surface a clear limitation that per-second chart curves need an original FIT/CSV export rather than screenshots
- [x] Move shoe-performance comparisons into the running trends experience and consolidate running charts into a coherent analytics view
- [x] Add Shoe Locker multi-select status, brand, usage-count, mileage and retirement filters with compatible sorting
- [x] Make the running energy laboratory surface follow the app light/dark theme without changing its simulation interactions
- [x] Apply a non-destructive Supabase migration and validate record preservation, desktop/mobile UX, tests, production build, checkpoint and GitHub push
- [x] Verify the Vercel production release for v3.14.2 after the GitHub deployment pipeline reports the new build

## v3.14.3 Colour Contrast & Surface Clarity
- [x] Strengthen the global light-theme surfaces, borders, muted labels and sidebar selection without losing the warm BodyFit identity
- [x] Refine card, panel, table and focus treatments for clearer hierarchy across light and dark modes
- [x] Restore historical workout visibility by removing the accidental 90-day client query limit while retaining server-side owner isolation
- [x] Verify desktop/mobile colour contrast, automated tests, production build, checkpoint, GitHub push and Vercel release

## v3.14.4 Garmin Multi-Screenshot Import Reliability
- [x] Repair Garmin multi-screenshot vision input URLs and remove unsupported content metadata that causes provider pattern validation errors
- [x] Add resilient response parsing and user-friendly retry guidance while retaining source screenshots and review-before-save workflow
- [x] Add Hong Kong month/year quick filters and comparable training-volume summaries to the complete workout history
- [x] Add Garmin original FIT/CSV upload support that preserves available per-second samples alongside the reviewed running record
- [x] Add an in-app version history and release notes view for clear, user-facing change tracking
- [x] Move the mobile primary navigation to a fixed bottom bar with safe-area spacing and retain access to secondary routes
- [x] Verify with structured Garmin screenshot URL/response parsing tests, FIT/CSV import tests, production build, checkpoint, GitHub push and Vercel release

## v3.14.5 Garmin Vision Retry & Time-series Charts
- [x] Identify and repair the remaining production error in 13-image Garmin screenshot analysis without weakening the review-before-save workflow
- [x] Add interactive per-second pace, heart-rate and elevation charts for runs that include Garmin FIT/CSV time-series data
- [x] Add GPX and TCX original running-file parsing with the same reviewed summary, laps and time-series data contract as FIT/CSV
- [x] Replace cross-origin raw-file direct upload with a Vercel-compatible 2MB chunked upload flow; validate browser and server GPX upload, merge and parse without creating a run record
- [x] Verify the Garmin vision request using representative multi-screenshot inputs, then run tests, production build, checkpoint, GitHub push and Vercel release

## v3.14.6 GPX Route Map & Gradient Analysis
- [x] Preserve Garmin GPS latitude/longitude in FIT, CSV, GPX and TCX time-series records while retaining the existing reviewed-before-save workflow
- [x] Add an interactive Google Maps route visualisation, elevation profile, gradient zones and distance-based slope segment analysis to Garmin run details and the import preview
- [x] Fix the iPhone 「更多」navigation drawer so its route list has a dedicated touch-scroll area and all secondary health pages remain reachable
- [x] Verify Garmin running-field Google Sheets mappings remain complete, and complete GPS/model tests, browser preview checks, typecheck and production builds
- [x] Save checkpoint, push to BodyFit-only GitHub main and verify the v3.14.6 Vercel production deployment

## v3.14.8 Records & tools navigation cleanup
- [x] Remove the 「進度相片」and global「匯入數據」routes and navigation items from 記錄與工具, while preserving existing health records and page-specific import / spreadsheet entry workflows
- [x] Run regression tests, typecheck and production builds; verify no requested global route or menu item remains while health data and page-local imports stay available
- [x] Save checkpoint, push to BodyFit-only GitHub main and verify the v3.14.8 Vercel production deployment

## v3.14.9 Scenario-aware energy-lab calibration
- [x] Select compatible historical runs automatically for each lab scenario, using workout type, route type, distance band and quality checks while excluding mismatched records such as trail runs from sprint calibration
- [x] Show the chosen historical evidence, exclusions and fallback reason in the energy lab before the model runs
- [x] Test scenario-to-history matching, Hong Kong date-safe historical selection, UI evidence visibility and full production builds

## v3.15.0 Garmin Health Brief & Information Graphics
- [x] Add a read-only Garmin health-brief aggregation that draws only from saved running, heart-rate, sleep and body-composition records, keeps Hong Kong dates, and reports field coverage instead of fabricating missing metrics
- [x] Add a mobile-friendly Garmin brief with training-load, heart-rate, running-dynamics, recovery, source-quality and selectable raw time-series visualisations
- [x] Provide descriptive training observations and data-completeness guidance only; retain the existing energy-system simulator as a clearly separate educational model
- [x] Test aggregation contracts, missing-data states, HK-time formatting, visualisation contracts and production builds
- [x] Save checkpoint, push the combined v3.15.0 release to BodyFit-only GitHub main, and verify Vercel production

## v3.15.1 Running data display regression fix
- [x] Remove invalid `running_logs.user_id` filters while retaining all existing running records and all user-scoped filters on other health tables
- [x] Restore running history, Garmin health brief and energy-lab history queries; add a regression test for the actual `running_logs` schema
- [x] Run full tests/typecheck/build, checkpoint and push to BodyFit-only GitHub main; then verify production tRPC responses against saved data and Vercel deployment

## v3.15.2 Deployment asset recovery
- [x] Detect Vite preload and dynamically imported-chunk failures caused by a deployment asset change, then safely reload once instead of trapping the user on an error page
- [x] Retain a clear manual retry state after the single automatic reload, and add unit/release coverage for stale-asset error detection
- [x] Checkpoint, push to BodyFit-only GitHub main and verify Vercel production

## v3.15.3 Supabase spreadsheet batch reliability
- [x] Remove the Google Sheets pre-sync requirement from Body Composition, Heart Rate and Sleep spreadsheet batches; write validated rows directly to Supabase instead
- [x] Verify all three batch APIs create, query and then clean up isolated Supabase test rows without any Google Sheets request
- [x] Retain Excel/Google Sheets clipboard compatibility, per-row validation, plain-text paste, image import and CSV import entry points while making the actual record store Supabase
- [x] Run full tests/typecheck/build and confirm the table UI clearly reports direct Supabase storage
- [x] Checkpoint, push to BodyFit-only GitHub main and verify the Vercel production batch APIs

## v3.15.4 Garmin historical raw-file import reliability
- [x] Verify the chunk-key contract accepts the actual hash-suffixed storage keys returned by each 2MB upload chunk; add a regression test to prevent a mismatch
- [x] Complete local and production end-to-end verification for staged GPX parsing across two chunks without creating a running-log record
- [x] Add per-chunk automatic retries, same-file retry after failure, and clear ZIP/format/size/network recovery guidance; pass full tests, typecheck and production builds
- [x] Save checkpoint, push to BodyFit-only GitHub main, and verify the v3.15.4 Vercel production deployment and live `3.15.4` asset

## v3.14.7 Spreadsheet-style health data entry
- [x] Create a reusable Excel-style grid that accepts multi-cell clipboard paste, provides row-level validation and allows corrections before batch submission
- [x] Add transactional-style row result APIs and table-entry actions for steps/stairs, heart rate, blood pressure, sleep and body composition, with all calendar values interpreted as Hong Kong dates
- [x] Make Body Composition, Sleep and Heart Rate batch entries write to Google Sheets first and retain a database mirror for existing charts, edit controls and offline-resilient page queries
- [x] Update the Running Energy Lab to use all historical running records for every running-type baseline, distribution and personal calibration calculation
- [x] Test clipboard-grid parsing, HK date normalization, validation, batch results and Google Sheets source/sync contracts; complete UI checks and production builds
- [x] Complete clipboard-grid, Hong Kong date, validation, Google Sheets source/sync, all-history running analysis, mobile UI and production-build verification
- [x] Save checkpoint, push to BodyFit-only GitHub main and verify the v3.14.7 Vercel production deployment

## v3.15.5 Garmin direct-to-record save
- [x] Save parsed raw activity, source reference and chart data directly after upload, without Apply then Save; show saving/saved/failure states and retry save without re-upload
- [x] Attach to a selected historical run without overwriting manual summary, shoe, weather or race data; deduplicate file retries and safely match unique history
- [x] Verify automatic saves, duplicate prevention, failure recovery, Hong Kong dates, existing running fields and Google Sheets synchronization with tests and UI checks (167 tests; real FIT/object-storage/PostgreSQL temp-table rollback E2E; browser save-failure retry: 1 upload, 1 parse, 2 save attempts; manual data preserved; FIT mm/m/cm/steps-min conversions corrected)
- [x] Update visible version/release history, build, checkpoint, immediately push BodyFit-only GitHub main and verify production (v3.15.5; GitHub 6b5b4e4b; Vercel success; live frontend and direct-save API verified without creating health records)

## v3.15.6 Garmin route map visibility
- [x] Reproduce the Vercel blank map: saved GPS is present, but the Google Maps proxy rejects the external origin and the old UI silently returns
- [x] Add loading/error/retry states, failed-script cleanup, timeout and safe Google Maps overlay lifecycle
- [x] Add a native OpenStreetMap tile fallback with original GPS overlay, start/end markers, drag, zoom and fit-to-route; retain visible attribution and normal browser tile caching without prefetch
- [x] Verify a saved run with 9,842 GPS points and six loaded street tiles, narrow map layout and hidden Google controls in the browser; all 187 tests, typecheck, web/Vercel builds and visible v3.15.6/release history pass
- [x] Save checkpoint, immediately push BodyFit GitHub main and verify Vercel production map rendering (c808516b: Vercel success; live v3.15.6, 9,842 original GPS points, all six street tiles loaded; no health data changed)

## v3.15.7 Garmin map flicker regression
- [x] Reproduce live Garmin Brief map switching error/loading with the one-second race countdown; trace unstable toSamples array and callback-triggered full-map teardown
- [x] Memoize the brief raw samples and separate map construction/retry from live route-overlay updates, preserving fallback and zoom during unrelated parent renders
- [x] Add one-second countdown/sample-identity, callback rerender, in-flight SDK update, fallback DOM/zoom retention and overlay cleanup regression coverage
- [x] Observe real Garmin Brief for 15 seconds with advancing countdown: zero loading transitions, same map/fallback DOM, same zoom, all 9,842 GPS points and six street tiles; 192 tests, typecheck and web/Vercel builds pass
- [x] Save checkpoint, immediately push BodyFit GitHub main and verify stable maps in Vercel production (f9e64810 success; live v3.15.7 observed for 20 seconds: zero loading transitions, same map/fallback DOM, zoom preserved, countdown advancing, 9,842 GPS points and six loaded street tiles)

## v3.15.8 InBody paper report camera template
- [x] Add a dedicated InBody paper template alongside existing generic body input, with camera and gallery support and review before saving
- [x] Extract primary, water/FFM/WHR/control and five-segment lean/fat metrics accurately; preserve printed HK date/time, null missing data and flag uncertainty/reference-range confusion (actual provided photo: 11 metrics and all five segments correct; visceral fat left blank)
- [x] Persist reviewed fields and report/source metadata to the existing Life-OS Supabase without Google Sheets dependency, while preserving manual records and preventing duplicate file retries (real object-storage and PostgreSQL temporary-table transaction/dedup E2E passed; no health records created)
- [x] Add report details/history display, regression tests, real photo extraction validation without writing health records, mobile/browser checks, visible version/release notes and production builds (291 tests; browser: one real photo extraction, two mocked save attempts, retry success without re-upload; TypeScript and web/Vercel builds passed)
- [x] Checkpoint, immediately push BodyFit GitHub main and verify Vercel production (a6f1cdb6 Vercel success; live v3.15.8 InBody template, rear camera/gallery and review-before-save verified; invalid source rejected without health writes)

### v3.15.8 additional request: use FIT continuous data in running analysis and predictions
- [x] Analyze available timestamped FIT samples with honest coverage, time weighting, gaps/pauses and missing-value handling; never fabricate physiological measurements
- [x] Include compact full-history continuous evidence in running AI analysis/race predictions and qualified continuous pace in compatible energy-lab calibration (FIT evidence prioritized within prompt capacity; all-history/monthly features retained and omissions disclosed)
- [x] Verify no-data/manual-history fallback, all-history coverage, prediction evidence UI and existing running dynamics/Sheets compatibility with regression tests (291 tests; real all-history API complete; live read-only AI finished in 35.43s with all eight sections, FIT evidence and limitations; bounded 45s AI deadline within 60s Vercel limit)
- [x] Verify FIT all-history evidence and InBody template in Vercel production after release (complete 421/421 history; 10 FIT sources present at verification; real production AI completed in 34.87s with FIT evidence and limitations; no test health writes)

## v3.15.9 iPhone generic photo import reliability
- [x] Reproduce exact legacy input: original 3,672,029-byte photo produces 4,896,110-byte JSON, Vercel 413 non-JSON FUNCTION_PAYLOAD_TOO_LARGE; no health writes
- [x] Bound generic screenshot/photo payloads with whole-frame JPEG preparation and guard 413/non-JSON responses before tRPC parsing; fix external vision's relative private-storage image URL with validated inline image data
- [x] Unify body Import/Photo Report entry around InBody default, retain general screenshot and CSV templates, add rear camera/retry/date safeguards and visible embedded-page version
- [x] Validate actual original photo through the same generic path without saving health records (1,660,870-byte normalized request, HTTP200 JSON in13.66s, correct printed date and review); retain real-photo InBody coverage from v3.15.8 plus unified-entry DOM tests; all306 tests, typecheck, web/Vercel builds and visible v3.15.9 pass
- [x] Save checkpoint, immediately push BodyFit GitHub main, verify Vercel production and final release record (3593e592 Vercel success; live InBody original-photo UI request1,660,903bytes HTTP200 JSON11.28s with printed date/weight/body-fat/SMM correct; generic production API HTTP20011.02s; no health save attempts or writes; existing421 running history and maps preserved)

## v3.16.0 Gym studio, credible calories and animated exercise demonstrations
- [x] Replace inconsistent fixed70kg/volume MET/wall-clock calorie paths with one versioned active-energy model; protect live versus historical timestamps, cardio overlap and manual values; correct legacy display without destructive backfill; daily/dashboard/weekly use one corrected read model
- [x] Persist gym location and estimate provenance with additive schema only, provide reusable typed location input, HK date/time controls and effective duration/intensity review; location-only edits omit unchanged historical time/duration
- [x] Upgrade searchable muscle/equipment exercise library, legally sourced moving demonstration player (20 exact licensed MP4 demos; unavailable motions explicitly shown, no equipment substitution), interactive3D muscle view and photo-AI review for uncatalogued equipment
- [x] Retain and improve chart/AI effectiveness context; all378 tests/typecheck/web and Vercel builds passed; actual LegPress MP4 frames/time advancement/pause/0.5x and stable3D canvas verified; real PostgreSQL rollback-only temporary tables validate mixed calories once, weight,finish retry,location/manual notes/manual0 without health writes; visible v3.16.0 and release history updated
- [x] Run full test/typecheck/build/Vercel build; checkpoint9daa2950 immediately pushed BodyFit GitHub main; Vercel success with v3.16.0 matching app shell,28sessions including5 multi-hour legacy estimates corrected on read, daily/weekly APIs; actual production BenchPress frames/time advancement/pause/0.5x,3D canvas,location combobox/HK controls verified without saving; final verification recorded

## v3.16.1 Common machine video priority + session-time correction
- [x] Verify four official Chest Press / Abdominal Crunch / Pec Deck / Leg Extension motions and provider oEmbed metadata without unlicensed downloads; real Chest Press SDK ready/poster/rates verified, but cloud media remained buffering (not claimed played), documented with bounded waiting and official-source fallback
- [x] Integrate exact Machine aliases and guarded inline official YouTube playback/retry/half-speed with attribution and no broad equipment/name substitution; keep 20 existing licensed MP4s, 23 builtin matches and a custom-only abdominal-machine source distinct
- [x] Separate actual recorded duration from set-based calorie heuristic; never prefill or persist guessed minutes as real session duration; show unsaved recalculation preview for reviewed minutes/intensity/weight and retain unknown source/manual values; original 60 remains 60, corrupt 694 becomes unknown not guessed 8; exact user offending record/actual time remains unprovided and is not guessed or rewritten
- [x] Add source/controls/errors/cleanup/buffering and time/preview/persistence regressions; 43 files/406 tests, TypeScript, web/Vercel builds and diff check passed; version/history 3.16.1; real Postgres temp-table rollback-only E2E validated finish/retry/location/manual0 and no health writes
- [x] Checkpoint 2cca4636 immediately pushed to BodyFit GitHub main; Vercel success and v3.16.1 frontend/28-session actual-time contract verified read-only; production browser confirmed all four exact official video cards/source IDs, retained explicit missing-motion labels and 3D; all verification left health records unchanged. This final record preserves the disclosed cloud YouTube buffering limitation rather than claiming all four streams played.

## v3.17.0 Gym-only Volume, muscle analytics and responsive movement studio
- [x] Introduce explicit load × reps × completed sets Volume energy component with transparent assumptions; keep actual time/manual/source/legacy provenance intact, no bulk DB rewrites; real rollback temp-table finish/retry/manual0/cardio-once E2E passed
- [x] Add HK week/month/year/all muscle analysis from full existing history; separate primary/secondary, conservative allocation, no fabricated activation or population rank; actual 29 sessions/410 sets read successfully
- [x] Verify common machine movement/muscles and front/back maps, exact original-source metadata and unsupported states; original animation prototype removed from release after 07:40 source clarification
- [x] Changed requirement handled: gym UI uses exact Gymwork original-page links only, no YouTube/original-motion substitution or copying; inline animation intentionally not marked complete (separate blocker below)
- [x] Upgrade ONLY gym UI using screenshots: sets/Volume/rest/history/library/detail, equipment and grouped instructions; six Chromium/WebKit phone390/tablet820/desktop1440 scenarios passed, no overflow/page errors/health writes; browser emulation, not physical-device testing
- [x] Final source-priority/history state passed 51 files/558 tests, TypeScript/web/Vercel build/diff check; v3.17.0 visible/history; exact initial MD5 of 29 sessions and410 sets unchanged; real all-history AI20.7s and temp-table Volume/branch E2Es passed with no health writes
- [x] Checkpoints 668951c1/e4456f1e immediately pushed to BodyFit GitHub main; Vercel v3.17.1 final read verification passed (Volume model,29 sessions/410sets/17 muscle rows,52 YuenLong official machines,HK andSG official-first searches); original-link-only source status verified, actual Gymwork inline not claimed complete

### v3.17.0 user clarification at 07:40 HK
- Exact Gymwork originals requested; no YouTube or independent original motion substitute. Official CSP excludes BodyFit embed domains. Deferred clarification pending licensed files/API or original-site-only interim delivery. Do not bypass CSP or extract CDN.
- [x] Explicitly disclose original-source blocker and remove unapproved motion replacement from shipped UI; original links and muscle/technique metadata integrated without asset extraction
- [x] SUPERSEDED by user 2026-11-15 11:32 HK: no purchase; use free simplified schematics to complete the in-app flow. Actual Gymwork animation remains unlicensed/not implemented; no asset extraction/CSP bypass and never described as Gymwork originals. Paid acquisition is not a remaining requested task.
- [x] Quantitative period chart AI review and optional 3D muscle inspection integrated; real all-history AI returned complete structured review in20.7s with three suggestions and source limitations, no writes

### v3.17.0 gym directory added at 07:47 HK
- [x] Global gym address search with official/owner priority, provider pagination and honest fallback; 325 official 24/7 addresses across HK/CN/SG/TW/MO; global all-chain completeness not claimed
- [x] Additive owner-scoped gym/confirmed-equipment tables applied with RLS; strict inputs/source/ownership;325 identity-validated public detail snapshots yielded293 published branch inventories/12444 raw inventory entries,32 unknown, no guessed machines; source/counts and owner confirmations separated
- [x] Branch selection affects new-session location only; official search/filter20-entry pages/manual/photo-assisted confirmation UI and regressions; real rollback-only temp-table address/upsert dedup,52 YuenLong official rows,owner precedence,branch isolation/deletion passed; no production health or gym records/sequences changed by tests

### v3.17.1 production validation follow-up (08:35 HK)
- [x] Vercel 668951c1 deployed, but production read validator caught a real official-directory match problem: source uses ISO HK/CN/SG/TW/MO while UI country can be 香港/Hong Kong; query brand + location words also required contiguous text incorrectly. Do not claim that original production check passed.
- [x] Fix five-region ISO/English/Traditional/Simplified aliases in official and saved-country filtering; require all query words across name/address/brand/verified aliases rather than one contiguous string; source precedence retained. Real local HK Chinese/English YuenLong and SG searches now return official rows first.
- [x] All51files/573tests/typecheck/web/Vercel build/diff check passed; e4456f1e deployed and exact production assets/APIs verified. All6 Chromium/WebKit phone/tablet/desktop production UI scenarios passed (mocked owner save/equipment state, real GET histories/search,zero actual health writes); corrected test-only multi-request batch mock, not an App bug. Production all-history AI21.9s returned5 observations/3 suggestions/7 limitations. Final08:48 same-SQL MD5 equals07:39 baseline for29 sessions/410sets. This final record leaves exactly the external Gymwork authorization blocker unchecked.

## v3.17.2 No-purchase simplified machine motion (2026-11-15 11:32 HK)
- [x] 18 exact canonical guide families use free original SVG person+machine back/forth motion; synchronized grips/pads/footplate, play/pause/restart/0.5-1-1.5 speed/controlled scrub, reduced-motion and hidden/offscreen/unmount cleanup; no videos/paid assets or wrong-machine substitution
- [x] Library/session static thumbnails open real inline details; muscle/step/optional 3D/source/add-to-session retained; real DOM add callback occurs once before close, unknown equipment retains honest static anatomy/instructions
- [x] 53 files/665 tests, TypeScript, web/Vercel builds and diff check passed; six Chromium/WebKit phone390/tablet820/desktop1440 real browser scenarios verified moving SVG coordinates/play/pause/speed/scrub/restart plus four muscle periods/no overflow/errors/health writes/third-party media requests; two reduced-motion cases default paused then explicit play. Browser emulation, not physical-device testing; no backend/schema/model changes.
- [x] Visible version/HK release history3.17.2; checkpoint a18d8ca3 immediately pushed to BodyFit GitHub main, Vercel success/matching shell+inline SVG+controls verified. Full29-session response SHA256 unchanged,410sets retained,Volume/time model and52 official YuenLong machines preserved. All6 production device/engine playback and2 reduced-motion cases passed;zero actual health writes/externalmedia/errors/overflow. Final release record only updates this checklist; no purchase or Gymwork-original fidelity claim.

## v3.17.3 Garmin short-run temporal matching and conflict recovery (2026-11-15 HK)
- [x] Complete single-running-session FIT start+elapsed wall-clock windows verified against chronological records; legacy sources re-read with hash verification; disjoint>=60s activities excluded from summary-only matching. Real pause-heavy1379.276s vs353.941s timer and session.timestamp=start validated; partial/mixed/missing/overlapping cases remain conservative, byte hash/date locks/manual fields/curves preserved.
- [x] Separate explicit history attachment target from last auto-saved manual edit id; per-filetarget captured for retries; permanent CONFLICT offers review/clear or same-staged-key automatic matching, not useless same-target retry or overwrite. 12new DOM/contract tests passed; normal network retry retained.
- [x] 54files/747tests,TypeScript,web/Vercel builds,diffcheck passed; real FIT+storage+PG TEMP rollback-only two-short-run/legacy reparse/dedup/conflict/manual+curve preservation E2E passed. All6 Chromium/WebKit phone/tablet/desktop continuous-two-files/manual-latest-id scenarios passed with writes intercepted; fixed test-only duplicate selector/fixed500ms wait, not App. Running429-row checksum unchanged683ef9983c05366fd24542bb017fd454.
- [x] Visible3.17.3/history;cec09afd checkpoint immediately pushed to BodyFitmain;Vercel success/newRunning controls+429rows verified. All6 production Chromium/WebKit continuous-import/manual-update scenarios passed with POST persistence intercepted. Real already-owned hash pointed at another id returns permanent CONFLICT/owner#891 before writes. ProtectedNov12 source names/hash/samplecounts/window markers remained unchanged; no new updated_at>=21:26HK rows. Subsequent whole-table checksum readings varied, so only the predeploy matching-checksum result above and targeted source/no-test-write guarantees are asserted, not whole-table postdeploy identity; no rollback or user-data edits were performed.

## v3.18.0 Running context linkage and chronological cross-validation (2026-11-15 HK)
- [x] Confirmed Life-OS Supabase read-only429runs/422sleeps/428dailyHR; full owner/date-bounded keyset reads, strict pre-run/no-future matching, prior28dayHR baseline, ambiguous sleep convention requires explicit opt-in, malformed date padding only read-shape and unit conversion only when clock span validates minutes; weather timestamp/route/wind limitations preserved, no health writes or DDL
- [x] Same-day-blocked chronological baseline/weather/joint-model comparison with training-only scaling/imputation and shared holdout intersection; min20 earlier training days/10holdout days, bounded/no unsupported correction. Real5km33 comparable runs yielded5holdout days: MAE33.74/34.81/34.81s/km, only temperature/temperature×humidity factors; sleep/HR did not qualify, accuracy improvement not claimed. 10km7/6km12/3km13 runs insufficient.
- [x] Energy lab independent3/5/6/10km evidence panel, honest factors/coverage/errors and no stale weather/group/distance predictions; actual linked context in historical/race AI, strict race-before-today cutoff; original VO2/lactate/main simulation not labelled validated. All59files/1033tests/typecheck/web/Vercel builds passed;6Chromium/WebKit phone/tablet/desktop real-GET UI scenarios passed with zero intercepted writes/page errors; real AI34.44s mentions sleep/HR/weather/FIT/validation.
- [x] c7a0f730 immediately pushed to BodyFit GitHub main; Vercel success/v3.18.0 Running-CC60wSQ4.js and actual429/422/428 completeness plus5km/10km gates verified. All6 production Chromium/WebKit phone390/tablet820/desktop1440 UI cases passed with actual GET evidence and zero write attempts/page errors. Production AI44.68s/1591chars mentions sleep/restingHR/weather/FIT/cross-validation/limits. No health/scenario writes, migrations or bulk rewrites; final release record ready for checkpoint/immediate push and same-asset deploy check.

## v3.18.1 Energy Lab qualifying-data readiness (2026-11-15 HK)
- [x] Expose selected-cohort sleep/resting-HR feature observations, distinct HK dates, numeric lower-bound gaps and variance eligibility from the single shared validation policy; no global totals or recent200 truncation as readiness counts
- [x] Separate comparable training days, common held-out days and fully observed same-model-schema held-out evidence; show earlier28-day/min5-day HR baseline honestly, including unknown states
- [x] Accessible mobile-first readiness cards and sleep wake-date/pre-run matching guidance; enough samples still requires supported route/weather/current inputs, full history and out-of-time improvement; no guaranteed raw-record activation count
- [x] Backend and actual DOM regressions for deficits/duplicate dates/unknown pairing/variance, qualified-but-disabled models, old-report fallback and stale selection behavior
- [x] Visible version/package/release history3.18.1; full tests, TypeScript, web/Vercel builds/diff check and Chromium/WebKit phone/tablet/desktop read-only UI validation
- [x] Checkpoint/immediate push BodyFit GitHub main; Vercel production readiness/API/version and cross-device UI verification, no health/scenario writes/migrations; final record then checkpoint/immediate push again

### v3.18.1 additional GPS/time weather request (2026-11-15 23:09 HK)
- [x] Derive location from real FIT/GPX timestamped GPS; partition route cells and HK hours, time-weight all observed segments, distinguish mixed condition codes and prorated hourly rain; no default location/time or false full coverage
- [x] Bounded cache/concurrency/provider timeout and labelled official Open-Meteo sources; unknown/partial failures cannot stop a valid new Garmin source save
- [x] New source-created summaries auto-fill complete GPS weather, device/raw evidence preserved; historical attachments/duplicates retain manual weather; old GPS records auto-read a separate panel without writes or backfill
- [x] Add provider/pure planning/new-save/readonly repository/DOM regression and real saved-route GET smoke, cross-device weather card checks; no production health writes or migrations

- Validation before publication:64files/1092tests,TypeScript,web/Vercel builds,diffcheck all passed;6local Chromium/WebKit phone390/tablet820/desktop1440 actual GET readiness/GPS card cases passed with zero health write attempts/page errors. Real5km33day cohort sleep0/10 HRdelta2/10, common5/10 vs sleep+HR observed-common0/10; correction remains disabled. Read-only GPS source re-verification yielded multi-cell/multi-hour weather, partial GPS gaps labelled (6cells/4providerhours,88.69% complete-variable coverage); unverified/missing-source FIT remains unknown, not guessed. No migrations/backfill/health/scenario changes. Code checkpoint71b5fe18 immediately pushed; Vercel success and matching v3.18.1 Running-DUUvhe7q.js readiness/GPS APIs verified.

- Final available-feature production record (2026-11-15 23:36 HK): GitHub71b5fe18/Vercel success/current version3.18.1 and same Running-DUUvhe7q.js. Actual5km readiness confirms sleep missing10 matched days,HRdelta missing8,common holdout5 vs both-recovery-observed0; correction disabled. Actual saved multi-cell/multi-hour GPS weather read-only verified partial88.69%, source and gaps honest. All6production Chromium/WebKit phone390/tablet820/desktop1440 readiness and GPS-card flows passed with real GET history, zero intercepted health write attempts/page errors. No health/scenario writes, migrations/backfill or accuracy guarantees. This final change only records verification, no app code change; final documentation checkpoint requires immediate GitHub push and Vercel status/current-asset recheck.

## v3.19.0 Reviewed exercise identity, complete history and refined Gym Studio
- [x] Read-only inspect all actual choices and full owner workout data: 67 built-in + 10 guide + 14 custom = 91 choices; atomic HK snapshot 2026-11-16 20:15:13 has 30 sessions, 426 sets, 22 historical names, 424 name-only rows. No false per-choice source attribution.
- [x] Independent 15-family equivalence review: only six safe choice groups fold; ambiguous physical model/support/loading variants remain separate. All approved source historical names already target or have zero rows, so required historical rename count is zero.
- [x] Shared reviewed canonical identities with record-count priority, search aliases, apparatus isolation and duplicate-creation protection.
- [x] Refined responsive Gym Studio, exercise picker/library and consistent detail/history entrypoints; preserve every existing recording/AI/3D/motion/location feature.
- [x] Owner-scoped full exercise history and usage GET API with stable session pagination, HK daily full-history volume/max-average load/reps/sets time series and same AI evidence, null/zero accuracy, no stale history on selection changes. Time analysis means dated workload trends, not new timers or allocation of session duration.
- [x] Tangible muscle-shaped animation overlays and front/back anatomy with primary/secondary labels, optional 3D, no measured activation claims or alternate-motion substitution.
- [x] Multiple primary/secondary muscle participation consistently counted in week/month/year/all charts and AI; same set not duplicated in total volume/calories.
- [x] Focused and full tests, TypeScript, frontend/Vercel builds, diff checks, read-only actual phone/tablet/desktop browser verification; verify source workout values unchanged.
- [x] Visible v3.19.0/release notes and user-facing full inventory/merge summary; code checkpoint immediately pushed GitHub main, Vercel production version/assets/API and all six device scenarios verified.

- Prepublication validation 2026-11-16 20:49 HK:70 files/1201 tests, TypeScript, web/Vercel build and diff checks passed. Real PostgreSQL temporary-table rollback E2E passed owner/alias/variant isolation, HK midnight, full-trend/page independence, null/zero; zero production writes. Six actual GET Chromium/WebKit phone390/tablet820/desktop1440 cases +2 reduced-motion passed, no page errors/overflow/health writes/external motion assets. Exact original431 set content digest and29 stable session digest matched at20:49:42; all30 original sessions retained, current-session normal user additions brought total435. Real final load-series AI17.87s/302chars/3recommendations, no unverified URLs or saved result.91choice audit→85choices/6safe groups, historical rename requirement0; uncertain models/poses preserved. Production checkpoint/push/Vercel validation still pending.

- Final available-feature production record(2026-11-16 20:56 HK): code37078420 immediately pushed toBodyFit main;Vercel success with visible3.19.0/Workout-BweKlYHN.js.435savedsets/30sessions/22names read-only preserved;HipAbduction16sets4classes/4HKtrenddays/10725kg-reps; approvedaliasGET works, PecDeck/PectoralFly remain separate, runningreadiness retained. All6productionChromium/WebKit phone/tablet/desktop history+fivefullseriesmetrics+muscleplayback/anatomy/3D/fourperiods and2reduced-motion passed withzerohealthwrites/externalmotionmedia/overflow/pageerrors. ProductionAI16.61s/262chars/3recommendations/no unverifiedURLs;noresultstored. Exactoriginal431setdigest and29stable-sessiondigest again equalbaselineat20:56:51;all30sessions435sets remain. Onlytodo finalrecord changed; nextdocumentationcheckpoint must immediatelypush and verifyVercel/currentasset.

## v3.19.1 Clean machine and movement thumbnails
- [x] Compact exercise icons show only the matched machine and neutral person/pose, no text, captions, muscle color legend, muscle overlays or controls; maintain accessible names and fixed SVG aspect ratio.
- [x] Workout active cards, picker and library share the same text-free thumbnail; unmatched motions use neutral accessible placeholder, never another machine. Full motion/anatomy/multi-muscle evidence retained.
- [x] Visible v3.19.1 and Hong Kong release metadata; no backend/schema/health/session/calorie edits.
- [x] Focused/full tests, typecheck, frontend/Vercel build and actual Chromium/WebKit phone/tablet/desktop thumbnail + full detail checks with health saves intercepted.
- [x] Code checkpoint9c941fa9 immediately pushed BodyFit main; Vercel production version/assets/API and six device library/full-detail scenarios verified. Final documentation checkpoint/push/verify follows.

- Prepublication 2026-11-18 19:51 HK:70 files/1211tests,typecheck,web/Vercel builds,diff checks passed. All6actualGETChromium/WebKit phone390/tablet820/desktop1440 activePectoralFly+library text-free neutral human/apparatus/static phase/aspect ratio and fulldetail musclelegend/movingpatches/playback passed;zerohealthwrites/pageerrors. Onlyclient components,metadata/tests/todo changed; no backend/schema or healthrecord changes.

- Final production verification 2026-11-18 20:03 HK:9c941fa9 Vercel success/current3.19.1 Workout-DlL1CAw4.js. All6actualGET Chromium/WebKit phone/tablet/desktop PectoralFly library text-free neutral human/matching apparatus/static aspect/full moving muscle legend+playback passed, zero healthwrites/pageerrors. Original active-card check passed locally while real session34 was active; production active-button test later timed out because user finished session, not reopened or mocked. A temporary500 read affected both local and production; Supabase ACTIVE_HEALTHY and original columns confirmed read-only, GET recovered without schema/backend edits. All31sessions readable. Onlythisfinaltodo record changed; nohealth/session/calorie edits.

## v3.20.0 Sculpted 3D anatomy — library and motion
- [x] Original shared gray-white muscular 3D human and matching apparatus for both static thumbnails and full motion; neutral text-free icons, red primary/teal secondary in detail only.
- [x] Keep exact-family pose/contact matching, unknown no-substitution, history/AI/muscle analytics, playback lifecycle and reduced-motion; front/back/3quarter and drag inspection; safe SVG fallback.
- [x] Shared lazy thumbnail renderer/cache, bounded GPU contexts and full renderer cleanup; responsive phone/tablet/desktop.
- [x] No health/backend/schema/calorie changes; visible v3.20.0 and HK release metadata.
- [x] Focused/full regressions, typecheck, both builds, read-only Chromium/WebKit and fallback checks.
- [x] Save checkpoint, immediately push BodyFit GitHub main, then verify Vercel/current version and real read-only production UI.
- Prepublication 2026-11-28 07:28 HK:72 files/1252tests, TypeScript, web and Vercel builds, diff check passed. 18 exact families/11 pose phases and all-view/device camera bounds, neutral thumbnail/same-pose highlight roles, one shared thumbnail renderer/idle disposal, no second playback clock, context-loss SVG fallback and muscle close-up tested. All6Chromium/WebKit phone390/tablet820/desktop1440 realGET library3D/text-free/full3D/red-primary/back/scrub/closeup/play-pause plus one reduced-motion/WebGL-disabled fallback passed, zerohealthwrites/pageerrors. Original37-session raw response identical to before at07:28. No backend/schema/calorie/health edits. Original stylized procedural sculpture, not Gymwork original or medical scan; production release pending.
- Final production verification 2026-11-28 07:32 HK:code4bb49c8a immediately pushed BodyFit GitHub main,Vercel success/visible3.20.0/Workout-BeIAw1qA.js/exerciseAnatomyScene-Dt_zX8P9.js verified. All6production Chromium/WebKit phone390/tablet820/desktop1440 actualGET neutraltext-free 3Dthumb/full3D/redlegend/frontback/scrub/1.6xcloseup/playpause plus reduced-motion WebGL-disabled SVG fallback passed, zerohealthwrites/pageerrors. Original37-session raw response byte-identical again at07:32; all records retained. Onlythisfinaltodo changed; no app/backend/schema/health/calorie edits. Finaldocumentation checkpoint must immediatelypush and reverify Vercel/currentassets.

## v3.21.0 跑步 Studio 全頁及互動分析（2026-11-30 香港）
- [x] 完整歷史輕量分頁及原始詳情按需讀取，不以最近200／表格30筆冒充全分析。
- [x] 共享香港日期、類型、路線、跑鞋與數值篩選，多指標疊加及月份／跑鞋／分佈／圖內範圍互動。
- [x] FIT 多指標、時間／距離切換與全樣本分段統計；保留原始路線、缺失資料及安全匯入。
- [x] 整頁統一頁首／摘要／導航、紀錄卡／表格、詳情、鞋櫃、比賽／PB、AI／能量及輸入流程。
- [x] 保留鞋日期狀態、退休排除、動態欄位及現有 Sheets 路徑；不改健康紀錄或預測模型。
- [x] 可見版本與香港發布說明、focused/full tests、TypeScript、web/Vercel build 與 diff 檢查。
- [x] 真實只讀 Chromium／WebKit 手機、平板、電腦，中英文及 dark/light 驗證，零健康寫入。
- [x] checkpoint 後立即 GitHub main 推送，Vercel 正式版本／assets／UI 與439筆跑步／37堂健身基線核對。
- 發布前 2026-11-30 12:56 香港：76檔／1304 tests、TypeScript、web／Vercel build及diff檢查通過。8種實際GET Chromium／WebKit手機390、平板820、電腦1440及英文淺色減少動態情境通過：440完整歷史、3指標正規化、真實月份／跑鞋SVG點擊、條件交集、Brush拖選、FIT#903完整121樣本分段、範圍不被每秒倒數或距離軸切換重設、316筆所選紀錄卡／桌面表格、7分頁及匯入／手動分流；零健康寫入、page errors及整頁overflow。另4種真實tooltip篩選／重設後香港月份一致驗證通過，手機軸標籤及7個缺失中英翻譯已修正。原始439跑步及37堂健身逐列完全不變；使用者新增#904保留，總跑步440。Sheets既有保存路徑保留但QA沒有實際同步寫入；無schema／健康／預測模型改動。
- 正式發布 2026-11-30 13:07 香港：49e530b9保存後立即推送BodyFit GitHub main，Vercel success及可見3.21.0／Running-Cjx6sjBa.js／完整440筆lean history及原始FIT詳情核對通過。8種正式Chromium／WebKit手機／平板／電腦、中英dark／light及減少動態完整互動情境，另4種月份tooltip篩選／重設後日期一致情境全部通過；零健康寫入、pageerrors或整頁overflow。最終實際GET再次確認原439筆跑步及37堂健身逐列完全不變，新增#904保留、總跑步440。只更新此發布紀錄；最後documentation checkpoint仍須立即push並重驗Vercel assets/API。

## v3.21.1 跑步轉場及清楚完整度（2026-11-30 香港）
- [x] 七分頁及互動圖表／FIT 切換加入210ms輕巧可中斷轉場；鍵盤即時、減少動態即時取消，倒數／初始載入不觸發。
- [x] 只讀距離選區診斷、排除原因、真實候選次數／香港日數建議；保留明選組別和上方模擬。
- [x] 空可比選區不再顯示誤導的0/10、缺失0因子卡；非空保留後端原始計數、缺額及全部門檻。
- [x] 路面／坡度未知清楚標示；技術SD與驗證條件預設收合，睡眠日期及較早心率基準提示。
- [x] 香港顯示時間及v3.21.1版本／發布說明；52項交叉驗算focused tests與TypeScript通過。
- [x] 整合轉場focused tests、全部回歸、web／Vercel build及diff檢查。
- [x] 真實只讀Chromium／WebKit手機／平板／電腦、動態偏好與圖表選區／完整度驗證。
- [x] 原440跑步／37健身保留比對、checkpoint後立即GitHub main推送與Vercel正式驗證。
- 診斷2026-11-30 17:00香港：正式100m／200m均0候選、800m8候選、5km33候選；全部健康資料仍已讀440跑步／437睡眠／443心率。新版本機距離0.1／0.2／0.8／3／5／10的coverage、readiness、metrics、prediction、group、features、rows及status與正式基線完全相同；僅新增只讀selection診斷。6km12候選。沒有改動配對、資格、數值門檻或預測模型。
- 發布前2026-11-30 17:21香港：77檔／1326 tests、TypeScript、web／Vercel build及diff檢查全部通過。8種完整實際GET Chromium／WebKit手機390、平板820、電腦1440及英文淺色減少動態流程，加6種專屬原生轉場／完整度流程全部通過；七分頁210ms、圖表既有DOM保留、鍵盤方向鍵即時、live reduced-motion取消、rapid切換收斂、0候選解釋與5km33候選／睡眠0及HR差值2、技術詳情收合、模擬未變。FIT#904包含65個完整原始分段樣本，範圍跨倒數／疊加／距離軸保留。零健康寫入、pageerrors及overflow。17:08香港原440跑步及37堂健身原始回應逐byte完全相同。回歸測試已改用原生動畫及React完成狀態等待，不假設繁忙WebKit同步提交；沒有因此更改app模型、資料或算法。立即checkpoint／push與正式驗證待完成。
- 正式發布2026-11-30 17:30香港：22283913保存後立即推送BodyFit GitHub main，Vercel success／可見v3.21.1／Running-DoGr7D_g.js及440完整lean history、原始FIT詳情通過。8種正式完整互動加6種原生轉場／完整度Chromium-WebKit手機／平板／電腦情境全部通過：鍵盤即時、live減少動態取消、rapid切換、既有圖表DOM、0候選原因、5km33候選、睡眠0/10與心率差值2/10、技術詳情收合、獨立100m模擬不變及香港時間；零健康寫入、pageerrors及overflow。最終原440筆跑步及37堂健身逐列完全不變，原始回應亦逐byte相同；距離0.1／0.2／0.8／3／5／10原模型projection全不變。77檔／1326tests、TypeScript及兩種build已通過。此最後紀錄僅改todo，立即documentation checkpoint／push並核對Vercel最新assets/API。
