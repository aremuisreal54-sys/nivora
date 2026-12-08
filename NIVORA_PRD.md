# NIVORA --- Product Requirements Document (PRD)

**Document version:** 1.0\
**Product status:** Concept / Discovery\
**Product category:** AI-powered Personal Productivity and Life
Management\
**Initial platform:** Responsive Web Application\
**Initial deployment:** Personal use\
**Future direction:** Scalable multi-user SaaS platform

------------------------------------------------------------------------

## 1. Executive Summary

NIVORA is an AI-powered personal operating system designed to help
individuals manage their schedules, responsibilities, academic
activities, personal commitments, projects, goals, and everyday
workflows from one centralized platform.

The product combines task management, calendar scheduling, project
management, note-taking, habit tracking, reminders, and intelligent AI
assistance.

Unlike conventional productivity applications that primarily rely on
manual input and organization, NIVORA introduces an intelligent
assistant that can interpret natural language, understand user context,
recommend schedules, identify conflicts, and assist with task execution.

The initial version will be developed for a single user, with an
architecture that supports future expansion into a multi-user commercial
product.

## 2. Problem Statement

People managing multiple responsibilities often rely on several
disconnected applications to organize their lives.

This creates problems such as:

-   Fragmented schedules and task lists.
-   Missed deadlines and forgotten commitments.
-   Difficulty prioritizing competing responsibilities.
-   Poor coordination between calendars, projects and tasks.
-   Inconsistent personal routines.
-   Difficulty recovering from missed or postponed activities.
-   Excessive manual effort in organizing daily activities.

Existing productivity applications provide useful individual solutions,
but users still have to perform much of the coordination themselves.

NIVORA aims to solve this by creating one connected and intelligent
productivity environment.

## 3. Product Vision

To become an intelligent personal operating system that helps
individuals understand their responsibilities, manage their time,
execute their plans and maintain control over their everyday lives.

## 4. Product Objectives

1.  Centralize personal and professional responsibilities.
2.  Provide a unified calendar and scheduling experience.
3.  Make task creation and management effortless.
4.  Support academic and project management.
5.  Automate repetitive planning activities.
6.  Introduce an AI assistant capable of managing approved workflows.
7.  Improve personal productivity through actionable insights.
8.  Establish a scalable technical foundation for future public release.

## 5. Target Users

### Initial user

A university student and emerging professional managing academic work,
tutoring, leadership responsibilities, personal projects, career
development and personal routines.

### Future user segments

-   University and secondary-school students.
-   Working professionals.
-   Entrepreneurs.
-   Freelancers.
-   Content creators.
-   Individuals managing multiple projects and commitments.

## 6. Core Product Modules

### Module 1: Dashboard / Command Centre

**Purpose:** Provide a consolidated overview of the user's life and
daily responsibilities.

**Requirements:**

-   Display current date and personalized greeting.
-   Show today's tasks.
-   Display upcoming events.
-   Show overdue tasks.
-   Display priority activities.
-   Show daily completion progress.
-   Provide quick task creation.
-   Display AI-generated daily recommendations.
-   Show upcoming deadlines and reminders.

### Module 2: Task Management

**Purpose:** Allow users to create, organize, prioritize and complete
tasks.

**Requirements:**

-   Create, edit and delete tasks.
-   Set task titles and descriptions.
-   Assign priority levels.
-   Set start dates and deadlines.
-   Add subtasks and checklists.
-   Create recurring tasks.
-   Add labels and categories.
-   Assign tasks to life spaces and projects.
-   Set reminders.
-   Track task status.
-   Support list, board and calendar views.
-   Reschedule incomplete tasks.

**Task statuses:**

-   Inbox
-   Upcoming
-   In Progress
-   Completed
-   Cancelled

**Priority levels:**

-   Low
-   Medium
-   High
-   Urgent

### Module 3: Calendar and Scheduling

**Purpose:** Provide a unified view of all time-based commitments.

**Requirements:**

-   Daily calendar.
-   Weekly calendar.
-   Monthly calendar.
-   Create and edit events.
-   Recurring events.
-   Event reminders.
-   Time-blocking.
-   Event categories.
-   Task deadline visualization.
-   Conflict detection.
-   Drag-and-drop scheduling.
-   Time-zone support.
-   External calendar integration.

**Calendar categories:**

-   Academic
-   Personal
-   Professional
-   Meetings
-   Projects
-   Health and fitness
-   Spiritual routines

**Initial calendar strategy:** NIVORA will maintain its own internal
event and scheduling data as the application's canonical record. Google
Calendar integration will be introduced as a connected external
calendar, with clear synchronization rules and conflict handling. The
product should not depend on Google Calendar being connected to
function.

### Module 4: Academic Management

**Purpose:** Manage university activities and academic responsibilities.

**Requirements:**

-   Create academic sessions.
-   Organize semesters.
-   Add courses.
-   Add course codes and descriptions.
-   Assign lecturers and venues.
-   Create weekly class timetables.
-   Track assignments.
-   Set assignment deadlines.
-   Track examinations.
-   Create revision schedules.
-   Organize lecture notes by course.
-   Track academic progress.

Each course should have its own workspace containing:

-   Course information.
-   Timetable.
-   Assignments.
-   Study tasks.
-   Examination information.
-   Lecture notes.
-   Learning resources.

### Module 5: Project Management

**Purpose:** Organize personal, academic and professional projects.

**Requirements:**

-   Create projects.
-   Add project descriptions.
-   Set project deadlines.
-   Create milestones.
-   Add project tasks.
-   Track completion percentage.
-   Support Kanban boards.
-   Support list views.
-   Categorize projects.
-   Add notes and attachments.
-   Archive completed projects.

### Module 6: Notes and Knowledge Management

**Purpose:** Provide a centralized knowledge repository.

**Requirements:**

-   Create quick notes.
-   Create categorized notebooks.
-   Organize lecture notes.
-   Create meeting notes.
-   Save ideas.
-   Search notes.
-   Edit and archive notes.
-   Link notes to tasks, courses and projects.

### Module 7: Habits and Routines

**Purpose:** Encourage consistency in everyday activities.

**Requirements:**

-   Create habits.
-   Set daily or weekly frequency.
-   Create morning and evening routines.
-   Track completion.
-   View streaks.
-   View habit history.
-   Generate consistency reports.

### Module 8: Goals and Personal Development

**Purpose:** Help users define and monitor personal objectives.

**Requirements:**

-   Create short-term and long-term goals.
-   Set target dates.
-   Break goals into milestones.
-   Link goals to projects and tasks.
-   Track progress.
-   View completed milestones.
-   Generate progress reports.

### Module 9: Personal Information and Life Management

**Purpose:** Store and manage useful personal information.

**Requirements:**

-   Store important dates.
-   Track birthdays and anniversaries.
-   Manage personal errands.
-   Track subscriptions and renewal dates.
-   Store useful contacts.
-   Organize personal checklists.
-   Maintain important personal records.

### Module 10: AI Personal Assistant --- NOVA

**Purpose:** Provide an intelligent interface for interacting with the
entire platform.

**Requirements:**

-   Natural-language task creation.
-   Natural-language event creation.
-   Task prioritization.
-   Daily planning.
-   Weekly planning.
-   Schedule recommendations.
-   Conflict detection.
-   Task rescheduling suggestions.
-   Context-aware reminders.
-   Productivity summaries.
-   Project breakdown.
-   Conversational search across user information.
-   Workflow automation.

The assistant must use authorized application data and must not invent
events, deadlines or completed activities.

## 7. AI Assistant Capabilities

### A. Natural-language task creation

**Example:** "Remind me to complete my BME 303 assignment on Wednesday
by 5 PM."

Expected behavior:

1.  Understand the task.
2.  Identify the deadline.
3.  Identify the relevant academic space.
4.  Create the task.
5.  Confirm successful creation.

### B. Daily planning

**Example:** "Plan my day around my lectures, tutoring and project
work."

Expected behavior:

1.  Retrieve existing commitments.
2.  Identify available time.
3.  Consider task priorities and estimated durations.
4.  Generate a realistic schedule.
5.  Request approval before applying significant changes.

### C. Smart rescheduling

**Example:** "I couldn't complete yesterday's tasks. Help me rearrange
them."

Expected behavior:

1.  Retrieve incomplete tasks.
2.  Check existing calendar commitments.
3.  Identify available time.
4.  Recommend new time slots.
5.  Avoid creating scheduling conflicts.

### D. Project breakdown

**Example:** "Help me break down my new product idea into manageable
tasks."

Expected behavior:

1.  Understand the project objective.
2.  Generate suggested milestones.
3.  Create proposed tasks.
4.  Estimate durations where appropriate.
5.  Allow the user to review and approve the plan.

### E. Weekly review

**Example:** "Give me a review of my week."

Expected behavior:

1.  Summarize completed tasks.
2.  Identify overdue activities.
3.  Show upcoming deadlines.
4.  Evaluate goal progress.
5.  Suggest priorities for the next week.

## 8. AI Permissions and Autonomy

NOVA should support three permission levels:

1.  **Read:** NOVA can inspect authorized tasks, events and projects.
2.  **Recommend:** NOVA can suggest changes, plans and actions.
3.  **Execute:** NOVA can perform explicitly authorized operations.

Creating a simple task may be allowed immediately if the user has
enabled that permission. Deleting important information or moving
several calendar commitments should require confirmation.

Every AI operation should be logged, and changes should be reversible
where practical.

The initial operating mode will be **Assistant mode**: NOVA can execute
approved actions, with optional automation for explicitly authorized
routine workflows.

## 9. User Experience Requirements

The interface should be:

-   Dark by default.
-   Modern and sophisticated.
-   Minimal but information-rich.
-   Responsive across desktop, tablet and mobile.
-   Easy to navigate.
-   Consistent across all modules.
-   Optimized for quick interactions.

NOVA should be accessible through both a dedicated AI workspace and an
assistant interface available throughout the application.

## 10. Non-Functional Requirements

-   Secure authentication.
-   User-specific data isolation.
-   Responsive performance.
-   Reliable database operations.
-   Automated backups.
-   Secure API communication.
-   Proper error handling.
-   Accessibility considerations.
-   Scalable database architecture.
-   Notification reliability.
-   Privacy and user control over AI access.
-   Audit logging for AI-executed actions.

## 11. MVP Scope

The first release should focus on:

1.  Authentication and user profile.
2.  Dashboard.
3.  Task management.
4.  Calendar and events.
5.  Reminders and recurring tasks.
6.  Academic management.
7.  Project management.
8.  Basic notes.
9.  AI assistant.
10. Settings and preferences.

Features such as finance management, advanced analytics, shared
workspaces, and complex automations will be introduced later.

## 12. Suggested Technical Architecture

Start with a modular monolithic architecture rather than microservices.
This reduces early engineering complexity while keeping the product
organized for future growth.

  Component          Recommended technology
  ------------------ ---------------------------------------
  Frontend           Next.js and React
  Language           TypeScript
  Styling            Tailwind CSS
  UI components      shadcn/ui
  Backend            Next.js server functions / API routes
  Database           Supabase PostgreSQL
  Authentication     Supabase Auth
  AI                 OpenAI API with tool calling
  Calendar UI        FullCalendar
  State management   Zustand
  Validation         Zod
  Background jobs    Scheduled workers / job queue
  Hosting            Vercel

Every user-owned record should include a user identifier from the
beginning, even while the first deployment serves one user. Apply
database-level access controls and keep privileged credentials on the
server.

## 13. Initial Database Entities

  Entity                  Purpose
  ----------------------- ---------------------------------------
  users                   User accounts
  profiles                Personal preferences
  life_spaces             Academics, personal, career, etc.
  tasks                   Tasks and deadlines
  subtasks                Task breakdown
  projects                Project records
  milestones              Project milestones
  events                  Calendar events
  reminders               Notification schedules
  courses                 Academic courses
  class_sessions          Weekly class timetable
  assignments             Academic assignments
  notes                   Personal and academic notes
  habits                  Habit definitions
  habit_logs              Habit completion history
  goals                   Personal objectives
  ai_conversations        Assistant conversations
  ai_actions              Proposed and executed AI operations
  user_preferences        Scheduling and assistant preferences
  calendar_connections    External calendar account connections
  calendar_sync_records   External synchronization state

An academic assignment should be linked to its course and, where
appropriate, a task, academic life space and project. Avoid storing
duplicate copies of the same underlying commitment.

## 14. Key User Journeys

### Journey A: Adding a university timetable

1.  Open Academics.
2.  Select the semester.
3.  Add a course.
4.  Set lecture day, start time, end time and venue.
5.  Save the timetable.
6.  Display the lecture on the unified calendar.
7.  Configure a reminder preference.

### Journey B: Planning a day with NOVA

1.  Open the AI assistant.
2.  Ask NOVA to plan the day.
3.  NOVA retrieves existing commitments.
4.  NOVA checks available time.
5.  NOVA proposes a schedule.
6.  User approves the plan.
7.  Approved time blocks are added to the calendar.

### Journey C: Managing an assignment

1.  Open a course.
2.  Create an assignment.
3.  Add instructions and deadline.
4.  NOVA proposes subtasks and a preparation schedule.
5.  User approves the suggested breakdown.
6.  The assignment appears in the task list and calendar.
7.  Track progress until completion.

### Journey D: Recovering from an unproductive day

1.  Open the daily review.
2.  See unfinished tasks.
3.  Ask NOVA to reorganize them.
4.  NOVA checks the next available time slots.
5.  Review proposed changes.
6.  Approve the new schedule.

## 15. Success Metrics

-   Percentage of tasks completed.
-   Daily active usage.
-   Weekly active usage.
-   Number of tasks created.
-   Number of tasks completed on time.
-   Number of scheduling conflicts detected.
-   AI assistant usage.
-   Percentage of AI-proposed plans accepted.
-   Weekly review engagement.
-   User retention.
-   Reminder delivery success rate.
-   Calendar synchronization error rate.

## 16. Product Roadmap

### Phase 1 --- Foundation

-   Product branding.
-   Design system.
-   UI/UX design.
-   Authentication.
-   Database architecture.
-   Core navigation.

### Phase 2 --- Productivity Core

-   Tasks.
-   Calendar.
-   Reminders.
-   Dashboard.
-   Academic management.

### Phase 3 --- Personal Organization

-   Projects.
-   Notes.
-   Habits.
-   Goals.
-   Life spaces.

### Phase 4 --- AI Intelligence

-   Conversational assistant.
-   Natural-language commands.
-   Daily planning.
-   Smart rescheduling.
-   Weekly reviews.

### Phase 5 --- Optimization

-   Google Calendar integration.
-   Push notifications.
-   Mobile experience improvements.
-   Performance and security testing.

### Phase 6 --- Commercial Readiness

-   Multi-user authentication.
-   Subscription infrastructure if required.
-   Onboarding.
-   Public launch.
-   Analytics and support.

## 17. Definition of MVP Success

NIVORA's first release will be considered successful when a user can:

1.  Create and manage tasks.
2.  Organize responsibilities into different spaces.
3.  Manage academic courses and timetables.
4.  See important activities in one calendar.
5.  Receive reliable reminders.
6.  Manage personal projects.
7.  Ask NOVA to create and organize tasks.
8.  Generate a daily plan based on existing commitments.
9.  Review productivity and upcoming responsibilities.

## 18. Product Principles and Constraints

-   NIVORA should reduce the effort required to manage life, not create
    more administrative work.
-   The core productivity experience must work without AI.
-   AI must operate on real application data, not assumed context.
-   Important or destructive actions require appropriate user approval.
-   External integrations must fail gracefully without making core
    features unavailable.
-   Users should be able to inspect, correct and reverse AI-generated
    changes where practical.
-   Personal data must remain private and access-controlled.
-   Build for the initial personal use case without blocking future
    multi-user expansion.

------------------------------------------------------------------------

**Final product principle:** NIVORA must reduce the effort required to
manage life, not introduce another application that the user must spend
time managing.
