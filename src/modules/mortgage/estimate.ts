export type Estimate = { loan: number; monthly: number };

export function estimateMortgage({
  price,
  downPayment,
  years,
  annualRate,
}: {
  price: number;
  downPayment: number;
  years: number;
  annualRate: number;
}): Estimate {
  const loan = price - downPayment;
  const monthlyRate = (1 + annualRate / 100) ** (1 / 12) - 1;
  const months = years * 12;
  return {
    loan,
    monthly: (loan * monthlyRate) / (1 - (1 + monthlyRate) ** -months),
  };
}
