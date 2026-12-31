import { Answers } from "./Answers";

interface Props {
  value: string;
  onChange: (v: string) => void;
  values: number[];
  label: string;
  /** Tapping the selected number again clears it. */
  clearable?: boolean;
}

/** Row of tap targets for picking a small number (pain 0–10, quick minutes). */
export function ChipScale({ value, onChange, values, label, clearable = true }: Props) {
  const now = value === "" ? "" : String(Number(value));
  return <Answers as="scale" label={label} value={now} items={values.map((v) => ({ v: String(v), text: v }))} onPick={(v) => onChange(v === now && clearable ? "" : v)} />;
}
