import { describeSnapshotAttachment, GENERAL_LIMITATION } from "@/lib/snapshot-attachment.mjs";

export default function SnapshotAttachmentSummary({ attachment }) {
  return (
    <div className="space-y-3 text-sm">
      <p>Measurement system: {attachment.unitSystem === "metric" ? "Metric" : "Imperial"}</p>
      {describeSnapshotAttachment(attachment).map(({ id, title, note, rows }) => (
        <div key={id}>
          <p className="font-semibold">{title}</p>
          <dl>
            {rows.map(({ label, value }) => (
              <div key={label} className="flex flex-wrap gap-x-2">
                <dt>{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {note && <p className="mt-1">{note}</p>}
        </div>
      ))}
      <p>{GENERAL_LIMITATION}</p>
    </div>
  );
}
