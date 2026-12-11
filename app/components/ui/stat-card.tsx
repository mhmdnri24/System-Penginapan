import { Icon } from "../icon";
import { Badge, type BadgeTone } from "./badge";
import { Card } from "./card";
import { Progress } from "./progress";

type Props = {
  label: string;
  value: string | number;
  icon: string;
  note?: string;
  noteTone?: BadgeTone;
  progress?: number;
};

export function StatCard({ label, value, icon, note, noteTone = "mint", progress }: Props) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="sub text-stone-600">{label}</p>
        <span className="inset grid h-10 w-10 shrink-0 place-items-center rounded-xl text-brand">
          <Icon className="w-5 h-5" d={icon} />
        </span>
      </div>
      <p className="mt-2 text-2xl font-bold lg:text-3xl">{value}</p>
      {progress !== undefined ? (
        <Progress value={progress} showValue={false} className="mt-3" />
      ) : (
        note && (
          <Badge tone={noteTone} className="mt-2 px-3 py-0.5">
            {note}
          </Badge>
        )
      )}
    </Card>
  );
}
