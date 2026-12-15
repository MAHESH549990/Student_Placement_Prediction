"""Placement office aggregates. One current observation per learner and topic."""
from collections import defaultdict
from .placement_service import STAGES


def training_summary(rows, applications, tasks, attempts, filtered=False):
    # Prediction repositories return newest first. Never infer a verified
    # outcome or fill missing practice scores from a prediction.
    latest = {}
    for row in rows:
        if row.get("user_id"):
            latest.setdefault(row["user_id"], row)
    if filtered:
        applications = [a for a in applications if a["user_id"] in latest]
        tasks = [t for t in tasks if t["user_id"] in latest]
    placed = {a["user_id"] for a in applications if a["stage"] == "Placed"}
    decided = placed | {a["user_id"] for a in applications if a["stage"] == "Rejected"}
    students = [{"id": k, "name": r.get("name") or "Student", "degree": r.get("degree") or "Degree unknown"}
                for k, r in latest.items()]
    groups = defaultdict(list)
    for row in latest.values():
        for key, label, threshold in (("projects", "Fewer than 2 projects", 2), ("internships", "No internships", 1),
                                      ("aptitude_score", "Legacy aptitude below 70", 70),
                                      ("communication_score", "Legacy communication below 70", 70)):
            value = row.get(key)
            if isinstance(value, (float, int)):
                groups[label].append(value < threshold)
        if isinstance(row.get("backlogs"), (float, int)):
            groups["Active backlogs"].append(row["backlogs"] > 0)
    confirmed = {}
    for attempt in attempts:
        if attempt.get("profile_confirmed") and attempt.get("status") == "complete" and attempt["user_id"] in latest:
            key = attempt["user_id"], attempt["category"]
            if key not in confirmed or attempt["completed_at"] > confirmed[key]["completed_at"]:
                confirmed[key] = attempt
    for (_, topic), test in confirmed.items():
        groups[topic + " test below 70%"].append(test["score"] / test["total"] < .7)
    return {"unique_students": len(latest), "students": students, "predictions": len(rows),
            "applications": len(applications), "verified_placed": len(placed),
            "verified_decided_students": len(decided), "verified_rate": len(placed)/len(decided) if decided else None,
            "skill_gaps": {label: sum(values) for label, values in groups.items()},
            "assessed": {label: len(values) for label, values in groups.items()},
            "funnel": {stage: sum(a["stage"] == stage for a in applications) for stage in STAGES},
            "training_tasks": len(tasks), "completed_tasks": sum(t["status"] == "self-reported complete" for t in tasks),
            "record_limit": 5000}
