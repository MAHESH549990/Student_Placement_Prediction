import React from "react";
import { Certificates } from "./readiness/Certificates";
import { Coding, Daily } from "./readiness/Practice";
import { Portfolio, Jobs, Schedule, Preferences } from "./readiness/Career";
import { StaffAccess, StaffDashboard, Reports } from "./readiness/Staff";

export const READINESS_PAGES = [
  "Skill certificates",
  "Coding practice",
  "Daily challenge",
  "Career portfolio",
  "Staff dashboard",
  "Recruiter dashboard",
  "Faculty dashboard",
  "Staff access",
  "Job recommendations",
  "Interview schedule",
  "Email preferences",
  "Readiness reports",
];

export default function ReadinessWorkspace({ page, setPage }) {
  const screens = {
    "Skill certificates": Certificates,
    "Coding practice": Coding,
    "Daily challenge": Daily,
    "Career portfolio": Portfolio,
    "Staff access": StaffAccess,
    "Staff dashboard": StaffDashboard,
    "Recruiter dashboard": StaffDashboard,
    "Faculty dashboard": StaffDashboard,
    "Job recommendations": Jobs,
    "Interview schedule": Schedule,
    "Email preferences": Preferences,
    "Readiness reports": Reports,
  };
  const Screen = screens[page];
  return Screen ? <Screen setPage={setPage} page={page} /> : null;
}
