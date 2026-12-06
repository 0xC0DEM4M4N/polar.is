export type BmiCategory = "Underweight" | "Normal" | "Overweight" | "Obese";

export interface BmiResult {
  bmi: number;
  category: BmiCategory;
  // WHO's standard 18.5–24.9 "normal" BMI band, converted to a weight
  // range for this person's specific height — the number people actually
  // think in, rather than making them do the BMI math themselves.
  healthyRangeKg: { min: number; max: number };
}

export function computeBmi(weightKg: number, heightCm: number): BmiResult {
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  const category: BmiCategory = bmi < 18.5 ? "Underweight" : bmi < 25 ? "Normal" : bmi < 30 ? "Overweight" : "Obese";
  return {
    bmi: +bmi.toFixed(1),
    category,
    healthyRangeKg: {
      min: +(18.5 * heightM * heightM).toFixed(1),
      max: +(24.9 * heightM * heightM).toFixed(1),
    },
  };
}
