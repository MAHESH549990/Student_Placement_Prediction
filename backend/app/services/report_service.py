"""Generate a personal report from persisted records without external services."""
import pymupdf


def readiness_pdf(data):
    doc = pymupdf.open()
    page = doc.new_page()
    y = 45

    def line(text, size=10):
        nonlocal page, y
        # The built-in font supports Latin characters. Replace unsupported glyphs.
        text = str(text).encode("latin-1", "replace").decode("latin-1")
        for start in range(0, max(1, len(text)), 85):
            if y > 790:
                page = doc.new_page()
                y = 45
            page.insert_text((40, y), text[start:start+85], fontsize=size)
            y += size + 7

    line("GradPath AI - Personal readiness report", 16)
    line("Estimates support career planning. Real-world placement accuracy is unverified.")
    line("Placement assessments", 13)
    for row in data["assessments"]:
        probability = row.get("probability")
        estimate = f"{probability*100:.1f}%" if isinstance(probability, (float, int)) and 0 <= probability <= 1 else "Unavailable"
        line(f"{row.get('created_at', '')[:10]} | {row.get('prediction')} | {estimate}")
        line(f"Model {row.get('model_version', 'legacy')} | {row.get('data_source', 'Unknown source')}")
        if row.get("demo_model") or "synthetic" in str(row.get("data_source", "")).lower():
            line("Synthetic demo estimate. Not validated on real placement records.")
        for warning in row.get("warnings", []):
            line(warning)
    if not data["assessments"]:
        line("No saved assessments.")
    line("Career roadmaps", 13)
    for plan in data["plans"]:
        line(f"{plan['target_role']} | {sum(t['status']=='complete' for t in plan['tasks'])}/{len(plan['tasks'])} self-reported tasks complete")
    line("Skill tests", 13)
    for test in data["tests"]:
        line(f"{test['category']} | {test['score']}/{test['total']}")
    result = doc.tobytes()
    doc.close()
    return result
