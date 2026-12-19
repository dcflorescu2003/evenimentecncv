# Architecture rules
- Timetable XML/CSV imports and editor saves normalize subjects through `applySubjectAlias`, so canonical discipline names remain consistent in schedules and attendance-book exports.
- `public.move_to_dlq` keeps an empty fixed search_path and schema-qualified queue calls to prevent caller-controlled object resolution without changing queue behavior.
- Staff timetable navigation uses the shared role-view policy; CSE renders only the rooms view, preserving existing schedule read RLS and preventing staffroom or individual timetable navigation. Class lookup uses a dedicated user-scoped view and a role-checked `search_students_for_timetable` RPC returning only names and current active class, so lookup never expands profile/contact RLS.
- CSE public participant/contact views stay in the professor event page, gated by creator identity and user-scoped query keys; existing RLS remains the access boundary.
- Feedback PDF and Excel exports use the shared mobile-safe file delivery helper, so native apps save through their platform share sheet instead of browser-only downloads.

- Shared feedback links open the respondent form under authentication and existing feedback RLS, never the results report; unreadable forms must not trigger question fetches or expose cached data from another user.
- Feedback management queries are scoped to the creator outside admin pages; report queries are user-scoped and load details only after form access succeeds, with database restrictive policies as the security boundary.

- Event visibility is enforced by database access rules; student-facing filters are presentation-only and must never be the security boundary.
- Manual event enrollment must use `manually_enroll_event_student`; direct reservation/ticket writes cannot enforce organizer/coordinator permissions atomically.- Coordinators leave events only via `leave_event_coordination`; it removes the assignment and notifies the organizer atomically.
- Ticket attendance and staff cancellations go through `set_ticket_attendance` / `cancel_event_reservation` RPCs; direct ticket updates hit slow RLS and time out.
- Event ticket scanning: `EventScanScreen` downloads the event roster via `get_event_scan_roster` for instant local validation and queues offline marks; every mark still goes through `scan_event_ticket` (manual via `set_ticket_attendance` / `set_public_ticket_attendance`), since direct ticket reads under RLS time out.
- Session-level booking window and forced teacher classes are applied by the `apply_session_event_rules` trigger on events; UI locks are presentation-only.
- Teacher↔class links live in `portfolio_teacher_classes` (by class id), so class promotion carries them automatically.
- Event scan screens (prof + student assistant) share `EventScanScreen`; participant search goes through `search_event_participants` RPC.
- Student event list, booking and cancellation go only through `list_student_events`, `student_book_event`, `student_cancel_reservation`; direct reads/writes under RLS were slow and left half-made bookings.
- Dialogs ignore outside clicks by default (close via X/Cancel) to avoid losing form input; React Query defaults: staleTime 60s, no refetch on focus — pages needing fresh data set their own options.
- Competition awards store one row per student with `teacher_id` as the coordinating teacher; competitions list is admin-managed, and only teachers and homeroom teachers may insert awards; RLS limits edits to their teacher (reads also for admin/manager/CSE).
- Android release builds use R8 (minifyEnabled) with keep rules for Capacitor/Cordova/Firebase in proguard-rules.pro; the JS bridge resolves plugins by reflection, so new native plugins may need keep rules.
- Duty teachers use an A/B two-week cycle derived from duty_settings.anchor_monday; editing is gated by module_access key duty_editor (admin implicit) and enforced in RLS.
- Duty-week PDF exports share the displayed A/B calculation and saved assignments, use the mobile-safe report exporter, and are offered only to duty editors to keep export access aligned with editing access.
- Duty reminders use a managed authenticated callback with a Bucharest-time gate; deterministic per-teacher/date notification IDs prevent duplicate sends, and the saved A/B anchor determines recipients.
- Monthly attendance book (condica) PDF is generated client-side from the school timetable and the A/B duty schedule; free days are chosen per export and never stored, so no schema is needed.
- Attendance-book hour cells draw the period and its shared `schedule-periods` interval via PDF cell hooks, preserving existing row heights and pagination.
- Every timetable view (attendance book, staff, class and student timetables) shows teacher names live via `teacher_ids` and the `get_timetable_teacher_names` RPC, never a direct `profiles` read (students lack that access); `schedule_entries.teacher_name` is only the import-time fallback, so user edits never need a re-import.
- Teachers, homeroom teachers, managers and admins read every student profile and class assignment through the `staff_visible_student_ids()` policies; student pickers still search server-side via `search_profiles`, so lists never depend on the 1,000-row cap.
- The timetable generator ("Laborator orar") lives only in `timetable_draft*` tables and `src/lib/timetable-lab.ts`; it reads live classes, rooms and schedules but never writes to `schedule_entries`, `class_schedules`, `vr_rooms` or `portfolio_teacher_classes`, so experiments cannot reach the real timetable.
- Timetable lab allocations (`timetable_draft_allocations`) are the source of weekly hours and couplings: rows sharing `link_id` are held at the same time and count once per teacher and per class (`sumHours`); substitute posts are `timetable_draft_teachers` rows with `placeholder_name` instead of `teacher_id`, so the generator treats every teacher the same way.
