import React from "react";
import { Info } from "lucide-react";

export function isSynthetic(record) {
  return Boolean(record?.demo_model || /synthetic/i.test(record?.data_source || ""));
}

export default function PredictionNotice({ record, compact = false }) {
  const synthetic = isSynthetic(record);
  const text = synthetic
    ? "Synthetic demo. These estimates have not been validated on real placement records."
    : "Model estimate only. Real-world placement accuracy is unverified.";
  return (
    <div className={`prediction-notice${compact ? " prediction-notice-compact" : ""}`}>
      <Info size={17} aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
