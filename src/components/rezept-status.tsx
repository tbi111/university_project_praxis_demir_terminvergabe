const FARBE: Record<string, string> = {
  beantragt: "bg-amber-100 text-amber-800",
  freigegeben: "bg-petrol-hell text-petrol-dunkel",
  abgeholt: "bg-hinweis-hell text-gedaempft",
};

export function RezeptStatus({ status }: { status: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${FARBE[status] ?? "bg-hinweis-hell"}`}>{status}</span>;
}
